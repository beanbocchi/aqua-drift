import { VH, ZONE_LEN, PADDLE_Y, AIR_GAIN, SPAWN_FLOOR } from './config.js';
import { G, hooks, sr, srand, sweighted, breed, freshFx } from './state.js';
import { V } from './view.js';
import { addScore, addAir, destroyObs, spikes } from './scoring.js';
import { spawnCapsule, spawnAir, zoneByIdx } from './level.js';
import { burst, addText, hitStop } from './effects.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { say } from './narrator.js';
import { rand, TAU } from './util.js';
import { bossGate } from '../shared/run.js';

export const BOSS_W = 384, BOSS_H = 200, BTN_W = 112, BTN_H = 34, BTN_GAP = 10;
const TOP = 140, ENTER = 1.2, LIFT = 36, KID_Y = TOP - LIFT + BOSS_H + 22;
const REF_SPEED = 640, SMACK_SLOP = 8, KID_ID = 100000;

export const btnX = (i) => (BOSS_W - 3 * BTN_W - 2 * BTN_GAP) / 2 + i * (BTN_W + BTN_GAP);
export const BTN_Y = BOSS_H - BTN_H - 14;

const coop = () => G.mode === 'coop';

export const bossStop = () => (G.bossCleared < G.zoneIdx ? (coop() ? bossGate(G.zoneIdx) : (G.zoneIdx + 1) * ZONE_LEN - V.VW - 60) : Infinity);

const PHASE_TEXT = {
  lagoon: ['aqua_lagoon.exe is lagging badly', 'Ghost windows everywhere…'],
  house: ['Installing updates… do not turn off your fish', 'Installing update 246 of 247…'],
  hills: ['Wallpaper position: Tile', 'Wallpaper position: Tile (more)'],
  aurora: ['Switching to 640×480, 16 colours', 'Display driver stopped responding'],
  orbit: ['Press any key to continue _', '*** STOP: 0x0000PANIC ***'],
};

/** Child dialogs that keep the boss invulnerable while any of them is open. */
const kids = () => G.level.obs.filter((k) => k.kid && !k.dead);
export const shielded = () => !!G.level && G.level.obs.some((k) => k.kid && !k.dead);

function clearKids() {
  if (!G.level) return;
  for (const k of G.level.obs) if (k.kid && !k.dead) { k.dead = true; burst(k.x + k.w / 2, k.y + k.h / 2, 12, ['#ffffff', '#cfefff'], 'shard'); }
}

/** Co-op: the server says the team closed this zone's dialog. */
export function netBossDown(z) {
  if (G.bossCleared >= z) return;
  if (G.boss && G.boss.lvl === z) defeat(G.boss);
  else { G.bossCleared = z; clearKids(); }
}

/** Co-op: the shared HP crossed a phase line. */
export function netBossPhase(z, ph, uac) {
  if (G.boss && G.boss.lvl === z) enterPhase(G.boss, ph, uac);
  else if (z > G.bossCleared) G.bossPh = { z, ph, uac };
}

/** Co-op: two teammates clicked Allow in time. */
export function netUacOk(z) {
  if (!G.boss || G.boss.lvl !== z || !G.level) return;
  for (const k of G.level.obs) {
    if (k.kid !== 'uac' || k.dead) continue;
    k.dead = true;
    burst(k.x + k.w / 2, k.y + k.h / 2, 30, ['#ffffff', '#ffe36b', '#8fd8ff'], 'shard');
  }
  addText(V.VW / 2, 300, 'Allowed! The dialog is open to attack', '#d9ffb0', 30, true);
  sfx.solved();
}

/** Co-op: the boss drops a restore point while a teammate is down. */
export function netRestorePoint() {
  const o = G.boss;
  if (!o || G.spectate || !G.level) return;
  const x = o.x + BOSS_W / 2;
  G.level.capsules.push({ x, y: o.y + BOSS_H, kind: 'restore', r: 19, ph: 0, dx: x, restore: true });
  addText(x, o.y + BOSS_H + 40, 'Restore point! Catch it to bring a teammate back', '#d9ffb0', 22);
  sfx.power();
}

export function remoteBossHit(m) {
  if (G.boss) { G.boss.flash = 1; stress(G.boss, m.crit ? 0.4 : 0.25, false); }
  G.shake = Math.max(G.shake, m.crit ? 6 : 3);
  sfx.close();
}

function spawn() {
  const z = G.zoneIdx, hp = Math.min(18, 8 + z * 2);
  const zone = zoneByIdx(z);
  const B = zone.boss;
  const o = {
    type: 'boss', kind: zone.key, B, x: G.camX + V.VW / 2 - BOSS_W / 2, y: -BOSS_H, w: BOSS_W, h: BOSS_H,
    mov: null, flash: 0, hp, maxHp: hp, lvl: z, target: 1, t: 0, mt: 0, orbT: 2.5, ph: 0, mv: null, mvT: 3.5, hits: 0, clean: true,
  };
  G.level.obs.push(o);
  G.boss = o;
  G.bossOrbs = [];
  sfx.error();
  G.shake = Math.max(G.shake, 8);
  say('boss', { force: true });
  if (G.bossCleared < 0) addText(V.VW / 2, 520, 'Hit the orbs with your fish!', '#fff2a0', 24, true);
  const p = G.bossPh;
  if (p && p.z === z) enterPhase(o, p.ph, p.uac);
  G.bossPh = null;
}

function enterPhase(o, ph, uac = 0) {
  if (!(ph > o.ph)) return;
  o.ph = ph;
  spawnKids(o, ph, uac);
  const msg = PHASE_TEXT[o.kind]?.[ph - 1];
  if (msg) addText(V.VW / 2, 300, msg, o.kind === 'orbit' ? '#cfd8ff' : '#ffffff', 32, true);
  sfx.error();
  G.shake = Math.max(G.shake, 10);
  if (o.kind === 'house' && o.upd === undefined) o.upd = 0;
  if (o.kind === 'aurora' && o.boT === undefined) o.boT = 0;
  if (o.kind === 'orbit') { if (ph === 1) o.anyKey = 5; else o.panic = 1; }
}

function spawnKids(o, ph, uac) {
  const style = uac ? 'uac' : o.kind === 'hills' ? 'tile' : o.kind === 'orbit' ? 'bsod' : 'modal';
  const X = G.camX, W = V.VW;
  const add = (k, x, y, w, h, hp, extra) => G.level.obs.push({
    type: 'popup', kid: style, x, y, w, h, hp, maxHp: hp, v: 0, mov: null, flash: 1, open: 0, ghost: true,
    seed: (o.lvl * 131 + ph * 17 + k * 7) % 997, id: coop() ? -(KID_ID + o.lvl * 100 + ph * 10 + k) : 0, ...extra,
  });
  if (style === 'uac') add(0, X + W / 2 - 170, KID_Y - 6, 340, 124, 1, { boss: o.kind });
  else if (style === 'bsod') {
    const n = ph === 1 ? 6 : 8, cols = 4, gap = 14, h = 24;
    const w = Math.min(212, (W - 160) / cols - gap);
    for (let k = 0; k < n; k++) {
      const row = (k / cols) | 0, inRow = Math.min(cols, n - row * cols), c = k % cols;
      const x0 = X + (W - (inRow * w + (inRow - 1) * gap)) / 2;
      add(k, x0 + c * (w + gap), KID_Y + row * (h + 8), w, h, 1, { line: (o.lvl + k + ph * 3) % 8 });
    }
  } else {
    const tile = style === 'tile';
    const n = tile ? (ph === 1 ? 3 : 4) : (ph === 1 ? 2 : 3);
    const w = tile ? 106 : 160, h = tile ? 60 : 84, dy = tile ? 12 : 0;
    for (let k = 0; k < n; k++) {
      const cx = X + W * (k + 1) / (n + 1);
      add(k, cx - w / 2, Math.min(SPAWN_FLOOR - h, KID_Y + (k % 2) * dy), w, h, 1, tile ? { sh: 1.6 + k * 0.8 } : { boss: o.kind });
    }
  }
}

let blockAt = -9;
function blocked(o, x, y) {
  if (o.vain > 0) {
    if (G.t - blockAt > 0.8) { blockAt = G.t; addText(x, y, "Don't touch the wallpaper!", '#ffe0f4', 22); }
    o.flash = 0.35;
    sfx.ding();
    return true;
  }
  if (!shielded()) return false;
  if (G.t - blockAt > 1.2) {
    blockAt = G.t;
    addText(x, y, kids().some((k) => k.kid === 'uac') ? 'Needs two admins: hit Allow together!' : 'Close the other dialogs first!', '#ffd0a0', 22);
  }
  o.flash = 0.35;
  sfx.ding();
  return true;
}

function afterDamage(o) {
  if (o.hp <= 0) { defeat(o); return; }
  const k = o.hp / o.maxHp;
  enterPhase(o, k <= 0.34 ? 2 : k <= 0.67 ? 1 : 0);
}

/** Damage; a hung dialog takes one extra from every hit. */
function hurt(o, n, x, y, load = 0.3) {
  if (o.nrT > 0) { n += 1; addText(x, y, 'Not responding: +1', '#ffffff', 20); }
  stress(o, load);
  o.hp = Math.max(0, o.hp - n);
  afterDamage(o);
}

const pushUpdate = (o) => { if (o.upd !== undefined) o.upd = Math.max(0, o.upd - 0.22); };

function fire(sx, sy, tx, sp, extra = {}) {
  const a = Math.atan2(PADDLE_Y - sy, tx - sx);
  G.bossOrbs.push({ x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.max(sp * 0.4, Math.sin(a) * sp), r: 15, t: 0, ...extra });
}

/** Update installed: power-ups gone, some air lost, scrollbar frozen for a moment. */
function forcedRestart() {
  if (G.spectate) return;
  G.fx = freshFx();
  G.air = Math.max(0.08, G.air - 0.25);
  G.nr = { phase: 'frozen', t: 0.6 };
  if (G.boss) G.boss.clean = false;
  G.shake = Math.max(G.shake, 12);
  addText(V.VW / 2, 300, 'Restarting… 247 updates installed', '#ffd0a0', 30, true);
  sfx.error();
}

/** 0 = normal, 1 = screen out. Display Driver blinks the screen off in its later phases. */
export function bossBlackout() {
  const o = G.boss;
  if (!o || !o.ph || o.boT === undefined) return 0;
  const C = o.ph >= 2 ? 4.8 : 6.5, p = o.boT % C;
  if (p >= C - 1.1) return 1;
  if (p >= C - 1.8) return Math.sin(p * 40) > 0 ? 0.55 : 0;
  return 0;
}

/**
 * A fish knocks an orb like a billiard ball, straight away from the fish's centre.
 * Knocked upward it turns green and flies at the boss; knocked downward it stays an error orb.
 */
function smack(b) {
  for (const f of G.fishes) {
    if (!f.launched) continue;
    const dx = b.x - f.x, dy = b.y - f.y, d = Math.hypot(dx, dy) || 1, reach = f.r + b.r + SMACK_SLOP;
    if (d > reach) continue;
    if (b.fake) { b.dead = true; addText(b.x, b.y - 30, 'Fake!', '#ffc8f4', 20); burst(b.x, b.y, 8, ['#ffffff', '#ffb0f0'], 'spark'); return true; }
    const ux = dx / d, uy = dy / d;
    b.x = f.x + ux * (reach + 1); b.y = f.y + uy * (reach + 1);
    if (uy < 0) {
      b.ref = 1; b.t = 0;
      b.vx = ux * REF_SPEED; b.vy = uy * REF_SPEED;
      burst(b.x, b.y, 16, ['#ffffff', '#bfffd8', '#5fe39a'], 'spark');
      sfx.shield();
      G.shake = Math.max(G.shake, 4);
    } else {
      const sp = REF_SPEED * 0.6;
      b.vx = ux * sp; b.vy = Math.max(uy, 0.35) * sp;
      sfx.clink();
    }
    return true;
  }
  return false;
}

const overlaps = (b, k) => b.x + b.r > k.x && b.x - b.r < k.x + k.w && b.y + b.r > k.y && b.y - b.r < k.y + k.h;

function stepReflected(b, o, dt) {
  const dx = o.x + BOSS_W / 2 - b.x, dy = o.y + BOSS_H / 2 - b.y, d = Math.hypot(dx, dy) || 1;
  const k = Math.min(1, dt * 2.5);
  b.vx += (dx / d * REF_SPEED - b.vx) * k; b.vy += (dy / d * REF_SPEED - b.vy) * k;
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.x < G.camX + b.r || b.x > G.camX + V.VW - b.r) { b.vx = -b.vx; b.x = Math.max(G.camX + b.r, Math.min(G.camX + V.VW - b.r, b.x)); }
  if (b.t > 3 || b.y < -60) { b.dead = true; return; }
  for (const c of G.level.obs) {
    if (!c.kid || c.dead || c.kid === 'uac' || !overlaps(b, c)) continue;
    b.dead = true;
    c.hp -= 2; c.flash = 1;
    if (c.hp <= 0) destroyObs(c, c.y, 'hit');
    else if (c.id) hooks.brick(c.id, c.hp);
    return;
  }
  if (!overlaps(b, o)) return;
  b.dead = true;
  burst(b.x, b.y, 20, ['#ffffff', '#bfffd8', '#5fe39a'], 'shard');
  blast(o, b.x, b.y, 'Reflected!');
}

/** A reflected orb or a Puff: two HP, wherever it lands on the dialog. */
export function blast(o, x, y, what) {
  if (o.t < ENTER || blocked(o, x, y + 40)) return;
  o.flash = 1;
  pushUpdate(o);
  addText(x, y + 60, `${what} -2 HP`, '#bfffd8', 24);
  addScore(200);
  sfx.close();
  G.shake = Math.max(G.shake, 7);
  if (coop()) { hooks.bossHit(-2); stress(o, 0.4); return; }
  hurt(o, 2, x, y + 90, 0.4);
}

export function updateBoss(dt) {
  if (G.camX < bossStop() - 1) return;
  if (!G.boss) spawn();
  const o = G.boss;
  o.t += dt;
  updateNr(o, dt);
  if (!(o.nrT > 0)) o.mt = (o.mt || 0) + dt * (o.kind === 'lagoon' ? [1, 1.5, 1.9][o.ph] : 1);
  if (o.vain > 0) o.vain = Math.max(0, o.vain - dt);
  o.flash = Math.max(0, o.flash - dt * 4);
  if (o.anyKey > 0) o.anyKey = Math.max(0, o.anyKey - dt);
  const k = Math.min(1, o.t / ENTER);
  const ease = 1 - (1 - k) ** 3;
  const range = Math.max(0, V.VW / 2 - BOSS_W / 2 - 70);
  move(o, dt, k, ease, range);

  if (o.upd !== undefined && k >= 1) {
    o.upd += dt / (o.ph >= 2 ? 17 : 24);
    if (o.upd >= 1) { o.upd = 0; forcedRestart(); }
  }
  if (o.boT !== undefined) {
    const was = bossBlackout() === 1;
    o.boT += dt;
    if (was && bossBlackout() !== 1) addText(V.VW / 2, 300, 'Display driver has successfully recovered', '#ffffff', 22, true);
  }

  if (k >= 1 && !(o.nrT > 0)) runMoves(o, dt);
  if (k >= 1 && !o.mv && !(o.nrT > 0) && (o.orbT -= dt) <= 0) {
    o.orbT = Math.max(1.1, 2.8 - o.lvl * 0.25) * (o.panic ? 0.6 : 1);
    const sx = o.x + BOSS_W / 2 + srand(-140, 140), sy = o.y + BOSS_H;
    const tx = G.camX + G.paddle.x + G.paddle.w / 2 + srand(-50, 50);
    const sp = 230 + o.lvl * 25;
    if (o.kind === 'house') { o.orbT *= 1.7; for (const da of [-90, 0, 90]) fire(sx, sy, tx + da * 2, sp); }
    else if (o.kind === 'hills') fire(sx, sy, tx, sp, { sway: srand(-1, 1) < 0 ? -170 : 170 });
    else if (o.kind === 'aurora') fire(sx, sy, tx, sp, { home: 1 });
    else if (o.kind === 'orbit') fire(sx, sy, tx + srand(-160, 160), sp, { bounce: 1 });
    else fire(sx, sy, tx, sp);
    if (o.panic) fire(G.camX + srand(60, V.VW - 60), -20, tx + srand(-120, 120), sp * 0.9, { bounce: 1 });
    sfx.orb();
  }
  for (const c of G.level.obs) {
    if (c.kid !== 'tile' || c.dead || k < 1 || (c.sh -= dt) > 0) continue;
    c.sh = o.ph >= 2 ? 2.6 : 3.4;
    fire(c.x + c.w / 2, c.y + c.h, G.camX + G.paddle.x + G.paddle.w / 2 + srand(-60, 60), 210 + o.lvl * 20);
  }

  const P = G.paddle, px = G.camX + P.x;
  for (const b of G.bossOrbs) {
    b.t += dt;
    if (b.ref) { stepReflected(b, o, dt); continue; }
    if (b.spin) { spinOrb(b, o); continue; }
    if (b.nag && nagHit(b, o)) continue;
    if (!b.nag && smack(b) && (b.ref || b.dead)) continue;
    if (G.wind) b.vx += G.wind * 260 * dt;
    if (b.sway) b.vx += b.sway * Math.cos(b.t * 2.4) * dt * 2;
    if (b.home && b.y < PADDLE_Y - 140) b.vx += Math.max(-1, Math.min(1, (px + P.w / 2 - b.x) / 200)) * 160 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.bounce && (b.x < G.camX + b.r || b.x > G.camX + V.VW - b.r)) { b.vx = -b.vx; b.x = Math.max(G.camX + b.r, Math.min(G.camX + V.VW - b.r, b.x)); sfx.wall(); }
    const half = b.nag ? b.w / 2 : b.r;
    if (!G.spectate && b.y + (b.nag ? b.h / 2 : b.r) >= PADDLE_Y && b.x >= px - half && b.x <= px + P.w + half) {
      if (b.fake) { b.dead = true; addText(b.x, PADDLE_Y - 50, 'Fake!', '#ffc8f4', 20); burst(b.x, PADDLE_Y, 8, ['#ffffff', '#ffb0f0'], 'spark'); continue; }
      if (b.nag) { acceptNag(b, o); continue; }
      b.dead = true;
      if (spikes(b.x)) continue;
      G.nr = { phase: 'frozen', t: 0.55 };
      o.clean = false;
      burst(b.x, PADDLE_Y, 14, ['#ffffff', '#ff8080'], 'spark');
      sfx.zap();
    } else if (b.y > VH + 40 || b.t > 9) b.dead = true;
  }
  G.bossOrbs = G.bossOrbs.filter((b) => !b.dead);
}

export function pingBoss(x) {
  const o = G.boss;
  if (!o || o.t < ENTER) return;
  if (blocked(o, x, PADDLE_Y - 70)) return;
  o.flash = 1;
  pushUpdate(o);
  addText(x, PADDLE_Y - 70, 'Ping! -1 HP', '#d9ffb0', 22);
  sfx.close();
  if (coop()) { hooks.bossHit(-1); stress(o, 0.2); return; }
  hurt(o, 1, x, PADDLE_Y - 100, 0.2);
}

/** A hit anywhere but the button row: two glancing hits take one HP. */
function glance(o, c) {
  if (blocked(o, c.cx, c.cy + 40)) return;
  o.flash = 0.5;
  sfx.clink();
  addScore(25);
  if (coop()) { hooks.bossHit(-3); stress(o, 0.12); return; }
  o.chip = (o.chip || 0) + (breed().dmg || 1);
  if (o.chip < 2) { stress(o, 0.12); addText(c.cx, c.cy + 40, 'Glancing hit', '#e6f4ff', 18); return; }
  o.chip -= 2;
  addText(c.cx, c.cy + 40, 'Glancing hit -1 HP', '#e6f4ff', 20);
  hurt(o, 1, c.cx, c.cy + 80, 0.12);
}

const nearestBtn = (o, x) => [0, 1, 2].reduce((a, k) => (Math.abs(x - (o.x + btnX(k) + BTN_W / 2)) < Math.abs(x - (o.x + btnX(a) + BTN_W / 2)) ? k : a), 0);

export function hitBoss(o, c) {
  if (o.t < ENTER) return;
  if (c.cy < c.oy + o.h - 2) { glance(o, c); return; }
  const i = nearestBtn(o, c.cx);
  if (blocked(o, c.cx, c.cy + 50)) return;
  const any = o.anyKey > 0;
  const crit = any || i === o.target;
  const team = coop();
  if (team) { hooks.bossHit(any ? i + 10 : i); stress(o, crit ? 0.45 : 0.3); }
  o.flash = 1;
  pushUpdate(o);
  addAir(team ? AIR_GAIN.bossHit * 2 : crit ? AIR_GAIN.bossHit * 3 : AIR_GAIN.bossHit);
  if (crit && !team) spawnAir(c.cx, c.cy + 20);
  const pts = addScore(team ? 150 : crit ? 300 : 100);
  addText(c.cx, c.cy + 50, crit ? `${o.B.buttons[i]}! Critical +${pts}` : `${o.B.buttons[i]} +${pts}`, crit ? '#fff2a0' : '#ffffff', crit ? 28 : 22);
  burst(c.cx, c.cy, crit ? 26 : 12, ['#ffffff', '#cfefff', '#8fd8ff'], 'shard');
  sfx.close();
  G.shake = Math.max(G.shake, crit ? 9 : 5);
  react(o, i);
  if (team) return;
  if (crit && !any) {
    let n = i;
    while (n === i) n = (sr() * 3) | 0;
    o.target = n;
  }
  hurt(o, (crit ? 3 : 1) * (breed().dmg || 1), c.cx, c.cy + 90, crit ? 0.45 : 0.3);
}

/** UAC dialog: any hit counts as clicking Allow; the server needs two different players. */
export function hitUac(k) {
  if (G.wt - (k.at ?? -9) < 0.6) return;
  k.at = G.wt;
  k.flash = 1;
  hooks.uac(G.boss ? G.boss.lvl : -1);
  addText(k.x + k.w / 2, k.y + k.h + 30, 'Allow clicked. Teammate, click it too!', '#fff2a0', 22);
  sfx.ding();
}

function defeat(o) {
  o.dead = true;
  G.boss = null;
  G.bossOrbs = [];
  G.bossCleared = G.zoneIdx;
  clearKids();
  if (G.fishes.length) G.air = 1;
  const pts = addScore(1500);
  for (let k = 0; k < 8; k++) burst(o.x + rand(0, o.w), o.y + rand(0, o.h), 16, ['#ffffff', '#cfefff', '#8fd8ff', '#2a7bb0'], 'shard');
  addText(V.VW / 2, 230, `Problem solved! +${pts}`, '#d9ffb0', 40, true);
  if (o.clean) { addText(V.VW / 2, 290, `No errors reported! +${addScore(300)}`, '#bff4ff', 28, true); unlock('clean'); }
  sfx.shatter(8);
  sfx.solved();
  G.shake = 18;
  hitStop(0.14);
  spawnCapsule(o.x + o.w / 2, o.y + o.h, 1);
  unlock('boss');
  say('bossdown', { force: true });
}

// ---------- Personalities: each boss has its own moves, its own way of moving and its own temper ----------
const MOVES = {
  lagoon: [['spinner', 0, 3]],
  house: [['nag', 0, 3], ['wall', 1, 2]],
  hills: [['gust', 0, 2], ['seeds', 0, 3], ['pose', 1, 2]],
  aurora: [['decoy', 0, 3], ['lowres', 0, 1], ['tear', 0, 2], ['beam', 1, 3]],
  orbit: [['dump', 0, 3], ['medley', 1, 3]],
};
const MEDLEY = ['spinner', 'nag', 'seeds', 'beam', 'decoy'];
const MOVE_GAP = [6.5, 5, 4];
const say2 = (txt, col = '#ffffff', size = 26) => addText(V.VW / 2, 470, txt, col, Math.min(size, 26), true);
const center = (o) => ({ x: o.x + BOSS_W / 2, y: o.y + BOSS_H / 2 });
const paddleX = () => G.camX + G.paddle.x + G.paddle.w / 2;

function fan(o, n, spread, sp, extra = {}) {
  const sx = o.x + BOSS_W / 2, sy = o.y + BOSS_H;
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0);
    G.bossOrbs.push({ x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 15, t: 0, ...extra });
  }
}

const MOVE = {
  // aqua_lagoon.exe: laggy, and its busy cursor throws things
  spinner: {
    start(o) {
      const n = o.ph ? 6 : 4;
      for (let i = 0; i < n; i++) G.bossOrbs.push({ x: o.x, y: o.y, vx: 0, vy: 0, r: 13, t: 0, spin: { a: (i / n) * TAU, at: 1.5 + i * 0.16 } });
      say2('Windows is checking for a solution…', '#e6fbff', 24);
    },
    step: (o, m) => m.t > 2.7,
  },
  // Critical Bubble Update: never takes no for an answer
  nag: {
    start(o) {
      for (let i = 0; i < 2; i++) G.bossOrbs.push({ x: o.x + BOSS_W * (0.25 + 0.5 * i), y: o.y + BOSS_H + 20, vx: srand(-30, 30), vy: 85, r: 22, w: 128, h: 46, t: 0, nag: 1 });
      say2('Restart now? Break the reminders before they land!', '#fff2a0', 24);
      sfx.ding();
    },
    step: (o, m) => m.t > 0.6,
  },
  wall: {
    start(o, m) { m.gap = G.camX + srand(180, V.VW - 180); say2('Downloading update 1 of 247…', '#d9ffb0', 26); },
    step(o, m) {
      if (!m.fired && m.t > 1) {
        m.fired = true;
        for (let x = G.camX + 30; x < G.camX + V.VW; x += 56) if (Math.abs(x - m.gap) > 115) G.bossOrbs.push({ x, y: 40, vx: 0, vy: 170, r: 13, t: 0, bar: 1 });
        sfx.orb();
      }
      return m.t > 1.2;
    },
  },
  // Bliss.jpg: vain, breezy, hates being touched
  gust: {
    start() { if (G.gust.phase === 'calm') Object.assign(G.gust, { phase: 'warn', t: 0.9, dir: sr() < 0.5 ? -1 : 1 }); },
    step: (o, m) => m.t > 1,
  },
  seeds: {
    start(o) {
      const n = 12, gap = (sr() * (n - 2) | 0) + 1;
      for (let i = 0; i < n; i++) {
        if (i === gap || i === gap + 1) continue;
        G.bossOrbs.push({ x: G.camX + 50 + i * (V.VW - 100) / (n - 1), y: -20 - sr() * 70, vx: 0, vy: 100 + sr() * 25, r: 11, t: 0, seed: 1, sway: srand(-90, 90) });
      }
      say2('Make a wish~', '#ffffff', 26);
    },
    step: (o, m) => m.t > 0.5,
  },
  pose: {
    start(o) { o.vain = 1.6; say2('Set as desktop background? ✨', '#ffe0f4', 28); sfx.power(); },
    step(o, m) {
      if (!m.fired && m.t > 0.8) { m.fired = true; fan(o, 5, 1.4, 200 + o.lvl * 15, { sway: 120 }); sfx.orb(); }
      return m.t > 1.6;
    },
  },
  // Display Driver: glitchy, and it lies to you
  decoy: {
    start(o) {
      const real = (sr() * 3) | 0, tx = paddleX();
      for (let i = 0; i < 3; i++) fire(o.x + BOSS_W * (0.2 + 0.3 * i), o.y + BOSS_H, tx + (i - 1) * 140, 230 + o.lvl * 20, { home: 1, fake: i !== real });
      say2('Which one is real?', '#ffc8f4', 24);
      sfx.orb();
    },
    step: (o, m) => m.t > 0.6,
  },
  lowres: {
    start() {
      if (G.spectate) return;
      G.fx.tiny = Math.max(G.fx.tiny, 5); G.fx.wide = 0;
      say2('Switching to 640×480, 16 colours', '#ffffff', 26);
      sfx.error();
    },
    step: (o, m) => m.t > 0.8,
  },
  tear: {
    start() { sfx.zap(); },
    step(o, m) {
      o.glitch = Math.max(0, 0.6 - m.t);
      if (m.t < 0.6) return false;
      o.mt += Math.PI / (0.45 + o.lvl * 0.05);
      o.flash = 1;
      const tx = paddleX();
      fire(o.x + BOSS_W * 0.3, o.y + BOSS_H, tx - 60, 250, { home: 1 });
      fire(o.x + BOSS_W * 0.7, o.y + BOSS_H, tx + 60, 250, { home: 1 });
      return true;
    },
  },
  beam: {
    start(o, m) { m.x = paddleX(); say2('Refreshing display…', '#e6f6ff', 24); },
    step(o, m) {
      if (m.t > 1.1 && m.t < 1.55 && !m.hit && !G.spectate && Math.abs(paddleX() - m.x) < G.paddle.w / 2 + 30) {
        m.hit = 1;
        if (spikes(m.x)) return false;
        G.nr = { phase: 'frozen', t: 0.8 };
        o.clean = false;
        addText(m.x - G.camX, PADDLE_Y - 60, 'Screen refreshed!', '#e6f6ff', 24, true);
        burst(m.x, PADDLE_Y, 18, ['#ffffff', '#bfe9ff'], 'spark');
        sfx.zap();
      }
      if (m.t > 1.1 && !m.snd) { m.snd = 1; sfx.shield(); }
      return m.t > 1.6;
    },
  },
  // Fatal Exception: panics, and in the end throws every bug it has
  dump: {
    start() { say2('Dumping physical memory…', '#cfd8ff', 24); },
    step(o, m) {
      m.n = m.n || 0;
      while (m.n < 10 && m.t > m.n * 0.14) {
        const a = Math.PI * (0.15 + 0.7 * (m.n % 2 ? 1 - m.n / 10 : m.n / 10));
        G.bossOrbs.push({ x: o.x + BOSS_W / 2, y: o.y + BOSS_H, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, r: 9, t: 0, hex: 1, bounce: 1 });
        m.n++;
      }
      return m.n >= 10;
    },
  },
};

function startMove(o, k) {
  if (k === 'medley') { k = MEDLEY[(sr() * MEDLEY.length) | 0]; addText(V.VW / 2, 520, 'Every bug at once!', '#cfd8ff', 22, true); }
  o.mv = { k, t: 0 };
  MOVE[k].start?.(o, o.mv);
}

function runMoves(o, dt) {
  if (o.mv) {
    o.mv.t += dt;
    if (MOVE[o.mv.k].step(o, o.mv, dt)) { o.mv = null; o.orbT = Math.max(o.orbT, 1); }
    return;
  }
  if ((o.mvT -= dt) > 0) return;
  o.mvT = MOVE_GAP[o.ph] * srand(0.85, 1.2);
  startMove(o, sweighted(MOVES[o.kind].filter(([, ph]) => o.ph >= ph).map(([k, , w]) => [k, w])));
}

/** How each boss moves: lagoon lags, the update follows you, Bliss sways and dodges, the driver glides, the BSOD trembles. */
function move(o, dt, k, ease, range) {
  const back = Math.exp(-dt * 2.5);
  o.kx = (o.kx || 0) * back; o.ky = (o.ky || 0) * back;
  if (o.nrT > 0) return;
  if (o.kind === 'lagoon' && k >= 1 && (o.lag = (o.lag || 0) + dt) < 0.28) return;
  o.lag = 0;
  let x = G.camX + V.VW / 2 - BOSS_W / 2 + Math.sin(o.mt * (0.45 + o.lvl * 0.05)) * range * k;
  if (o.kind === 'house' && k >= 1) {
    const want = Math.max(G.camX + 40, Math.min(G.camX + V.VW - BOSS_W - 40, paddleX() - BOSS_W / 2));
    o.fx = o.fx === undefined ? x : o.fx + (want - o.fx) * (1 - Math.exp(-dt * 0.8));
    x = o.fx;
  }
  o.x = Math.max(G.camX + 10, Math.min(G.camX + V.VW - BOSS_W - 10, x + o.kx));
  o.lift = (o.lift || 0) + ((shielded() ? LIFT : 0) - (o.lift || 0)) * (1 - Math.exp(-dt * 6));
  o.y = -BOSS_H + (TOP + BOSS_H) * ease + Math.sin(o.t * 1.3) * 18 * k + o.ky - o.lift;
}

/** Each boss answers its buttons in character. */
function react(o, i) {
  if (o.kind === 'lagoon' && i === 1) { addText(V.VW / 2, 520, 'You chose to wait…', '#f0f0f0', 22, true); stress(o, 0.35); }
  else if (o.kind === 'house' && i === 1 && o.upd !== undefined) { o.upd = Math.max(0, o.upd - 0.3); addText(V.VW / 2, 520, 'Postponed… for 10 minutes', '#d9ffb0', 22, true); }
  else if (o.kind === 'house' && i === 2) {
    addText(V.VW / 2, 520, '"Never" is not an option.', '#ffd0a0', 24, true);
    const tx = paddleX();
    for (const da of [-90, 0, 90]) fire(o.x + BOSS_W / 2, o.y + BOSS_H, tx + da * 2, 260 + o.lvl * 25);
    if (o.upd !== undefined) o.upd = Math.min(0.95, o.upd + 0.1);
  } else if (o.kind === 'hills' && ++o.hits % 2 === 0) {
    addText(V.VW / 2, 520, 'Not my good side!', '#ffe0f4', 24, true);
    o.pvx = (o.x + BOSS_W / 2 < G.camX + V.VW / 2 ? 1 : -1) * 1500;
  } else if (o.kind === 'orbit' && i === 2) { addText(V.VW / 2, 520, 'PANIC!', '#cfd8ff', 30, true); fan(o, 7, 2.2, 240, { bounce: 1 }); sfx.orb(); }
}

function spinOrb(b, o) {
  const c = center(o), a = b.spin.a + b.t * 3.2;
  b.x = c.x + Math.cos(a) * 250; b.y = c.y + Math.sin(a) * 150;
  if (b.t < b.spin.at) return;
  const dx = paddleX() + srand(-70, 70) - b.x, dy = PADDLE_Y - b.y, d = Math.hypot(dx, dy) || 1;
  const sp = 220 + o.lvl * 20;
  b.vx = dx / d * sp; b.vy = Math.max(sp * 0.35, dy / d * sp);
  b.spin = null;
  b.t = 0;
}

function nagHit(b, o) {
  for (const f of G.fishes) {
    if (!f.launched || Math.abs(f.x - b.x) > b.w / 2 + f.r || Math.abs(f.y - b.y) > b.h / 2 + f.r) continue;
    b.dead = true;
    if (o.upd !== undefined) o.upd = Math.max(0, o.upd - 0.12);
    const pts = addScore(100);
    addText(b.x, b.y - 30, `Remind me later +${pts}`, '#d9ffb0', 20);
    burst(b.x, b.y, 14, ['#ffffff', '#cfe6fb'], 'shard');
    sfx.close();
    return true;
  }
  return false;
}

function acceptNag(b, o) {
  b.dead = true;
  o.upd = Math.min(0.97, (o.upd ?? 0) + 0.3);
  addText(b.x, PADDLE_Y - 50, 'Restart scheduled!', '#ffd0a0', 22);
  burst(b.x, PADDLE_Y, 12, ['#ffffff', '#ffd0a0'], 'spark');
  sfx.error();
}

// ---------- Not Responding: hit a dialog enough and it hangs like a Windows 7 app ----------
const NR_TIME = 3.2, NR_CD = 5;

function stress(o, n, own = true) {
  if (!o || o.nrT > 0 || (o.nrCd || 0) > 0) return;
  o.load = (o.load || 0) + n * (o.kind === 'lagoon' ? 1.4 : 1) * (own ? breed().nr || 1 : 1);
  if (o.load < 1) return;
  o.load = 0;
  o.nrT = o.kind === 'lagoon' ? NR_TIME + 0.6 : NR_TIME;
  o.mv = null; o.glitch = 0; o.vain = 0;
  addText(V.VW / 2, 470, `${o.B.title} is not responding`, '#ffffff', 26, true);
  addText(V.VW / 2, 505, 'Hit it while it hangs: +1 damage', '#d9ffb0', 20, true);
  sfx.error();
}

function updateNr(o, dt) {
  if (o.nrCd > 0) o.nrCd = Math.max(0, o.nrCd - dt);
  o.load = Math.max(0, (o.load || 0) - dt * 0.12);
  if (!(o.nrT > 0)) return;
  o.nrT -= dt;
  if (o.nrT > 0) return;
  o.nrT = 0;
  o.nrCd = NR_CD;
  o.orbT = Math.max(o.orbT, 1.2);
  addText(V.VW / 2, 470, `${o.B.title} is responding again`, '#e6fbff', 22, true);
}

/** 0..1: how far the Windows 7 white-out has faded in. */
export const nrFade = (o) => (o.nrT > 0 ? Math.min(1, Math.max(0, ((o.kind === 'lagoon' ? NR_TIME + 0.6 : NR_TIME) - o.nrT - 0.35) / 0.5)) * Math.min(1, o.nrT / 0.25) : 0);
