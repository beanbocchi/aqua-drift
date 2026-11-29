// Falling capsules and the power-ups (and troll power-downs) they grant.
import { POWER, PADDLE_Y, VH, MAX_FISH, AIR_DROP } from './config.js';
import { addAir, addScore } from './scoring.js';
import { pingBoss } from './boss.js';
import { G, primary, breed, shared, inSlots, slotOf, liveSlots } from './state.js';
import { revive, stranded } from './game.js';
import { V } from './view.js';
import { offY } from './level.js';
import { newFish } from './fish.js';
import { destroyObs } from './scoring.js';
import { burst, addText, nudgeScreen } from './effects.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { say } from './narrator.js';
import { toast } from './toast.js';
import { openMp3 } from './web2.js';

export function spawnExtraFish(n) {
  const src = primary();
  if (!src || !src.launched) return;
  const base = Math.atan2(src.vy, src.vx);
  for (let i = 0; i < n && G.fishes.length < MAX_FISH; i++) {
    const f = newFish();
    f.launched = true;
    f.x = src.x; f.y = src.y; f.speed = src.speed;
    const a = base + (i % 2 ? -0.6 : 0.6) * (1 + (i >> 1) * 0.5);
    f.vx = Math.cos(a) * f.speed; f.vy = Math.sin(a) * f.speed;
    G.fishes.push(f);
  }
}

export function aeroShake() {
  const x0 = G.camX - 40, x1 = G.camX + V.VW + 40;
  for (const o of G.level.obs) {
    if (o.dead || o.kid === 'uac' || (o.type !== 'brick' && o.type !== 'popup')) continue;
    if (o.x + o.w < x0 || o.x > x1) continue;
    destroyObs(o, o.y + offY(o), 'shake');
  }
  G.shake = 22;
  nudgeScreen();
}

/** Where the Buddy Bubble is right now, circling the lead fish. */
export function buddyPos() {
  const f = primary();
  if (!f || !f.launched || G.fx.buddy <= 0) return null;
  const a = G.wt * 4.2, r = f.r + 40;
  return { x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r * 0.8 };
}

function updateBuddy() {
  const b = buddyPos();
  if (!b) return;
  for (const o of G.level.obs) {
    if (o.dead || o.kid === 'uac' || (o.type !== 'brick' && o.type !== 'popup')) continue;
    const oy = o.y + offY(o);
    const nx = Math.max(o.x, Math.min(b.x, o.x + o.w)), ny = Math.max(oy, Math.min(b.y, oy + o.h));
    if ((nx - b.x) ** 2 + (ny - b.y) ** 2 < 18 * 18 && !walled(b)) destroyObs(o, oy, 'shake');
  }
}

/** True when a pillar stands between the lead fish and its buddy. */
function walled(b) {
  const f = primary();
  for (const o of G.level.obs) {
    if (o.dead || o.type !== 'pillar') continue;
    const oy = o.y + offY(o);
    for (let i = 1; i < 6; i++) {
      const x = f.x + (b.x - f.x) * i / 6, y = f.y + (b.y - f.y) * i / 6;
      if (x > o.x && x < o.x + o.w && y > oy && y < oy + o.h) return true;
    }
  }
  return false;
}

export function applyPower(kind, x, y) {
  if (kind === 'p2p') { openMp3(x, y); return; }
  const P = POWER[kind];
  if (P.troll && breed().wise) { addText(x, y - 30, 'Nice try', '#ffffff', 24); burst(x, y, 12, ['#ffffff', P.color], 'spark'); sfx.ding(); return; }
  addText(x, y - 30, P.msg, P.troll ? '#ffd2d2' : '#ffffff', 24);
  burst(x, y, 20, [P.color, '#ffffff'], 'spark');
  if (P.troll) sfx.scam(); else sfx.power();
  switch (kind) {
    case 'multi': spawnExtraFish(2); say('multi', { cooldown: 40000 }); break;
    case 'shake': aeroShake(); break;
    case 'buddy':
      G.fx.buddy = P.dur;
      sfx.signin();
      toast('Buddy Bubble', 'has just signed in and wants to help.', 'msn', 4);
      break;
    case 'wide': G.fx.wide = P.dur; G.fx.tiny = 0; unlock('ram'); break;
    case 'tiny':
      G.fx.tiny = P.dur; G.fx.wide = 0;
      unlock('scam'); say('scam', { cooldown: 30000 });
      toast('You have won!!!', 'Your FREE mp3 player is being shipped… to someone else.', 'bad');
      break;
    case 'toolbar':
      G.fx.toolbar = P.dur;
      say('toolbar', { cooldown: 30000 });
      toast('Fish Toolbar 6.0 installed', 'Thank you for choosing Fish Toolbar! It uninstalls itself in 12 s.', 'bad');
      break;
    case 'overclock':
      G.fx.overclock = P.dur;
      toast('CPU Meter', 'Overclocked to 4.0 GHz. Points ×2, but the screen scrolls faster.', 'info', 4, '🔥');
      say('overclock', { cooldown: 30000 });
      break;
    case 'flip':
      G.fx.flip = P.dur;
      toast('Windows Flip 3D', 'Your fish is now in three dimensions. Mostly.', 'bad');
      break;
    default: G.fx[kind] = P.dur;
  }
}

/** Whether this thumb or one of these fish catches capsule c. */
function catches(c, P, fishes) {
  const px = G.camX + P.x;
  if (c.y + c.r >= PADDLE_Y && c.y - c.r < PADDLE_Y + 20 && c.dx > px - c.r && c.dx < px + P.w + c.r) return true;
  if (!c.air) for (const f of fishes) if (Math.hypot(f.x - c.dx, f.y - c.y) < f.r + c.r) return true;
  return false;
}

/** Who catches capsule c: a slot (null outside shared co-op), or undefined for nobody. Every live thumb can catch; the first in slot order wins. */
function catcher(c) {
  if (!shared()) return catches(c, G.paddle, G.fishes) ? null : undefined;
  return liveSlots().find((s) => { const v = slotOf(s); return catches(c, v.paddle, v.fishes); });
}

/** `swim`: the players still swimming this tick; each has their own Buddy Bubble while it lasts. */
export function updateCapsules(dt, swim = [null]) {
  inSlots(swim, updateBuddy);
  const L = G.level;
  for (const c of L.capsules) {
    c.y += (c.air ? AIR_DROP.fall : 125) * dt;
    c.x += G.scrollV * dt;
    c.dx = c.x + Math.sin(G.t * 3 + c.ph) * 6;
    const by = catcher(c);
    if (by === undefined) { if (c.y > VH + 40 || c.x < G.camX - 400) c.dead = true; continue; }
    inSlots([by], () => take(c));
  }
  L.capsules = L.capsules.filter((c) => !c.dead);
}

function take(c) {
  c.dead = true;
  if (c.air) {
    const gasp = G.air < 0.08;
    addAir(AIR_DROP.value * breed().air * (c.gold ? 1.5 : 1), c.dx, PADDLE_Y - c.r);
    if (c.gold) addText(c.dx, PADDLE_Y - 40, `Golden bubble! +${addScore(150)}`, '#ffd76a', 26);
    else addText(c.dx, PADDLE_Y - 40, gasp ? 'Last breath!' : '+Air', gasp ? '#fff2a0' : '#bff4ff', gasp ? 28 : 24);
    burst(c.dx, PADDLE_Y, 16, ['#ffffff', '#bff4ff', '#5fd8ff'], 'bubble');
    sfx.pearl();
    G.paddle.glow = 1;
    pingBoss(c.dx);
  } else if (c.restore) {
    const down = shared() ? stranded()[0] : null;
    if (down) revive(down);
    addText(c.dx, PADDLE_Y - 50, 'Restore point caught!', '#d9ffb0', 26);
    burst(c.dx, PADDLE_Y, 20, ['#ffffff', '#d9ffb0', '#5fe39a'], 'spark');
    sfx.solved();
  } else applyPower(c.kind, c.dx, c.y);
}
