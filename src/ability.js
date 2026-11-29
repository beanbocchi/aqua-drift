// Fish class abilities (Space). Part of the shared simulation, so it runs on the server too.
import { G, primary, breed, sweighted } from './state.js';
import { CAPSULE_POOL, GOOD_CAPSULES, PADDLE_Y, AB_FLOOR } from './config.js';
import { offY } from './level.js';
import { destroyObs, crackPillar } from './scoring.js';
import { blast } from './boss.js';
import { burst, addText, puffWave } from './effects.js';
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

export function endDash() { if (dashK() > 0) { G.abOn = 0; G.dashF = 0; } }

export function abilitySpeed() {
  if (G.abOn <= 0) return 1;
  const a = breed().ab;
  if (a === 'dash') { const k = dashK(); return k === 0 ? 0.12 : 1 + 0.6 * k; }
  return a === 'hover' ? 0.28 : 1;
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

function activate(B, f) {
  G.abT = B.cd;
  G.air -= B.cost;
  G.abOn = B.dur;
  if (B.ab === 'puff') puff(f);
  else if (B.ab === 'halo') G.fx.shield = Math.max(G.fx.shield, B.dur);
  else if (B.ab === 'dash') { G.dashF = B.force; f.sq = 1; }
  else if (B.ab === 'wish') wish();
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
