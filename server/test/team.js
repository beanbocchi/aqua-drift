// Shared co-op end to end: two players in one team world on a real server, each running the client's rollback netcode.
// Every server summary must match our confirmed world; a support fish outside co-op still falls back to Electra.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { Client } from '@colyseus/sdk';
import { TICK_MS, packBatch } from '../../shared/netcode.js';
import { SIM_W } from '../../shared/run.js';

const url = process.env.URL || 'http://localhost:6767';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout: ' + fn); await wait(30); } };

const root = resolve(import.meta.dirname, '../..');
const out = resolve(process.env.CLAUDE_JOB_DIR ? process.env.CLAUDE_JOB_DIR + '/tmp' : '/tmp', 'team-client.mjs');
const STUB = /\/(audio|narrator|toast|achievements|effects|view)\.js$/;
await build({
  stdin: {
    contents: `export { G, freshWorld } from './src/state.js';
export { resetRun, initSlots } from './src/game.js';
export { rbStart, rbFrames, rbSettle, rbStep, rbCheck, rbEvent, rbReset, rb } from './src/net/rollback.js';`,
    resolveDir: root,
  },
  bundle: true, platform: 'node', format: 'esm', outfile: out, define: { localStorage: 'undefined' }, logLevel: 'error',
  plugins: [{ name: 'headless', setup(b) { b.onResolve({ filter: STUB }, (a) => (a.importer.includes('/sim/stubs/') ? null : { path: resolve(root, 'src/sim/stubs', a.path.match(STUB)[1] + '.js') })); } }],
});

async function player(room, tag) {
  const m = await import(pathToFileURL(out).href + '?' + tag);
  const p = { m, G: m.G, run: null, t0: 0, sent: 0, checks: 0, bad: 0, fins: 0, resets: 0 };
  room.onMessage('run', (r) => {
    const { G } = m;
    Object.assign(G, m.freshWorld());
    G.mode = r.mode; G.replay = true;
    m.resetRun(r.seed, r.zone, r.map);
    G.state = 'play'; G.spectate = false; G.duelHold = r.ms / 1000;
    G.me = r.me;
    m.initSlots(r.slots, r.ms / 1000);
    m.rbStart();
    p.run = r; p.t0 = performance.now(); p.sent = 0;
  });
  room.onMessage('fin', (f) => { p.fins++; m.rbFrames(f.t, f.f); });
  room.onMessage('tev', (e) => m.rbEvent(e));
  room.onMessage('tsnap', (s) => { p.checks++; if (!m.rbCheck(s)) { p.bad++; room.send('resync', {}); } });
  room.onMessage('tworld', (w) => { p.resets++; m.rbReset(w.s); });
  for (const k of ['snap', 'world', 'ev', 'nudged', 'moveTo', 'vin', 'ko', 'emote']) room.onMessage(k, () => {});
  p.timer = setInterval(() => {
    if (!p.run || !m.rb.on) return;
    if (!m.rbSettle()) { p.bad++; room.send('resync', {}); }
    const now = Math.floor((performance.now() - p.t0) / TICK_MS), list = [], n0 = m.G.tick;
    while (m.G.tick < now) {
      const s = m.G.slots[m.G.me], px = s.fishes[0] ? s.fishes[0].x - m.G.camX : SIM_W / 2;
      const i = { dir: 0, drag: 1, px: Math.round(px), py: 300, moved: 0, launch: m.G.tick % 30 === 0 ? 1 : 0, dec: 0, acc: 0, ab: 0 };
      list.push(i);
      m.rbStep(i);
    }
    if (list.length) room.send('in', { n: n0, d: packBatch(list) });
  }, 50);
  return p;
}

const code = 'T' + Math.random().toString(36).slice(2, 6).toUpperCase();
const ra = await new Client(url).create('match', { code, name: 'Ann', breed: 'cherub' });
const rb2 = await new Client(url).join('match', { code, name: 'Bo', breed: 'puffer' });
for (const r of [ra, rb2]) r.onMessage('chat', () => {});
await until(() => ra.state.players?.size === 2);
const A = await player(ra, 'a'), B = await player(rb2, 'b');
for (const r of [ra, rb2]) { r.send('vote', { mode: 'coop', map: 0 }); r.send('ready', { on: true }); }
await until(() => A.run && B.run);
assert.equal(A.run.slots.length, 2);
assert.deepEqual(A.run.slots.map((s) => s.breed), ['cherub', 'puffer']);
assert.notEqual(A.run.me, B.run.me);
await until(() => A.checks >= 20 && B.checks >= 20, 40000);
console.log(`team ok  checks ${A.checks}/${B.checks}  desync ${A.bad}/${B.bad}  resets ${A.resets}/${B.resets}  fins ${A.fins}  tick ${A.G.tick}`);
assert.equal(A.bad + B.bad, 0);
for (const p of [A, B]) clearInterval(p.timer);
ra.leave(); rb2.leave();

const code2 = 'B' + Math.random().toString(36).slice(2, 6).toUpperCase();
const rc = await new Client(url).create('match', { code: code2, name: 'C', breed: 'tang' });
const rd = await new Client(url).join('match', { code: code2, name: 'D', breed: 'puffer' });
for (const r of [rc, rd]) r.onMessage('chat', () => {});
await until(() => rc.state.players?.size === 2);
const runs = [];
for (const r of [rc, rd]) {
  r.onMessage('run', (m) => runs.push(m));
  for (const k of ['snap', 'world', 'ev', 'nudged', 'moveTo', 'vin', 'ko']) r.onMessage(k, () => {});
  r.send('vote', { mode: 'royale', map: 0 }); r.send('ready', { on: true });
}
await until(() => runs.length === 2);
assert.deepEqual(runs.map((r) => r.breed).sort(), ['electra', 'puffer']);
console.log('fallback ok');
rc.leave(); rd.leave();
await wait(200);
process.exit(0);
