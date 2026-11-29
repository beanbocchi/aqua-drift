// Fish class abilities (Space). Part of the shared simulation, so it runs on the server too.
import { G, primary, breed, sweighted, hooks } from './state.js';
import { CAPSULE_POOL, GOOD_CAPSULES, PADDLE_Y, AB_FLOOR, FISH } from './config.js';
import { offY } from './level.js';
import { destroyObs, crackPillar } from './scoring.js';
import { blast } from './boss.js';
import { burst, addText, puffWave, bolt } from './effects.js';
import { sfx } from './audio.js';

const GOOD = CAPSULE_POOL.filter(([k]) => GOOD_CAPSULES.includes(k));
const PUFF_R = 190;
let brokeAt = -9;

export const canAfford = (B = breed()) => G.air - B.cost >= AB_FLOOR;
export const abilityReady = () => G.abT <= 0 && canAfford();

/** Dash: 0 while winding up, then the share of the throw left, from 1 down to 0. */
function dashK(B = breed()) {
  if (B.ab !== 'dash' || G.abOn <= 0) return -1;
  const fly = B.dur - B.windup;
  return G.abOn > fly ? 0 : G.abOn / fly;
}

/** How much glass the dash can still break on its next hit: what is left of the push, fading as the throw slows. */
export function dashPower() {
  const B = breed(), k = dashK(B);
  return k > 0 ? Math.min(G.dashF, Math.ceil(B.force * k)) : 0;
}

export const slamming = () => G.abOn > 0 && breed().ab === 'slam';
export function endSlam() { if (slamming()) G.abOn = 0; }
export function endDash() { if (dashK() > 0) { G.abOn = 0; G.dashF = 0; } endSlam(); }

export function abilitySpeed() {
  if (G.abOn <= 0) return 1;
  const a = breed().ab;
  if (a === 'dash') { const k = dashK(); return k === 0 ? 0.12 : 1 + 0.6 * k; }
  return a === 'hover' ? 0.28 : a === 'slam' ? 1.9 : 1;
}

function puff(f) {
  for (const o of G.level.obs) {
    if (o.dead || o.kid === 'uac' || o.fixed) continue;
    const oy = o.y + offY(o);
    const cx = Math.max(o.x, Math.min(f.x, o.x + o.w)), cy = Math.max(oy, Math.min(f.y, oy + o.h));
    if (Math.hypot(f.x - cx, f.y - cy) >= PUFF_R) continue;
    if (o.type === 'boss') blast(o, cx, cy, 'Puff!');
    else if (o.type === 'pillar') crackPillar(o, cx, cy, oy, 2);
    else destroyObs(o, oy, 'shake');
  }
  f.sq = 1;
  G.shake = Math.max(G.shake, 12);
  burst(f.x, f.y, 30, ['#ffffff', '#ffe08a', '#c9f3ff'], 'spark');
  puffWave(f.x, f.y, PUFF_R);
}

function wish() {
  const px = G.camX + G.paddle.x + G.paddle.w / 2;
  if (!G.level.capsules.some((c) => !c.air)) G.level.capsules.push({ x: px, y: PADDLE_Y - 260, kind: sweighted(GOOD), r: 17, ph: 0, dx: px });
  for (const c of G.level.capsules) {
    if (c.air) continue;
    if (!GOOD_CAPSULES.includes(c.kind)) c.kind = sweighted(GOOD);
    c.x = px + (c.x - px) * 0.15;
  }
  burst(px, 600, 24, ['#ffffff', '#ffd36b', '#ff8b45'], 'spark');
}

function flap(f) {
  f.vy = -Math.abs(f.vy) - 40;
  f.sq = 1;
  burst(f.x, f.y + f.r * 0.6, 22, ['#ffffff', '#fff6d8', '#cdefff'], 'bubble');
}

/** Wrasse's Zap: a straight bolt along the swim direction. Glass on the way shatters; a pillar or a boss stops it. */
function zap(f, len) {
  const sp = Math.hypot(f.vx, f.vy) || 1, dx = f.vx / sp, dy = f.vy / sp, W = 26;
  const live = G.level.obs.filter((o) => !o.dead && !(o.type === 'popup' && o.kid === 'uac'));
  const hit = new Set();
  let end = len;
  for (let t = 0; t <= end; t += 10) {
    const x = f.x + dx * t, y = f.y + dy * t;
    for (const o of live) {
      if (hit.has(o)) continue;
      const oy = o.y + offY(o);
      if (x < o.x - W || x > o.x + o.w + W || y < oy - W || y > oy + o.h + W) continue;
      hit.add(o);
      const cx = Math.max(o.x, Math.min(x, o.x + o.w)), cy = Math.max(oy, Math.min(y, oy + o.h));
      burst(cx, cy, 10, ['#ffffff', '#bff4ff', '#4ab8ff'], 'spark');
      if (o.type === 'brick' || o.type === 'popup') { destroyObs(o, oy, 'pierce'); continue; }
      if (o.type === 'boss') blast(o, cx, cy, 'Zap!');
      else if (o.type === 'pillar' && !o.fixed) crackPillar(o, cx, cy, oy, 2);
      end = t;
    }
  }
  bolt(f.x + dx * f.r, f.y + dy * f.r, f.x + dx * end, f.y + dy * end);
  G.shake = Math.max(G.shake, 7);
}

const BLESS = 0.15;

/** A support fish's ability, landing in this world (from yourself, or from a teammate through the server). */
export function applyAid(k, by) {
  if (G.state !== 'play' || G.spectate || !G.level) return;
  if (k === 'bless') { if (by) G.air = Math.min(1, G.air + BLESS); }
  else if (k === 'wish') wish();
  else if (k === 'twin') G.fx.buddy = Math.max(G.fx.buddy, FISH.tang.dur);
  else if (k === 'peek') G.fx.slow = Math.max(G.fx.slow, FISH.foureye.dur);
  else if (k === 'crunch') G.fx.pierce = Math.max(G.fx.pierce, FISH.parrot.dur);
  const f = primary();
  if (by && f) {
    const F = Object.values(FISH).find((x) => x.ab === k);
    addText(f.x, f.y - f.r - 30, `${by}: ${F ? F.abName : k}!`, '#d9ffb0', 22);
    burst(f.x, f.y, 16, ['#ffffff', '#d9ffb0', '#9fe6ff'], 'spark');
    sfx.power();
  }
}

function activate(B, f) {
  G.abT = B.cd;
  G.air -= B.cost;
  G.abOn = B.dur;
  if (B.ab === 'puff') puff(f);
  else if (B.ab === 'dash') { G.dashF = B.force; f.sq = 1; }
  else if (B.ab === 'zap') zap(f, B.zapLen);
  else if (B.ab === 'slam') { f.vx = f.face * 0.08; f.vy = 1; f.sq = 1; burst(f.x, f.y - f.r, 16, ['#ffffff', '#ffe08a', '#c9a24a'], 'spark'); }
  if (B.team) {
    if (B.ab === 'bless') flap(f);
    applyAid(B.ab, '');
    hooks.aid(B.ab);
  }
  addText(f.x, f.y - f.r - 30, B.abName + '!', '#fff2a0', 26);
  sfx.power();
}

export function updateAbility(dt) {
  if (G.abT > 0) G.abT = Math.max(0, G.abT - dt);
  const wound = dashK() === 0;
  if (G.abOn > 0) G.abOn = Math.max(0, G.abOn - dt);
  if (wound && dashK() > 0) { const f = primary(); if (f) { f.sq = 1; burst(f.x, f.y, 14, ['#ffffff', '#fff2a0', '#9fe6ff'], 'spark'); } sfx.launch(); }
  const f = primary();
  if (!G.in.ab || G.abT > 0 || !f || !f.launched || G.flush || G.spectate) return;
  if (canAfford()) { activate(breed(), f); return; }
  if (G.t - brokeAt > 1) { brokeAt = G.t; addText(f.x, f.y - f.r - 30, 'Not enough air!', '#ffb0a0', 22); sfx.ding(); }
}
