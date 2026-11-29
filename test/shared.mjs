// Shared co-op determinism: one server team world and two rollback clients with different lag, bots on every thumb.
// Every server summary must match the client's confirmed world at that tick. node build.mjs first.
// node test/shared.mjs [seconds] [seed]   env BA/BB: breeds, AB_EVERY: ticks between ability presses
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSharedWorld, stepShared, sharedInfo, worldSummary } from '../server/sim/sim.mjs';
import { packBatch, idleInput } from '../shared/netcode.js';
import { PADDLE_Y } from '../src/config.js';
import { SIM_W as W } from '../shared/run.js';

const ABE = Number(process.env.AB_EVERY || 290);
const SECS = Number(process.argv[2] || 120), SEED = Number(process.argv[3] || 4242), WAIT = 30, SNAP = 30;
const out = resolve(process.env.CLAUDE_JOB_DIR ? process.env.CLAUDE_JOB_DIR + '/tmp' : '/tmp', 'shared-client.mjs');
const STUB = /\/(audio|narrator|toast|achievements|effects|view)\.js$/;
await build({
  stdin: {
    contents: `export { G, freshWorld } from './src/state.js';
export { resetRun, initSlots } from './src/game.js';
export { rbStart, rbFrames, rbSettle, rbStep, rbCheck, rbEvent, rb } from './src/net/rollback.js';`,
    resolveDir: resolve('.'),
  },
  bundle: true, platform: 'node', format: 'esm', outfile: out, define: { localStorage: 'undefined' }, logLevel: 'error',
  plugins: [{ name: 'headless', setup(b) { b.onResolve({ filter: STUB }, (a) => (a.importer.includes('/sim/stubs/') ? null : { path: resolve('src/sim/stubs', a.path.match(STUB)[1] + '.js') })); } }],
});

const players = [{ id: 'a', name: 'Ann', breed: process.env.BA || 'puffer' }, { id: 'b', name: 'Bo', breed: process.env.BB || 'cherub' }];
const ms = 1500;
const server = createSharedWorld(SEED, 0, ms, players, 0);

async function client(me, up, down) {
  const m = await import(pathToFileURL(out).href + '?c' + me);
  const { G } = m;
  Object.assign(G, m.freshWorld());
  G.mode = 'coop'; G.replay = true;
  m.resetRun(SEED, 0, 0);
  G.state = 'play'; G.spectate = false; G.duelHold = ms / 1000;
  G.me = me;
  m.initSlots(players, ms / 1000);
  m.rbStart();
  return { m, G, me, up, down, inbox: [], want: W / 2 };
}
const LAG2 = Number(process.env.LAG2 || 9);
const cs = [await client(0, 3, 4), await client(1, LAG2, LAG2 + 2)];

/** A rough player: chase the landing spot of your own fish, launch, and use the ability now and then. */
function bot(c, t) {
  const { G } = c, f = G.fishes[0];
  if (f && f.launched && f.vy > 0) {
    const k = (PADDLE_Y - f.r - f.y) / f.vy;
    let x = f.x + f.vx * k - G.camX;
    for (let i = 0; i < 6; i++) x = x < f.r ? 2 * f.r - x : x > W - f.r ? 2 * (W - f.r) - x : x;
    c.want = x + Math.sin(t * 0.05 + c.me) * 30;
  }
  return { dir: 0, drag: 1, px: Math.round(c.want), py: 300, moved: t % 7 === 0 ? 1 : 0, launch: t % 40 === 0 ? 1 : 0, dec: 0, acc: 0, ab: t % ABE === (100 + c.me * 50) % ABE ? 1 : 0 };
}

const buf = players.map(() => new Map()), lastIn = players.map(() => null);
let fails = 0, checks = 0, forced = 0;
const ticks = SECS * 60;
for (let T = 0; T < ticks + 40; T++) {
  for (const c of cs) {
    for (const [at, f] of c.inbox) if (at <= T) f();
    c.inbox = c.inbox.filter(([at]) => at > T);
    if (!c.m.rbSettle()) { fails++; if (fails < 4) console.log('desync', c.me, 'at', c.m.G.tick); }
    const lt = T - c.up;
    if (lt >= 0 && lt < ticks && c.G.tick === lt) {
      const i = bot(c, lt);
      c.m.rbStep(i);
      buf[c.me].set(lt, [T + c.up, i]);
    }
  }
  const frames = [], t0 = server.s.tick;
  let t = t0;
  while (t < Math.min(T, ticks)) {
    const have = buf.map((b) => { const e = b.get(t); return e && e[0] <= T ? e[1] : null; });
    if (have.some((x) => !x) && t >= T - WAIT) break;
    const fr = have.map((x, k) => { if (x) lastIn[k] = x; else forced++; buf[k].delete(t); return x || idleInput(lastIn[k]); });
    frames.push(fr);
    t++;
  }
  if (frames.length) {
    stepShared(server, frames);
    const msg = players.map((p, k) => packBatch(frames.map((fr) => fr[k])));
    for (const c of cs) c.inbox.push([T + c.down, () => c.m.rbFrames(t0, msg)]);
    if (Math.floor(server.s.tick / SNAP) > Math.floor(t0 / SNAP)) {
      const sum = worldSummary(server);
      for (const c of cs) c.inbox.push([T + c.down, () => { checks++; if (!c.m.rbCheck(sum)) { fails++; if (fails < 4) console.log('desync', c.me, sum.join()); } }]);
    }
  }
}

for (const c of cs) { for (const [, f] of c.inbox) f(); if (!c.m.rbSettle()) fails++; }
const info = sharedInfo(server);
console.log(`ticks ${server.s.tick}  dist ${Math.round(info.dist / 10)} m  score ${info.score}  spares ${info.spares}  dead ${server.dead || '-'}`);
console.log('slots', info.slots.map((s) => `${s.id}:${s.alive ? 'alive' : 'down'} air ${Math.round(s.air * 100)} score ${s.score}`).join('  '));
console.log(`checks ${checks}  desync ${fails}  forced ${forced}  rollbacks ${cs.map((c) => c.m.rb.fixes).join('/')}`);
process.exit(fails ? 1 : 0);
