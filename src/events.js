// Random troll events (nudges, jumpers, a frozen scrollbar, floods) and the toilet warp.
import { VH, FLOOD_H, ZONES, NUDGERS } from './config.js';
import { G, sr, srand, sweighted, allFish, eachSlot } from './state.js';
import { V } from './view.js';
import { extendLevel, offY, zoneAt } from './level.js';
import { addScore, destroyObs, spikes } from './scoring.js';
import { burst, addText, nudgeScreen } from './effects.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { say } from './narrator.js';
import { toast } from './toast.js';
import { adwareBurst } from './web2.js';
import { bossStop } from './boss.js';
import { rand, pick, pickWeighted, clamp, TAU } from './util.js';

export const WINUPD = 5;
export const RAIN = 11;
const inHouse = () => zoneAt(G.camX + V.VW / 2).key === 'house';

// ---------- Scheduler ----------
export function updateEvents(dt) {
  if (G.basic > 0 && (G.basic -= dt) <= 0) { toast('Aero is back', 'The color scheme has been restored to Aqua Aero.', 'balloon', 4, '✨'); if (!G.replay) unlock('basic'); }
  if (G.cleanup) sweepCleanup(dt);
  if (G.winupd > 0) G.winupd = Math.max(0, G.winupd - dt);
  if (G.rain > 0 && (G.rain -= dt) <= 0) { G.rain = 0; if (!G.replay) unlock('rain'); }
  const f = lead();
  if (!f || G.flush) return;
  G.eventT -= dt;
  if (G.eventT > 0) return;
  G.eventT = (srand(13, 24) - Math.min(7, G.runDistance / 2500)) * (G.mod.events || 1);
  const metres = G.runDistance / 10;
  const house = inHouse();
  const pool = [['jumper', house ? 6 : 4], ['nudge', 3]];
  if (metres > 120 && !G.nr.phase) pool.push(['notresp', 2]);
  if (metres > 60 && G.flood.t <= 0) pool.push(['flood', house ? 6 : 2]);
  if (metres > 200) pool.push(['adware', 1.5]);
  if (metres > 80) pool.push(['shower', 2]);
  if (metres > 150 && G.basic <= 0) pool.push(['basic', 1.2]);
  if (metres > 250 && !G.cleanup) pool.push(['cleanup', 1]);
  if (metres > 300 && G.winupd <= 0) pool.push(['winupd', 1]);
  if (metres > 100 && G.rain <= 0) pool.push(['rain', 1.3]);
  if (!triggerEvent(sweighted(pool))) G.eventT = 1.5;
}

/** Returns false when the moment is wrong and the scheduler should retry soon. */
export function runLater() {
  if (!G.later.length) return;
  const due = G.later.filter((l) => l.at <= G.wt);
  if (!due.length) return;
  G.later = G.later.filter((l) => l.at > G.wt);
  for (const l of due) if (l.k === 'jumper' && G.level) spawnJumper(l.a);
}

/** The first swimming fish: the scheduler waits for one, and some events check where it is. */
const lead = () => allFish().find((f) => f.launched);

export function triggerEvent(kind) {
  const f = lead();
  switch (kind) {
    case 'nudge': nudge(); return true;
    case 'adware': adwareBurst(); return true;
    case 'jumper': {
      const fishy = inHouse();
      const n = fishy ? 3 : 1 + (sr() < 0.35 ? 1 : 0);
      for (let i = 0; i < n; i++) G.later.push({ at: G.wt + i * 0.38, k: 'jumper', a: fishy ? 'fish' : 'dolphin' });
      say(fishy ? 'jumper' : 'dolphin', { cooldown: 25000 });
      return true;
    }
    case 'notresp':
      if (!f || f.vy > 0 || f.y > VH * 0.6) return false;
      eachSlot(() => { G.nr = { phase: 'warn', t: 0.9 }; }, true);
      return true;
    case 'flood':
      G.flood.t = 11;
      sfx.flood();
      toast('Flood warning', 'The wonderful water is covering the ground.', 'info');
      say('flood', { cooldown: 25000 });
      return true;
    case 'shower': return pearlShower();
    case 'basic':
      G.basic = 9;
      toast('The color scheme has been changed to Aqua Basic', 'A running fish is not compatible with certain visual elements of Aero.', 'balloon', 7, 'ℹ️');
      sfx.ding();
      say('basic', { cooldown: 30000 });
      return true;
    case 'winupd':
      G.winupd = WINUPD;
      sfx.ding();
      say('winupd', { cooldown: 30000 });
      return true;
    case 'rain':
      G.rain = RAIN;
      toast('Spring shower', 'Fresh rain on the glass. Your bubble air lasts twice as long.', 'balloon', 4, '🌦️');
      sfx.gust();
      say('rain', { cooldown: 30000 });
      return true;
    case 'cleanup':
      G.cleanup = { p: 0, n: 0 };
      toast('Disk Cleanup', 'Deleting Temporary Internet Files on Local Disk (C:)…', 'balloon', 3, '🧹');
      sfx.gust();
      say('cleanup', { cooldown: 30000 });
      return true;
  }
  return false;
}

// ---------- Disk Cleanup: a sweep across the screen deletes bricks and pop-ups ----------
function sweepCleanup(dt) {
  const c = G.cleanup, x0 = G.camX - 40;
  c.p = Math.min(1, c.p + dt / 1.6);
  const x = x0 + c.p * (V.VW + 80);
  for (const o of G.level.obs) {
    if (o.dead || (o.type !== 'brick' && o.type !== 'popup') || o.x + o.w < x0 || o.x + o.w / 2 > x) continue;
    destroyObs(o, o.y + offY(o), 'shake');
    c.n++;
  }
  if (c.p < 1) return;
  G.cleanup = null;
  if (c.n >= 5 && !G.replay) unlock('cleanup');
  addText(V.VW / 2, 200, c.n ? `Disk Cleanup freed ${c.n * 12} MB` : 'Your disk is already clean', '#d9ffb0', 30, true);
}

// ---------- Pearl shower: a free arc of pearls ahead, the nice kind of surprise ----------
function pearlShower() {
  const L = G.level;
  const x0 = G.camX + V.VW * 0.6, span = V.VW * 0.55, mid = srand(220, 360), amp = srand(70, 130), ph = srand(0, TAU);
  let n = 0;
  for (let i = 0; i < 9; i++) {
    const x = x0 + (i / 8) * span, y = mid + Math.sin(ph + i * 0.7) * amp;
    if (L.obs.some((o) => !o.dead && x > o.x - 20 && x < o.x + o.w + 20 && y > o.y + offY(o) - 20 && y < o.y + offY(o) + o.h + 20)) continue;
    L.pearls.push({ x, y, mov: null, taken: false, ph: i * 0.9, r: 13 });
    n++;
  }
  if (n < 4) return false;
  addText(V.VW / 2, 200, 'Pearl shower!', '#fff6b0', 34, true);
  sfx.zone();
  say('shower', { cooldown: 30000 });
  return true;
}

// ---------- Nudge ----------
function nudge() {
  const who = pick(NUDGERS);
  toast(who, 'just sent you a nudge!', 'nudge');
  sfx.nudge();
  nudgeScreen();
  G.shake = Math.max(G.shake, 10);
  for (const f of allFish()) {
    const a = Math.atan2(f.vy, f.vx) + srand(-0.5, 0.5);
    f.vx = Math.cos(a) * f.speed; f.vy = Math.sin(a) * f.speed;
  }
  say('nudge', { cooldown: 40000 });
}

// ---------- Dolphins and jumping fish ----------
export function spawnJumper(kind) {
  const dir = sr() < 0.5 ? -1 : 1;
  const x = G.camX + V.VW * (dir > 0 ? srand(0.12, 0.45) : srand(0.55, 0.88));
  const fishy = kind === 'fish';
  G.level.jumpers.push({
    kind, x, y: VH + 50, vx: dir * srand(140, 230), vy: -srand(820, 960),
    r: fishy ? 26 : 34, cd: 0, splashed: false, flap: sr() * TAU,
  });
  burst(x, VH - 30, 14, ['#ffffff', '#cdefff'], 'bubble');
  sfx.splash();
}

export function updateJumpers(dt) {
  const L = G.level;
  for (const j of L.jumpers) {
    j.vy += 950 * dt;
    j.x += j.vx * dt; j.y += j.vy * dt;
    j.cd -= dt;
    if (!j.splashed && j.vy > 0 && j.y > VH - 40) {
      j.splashed = true;
      burst(j.x, VH - 40, 16, ['#ffffff', '#cdefff'], 'bubble');
      sfx.splash();
    }
  }
  L.jumpers = L.jumpers.filter((j) => !(j.vy > 0 && j.y > VH + 90));
}

// ---------- "Not Responding" scrollbar ----------
export function updateNotResponding(dt) {
  const nr = G.nr;
  if (!nr.phase) return;
  nr.t -= dt;
  if (nr.t > 0) return;
  if (nr.phase === 'warn') {
    if (spikes(G.camX + G.paddle.x + G.paddle.w / 2)) { nr.phase = ''; return; }
    nr.phase = 'frozen'; nr.t = 1.5;
    sfx.error();
    say('notresp', { cooldown: 40000 });
  } else {
    nr.phase = '';
    addText(V.VW / 2, 260, 'jk it\'s fine', '#ffffff', 30, true);
    if (allFish().length) unlock('notresp');
  }
}

// ---------- Flood ----------
export function updateFlood(dt) {
  const fl = G.flood;
  const was = fl.t > 0;
  fl.t = Math.max(0, fl.t - dt);
  const target = fl.t > 0 ? FLOOD_H : 0;
  fl.h += (target - fl.h) * (1 - Math.exp(-dt * 1.4));
  if (was && fl.t <= 0 && allFish().length) unlock('flood');
  if (fl.h > 20 && Math.random() < dt * 8) {
    burst(G.camX + rand(0, V.VW), VH - fl.h * Math.random(), 1, ['#ffffff'], 'bubble');
  }
}
/** World y of the flood surface (VH when dry). */
export const floodSurface = () => VH - G.flood.h;

// ---------- Sponsored toilet warp ----------
export function checkToilets() {
  if (G.flush) return;
  for (const toi of G.level.toilets) {
    if (toi.taken) continue;
    const ty = toi.y + Math.sin(G.t * 2 + toi.ph) * 5;
    for (const f of allFish()) {
      if (Math.hypot(f.x - toi.x, f.y - ty) < f.r + 34) { startFlush(toi, ty); return; }
    }
  }
}

function startFlush(toi, ty) {
  toi.taken = true;
  G.flush = { t: 0, x: toi.x, y: ty };
  for (const f of allFish()) swirl(f);
  sfx.flush();
  addText(toi.x, ty - 70, 'FLUSH!', '#ffffff', 36);
  unlock('flush');
  say('flush', { cooldown: 20000 });
}

function swirl(f) {
  const fl = G.flush;
  f.ph0 = Math.atan2(f.y - fl.y, f.x - fl.x);
  f.flushR = Math.max(30, Math.hypot(f.x - fl.x, f.y - fl.y));
}

export function updateFlush(dt) {
  const fl = G.flush;
  fl.t += dt;
  const k = clamp(fl.t / 1.0, 0, 1);
  for (const f of allFish()) {
    if (f.flushR == null) swirl(f);
    const ang = f.ph0 + k * TAU * 2.5;
    const rad = (1 - k) * f.flushR;
    f.x = fl.x + Math.cos(ang) * rad;
    f.y = fl.y - 6 + Math.sin(ang) * rad * 0.4;
    f.scale = Math.max(0.05, 1 - k * 0.95);
    f.tilt = ang;
  }
  if (Math.random() < dt * 30) burst(fl.x, fl.y, 1, ['#ffffff', '#bdeaff'], 'bubble');
  if (fl.t >= 1.15) finishFlush();
}

function finishFlush() {
  const fl = G.flush;
  const L = G.level;
  extendLevel(L, fl.x + 7000);
  // Never past an unbeaten boss: the camera would snap back to it.
  const reach = L.gates.filter((gg) => gg.x + 75 - V.VW * 0.4 >= G.camX && gg.x + 75 - V.VW * 0.4 <= bossStop());
  const g = reach.find((gg) => gg.x > fl.x + 2200) || reach[reach.length - 1];
  const nx = g ? g.x + 75 : fl.x;
  const ny = g ? g.gapY + g.gapH / 2 + offY(g) : fl.y;
  let skipped = 0;
  for (const gg of L.gates) if (!gg.passed && gg.x < nx) { gg.passed = true; skipped++; }
  for (const o of L.obs) {
    if (o.dead || o.type === 'pillar') continue;
    if (Math.hypot(o.x + o.w / 2 - nx, o.y + o.h / 2 - ny) < 140) o.dead = true;
  }
  allFish().forEach((f, i) => {
    f.x = nx + i * 6; f.y = ny - i * 10;
    f.scale = 1;
    f.flushR = f.ph0 = undefined;
    const a = -0.5 - i * 0.25;
    f.vx = Math.cos(a) * f.speed; f.vy = Math.sin(a) * f.speed;
  });
  const maxCam = Math.max(0, L.len - V.VW);
  G.camX = clamp(nx - V.VW * 0.4, 0, maxCam);
  const pts = addScore(50 * skipped);
  addText(V.VW / 2, 230, 'Warped ' + Math.round((nx - fl.x) / 10) + ' m · +' + pts, '#fff6b0', 32, true);
  burst(nx, ny, 30, ['#ffffff', '#fff3a8', '#bdeaff'], 'spark');
  sfx.warp();
  G.flush = null;
}
