import {
  VH, PADDLE_W, PADDLE_Y, ARROW_W, BASE_SPEED, MAX_SPEED_BONUS,
  SCROLL_START, SCROLL_MAX, ZONE_SCROLL, AIR_GAIN, STROKE_TURN, STROKE_CD, STROKE_BURST,
  AIM_LIMIT, PADDLE_KEY_SPEED, ZONE_LEN, ZONES,
} from './config.js';
import { G, primary, freshFx, hooks } from './state.js';
import { V } from './view.js';
import { buildLevel, extendLevel, offY } from './level.js';
import { newFish, stepFish, normalizeSpeed } from './fish.js';
import { updateCapsules } from './powers.js';
import {
  updateEvents, updateJumpers, updateNotResponding, updateFlood, floodSurface,
  checkToilets, updateFlush,
} from './events.js';
import { burst, addText, updateEffects } from './effects.js';
import { addAir } from './scoring.js';
import { freshZoneState, updateAir, updateWind, zoneForce, zoneKey } from './zones.js';
import { bossStop, updateBoss } from './boss.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { say } from './narrator.js';
import { clamp, lerp, rand, TAU } from './util.js';

export function resetRun() {
  G.level = buildLevel();
  G.camX = 0;
  G.scrollV = 0;
  G.fx = freshFx();
  G.paddle.w = PADDLE_W;
  G.paddle.x = V.VW / 2 - PADDLE_W / 2;
  G.platformLocked = true;
  G.pointer.seen = false;
  G.runDistance = 0; G.runStartX = 0;
  G.score = 0; G.combo = 0; G.comboT = 0; G.airHits = 0; G.runBest0 = G.best;
  G.aim = -1.25;
  G.strokeCd = 0;
  G.fishes = [newFish()];
  G.particles = []; G.texts = [];
  G.nr = { phase: '', t: 0 };
  G.flush = null;
  G.flood = { t: 0, h: 0 };
  G.eventT = rand(12, 18);
  G.zoneIdx = 0; G.runButterflies = 0; G.wt = 0;
  Object.assign(G, freshZoneState());
  G.boss = null; G.bossOrbs = []; G.bossCleared = -1;
  G.paddle.v = 0;
}

/** Keep the launch aim pointing upward, at least AIM_LIMIT above horizontal. */
function clampAim(a) {
  if (a > 0) a = a > Math.PI / 2 ? -Math.PI + AIM_LIMIT : -AIM_LIMIT;
  return clamp(a, -Math.PI + AIM_LIMIT, -AIM_LIMIT);
}

function launch(f) {
  f.launched = true;
  f.vx = Math.cos(G.aim) * f.speed;
  f.vy = Math.sin(G.aim) * f.speed;
  f.sq = 1;
  G.runStartX = f.x;
  G.platformLocked = true;
  sfx.launch();
  addText(V.VW / 2, 300, ZONES[0].hint, '#e6fbff', 22, true);
  unlock('first');
  say('intro', { cooldown: 1e12 });
}

/**
 * The action button (click / Space / Swim button). Before launch it throws
 * along the aim line; afterwards every fish swims toward the cursor.
 */
export function stroke() {
  const f0 = primary();
  if (!f0 || G.state !== 'play' || G.flush) return;
  if (!f0.launched) { launch(f0); return; }
  if (G.strokeCd > 0) return;
  G.strokeCd = STROKE_CD;
  const keyboardOnly = !G.pointer.seen;
  for (const f of G.fishes) {
    const cur = Math.atan2(f.vy, f.vx);
    // With no mouse, a stroke swims up and forward.
    const want = keyboardOnly ? -0.75 : Math.atan2(G.pointer.y - f.y, G.pointer.x - (f.x - G.camX));
    let d = want - cur;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    const a = cur + clamp(d, -STROKE_TURN, STROKE_TURN);
    f.vx = Math.cos(a) * f.speed;
    f.vy = Math.sin(a) * f.speed;
    f.burst = STROKE_BURST;
    f.sq = 0.6;
    burst(f.x - Math.cos(a) * f.r, f.y - Math.sin(a) * f.r, 6, ['#ffffff', '#bdeaff'], 'bubble');
  }
  sfx.swim(f0.vx < 0 ? -1 : 1);
}

// ---------- Ambient (runs in every state) ----------
let decorT = 2;
function updateAmbient(dt) {
  if (G.ambientBubbles.length < 26 && Math.random() < dt * 6) {
    G.ambientBubbles.push({ x: rand(0, V.VW), y: VH + 20, r: rand(2, 9), vy: rand(-30, -80), ph: rand(0, TAU), depth: rand(0.3, 1) });
  }
  const drift = G.state === 'play' ? G.scrollV * 0.5 - G.wind * 260 : 0;
  for (const b of G.ambientBubbles) {
    b.y += b.vy * dt;
    b.x += (Math.sin(G.t * 1.5 + b.ph) * 12 - drift * b.depth) * dt;
  }
  G.ambientBubbles = G.ambientBubbles.filter((b) => b.y > -20 && b.x > -20);

  if (G.state === 'menu' || G.state === 'boot') {
    decorT -= dt;
    if (decorT <= 0) {
      decorT = rand(3, 6);
      const dir = Math.random() < 0.5 ? -1 : 1;
      G.decor.push({ kind: 'dolphin', x: V.VW * rand(0.15, 0.85), y: VH + 40, vx: dir * rand(90, 170), vy: -rand(780, 940) });
    }
  }
  for (const d of G.decor) { d.vy += 950 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
  G.decor = G.decor.filter((d) => !(d.vy > 0 && d.y > VH + 90));
}

function enterZone(z) {
  const zone = ZONES[z];
  sfx.zone();
  addText(V.VW / 2, 150, 'Now entering', '#e6fbff', 22, true);
  addText(V.VW / 2, 190, zone.name, '#ffffff', 44, true);
  addText(V.VW / 2, 236, zone.hint, '#e6fbff', 22, true);
  say(zone.key, { force: true, all: zone.key === 'house' });
  if (zone.key === 'house') unlock('house');
  if (zone.key === 'orbit') unlock('orbit');
}

function updatePaddle(dt) {
  const P = G.paddle;
  const targetW = PADDLE_W * (G.fx.wide > 0 ? 1.55 : 1) * (G.fx.tiny > 0 ? 0.6 : 1);
  const oldW = P.w;
  P.w += (targetW - P.w) * (1 - Math.exp(-dt * 10));
  P.x -= (P.w - oldW) / 2;                               // resize around the centre
  const frozen = G.nr.phase === 'frozen';
  let want = 0;
  if (G.state === 'play' && !G.platformLocked && !frozen) {
    const dir = (G.keys.has('arrowright') || G.keys.has('d') ? 1 : 0) - (G.keys.has('arrowleft') || G.keys.has('a') ? 1 : 0);
    if (dir) want = dir * PADDLE_KEY_SPEED;
    else if (G.pointer.drag) want = clamp((G.pointer.x - P.w / 2 - P.x) * 25, -PADDLE_KEY_SPEED * 1.5, PADDLE_KEY_SPEED * 1.5);
    want += G.wind * 150;
  }
  const ice = G.state === 'play' && G.level && zoneKey() === 'orbit';
  P.v = lerp(P.v || 0, want, 1 - Math.exp(-dt * (ice ? 2.5 : 40)));
  P.x += P.v * dt;
  const x = clamp(P.x, ARROW_W, V.VW - ARROW_W - P.w);
  if (x !== P.x) { P.x = x; P.v = 0; }
  P.glow = Math.max(0, P.glow - dt * 3);
}

export function update(dt) {
  G.t += dt;
  updateAmbient(dt);
  updatePaddle(dt);
  if (G.state === 'play' && G.level) updatePlay(dt);
  for (const f of G.fishes) f.sq = Math.max(0, f.sq - dt * 5);
  if (G.level) for (const o of G.level.obs) if (o.flash) o.flash = Math.max(0, o.flash - dt * 5);
  updateEffects(dt);
}

function updatePlay(dt) {
  const L = G.level;
  let f0 = primary();
  const wdt = dt * (G.fx.slow > 0 ? 0.6 : 1);
  G.wt += wdt;
  for (const k in G.fx) G.fx[k] = Math.max(0, G.fx[k] - dt);
  G.strokeCd = Math.max(0, G.strokeCd - dt);
  if (G.combo && (G.comboT -= dt) <= 0) G.combo = 0;
  updateNotResponding(dt);
  updateFlood(dt);
  updateEvents(dt);
  extendLevel(L, G.camX + V.VW * 4);

  if (G.flush) { updateFlush(dt); return; }

  if (!f0.launched) {
    // Sit on the thumb and aim the launch at the pointer.
    f0.x = G.camX + G.paddle.x + G.paddle.w / 2;
    f0.y = PADDLE_Y - f0.r - 2 + Math.sin(G.t * 3) * 3;
    f0.face = Math.cos(G.aim) >= 0 ? 1 : -1; f0.tilt = 0;
    if (G.pointer.moved) G.aim = clampAim(Math.atan2(G.pointer.y - f0.y, G.pointer.x - (f0.x - G.camX)));
    const turn = (G.keys.has('arrowright') || G.keys.has('d') ? 1 : 0) - (G.keys.has('arrowleft') || G.keys.has('a') ? 1 : 0);
    if (turn) G.aim = clampAim(G.aim + turn * 1.8 * dt);
    G.pointer.moved = false;
    return;
  }
  G.pointer.moved = false;
  // Keep the platform fixed until the fish has visibly left it.
  if (G.platformLocked && f0.y < PADDLE_Y - f0.r - 70) {
    G.platformLocked = false;
  }

  if (!updateAir(wdt)) return;
  updateWind(dt);

  // Faster every zone; it halts at the zone's end until the boss is beaten.
  const stop = bossStop();
  G.scrollV = G.camX >= stop - 1 ? 0
    : Math.min(SCROLL_MAX, SCROLL_START + G.zoneIdx * ZONE_SCROLL + ((G.camX % ZONE_LEN) / ZONE_LEN) * 20);
  G.camX = Math.min(G.camX + G.scrollV * wdt, stop, Math.max(0, L.len - V.VW));
  G.runDistance = G.camX;
  updateBoss(wdt);

  // Bubble speed ramps with distance; flood water slows it; strokes burst it.
  const base = BASE_SPEED + Math.min(MAX_SPEED_BONUS, G.camX / 60);
  const water = floodSurface();
  for (const f of G.fishes) {
    f.burst = Math.max(0, (f.burst || 0) - dt);
    f.speed = base * (f.y > water ? 0.82 : 1) * (1 + f.burst * 1.5);
    zoneForce(f, wdt);
    normalizeSpeed(f);
    const steps = Math.ceil((f.speed * wdt) / 7);
    for (let i = 0; i < steps; i++) stepFish(f, wdt / steps);
    if (Math.abs(f.vx) > 20) f.face = f.vx > 0 ? 1 : -1;
    const target = clamp(Math.atan2(f.vy, Math.abs(f.vx)) * 0.55, -0.7, 0.7);
    f.tilt = lerp(f.tilt, target, 1 - Math.exp(-dt * 8));
  }

  // Lost fish: fell past the scrollbar.
  for (let i = G.fishes.length - 1; i >= 0; i--) {
    const f = G.fishes[i];
    if (f.y - f.r > VH + 10) {
      G.fishes.splice(i, 1);
      if (G.fishes.length) { sfx.fall(); addText(clamp(f.x, G.camX + 60, G.camX + V.VW - 60), VH - 120, '-1 fish', '#ffd2d2', 22); }
    }
  }
  if (!G.fishes.length) { hooks.crash(); return; }
  f0 = primary();
  if (G.runDistance >= 10000) unlock('m1000');

  collectPickups(dt, f0);
  checkToilets();
  for (const g of L.gates) {
    if (g.passed) continue;
    if (G.fishes.some((f) => f.x - f.r > g.x)) {
      g.passed = true; G.score += 100; sfx.gate(); addAir(AIR_GAIN.gate);
      addText(f0.x, f0.y - 40, 'Nice! +100', '#d9ffb0', 22);
    } else if (g.x < G.camX) {
      g.passed = true;                     // scrolled off behind you
    }
  }
  updateCapsules(wdt);
  updateJumpers(wdt);

  const zi = Math.floor(G.camX / ZONE_LEN);
  if (zi > G.zoneIdx) { G.zoneIdx = zi; enterZone(zi % ZONES.length); }
}

function collectPickups(dt, f0) {
  const L = G.level;
  const magnet = G.fx.magnet > 0;
  for (const p of L.pearls) {
    if (p.taken) continue;
    if (magnet && Math.hypot(p.x - f0.x, p.y + offY(p) - f0.y) < 320) {
      p.y += offY(p); p.mov = null;
      const a = Math.atan2(f0.y - p.y, f0.x - p.x);
      p.x += Math.cos(a) * 560 * dt; p.y += Math.sin(a) * 560 * dt;
    }
    const py = p.y + offY(p);
    if (G.fishes.some((f) => Math.hypot(p.x - f.x, py - f.y) < p.r + f.r)) {
      p.taken = true; G.score += 25; sfx.pearl(); addAir(AIR_GAIN.pearl);
      addText(p.x, py - 10, '+25', '#fff6b0', 20);
      burst(p.x, py, 14, ['#ffffff', '#fff3a8', '#c9f3ff'], 'spark');
    }
  }
  for (const bf of L.butterflies) {
    if (bf.taken) continue;
    const by = bf.y + offY(bf) + Math.sin(G.t * 2.4 + bf.ph) * 8;
    if (G.fishes.some((f) => Math.hypot(bf.x - f.x, by - f.y) < bf.r + f.r)) {
      bf.taken = true; G.score += 250; sfx.butterfly(); addAir(AIR_GAIN.butterfly);
      addText(bf.x, by - 22, 'Butterfly +250', '#fff2a0', 23);
      burst(bf.x, by, 28, ['#ffffff', '#ffcf56', '#ff8b45', '#8ff4ff'], 'spark');
      if (++G.runButterflies >= 5) unlock('butterfly');
    }
  }
}
