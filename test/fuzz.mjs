// Sim fuzzer: random modes, fish, maps, bot styles and server events; flags NaNs, stuck or embedded fish,
// score drops, missed wipes and slow ticks. Exit 1 on any issue. node build.mjs first.
// node test/fuzz.mjs [runs] [seconds] [startSeed] [solo|royale|fvw|coop]   env GOD=0.5: share of immortal runs, TRACE=t0,t1
import { createWorld, stepWorld, worldEvent, createSharedWorld, stepShared } from '../server/sim/sim.mjs';
import { FISH_IDS, PADDLE_Y, TOOLBAR_H } from '../src/config.js';
import { SIM_W as W, CORE_BREEDS } from '../shared/run.js';

const RUNS = +process.argv[2] || 50, SECS = +process.argv[3] || 120, S0 = +process.argv[4] || 1, ONLY = process.argv[5] || '';
const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const issues = new Map();
const TR = process.env.TRACE ? process.env.TRACE.split(',').map(Number) : null;
function flag(kind, ctx, detail) {
  const e = issues.get(kind) || { n: 0, ex: [] };
  e.n++;
  if (e.ex.length < 4) e.ex.push({ ...ctx, ...detail });
  issues.set(kind, e);
}
const offY = (o, wt) => (o.mov ? Math.sin(wt * o.mov.spd + o.mov.ph) * o.mov.amp : 0);
const SOLID = (o) => !o.dead && !o.ghost && o.type !== 'boss';

function bot(R, style, s, sl, inp) {
  const f = sl.fishes[0];
  const P = sl.paddle;
  inp.ab = 0; inp.launch = 0; inp.moved = 0; inp.dir = 0; inp.drag = 1; inp.dec = 0; inp.acc = 0;
  if (style === 'chaos') {
    inp.px = Math.round((R() * 2 - 0.5) * W * (R() < 0.05 ? 3 : 1));
    inp.py = Math.round(R() * 1600 - 400);
    inp.dir = R() < 0.3 ? (R() < 0.5 ? -1 : 1) : 0;
    inp.drag = R() < 0.7 ? 1 : 0;
    inp.moved = R() < 0.5 ? 1 : 0;
    inp.launch = R() < 0.2 ? 1 : 0;
    inp.ab = R() < 0.3 ? 1 : 0;
    inp.dec = R() < 0.02 ? 1 : 0; inp.acc = R() < 0.02 ? 1 : 0;
    return;
  }
  if (style === 'flip') { inp.drag = 0; inp.dir = s.tick % 2 ? 1 : -1; inp.ab = 1; inp.launch = 1; return; }
  if (f && f.launched && f.vy > 0) {
    const t = (PADDLE_Y - f.r - f.y) / f.vy;
    let x = f.x + f.vx * t - s.camX;
    for (let i = 0; i < 6; i++) x = x < f.r ? 2 * f.r - x : x > W - f.r ? 2 * (W - f.r) - x : x;
    inp.px = Math.round(x + (R() - 0.5) * (style === 'good' ? 40 : 160));
  }
  inp.launch = s.tick % 30 === 0 ? 1 : 0;
  inp.moved = s.tick % 9 === 0 ? 1 : 0;
  if (style === 'spam') inp.ab = 1; else inp.ab = R() < 0.02 ? 1 : 0;
}

function randEvent(R, tick, shared, nslots) {
  const t = tick + 1 + ((R() * 20) | 0);
  const r = R();
  if (r < 0.15) return { t, k: 'troll', d: { kind: ['nudge', 'file', 'busy', 'scam'][(R() * 4) | 0] } };
  if (r < 0.5) {
    const kind = ['popup', 'update', 'capsule', 'notresp', 'flood'][(R() * 5) | 0];
    const d = { kind };
    if ((kind === 'popup' || kind === 'update') && R() < 0.6) { d.x = Math.round(R() * 3000 - 500 + 0); d.y = Math.round(70 + R() * 430); d.pid = -((R() * 1e6) | 0); d.near = 1; }
    return { t, k: 'virus', d };
  }
  if (r < 0.6) return { t, k: 'storm', d: { s: Math.round((1 + R() * 1.5) * 100) / 100 } };
  if (r < 0.66) return { t, k: 'jump', d: {} };
  if (r < 0.7) return shared ? { t, k: 'die', d: { slot: (R() * (nslots + 1)) | 0, why: ['afk', 'gone', 'crash'][(R() * 3) | 0] } } : { t, k: 'die', d: {} };
  if (r < 0.85) return { t, k: 'brick', d: { id: (R() * 300) | 0, hp: (R() * 3) | 0, cy: R() * 400 } };
  return { t, k: 'brickBack', d: { id: (R() * 300) | 0 } };
}

const fin = (v) => typeof v === 'number' && Number.isFinite(v);

function checkSlot(ctx, s, sl, st, k, opt) {
  const tag = ctx.tag;
  if (!fin(sl.air) || sl.air < -1e-9 || sl.air > 1 + 1e-9) flag('air out of [0,1]', ctx, { slot: k, air: sl.air, tick: s.tick });
  if (!fin(sl.score)) flag('score NaN', ctx, { slot: k, tick: s.tick });
  if (sl.score < st.score[k]) flag('score decreased', ctx, { slot: k, from: st.score[k], to: sl.score, tick: s.tick });
  st.score[k] = Math.max(st.score[k], sl.score);
  const P = sl.paddle;
  if (!fin(P.x) || !fin(P.w) || !fin(P.v)) flag('paddle NaN', ctx, { slot: k, P: { ...P }, tick: s.tick });
  if (P.x < 36 - 0.5 || P.x + P.w > W - 36 + 0.5) flag('paddle out of rail', ctx, { slot: k, x: P.x, w: P.w, tick: s.tick });
  if (sl.fishes.length > 5) flag('too many fish', ctx, { n: sl.fishes.length });
  const ceil = (s.fx.toolbar > 0 ? TOOLBAR_H : 0);
  sl.fishes.forEach((f, fi) => {
    for (const key of ['x', 'y', 'vx', 'vy', 'speed']) if (!fin(f[key])) { flag('fish NaN', ctx, { slot: k, key, f: { ...f }, tick: s.tick }); return; }
    if (!f.launched || s.flush) return;
    if (f.x < s.camX + f.r - 2 || f.x > s.camX + W - f.r + 2) flag(Math.min(f.x - s.camX, s.camX + W - f.x) < -f.r * 0.5 ? 'fish off-screen x (far)' : 'fish off-screen x (slight)', ctx, { slot: k, fi, dx: +(f.x - s.camX).toFixed(1), r: f.r, tick: s.tick });
    if (f.y < ceil + f.r - 2 && !(s.fx.toolbar > 0)) flag('fish above ceiling', ctx, { slot: k, y: f.y, tick: s.tick });
    // embedded in a solid obstacle (not while the scrolling left edge pins it there)
    if (f.x - s.camX > f.r + 4) for (const o of s.level.obs) {
      if (!SOLID(o)) continue;
      if (o.x > f.x + f.r || o.x + o.w < f.x - f.r) continue;
      const oy = o.y + offY(o, s.wt);
      const cx = Math.max(o.x, Math.min(f.x, o.x + o.w)), cy = Math.max(oy, Math.min(f.y, oy + o.h));
      const d = Math.hypot(f.x - cx, f.y - cy);
      const inside = f.x > o.x && f.x < o.x + o.w && f.y > oy && f.y < oy + o.h;
      if (inside || f.r - d > f.r * 0.6) {
        const key = `${k}:${fi}:${o.id ?? o.type + o.x}`;
        st.emb.set(key, (st.emb.get(key) || 0) + 1);
        if (st.emb.get(key) === 3) flag(`fish embedded in ${o.type}${o.fixed ? '(fixed)' : ''}${o.mov ? '(moving)' : ''}${o.kid ? '(' + o.kid + ')' : ''}`, ctx, { slot: k, tick: s.tick, pen: +(f.r - d).toFixed(1), inside, o: { x: o.x, y: Math.round(oy), w: o.w, h: o.h }, f: { x: Math.round(f.x), y: Math.round(f.y), vx: Math.round(f.vx), vy: Math.round(f.vy) } });
      }
    }
  });
  // stuck: primary fish position barely moves for 3 s
  const f = sl.fishes[0];
  if (f && f.launched && !f.sink && !sl.spectate && !s.flush) {
    const h = st.hist[k] || (st.hist[k] = []);
    h.push([f.x - s.camX, f.y, f.x]);
    if (h.length > 180) h.shift();
    if (h.length === 180) {
      let mx = 0;
      for (const p of h) mx = Math.max(mx, Math.hypot(p[0] - h[0][0], p[1] - h[0][1]));
      if (mx < 6) { flag('fish stuck 3s', ctx, { slot: k, tick: s.tick, x: f.x, y: f.y, vx: f.vx, vy: f.vy, abOn: sl.abOn }); h.length = 0; }
    }
    // no paddle bounce: count ticks since vy turned negative near paddle
    if (f.vy < 0 && st.lastVy[k] > 0 && f.y > PADDLE_Y - 120) st.lastBounce[k] = s.tick;
    st.lastVy[k] = f.vy;
  } else if (st.hist[k]) st.hist[k].length = 0;
}

function run(cfg) {
  const { seed, mode, breed, zone, map, style, evRate, nslots, secs } = cfg;
  const R = rng(seed * 7919 + 13);
  const ctx = { tag: `${cfg.god ? 'GOD/' : ''}${mode}/${breed}/z${zone}/m${map}/${style}/seed${seed}`, ...cfg };
  let w, shared = mode === 'coop';
  const t0 = performance.now();
  try {
    if (shared) {
      const ps = [];
      for (let i = 0; i < nslots; i++) ps.push({ id: 'p' + i, name: 'P' + i, breed: cfg.breeds[i] });
      w = createSharedWorld(seed, zone, 1000, ps, map);
    } else w = createWorld(seed, mode, zone, mode === 'solo' ? 0 : 1000, breed, map);
  } catch (e) { flag('exception(create)', ctx, { err: String(e.stack).slice(0, 400) }); return; }
  const s = w.s;
  const st = { score: Array(4).fill(-Infinity), emb: new Map(), hist: [], lastVy: [0, 0, 0, 0], lastBounce: [0, 0, 0, 0], maxObs: 0, maxCaps: 0, bossT: 0, bossMax: 0, maxMs: 0, maxLater: 0, maxEvq: 0 };
  const inps = Array.from({ length: 4 }, () => ({ dir: 0, drag: 1, px: W / 2, py: 300, moved: 0, launch: 0, dec: 0, acc: 0, ab: 0 }));
  const cap = secs * 60;
  let spares0 = shared ? s.spares : 0;
  while (s.tick < cap && !w.dead) {
    if (R() < evRate) {
      try { const ev = randEvent(R, s.tick, shared, nslots); if (TR && s.tick > TR[0] - 600 && s.tick < TR[1]) console.log('EV@' + s.tick, JSON.stringify(ev)); worldEvent(w, ev); } catch (e) { flag('exception(event)', ctx, { err: String(e.stack).slice(0, 400) }); return; }
    }
    const a = performance.now();
    try {
      if (cfg.god) {
        const sls = shared ? s.slots : [s];
        for (const sl of sls) {
          if (sl.spectate) continue;
          sl.air = Math.max(sl.air, 0.6);
          const f = sl.fishes[0];
          if (f && f.launched && f.vy > 0 && f.y > PADDLE_Y - 200) { const P = sl.paddle; P.x = Math.max(36, Math.min(W - 36 - P.w, f.x - s.camX - P.w / 2 + (R() - 0.5) * P.w * 0.6)); P.v = 0; }
        }
      }
      if (shared) {
        const fr = s.slots.map((sl, k) => { bot(R, k === 0 ? style : 'ok', s, sl, inps[k]); return { ...inps[k] }; });
        stepShared(w, [fr]);
      } else {
        bot(R, style, s, s, inps[0]);
        stepWorld(w, [{ ...inps[0] }]);
      }
    } catch (e) { flag('exception(step)', ctx, { tick: s.tick, err: String(e.stack).slice(0, 600) }); return; }
    const ms = performance.now() - a;
    if (TR && s.tick >= TR[0] && s.tick <= TR[1]) console.log(s.boss ? "B" + JSON.stringify([s.boss.x - s.camX, s.boss.y, s.boss.w, s.boss.h, s.boss.lift, s.boss.vain]) : "", 'T' + s.tick, 'cam', s.camX.toFixed(1), 'dead', w.dead, 'flush', JSON.stringify(s.flush), 'spares', s.spares, JSON.stringify((shared ? s.slots : [s]).map((q) => ({ spec: q.spectate, rT: q.respawnT, gone: q.gone, why: q.why, air: +q.air.toFixed(3), f: q.fishes.map((f) => [f.x - s.camX, f.y, f.vx, f.vy, f.launched, f.sink, f.scale].map((v) => typeof v === 'number' ? +v.toFixed(1) : v)) }))));
    if (ms > st.maxMs) { st.maxMs = ms; st.maxMsTick = s.tick; }
    if (!fin(s.camX) || !fin(s.runDistance)) flag('camera NaN', ctx, { tick: s.tick });
    if (s.flood && !fin(s.flood.h)) flag('flood NaN', ctx, {});
    if (s.boss) {
      for (const k of ['x', 'y', 'hp']) if (!fin(s.boss[k])) flag('boss NaN', ctx, { key: k, tick: s.tick });
      st.bossT++; st.bossMax = Math.max(st.bossMax, st.bossT);
      if (st.bossT === 60 * 200) { const b = s.boss; flag('boss lasts >200s', ctx, { tick: s.tick, kind: b.kind, lvl: b.lvl, hp: b.hp, maxHp: b.maxHp, ph: b.ph, kids: s.level.obs.filter((k) => k.kid && !k.dead).map((k) => [k.kid, Math.round(k.x - s.camX), Math.round(k.y), k.ghost, k.hp]), live: shared ? s.slots.filter((q) => !q.spectate).length : +!s.spectate, bossT: b.t.toFixed(0), hits: st.bossHits }); }
    } else st.bossT = 0;
    st.maxObs = Math.max(st.maxObs, s.level.obs.length);
    st.maxCaps = Math.max(st.maxCaps, s.level.capsules.length);
    st.maxLater = Math.max(st.maxLater, s.later.length);
    st.maxEvq = Math.max(st.maxEvq, s.evq.length);
    if (shared) {
      if (s.spares < 0) flag('spares negative', ctx, { tick: s.tick, spares: s.spares });
      s.slots.forEach((sl, k) => checkSlot(ctx, s, sl, st, k));
      const allDown = s.slots.every((q) => q.spectate && !(q.respawnT > 0));
      if (allDown && !w.dead) flag('wipe not detected', ctx, { tick: s.tick });
      for (const sl of s.slots) if (sl.spectate && sl.fishes.length) flag('downed slot has fish', ctx, { tick: s.tick });
      for (const sl of s.slots) if (!sl.spectate && !sl.fishes.length) flag('live slot without fish', ctx, { tick: s.tick, id: sl.id });
    } else {
      if (!s.spectate) checkSlot(ctx, s, s, st, 0);
    }
  }
  const el = performance.now() - t0;
  return { ctx, ticks: s.tick, dead: w.dead, st, msPerTick: el / Math.max(1, s.tick), score: shared ? s.slots.map((q) => q.score) : s.score, dist: s.runDistance, zone: s.zoneIdx, cleared: s.bossCleared };
}

const MODES = ['solo', 'royale', 'fvw', 'coop'];
const STYLES = ['good', 'ok', 'spam', 'chaos', 'flip'];
const res = [];
for (let i = 0; i < RUNS; i++) {
  const seed = S0 + i, R = rng(seed);
  const mode = ONLY || MODES[i % MODES.length];
  const pool = mode === 'coop' ? FISH_IDS : CORE_BREEDS;
  const breed = pool[(R() * pool.length) | 0];
  const nslots = 1 + ((R() * 4) | 0);
  const breeds = Array.from({ length: 4 }, () => FISH_IDS[(R() * FISH_IDS.length) | 0]);
  breeds[0] = breed;
  const cfg = { seed, mode, breed, breeds, nslots, zone: R() < 0.3 ? (R() * 5) | 0 : 0, map: (R() * 5) | 0, style: STYLES[(R() * STYLES.length) | 0], evRate: R() < 0.5 ? 0.01 : 0.002, secs: SECS, god: process.env.GOD ? R() < +process.env.GOD : false };
  if (mode === 'solo') cfg.evRate = R() < 0.5 ? 0 : cfg.evRate;
  const r = run(cfg);
  if (r) res.push(r);
}
const worst = res.slice().sort((a, b) => b.st.maxMs - a.st.maxMs).slice(0, 3).map((r) => ({ tag: r.ctx.tag, maxMs: +r.st.maxMs.toFixed(2), at: r.st.maxMsTick, avg: +r.msPerTick.toFixed(3) }));
console.log(JSON.stringify({
  runs: res.length,
  avgMsPerTick: +(res.reduce((a, r) => a + r.msPerTick, 0) / res.length).toFixed(3),
  worst,
  maxObs: Math.max(...res.map((r) => r.st.maxObs)), maxCaps: Math.max(...res.map((r) => r.st.maxCaps)), maxLater: Math.max(...res.map((r) => r.st.maxLater)), maxEvq: Math.max(...res.map((r) => r.st.maxEvq)),
  bossMaxSec: Math.max(...res.map((r) => r.st.bossMax)) / 60,
  deaths: res.reduce((m, r) => { m[r.dead || 'alive'] = (m[r.dead || 'alive'] || 0) + 1; return m; }, {}),
}, null, 0));
for (const [k, v] of issues) console.log(`\n## ${k}  x${v.n}\n` + v.ex.map((e) => JSON.stringify({ ...e, breeds: undefined, tag: e.tag })).join('\n'));
process.exit(issues.size ? 1 : 0);
