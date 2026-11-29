// Fish class abilities (Space). Part of the shared simulation, so it runs on the server too.
import { G, primary, breed, sweighted, shared, eachSlot } from './state.js';
import { CAPSULE_POOL, GOOD_CAPSULES, PADDLE_Y, AB_FLOOR, FISH, VH } from './config.js';
import { offY } from './level.js';
import { destroyObs, crackPillar } from './scoring.js';
import { blast } from './boss.js';
import { burst, addText, puffWave, bolt } from './effects.js';
import { sfx } from './audio.js';

const GOOD = CAPSULE_POOL.filter(([k]) => GOOD_CAPSULES.includes(k));
const PUFF_R = 190, STRIKE_R = 700, STRIKE_CONE = 0.96, KEEN_R = 240, KEEN_CONE = 1.2;
export const CHAIN_CONE = 1.31, CHAIN_WIN = 0.9;
const CHAIN_R = 560, LOW_Y = VH * 0.6;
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

export const striking = () => G.abOn > 0 && breed().ab === 'strike';
export function endDash() { if (dashK() > 0) { G.abOn = 0; G.dashF = 0; } if (striking()) G.abOn = 0; }

export function abilitySpeed() {
  if (G.abOn <= 0) return 1;
  const a = breed().ab;
  if (a === 'dash') { const k = dashK(); return k === 0 ? 0.12 : 1 + 0.6 * k; }
  return a === 'hover' ? 0.28 : a === 'strike' ? 1.35 : 1;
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

const ZAP_CONE = 0.26;
/** Where Zap would fire: straight ahead, or bent onto the nearest glass in a narrow cone ahead. [dx, dy, target or null]. */
export function zapAim(f = primary()) {
  const sp = Math.hypot(f.vx, f.vy) || 1, p = G.level && prey(f, breed().zapLen || 760, ZAP_CONE);
  if (!p) return [f.vx / sp, f.vy / sp, null];
  const d = Math.hypot(p[1] - f.x, p[2] - f.y) || 1;
  return [(p[1] - f.x) / d, (p[2] - f.y) / d, p[0]];
}

/** Wrasse's Zap: a straight bolt, aimed by zapAim. Glass on the way shatters and sparks on; a pillar or a boss stops it. */
function zap(f, len) {
  const [dx, dy] = zapAim(f), W = 26;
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
      if (o.type === 'brick' || o.type === 'popup') { destroyObs(o, oy, 'zap'); continue; }
      if (o.type === 'boss') blast(o, cx, cy, 'Zap!');
      else if (o.type === 'pillar' && !o.fixed) crackPillar(o, cx, cy, oy, 2);
      end = t;
    }
  }
  bolt(f.x + dx * f.r, f.y + dy * f.r, f.x + dx * end, f.y + dy * end);
  G.shake = Math.max(G.shake, 7);
}

const BLESS = 0.15;

/** A support fish's ability landing on the current player: from themselves, or from teammate `by`. */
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

/** A support ability: Bless lifts every other teammate's air; the rest are team-wide power-ups, applied once. */
function teamAid(k) {
  if (k !== 'bless' || !shared()) { applyAid(k, ''); return; }
  const me = G.slot, by = me.name;
  eachSlot((s) => { if (s !== me) applyAid(k, by); }, true);
}

/** The nearest glass, pop-up or boss within `range` of fish `f` and within `cone` radians of where it is heading.
 * A rising fish never picks anything below it; `rise` false: nothing above it either way. */
function prey(f, range, cone, rise = true) {
  const head = Math.atan2(f.vy, f.vx);
  let best = null, bd = range;
  for (const o of G.level.obs) {
    if (o.dead || (o.type !== 'brick' && o.type !== 'popup' && o.type !== 'boss') || o.kid === 'uac') continue;
    const oy = o.y + offY(o), tx = o.x + o.w / 2, ty = oy + o.h / 2;
    if ((!rise && ty < f.y) || (f.vy < 0 && oy > f.y)) continue;
    const cx = Math.max(o.x, Math.min(f.x, o.x + o.w)), cy = Math.max(oy, Math.min(f.y, oy + o.h));
    const d = Math.hypot(cx - f.x, cy - f.y);
    if (d >= bd) continue;
    let da = Math.atan2(ty - f.y, tx - f.x) - head;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > cone) continue;
    bd = d; best = [o, tx, ty, da];
  }
  return best;
}

let chain = 0;
/** A Strike that lands on glass or a boss is ready again at once, and for a moment the next one can turn much wider. */
export function chainStrike(f) {
  G.abT = 0;
  G.strikeW = CHAIN_WIN;
  if (++chain > 1) addText(f.x, f.y - f.r - 30, `Chain ×${chain}`, '#e8f4ff', 22);
}

/** Seconds left in the chain window (0 outside it). */
export const chainWindow = () => (G.strikeW > 0 ? G.strikeW : 0);

/** What Strike would snap at right now, or null. Wider during a chain window; never above a fish falling near the scrollbar. */
export function strikeTarget(f = primary()) {
  if (!f || !G.level) return null;
  const rise = !(f.vy > 0 && f.y > LOW_Y);
  return (chainWindow() > 0 && prey(f, CHAIN_R, CHAIN_CONE, rise)) || prey(f, STRIKE_R, STRIKE_CONE, rise);
}

/** Barracuda's Strike: snap at the prey strikeTarget picked. */
function strike(f, p) {
  G.strikeW = 0;
  const dx = p[1] - f.x, dy = f.vy < 0 ? Math.min(p[2] - f.y, -1) : p[2] - f.y, d = Math.hypot(dx, dy) || 1;
  f.vx = dx / d; f.vy = dy / d;
  const sp = Math.hypot(f.vx, f.vy) || 1;
  burst(f.x + f.vx / sp * f.r, f.y + f.vy / sp * f.r, 10, ['#ffffff', '#e8f4ff', '#9fb8d8'], 'spark');
  f.sq = 1;
}

/** Barracuda's Keen Eye: the bubble leans a little toward glass ahead. */
export function keenEye(f, dt) {
  if (!breed().keen || !f.launched) return;
  const p = prey(f, KEEN_R, KEEN_CONE);
  if (!p) return;
  const cur = Math.atan2(f.vy, f.vx), a = cur + Math.max(-1, Math.min(1, p[3])) * breed().keen * dt, sp = Math.hypot(f.vx, f.vy);
  f.vx = Math.cos(a) * sp; f.vy = Math.sin(a) * sp;
}

function activate(B, f, p) {
  G.abT = B.cd;
  G.air -= B.cost;
  G.abOn = B.dur;
  if (B.ab === 'puff') puff(f);
  else if (B.ab === 'dash') { G.dashF = B.force; f.sq = 1; }
  else if (B.ab === 'zap') zap(f, B.zapLen);
  else if (B.ab === 'strike') strike(f, p);
  if (B.team) {
    if (B.ab === 'bless') flap(f);
    teamAid(B.ab);
  }
  addText(f.x, f.y - f.r - 30, B.abName + '!', '#fff2a0', 26);
  sfx.power();
}

export function updateAbility(dt) {
  if (G.abT > 0) G.abT = Math.max(0, G.abT - dt);
  const wound = dashK() === 0;
  if (G.abOn > 0) G.abOn = Math.max(0, G.abOn - dt);
  if (G.abT > 0 && G.abOn <= 0) chain = 0;
  if (G.strikeW > 0) G.strikeW = Math.max(0, G.strikeW - dt);
  if (wound && dashK() > 0) { const f = primary(); if (f) { f.sq = 1; burst(f.x, f.y, 14, ['#ffffff', '#fff2a0', '#9fe6ff'], 'spark'); } sfx.launch(); }
  const f = primary();
  if (!G.in.ab || G.abT > 0 || !f || !f.launched || G.flush || G.spectate) return;
  const B = breed(), p = B.ab === 'strike' ? strikeTarget(f) : null;
  const why = !canAfford() ? 'Not enough air!' : B.ab === 'strike' && !p ? 'No target' : '';
  if (!why) { activate(B, f, p); return; }
  if (G.t - brokeAt > 1) { brokeAt = G.t; addText(f.x, f.y - f.r - 30, why, '#ffb0a0', 22); sfx.ding(); }
}
