// Determinism: a rerun, clone->load and snapshot->restore must all continue exactly like the first run.
// Exit 1 on any mismatch. node test/det.mjs [runs] [seconds] [startSeed]
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const ROOT = resolve(import.meta.dirname, '..');
const out = resolve(process.env.CLAUDE_JOB_DIR ? process.env.CLAUDE_JOB_DIR + '/tmp' : '/tmp', 'det-client.mjs');
const STUB = /\/(audio|narrator|toast|achievements|effects|view)\.js$/;
await build({
  stdin: {
    contents: `export { G, freshWorld, hooks, enterSlot, leaveSlot } from './src/state.js';
export { resetRun, initSlots, simStep, setInputs } from './src/game.js';
export { snapshotWorld, restoreWorld, cloneWorld, loadClone, summary, queueEvent } from './src/netsim.js';`,
    resolveDir: ROOT,
  },
  bundle: true, platform: 'node', format: 'esm', outfile: out, define: { localStorage: 'undefined' }, logLevel: 'error',
  plugins: [{ name: 'headless', setup(b) { b.onResolve({ filter: STUB }, (a) => (a.importer.includes('/sim/stubs/') ? null : { path: resolve(ROOT, 'src/sim/stubs', a.path.match(STUB)[1] + '.js') })); } }],
});
const m = await import(pathToFileURL(out).href);
const { G } = m;
const { FISH_IDS, PADDLE_Y } = await import(pathToFileURL(ROOT + '/src/config.js').href);
const { SIM_W: W, CORE_BREEDS } = await import(pathToFileURL(ROOT + '/shared/run.js').href);
const RUNS = +process.argv[2] || 20, SECS = +process.argv[3] || 60, S0 = +process.argv[4] || 1;
const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
let crashed = '';
m.hooks.crash = (r) => { crashed = r || 'crash'; if (!G.slots.length) { G.spectate = true; G.fishes = []; } };

function setup(cfg) {
  Object.assign(G, m.freshWorld());
  G.slot = null; G.wctx = false; G.me = -1;
  crashed = '';
  G.mode = cfg.mode; G.breed = cfg.breed; G.replay = true;
  m.resetRun(cfg.seed, cfg.zone, cfg.map);
  G.state = 'play'; G.spectate = false; G.duelHold = 1;
  if (cfg.mode === 'coop') { G.me = 0; m.initSlots(cfg.players, 1); }
}
// deterministic per-tick inputs: pure function of (seed, tick, slot) plus fish state
function inputFor(seed, t, k) {
  const R = rng(seed * 100003 + t * 31 + k * 7);
  const sl = G.slots.length ? (G.slots[k] === G.slot ? G : G.slots[k]) : G;
  const f = sl.fishes[0];
  let px = W / 2;
  if (f && f.launched && f.vy > 0) { const tt = (PADDLE_Y - f.r - f.y) / f.vy; px = f.x + f.vx * tt - G.camX; }
  px = Math.round(Math.max(-500, Math.min(W + 500, px + (R() - 0.5) * 120)));
  return { dir: R() < 0.05 ? 1 : 0, drag: 1, px, py: 300, moved: t % 7 === 0 ? 1 : 0, launch: t % 30 === 0 ? 1 : 0, dec: 0, acc: 0, ab: R() < 0.03 ? 1 : 0 };
}
function events(seed, t, n) {
  const R = rng(seed * 917 + t);
  if (R() > 0.006) return null;
  const r = R();
  const kinds = [['troll', { kind: 'nudge' }], ['troll', { kind: 'busy' }], ['virus', { kind: 'popup' }], ['virus', { kind: 'update', x: 900 + R() * 400, y: 300, pid: -t }], ['virus', { kind: 'capsule' }], ['virus', { kind: 'flood' }], ['virus', { kind: 'notresp' }], ['jump', {}], ['storm', { s: 1.2 }], ...(G.slots.length ? [['die', { slot: (R() * G.slots.length) | 0, why: ['crash', 'afk', 'gone'][(R() * 3) | 0] }]] : [['die', {}]])];
  const [k, d] = kinds[(r * kinds.length) | 0];
  return { t: t + 3, k, d };
}
function step(cfg) {
  const t = G.tick;
  const ev = events(cfg.seed, t);
  if (ev) m.queueEvent(ev);
  if (G.slots.length) { m.setInputs(G.slots.map((_, k) => inputFor(cfg.seed, t, k))); m.simStep(1 / 60); }
  else { G.in = inputFor(cfg.seed, t, 0); m.simStep(1 / 60); }
}
// a world snapshot normalized for comparison
const fp = () => m.snapshotWorld().replace(/\{"x":(-?[\d.e+-]+),"y":(-?[\d.e+-]+),"seed":\d+\}/g, '{"x":$1,"y":$2}');

let fails = 0;
const report = [];
for (let i = 0; i < RUNS; i++) {
  const seed = S0 + i, R = rng(seed);
  const coop = i % 2 === 1;
  const n = 1 + ((R() * 4) | 0);
  const players = Array.from({ length: n }, (_, k) => ({ id: 'p' + k, name: 'P' + k, breed: FISH_IDS[(R() * FISH_IDS.length) | 0] }));
  const cfg = { seed, mode: coop ? 'coop' : ['royale', 'fvw', 'solo'][i % 3], breed: CORE_BREEDS[(R() * 5) | 0], zone: R() < 0.3 ? (R() * 5) | 0 : 0, map: (R() * 5) | 0, players };
  const T = SECS * 60, CUT = [Math.floor(T * 0.25), Math.floor(T * 0.5), Math.floor(T * 0.75)];
  // reference run
  setup(cfg);
  const ref = new Map(); const snaps = new Map(); const clones = new Map();
  while (G.tick < T && !(crashed && !coop)) {
    if (CUT.includes(G.tick)) { snaps.set(G.tick, fp()); }
    step(cfg);
    if (G.tick % 10 === 0) ref.set(G.tick, fp());
  }
  const endT = G.tick;
  // identical second run
  setup(cfg);
  let bad = null;
  while (G.tick < endT) { step(cfg); if (G.tick % 10 === 0 && ref.get(G.tick) !== fp()) { bad = G.tick; break; } }
  if (bad != null) { fails++; report.push({ seed, cfg: cfg.mode, kind: 'rerun', at: bad }); }
  // clone/load at cut points: take clone, run 20 ticks, load clone, continue
  for (const c of CUT) {
    if (c >= endT) continue;
    setup(cfg);
    while (G.tick < c) step(cfg);
    const cl = m.cloneWorld();
    for (let j = 0; j < 23 && G.tick < endT; j++) step(cfg);
    m.loadClone(cl);
    let b2 = null;
    while (G.tick < endT) { step(cfg); if (G.tick % 10 === 0 && ref.get(G.tick) !== fp()) { b2 = G.tick; break; } }
    if (b2 != null) { fails++; report.push({ seed, mode: cfg.mode, kind: 'clone', cut: c, at: b2, diff: diff(ref.get(b2), fp()) }); break; }
  }
  // snapshot JSON restore at cut points (into a fresh G)
  for (const [c, js] of snaps) {
    if (c >= endT) continue;
    setup({ ...cfg, seed: seed + 999 });
    if (coop) G.me = 0;
    m.restoreWorld(js);
    crashed = '';
    let b3 = null;
    while (G.tick < endT) { step(cfg); if (G.tick % 10 === 0 && ref.get(G.tick) !== fp()) { b3 = G.tick; break; } }
    if (b3 != null) { fails++; report.push({ seed, mode: cfg.mode, n: players.length, kind: 'restore', cut: c, at: b3, diff: diff(ref.get(b3), fp()) }); break; }
  }
}
function diff(a, b) {
  const A = JSON.parse(a), B = JSON.parse(b), out = [];
  const walk = (x, y, p) => {
    if (out.length > 6) return;
    if (typeof x !== typeof y || x === null || y === null || typeof x !== 'object') { if (x !== y) out.push(`${p}: ${JSON.stringify(x)?.slice(0, 80)} vs ${JSON.stringify(y)?.slice(0, 80)}`); return; }
    const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
    for (const k of keys) walk(x[k], y[k], p + '.' + k);
  };
  walk(A, B, '');
  return out;
}
console.log(JSON.stringify({ runs: RUNS, fails }), '\n' + report.map((r) => JSON.stringify(r)).join('\n'));
process.exit(fails ? 1 : 0);
