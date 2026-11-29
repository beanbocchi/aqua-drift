// Fish class abilities (key E). Part of the shared simulation, so it runs on the server too.
import { G, primary, breed, sweighted } from './state.js';
import { CAPSULE_POOL, GOOD_CAPSULES, PADDLE_Y, AB_FLOOR } from './config.js';
import { offY } from './level.js';
import { destroyObs } from './scoring.js';
import { burst, addText } from './effects.js';
import { sfx } from './audio.js';

const GOOD = CAPSULE_POOL.filter(([k]) => GOOD_CAPSULES.includes(k));
const PUFF_R = 190;
let brokeAt = -9;

export const canAfford = (B = breed()) => G.air - B.cost >= AB_FLOOR;
export const abilityReady = () => G.abT <= 0 && canAfford();

export function abilitySpeed() {
  if (G.abOn <= 0) return 1;
  const a = breed().ab;
  return a === 'hover' ? 0.28 : a === 'dash' ? 1.6 : 1;
}

function puff(f) {
  for (const o of G.level.obs) {
    if (o.dead || o.kid === 'uac' || (o.type !== 'brick' && o.type !== 'popup')) continue;
    const oy = o.y + offY(o);
    const cx = Math.max(o.x, Math.min(f.x, o.x + o.w)), cy = Math.max(oy, Math.min(f.y, oy + o.h));
    if (Math.hypot(f.x - cx, f.y - cy) < PUFF_R) destroyObs(o, oy, 'shake');
  }
  f.sq = 1;
  G.shake = Math.max(G.shake, 12);
  burst(f.x, f.y, 30, ['#ffffff', '#ffe08a', '#c9f3ff'], 'spark');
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
  else if (B.ab === 'dash') G.fx.pierce = Math.max(G.fx.pierce, B.dur);
  else if (B.ab === 'wish') wish();
  addText(f.x, f.y - f.r - 30, B.abName + '!', '#fff2a0', 26);
  sfx.power();
}

export function updateAbility(dt) {
  if (G.abT > 0) G.abT = Math.max(0, G.abT - dt);
  if (G.abOn > 0) G.abOn = Math.max(0, G.abOn - dt);
  const f = primary();
  if (!G.in.ab || G.abT > 0 || !f || !f.launched || G.flush || G.spectate) return;
  if (canAfford()) { activate(breed(), f); return; }
  if (G.t - brokeAt > 1) { brokeAt = G.t; addText(f.x, f.y - f.r - 30, 'Not enough air!', '#ffb0a0', 22); sfx.ding(); }
}
