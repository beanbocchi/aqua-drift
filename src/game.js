import {
  VH, PADDLE_W, PADDLE_Y, ARROW_W, BASE_SPEED, MAX_SPEED_BONUS,
  AIR_GAIN, RAINBOW,
  AIM_LIMIT, PADDLE_KEY_SPEED, ZONE_LEN, OPEN_S, FLOOD_LIFT,
} from './config.js';
import {
  G, primary, freshFx, freshInput, hooks, srand, breed, shared, enterSlot, leaveSlot, eachSlot, inSlots, slotOf, liveSlots, allPaddles, allFish, lose,
} from './state.js';
import { updateAbility, abilitySpeed, keenEye } from './ability.js';
import { updateWeb2 } from './web2.js';
import { V } from './view.js';
import { buildLevel, extendLevel, offY, zoneByIdx, shuffleZones } from './level.js';
import { newFish, stepFish, normalizeSpeed, updatePush } from './fish.js';
import { updateCapsules } from './powers.js';
import {
  updateEvents, updateJumpers, updateNotResponding, updateFlood, floodSurface,
  checkToilets, updateFlush, runLater,
} from './events.js';
import { burst, addText, updateEffects, splash } from './effects.js';
import { addAir } from './scoring.js';
import { freshZoneState, updateAir, updateWind, zoneForce, zoneKey } from './zones.js';
import { bossStop, updateBoss } from './boss.js';
import { runEvents, pruneWorld } from './netsim.js';
import { RESPAWN_S, START_RESTORES } from '../shared/duel.js';
import { sfx } from './audio.js';
import { unlock, achieved, stats, saveStats, mine } from './achievements.js';
import { say } from './narrator.js';
import { clamp, lerp, rand, smooth, TAU } from './util.js';
import { modFor, scrollSpeed, rng32 } from '../shared/run.js';

export function resetRun(seed = (Math.random() * 0x7fffffff) | 0, zone = 0, map = 0) {
  G.seed = seed;
  G.rng = rng32(seed ^ 0x51a7e);
  G.tick = 0; G.t = 0;
  G.in = freshInput();
  G.later = [];
  G.evq = [];
  G.fileT = 0;
  G.abT = 0; G.abOn = 0; G.dashF = 0; G.strikeW = 0;
  G.storm = 1;
  G.zoneOrder = shuffleZones(seed, map);
  G.mod = modFor(seed);
  G.level = buildLevel(seed);
  G.camX = 0;
  G.scrollV = 0;
  G.fx = freshFx();
  G.paddle.w = PADDLE_W;
  G.paddle.x = V.VW / 2 - PADDLE_W / 2;
  G.platformLocked = true;
  G.pointer.seen = false;
  G.runDistance = 0; G.runStartX = 0;
  G.score = 0; G.combo = 0; G.comboT = 0; G.airHits = 0; G.runBest0 = G.best;
  G.bestCam0 = dropsIn() && zone === 0 && G.bestCam >= 400 ? G.bestCam : 0; G.recordBeat = false;
  G.aim = -1.25;
  G.fishes = [newFish()];
  G.particles = []; G.texts = [];
  G.ghosts = [];
  G.nr = { phase: '', t: 0 };
  G.flush = null;
  G.flood = { t: 0, h: 0 };
  G.basic = 0;
  G.cleanup = null;
  G.winupd = 0;
  G.rain = 0;
  G.eventT = srand(12, 18);
  G.zoneIdx = 0; G.runButterflies = 0; G.runOrbs = 0; G.wt = 0;
  Object.assign(G, freshZoneState());
  G.boss = null; G.bossOrbs = []; G.bossCleared = zone - 1;
  G.paddle.v = 0;
  if (zone > 0) {
    G.camX = G.runDistance = zone * ZONE_LEN;
    G.zoneIdx = zone;
  }
  if (dropsIn()) dropFish(G.fishes[0]);
}

/** Keep the launch aim pointing upward, at least AIM_LIMIT above horizontal. */
function clampAim(a) {
  if (a > 0) a = a > Math.PI / 2 ? -Math.PI + AIM_LIMIT : -AIM_LIMIT;
  return clamp(a, -Math.PI + AIM_LIMIT, -AIM_LIMIT);
}

/** Play mode (solo or the open sea) drops the fish into the water instead of aiming a launch. */
export const dropsIn = () => G.mode === 'solo' || G.mode === 'sea';
const SINK = { fast: 560, slow: 140, top: 70, from: 300, to: PADDLE_Y - 110 };
/** Drop-in speed: a fast plunge that only eases off near the scrollbar so it stays catchable. */
const sinkSpeed = (y) => SINK.slow + (SINK.fast - SINK.slow) * (1 - smooth(clamp((y - SINK.from) / (SINK.to - SINK.from), 0, 1)));

function dropFish(f) {
  const a = srand(-0.4, 0.4);
  Object.assign(f, { launched: true, sink: true, speed: SINK.fast, x: G.camX + V.VW / 2 + srand(-200, 200), y: SINK.top, vx: Math.sin(a) * SINK.fast, vy: Math.cos(a) * SINK.fast, sq: 1 });
  G.platformLocked = false;
  splash(f.x, 40);
  sfx.plop();
}

/** Sinking until the scrollbar first catches the fish; the catch is the launch. Nothing scrolls or drains meanwhile. */
function updateSink(f, dt) {
  f.speed = sinkSpeed(f.y);
  normalizeSpeed(f);
  const steps = Math.ceil((f.speed * dt) / 7);
  for (let i = 0; i < steps && f.sink; i++) {
    stepFish(f, dt / steps);
    if (f.vy < 0) { f.sink = false; startSwim(f); }
  }
  if (Math.abs(f.vx) > 10) f.face = f.vx > 0 ? 1 : -1;
  f.tilt = lerp(f.tilt, 0.5, 1 - Math.exp(-dt * 4));
  if (f.sink && f.y - f.r > VH + 10) {
    dropFish(f);
    addText(V.VW / 2, 280, 'Catch it with the scrollbar!', '#e6fbff', 26, true);
  }
}

function launch(f) {
  f.launched = true;
  f.vx = Math.cos(G.aim) * f.speed;
  f.vy = Math.sin(G.aim) * f.speed;
  f.sq = 1;
  startSwim(f);
}

function startSwim(f) {
  G.runStartX = f.x;
  G.platformLocked = true;
  sfx.launch();
  addText(V.VW / 2, 300, zoneByIdx(0).hint, '#e6fbff', 22, true);
  unlock('first');
  say('intro', { cooldown: 1e12 });
}

let wantLaunch = false, wantDec = false, wantAcc = false, wantAb = false;
export const useAbility = () => { if (G.state === 'play') wantAb = true; };
export function stroke() { if (G.state === 'play') wantLaunch = true; }
export const declineFileInput = () => { wantDec = true; };
export const acceptFileInput = () => { wantAcc = true; };

let lastPx = NaN, lastPy = NaN;
/** Snapshot this frame's keys and pointer as one compact tick input. */
export function sampleInput() {
  const k = G.keys;
  const dir = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0) || G.touchDir || G.padDir || 0;
  const px = Math.round(G.pointer.x), py = Math.round(G.pointer.y);
  const moved = G.pointer.moved && (px !== lastPx || py !== lastPy) ? 1 : 0;
  if (moved) { lastPx = px; lastPy = py; }
  G.pointer.moved = false;
  const i = { dir, drag: G.pointer.drag ? 1 : 0, px, py, moved, launch: wantLaunch ? 1 : 0, dec: wantDec ? 1 : 0, acc: wantAcc ? 1 : 0, ab: wantAb ? 1 : 0 };
  wantLaunch = wantDec = wantAcc = wantAb = false;
  return i;
}

function tryLaunch(f0) {
  if (f0 && G.in.launch && !G.flush && !f0.launched && G.duelHold <= 0) launch(f0);
}

/** Shared co-op: any player's button counts for a team-wide prompt. */
const anyIn = (k) => (shared() ? G.slots.some((s) => slotOf(s).in[k]) : G.in[k]);

function updateFile(dt) {
  if (G.fileT <= 0) return;
  if (anyIn('dec')) { G.fileT = 0; addText(V.VW / 2, 260, 'File declined', '#d9ffb0', 26, true); return; }
  if (anyIn('acc') || (G.fileT -= dt) <= 0) {
    G.fileT = 0;
    G.fx.reverse = 3;
    addText(V.VW / 2, 260, 'Controls reversed lol', '#ffd0a0', 30, true);
    sfx.scam();
  }
}

// ---------- Ambient (runs in every state) ----------
let decorT = 2;
function updateAmbient(dt) {
  if (G.ambientBubbles.length < 26 && Math.random() < dt * 6) {
    G.ambientBubbles.push({ x: rand(0, V.VW), y: VH + 20, r: rand(2, 9), vy: rand(-30, -80), ph: rand(0, TAU), depth: rand(0.3, 1) });
  }
  const drift = G.state === 'play' ? G.scrollV * 0.5 - G.wind * 260 : 0;
  for (const b of G.ambientBubbles) {
    if (b.pop !== undefined) b.pop += dt;
    b.y += b.vy * dt;
    b.x += (Math.sin(G.t * 1.5 + b.ph) * 12 - drift * b.depth) * dt;
  }
  G.ambientBubbles = G.ambientBubbles.filter((b) => b.y > -20 && b.x > -20 && !(b.pop > 0.25));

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
  const zone = zoneByIdx(z);
  sfx.zone();
  if (!G.replay) hooks.zone(zone);
  say(zone.key, { force: true, all: zone.key === 'house' });
  if (zone.key === 'house') unlock('house');
  if (zone.key === 'orbit') unlock('orbit');
}

function updatePaddle(dt) {
  const P = G.paddle;
  const targetW = PADDLE_W * thumbK() * (breed().pw || 1) * (G.fx.wide > 0 ? 1.55 : 1) * (G.fx.tiny > 0 ? 0.6 : 1);
  const oldW = P.w;
  P.w += (targetW - P.w) * (1 - Math.exp(-dt * 10));
  P.x -= (P.w - oldW) / 2;                               // resize around the centre
  const frozen = G.nr.phase === 'frozen';
  let want = 0;
  if (G.state === 'play' && !G.platformLocked && !frozen) {
    const dir = G.in.dir;
    if (dir) want = dir * PADDLE_KEY_SPEED * (G.fx.reverse > 0 ? -1 : 1);
    else if (G.in.drag) want = clamp((G.in.px - P.w / 2 - P.x) * 60, -PADDLE_KEY_SPEED * 2.5, PADDLE_KEY_SPEED * 2.5);
    want += G.wind * 150;
  }
  const ice = G.state === 'play' && G.level && zoneKey() === 'orbit';
  const soaked = G.flood.h > 60;
  if (soaked) want *= 0.6;
  P.v = lerp(P.v || 0, want, 1 - Math.exp(-dt * (ice ? 6 : soaked ? 9 : G.in?.drag && !G.in.dir ? 120 : 40)));
  P.x += P.v * dt;
  const x = clamp(P.x, ARROW_W, V.VW - ARROW_W - P.w);
  if (x !== P.x) { P.x = x; P.v = 0; }
  P.glow = Math.max(0, P.glow - dt * 3);
}

// ---------- Shared co-op: one rail, one thumb per player ----------
const THUMB_K = [1, 1, 0.86, 0.76, 0.68];
const thumbK = () => THUMB_K[G.slots.length] || 0.68;

/** Thumbs are solid to each other: overlapping ones push apart and share their speed, and the rail ends hold them in. */
function bumpThumbs() {
  const ps = allPaddles().slice().sort((a, b) => a.x - b.x);
  if (ps.length < 2) return;
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1], b = ps[i], o = a.x + a.w - b.x;
    if (o <= 0) continue;
    a.x -= o / 2; b.x += o / 2;
    if ((a.v || 0) > (b.v || 0)) a.v = b.v = ((a.v || 0) + (b.v || 0)) / 2;
  }
  let lo = ARROW_W;
  for (const p of ps) { if (p.x < lo) p.x = lo; lo = p.x + p.w; }
  let hi = V.VW - ARROW_W;
  for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i]; if (p.x + p.w > hi) p.x = hi - p.w; hi = p.x; }
}

/** Shared co-op: one slot per player, thumbs spread along the rail. Run on the server and every client right after resetRun. */
export function initSlots(list, hold = 0) {
  const n = list.length, w = PADDLE_W * (THUMB_K[n] || 0.68);
  G.slot = null;
  G.slots = list.map((p, i) => ({
    id: p.id, name: p.name, breed: p.breed, abT: 0, abOn: 0, dashF: 0, strikeW: 0, in: freshInput(),
    paddle: { x: ARROW_W + (V.VW - 2 * ARROW_W) * (i + 0.5) / n - w / 2, w, glow: 0, v: 0 },
    fishes: [], air: 1, airDropT: 8 + i * 1.5, airWarn: 0, spikeT: 0, angel: -1, spectate: false,
    platformLocked: true, aim: -1.25, duelHold: hold, nr: { phase: '', t: 0 }, respawnT: 0, gone: false,
  }));
  for (const s of G.slots) { enterSlot(s); G.fishes = [newFish()]; }
  G.spares = START_RESTORES;
  G.restoreT = 4;
  enterSlot(G.slots[0]);
}

/** Shared co-op: this tick's input for every slot, in slot order. */
export function setInputs(list) {
  leaveSlot();
  G.slot = null;
  G.slots.forEach((s, k) => { s.in = list[k] || freshInput(); });
}

/** Bring a downed player back on their own thumb. */
export function revive(s) {
  inSlots([s], () => {
    if (!G.spectate || s.gone) return;
    G.spectate = false;
    s.respawnT = 0;
    G.fishes = [newFish()];
    G.air = 1;
    G.nr = { phase: '', t: 0 };
    G.abOn = 0;
    G.platformLocked = true;
    G.duelHold = 1.5;
    addText(V.VW / 2, 260, `${s.name} is back!`, '#d9ffb0', 30, true);
    sfx.power();
  });
}

/** Downed with no respawns left: waits for a restore point or the boss to fall. */
export const stranded = () => G.slots.filter((s) => { const v = slotOf(s); return v.spectate && !s.gone && !(s.respawnT > 0); });

function updateTeam(dt) {
  for (const s of G.slots) if (s.respawnT > 0 && (s.respawnT -= dt) <= 0) revive(s);
  if (!G.boss || !stranded().length) { G.restoreT = 4; return; }
  if ((G.restoreT -= dt) > 0) return;
  G.restoreT = 9;
  const o = G.boss, x = o.x + o.w / 2;
  G.level.capsules.push({ x, y: o.y + o.h, kind: 'restore', r: 19, ph: 0, dx: x, restore: true });
  addText(x, o.y + o.h + 40, 'Restore point! Catch it to bring a teammate back', '#d9ffb0', 22);
  sfx.power();
}

/** One fixed world tick. This is the code the server runs too. */
export function simStep(dt) {
  const sh = shared();
  if (sh) { enterSlot(G.slots[0]); G.wctx = true; }
  runEvents();
  if (G.tick % 120 === 0) pruneWorld();
  G.tick++;
  G.t += dt;
  eachSlot(() => updatePaddle(dt), true);
  if (sh) bumpThumbs();
  eachSlot(() => { if (G.spikeT > 0) G.spikeT = Math.max(0, G.spikeT - dt); });
  if (G.state === 'play' && G.level) updatePlay(dt);
  for (const f of allFish()) f.sq = Math.max(0, f.sq - dt * 5);
  if (G.level) for (const o of G.level.obs) {
    if (o.flash) o.flash = Math.max(0, o.flash - dt * 5);
    if (o.ghost) openUp(o, dt);
  }
  if (sh) { G.wctx = false; enterSlot(G.slots[G.me] || G.slots[0]); }
}

/** A popped-up window is solid once it has opened and no bubble is inside it. */
function openUp(o, dt) {
  o.open = Math.min(1, (o.open || 0) + dt / OPEN_S);
  if (o.open < 1) return;
  const y = o.y + offY(o);
  o.ghost = allFish().some((f) => Math.hypot(f.x - Math.max(o.x, Math.min(o.x + o.w, f.x)), f.y - Math.max(y, Math.min(y + o.h, f.y))) < f.r + 4);
}

export function update(dt) {
  if (G.state === 'play' && G.level) simStep(dt);
  else { G.t += dt; eachSlot(() => updatePaddle(dt), true); if (G.state === 'crashed' && G.dead) updateDeadCam(dt); }
  updateAmbient(dt);
  updateEffects(dt);
}

/** After a crash in Play: A/D or drag to look around the course, or follow someone you are watching. */
function updateDeadCam(dt) {
  const d = G.dead, L = G.level;
  if (!L) return;
  const k = G.keys;
  const dir = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0) || G.padDir || 0;
  if (dir || G.pointer.drag) { d.watch = null; d.touched = true; }
  const target = d.watch ? hooks.watchCam(d.watch) : null;
  if (d.watch && target == null) d.watch = null;
  if (target != null) {
    const diff = target - G.camX;
    G.camX = Math.abs(diff) > 1500 ? target : G.camX + diff * (1 - Math.exp(-dt * 5));
  } else {
    d.v = lerp(d.v || 0, dir * 1100, 1 - Math.exp(-dt * 8));
    G.camX += d.v * dt;
    if (G.pointer.drag) { if (d.px != null) G.camX -= G.pointer.x - d.px; d.px = G.pointer.x; } else d.px = null;
  }
  extendLevel(L, G.camX + V.VW * 4);
  G.camX = clamp(G.camX, 0, Math.max(0, L.len - V.VW));
  const zi = Math.floor(G.camX / ZONE_LEN);
  if (zi !== G.zoneIdx) G.zoneIdx = zi;
}

// Faster every zone; it halts at the zone's end until the boss is beaten.
function scrollCamera(wdt) {
  const stop = bossStop();
  G.scrollV = G.camX >= stop - 1 ? 0
    : scrollSpeed(G.zoneIdx, G.camX, (G.mod.scroll || 1) * (G.storm || 1) * (G.fx.overclock > 0 ? 1.25 : 1));
  G.camX = Math.min(G.camX + G.scrollV * wdt, stop);
  G.camX = Math.min(G.camX, Math.max(0, G.level.len - V.VW));
  G.runDistance = G.camX;
  if (G.bestCam0 > 0 && !G.recordBeat && G.camX > G.bestCam0 && G.state === 'play') {
    G.recordBeat = true;
    if (!G.replay) {
      addText(V.VW / 2, 200, 'New distance record!', '#fff6a8', 38, true);
      say('record');
      if (achieved.record) sfx.achievement(); else unlock('record');
    }
  }
  const zi = Math.floor(G.camX / ZONE_LEN);
  if (zi > G.zoneIdx) { G.zoneIdx = zi; enterZone(zi); }
}

function updatePlay(dt) {
  const L = G.level;
  const sh = shared();
  const wdt = dt * (G.fx.slow > 0 ? 0.6 : 1);
  G.wt += wdt;
  for (const k in G.fx) G.fx[k] = Math.max(0, G.fx[k] - dt);
  if (sh) updateTeam(dt);
  if (sh ? !liveSlots().length : G.spectate) {
    extendLevel(L, G.camX + V.VW * 4);
    scrollCamera(wdt);
    if (G.mode === 'coop') updateBoss(wdt);
    return;
  }
  if (G.combo && (G.comboT -= dt) <= 0) G.combo = 0;
  updateFile(dt);
  runLater();
  eachSlot(() => updateNotResponding(dt), true);
  updateFlood(dt);
  updateEvents(dt);
  extendLevel(L, G.camX + V.VW * 4);

  if (G.flush) { updateFlush(dt); return; }

  const swim = [];
  let waiting = false;
  eachSlot((s) => {
    const r = slotStart(dt, wdt);
    if (r === 1) swim.push(s); else if (r === 0) waiting = true;
  }, true);
  if (!swim.length) {
    if (waiting && G.boss) updateBoss(wdt);
    return;
  }
  updateWind(dt);
  inSlots(swim, () => updateAbility(dt));

  scrollCamera(wdt);
  updateBoss(wdt);

  const base = BASE_SPEED + Math.min(MAX_SPEED_BONUS, G.camX / 60);
  const water = floodSurface();
  const left = [];
  inSlots(swim, (s) => {
    swimFishes(dt, wdt, base, water);
    if (G.fishes.length) left.push(s); else lose('crash');
  });
  if (!left.length) return;
  if (G.runDistance >= 10000) unlock('m1000');

  inSlots(left, () => collectPickups(dt, primary()));
  checkToilets();
  inSlots(left, passGates);
  updateCapsules(wdt, left);
  updatePush(wdt);
  updateJumpers(wdt);
  updateWeb2();
}

/** One player's start of the tick: aim and launch, the drop-in, air. 1 = swimming, 0 = still on the thumb, -1 = neither. */
function slotStart(dt, wdt) {
  const f0 = primary();
  if (!f0.launched) {
    // Sit on the thumb and aim the launch at the pointer.
    f0.x = G.camX + G.paddle.x + G.paddle.w / 2;
    f0.y = PADDLE_Y - f0.r - 2 + Math.sin(G.t * 3) * 3;
    f0.face = Math.cos(G.aim) >= 0 ? 1 : -1; f0.tilt = 0;
    if (G.in.moved) G.aim = clampAim(Math.atan2(G.in.py - f0.y, G.in.px - (f0.x - G.camX)));
    if (G.in.dir) G.aim = clampAim(G.aim + G.in.dir * 1.8 * dt);
    tryLaunch(f0);
    if (G.duelHold > 0 && (G.duelHold -= dt) <= 0) launch(f0);
    return 0;
  }
  if (f0.sink) { updateSink(f0, wdt); return -1; }
  // Keep the platform fixed until the fish has visibly left it.
  if (G.platformLocked && f0.y < PADDLE_Y - f0.r - 70) {
    G.platformLocked = false;
  }
  return updateAir(wdt) ? 1 : -1;
}

function swimFishes(dt, wdt, base, water) {
  for (const f of G.fishes) {
    const wet = f.y > water;
    f.speed = base * breed().speed * abilitySpeed() * (wet ? 0.82 : 1);
    zoneForce(f, wdt);
    keenEye(f, wdt);
    if (wet) f.vy -= FLOOD_LIFT * Math.min(1, (f.y - water) / 110) * wdt;
    if (wet !== !!f.wet) {
      f.wet = wet;
      if (G.flood.h > 30 && f.launched) { splash(f.x, water); sfx.splash(); }
    }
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
}

function passGates() {
  const f0 = primary();
  for (const g of G.level.gates) {
    if (g.passed) continue;
    if (G.fishes.some((f) => f.x - f.r > g.x)) {
      g.passed = true; G.score += 100; sfx.gate(); addAir(AIR_GAIN.gate);
      addText(f0.x, f0.y - 40, 'Nice! +100', '#d9ffb0', 22);
    } else if (g.x < G.camX) {
      g.passed = true;                     // scrolled off behind you
    }
  }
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
      burst(p.x, py, 14, p.hue !== undefined ? ['#ffffff', RAINBOW[p.hue], RAINBOW[p.hue]] : ['#ffffff', '#fff3a8', '#c9f3ff'], 'spark');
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
  for (const o of L.orbs) {
    if (o.taken) continue;
    const oy = o.y + Math.sin(G.t * 2 + o.ph) * 3;
    if (G.fishes.some((f) => Math.hypot(o.x - f.x, oy - f.y) < o.r + f.r)) {
      o.taken = true; G.score += 500; sfx.aquaOrb(); addAir(AIR_GAIN.orb);
      G.runOrbs++;
      addText(o.x, oy - 24, `Aqua Orb ${Math.min(5, G.runOrbs)}/5 +500`, '#bfe9ff', 25);
      burst(o.x, oy, 30, ['#ffffff', '#7fd4ff', '#2f8cff', '#b8ff9a'], 'spark');
      if (mine()) { stats.orbs = (stats.orbs || 0) + 1; saveStats(); }
      if (G.runOrbs === 5) { unlock('orbs'); say('orbs', { force: true }); } else say('orb', { cooldown: 20000 });
    }
  }
}
