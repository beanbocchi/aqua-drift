// Fish class balance: the same seeds, a human-like bot (reaction delay, aim error,
// limited reach) and a sensible ability habit per class. node build.mjs first.
// node test/balance.mjs [runs] [seconds]   env ONLY=cuda,sword: just these fish
import { createWorld, stepWorld } from '../server/sim/sim.mjs';
import { FISH, FISH_IDS, PADDLE_Y } from '../src/config.js';

const RUNS = Number(process.argv[2] || 24), CAP = Number(process.argv[3] || 300) * 60;
import { SIM_W as W } from '../shared/run.js';

function rng(s) { return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function landing(f, cam) {
  const t = (PADDLE_Y - f.r - f.y) / f.vy;
  let x = f.x + f.vx * t - cam;
  for (let i = 0; i < 6; i++) x = x < f.r ? 2 * f.r - x : x > W - f.r ? 2 * (W - f.r) - x : x;
  return { x, t };
}

function play(kind, seed) {
  const w = createWorld(seed, 'solo', 0, 0, kind);
  const s = w.s, R = rng(seed * 7 + 1), B = FISH[kind];
  let want = W / 2, err = 0, lastVy = 0, think = 0, uses = 0;
  const inp = { dir: 0, drag: 1, px: W / 2, py: 300, moved: 0, launch: 1, dec: 0, acc: 0, ab: 0 };
  while (!w.dead && s.tick < CAP) {
    const f = s.fishes[0];
    inp.ab = 0;
    inp.launch = s.tick % 30 === 0 ? 1 : 0;
    if (f && f.launched && --think <= 0) {
      think = 8;
      if (f.vy > 0 && lastVy <= 0) err = (R() - 0.5) * s.paddle.w * 0.7;
      lastVy = f.vy;
      const pc = s.paddle.x + s.paddle.w / 2;
      if (f.vy > 0) {
        const L = landing(f, s.camX);
        want = L.x + err;
        const reach = Math.abs(want - pc) / 1200;
        const miss = reach > L.t + 0.05 && L.t < 0.6;
        if (s.abT <= 0 && s.air > 0.3 + B.cost && miss && ['hover', 'bless', 'peek'].includes(B.ab)) inp.ab = 1;
      } else {
        let best = null;
        if (s.air < 0.75) for (const c of s.level.capsules) {
          if (!c.air) continue;
          const tA = (PADDLE_Y - c.r - c.y) / 90, bx = c.dx - s.camX;
          if (tA > 0 && tA < 2 && Math.abs(bx - pc) / 1200 < tA && (!best || tA < best.tA)) best = { tA, bx };
        }
        if (best) want = best.bx;
      }
      if (s.abT <= 0 && s.air > 0.3 + B.cost && B.ab === 'dash' && f.vy < 0) {
        const ahead = s.level.obs.filter((o) => !o.dead && (o.type === 'brick' || o.type === 'popup' || (o.type === 'pillar' && !o.fixed)) && Math.abs(o.x + o.w / 2 - f.x) < 260 && Math.abs(o.y + o.h / 2 - f.y) < 220).length;
        if (ahead >= 3) inp.ab = 1;
      }
      if (s.abT <= 0 && s.air > 0.3 + B.cost && B.ab === 'puff' && f.vy < 0) {
        const near = s.level.obs.filter((o) => !o.dead && (o.type === 'brick' || o.type === 'popup') && Math.hypot(o.x + o.w / 2 - f.x, o.y + o.h / 2 - f.y) < 200).length;
        if (near >= 3) inp.ab = 1;
      }
      if (s.abT <= 0 && s.air > 0.3 + B.cost && ['wish', 'crunch', 'twin'].includes(B.ab)) inp.ab = 1;
      // Strike fires only on the marked target (the sim checks strikeTarget), so press whenever it is ready.
      if (s.abT <= 0 && s.air > 0.3 + B.cost && B.ab === 'strike') inp.ab = 1;
      if (s.abT <= 0 && s.air > 0.3 + B.cost && B.ab === 'zap' && f.vy < 0) {
        const sp = Math.hypot(f.vx, f.vy), dx = f.vx / sp, dy = f.vy / sp;
        const inLine = s.level.obs.filter((o) => {
          if (o.dead || (o.type !== 'brick' && o.type !== 'popup')) return false;
          const rx = o.x + o.w / 2 - f.x, ry = o.y + o.h / 2 - f.y, t = rx * dx + ry * dy;
          return t > 0 && t < B.zapLen && Math.abs(rx * dy - ry * dx) < 40;
        }).length;
        if (inLine >= 3) inp.ab = 1;
      }
      if (inp.ab && B.ab !== 'strike') uses++;
    }
    inp.px = Math.round(want);
    const ready = s.abT <= 0;
    stepWorld(w, [{ ...inp }]);
    if (inp.ab && B.ab === 'strike' && ready && s.abT > 0) uses++;
  }
  return { kind, seed, t: s.tick / 60, m: s.runDistance / 10, score: s.score, why: w.dead || 'alive', zone: s.zoneIdx, uses };
}

const rows = {};
for (const k of FISH_IDS.filter((id) => !process.env.ONLY || process.env.ONLY.split(",").includes(id))) {
  const res = [];
  for (let i = 0; i < RUNS; i++) res.push(play(k, 1000 + i));
  const avg = (f) => res.reduce((a, r) => a + f(r), 0) / res.length;
  const med = (f) => { const v = res.map(f).sort((a, b) => a - b); return v[v.length >> 1]; };
  rows[k] = {
    metres: Math.round(avg((r) => r.m)), '±m': Math.round(Math.sqrt(avg((r) => (r.m - avg((q) => q.m)) ** 2) / res.length)), medMetres: Math.round(med((r) => r.m)), score: Math.round(avg((r) => r.score)), '±score': Math.round(Math.sqrt(avg((r) => (r.score - avg((q) => q.score)) ** 2) / res.length)),
    ptsPerMin: Math.round(avg((r) => r.score / Math.max(1, r.t) * 60)),
    air: res.filter((r) => r.why === 'air').length, fall: res.filter((r) => r.why === 'crash').length, alive: res.filter((r) => r.why === 'alive').length,
    zone: +avg((r) => r.zone).toFixed(2), uses: Math.round(avg((r) => r.uses)),
  };
}
console.table(rows);
