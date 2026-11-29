import { VH, ZONE_LEN, PADDLE_Y, AIR_GAIN } from './config.js';
import { G, hooks, sr, srand, breed, freshFx } from './state.js';
import { V } from './view.js';
import { addScore, addAir, destroyObs } from './scoring.js';
import { spawnCapsule, spawnAir, zoneByIdx } from './level.js';
import { burst, addText } from './effects.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { say } from './narrator.js';
import { rand } from './util.js';
import { bossGate } from '../shared/run.js';

export const BOSS_W = 440, BOSS_H = 230, BTN_W = 112, BTN_H = 34;
const TOP = 140, ENTER = 1.2;
const PARRY = 0.2, PARRY_CD = 0.6, REF_SPEED = 640, KID_ID = 100000;

export const btnX = (i) => (BOSS_W - 3 * BTN_W - 32) / 2 + i * (BTN_W + 16);
export const BTN_Y = BOSS_H - BTN_H - 14;

const coop = () => G.mode === 'coop';

export const bossStop = () => (G.bossCleared < G.zoneIdx ? (coop() ? bossGate(G.zoneIdx) : (G.zoneIdx + 1) * ZONE_LEN - V.VW - 60) : Infinity);

const PHASE_TEXT = {
  lagoon: ['aqua_lagoon.exe is not responding', 'Still not responding…'],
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
  if (G.boss) G.boss.flash = 1;
  G.shake = Math.max(G.shake, m.crit ? 6 : 3);
  sfx.close();
}

function spawn() {
  const z = G.zoneIdx, hp = Math.min(18, 8 + z * 2);
  const zone = zoneByIdx(z);
  const B = zone.boss;
  const o = {
    type: 'boss', kind: zone.key, B, x: G.camX + V.VW / 2 - BOSS_W / 2, y: -BOSS_H, w: BOSS_W, h: BOSS_H,
    mov: null, flash: 0, hp, maxHp: hp, lvl: z, target: 1, t: 0, mt: 0, orbT: 2.5, ph: 0,
  };
  G.level.obs.push(o);
  G.boss = o;
  G.bossOrbs = [];
  sfx.error();
  G.shake = Math.max(G.shake, 8);
  say('boss', { force: true });
  if (G.bossCleared < 0) addText(V.VW / 2, 520, 'Press Space or tap as an orb lands to reflect it!', '#fff2a0', 24, true);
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
    type: 'popup', kid: style, x, y, w, h, hp, maxHp: hp, v: 0, mov: null, flash: 1,
    seed: (o.lvl * 131 + ph * 17 + k * 7) % 997, id: coop() ? -(KID_ID + o.lvl * 100 + ph * 10 + k) : 0, ...extra,
  });
  if (style === 'uac') add(0, X + W / 2 - 170, 418, 340, 124, 1, { boss: o.kind });
  else if (style === 'bsod') {
    const n = ph === 1 ? 6 : 8, cols = 4, gap = 14, h = 26;
    const w = Math.min(250, (W - 160) / cols - gap);
    for (let k = 0; k < n; k++) {
      const row = (k / cols) | 0, inRow = Math.min(cols, n - row * cols), c = k % cols;
      const x0 = X + (W - (inRow * w + (inRow - 1) * gap)) / 2;
      add(k, x0 + c * (w + gap), 410 + row * (h + 12), w, h, 1, { line: (o.lvl + k + ph * 3) % 8 });
    }
  } else {
    const tile = style === 'tile';
    const n = tile ? (ph === 1 ? 3 : 4) : (ph === 1 ? 2 : 3);
    const w = tile ? 132 : 176, h = tile ? 84 : 96;
    for (let k = 0; k < n; k++) {
      const cx = X + W * (k + 1) / (n + 1);
      add(k, cx - w / 2, (tile ? 412 : 424) + (k % 2) * 26, w, h, 2, tile ? { sh: 1.6 + k * 0.8 } : { boss: o.kind });
    }
  }
}

let blockAt = -9;
function blocked(o, x, y) {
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

function updateParry(dt) {
  const P = G.paddle;
  P.parry = Math.max(0, (P.parry || 0) - dt);
  P.pcd = Math.max(0, (P.pcd || 0) - dt);
  const f = G.fishes[0];
  if (G.in.launch && P.pcd <= 0 && !G.spectate && f && f.launched) {
    P.parry = PARRY; P.pcd = PARRY_CD;
    P.glow = Math.max(P.glow, 0.5);
  }
}

function reflect(b, o) {
  const P = G.paddle;
  b.ref = 1; b.t = 0;
  b.y = PADDLE_Y - b.r - 1;
  const dx = o.x + BOSS_W / 2 - b.x, dy = o.y + BOSS_H / 2 - b.y, d = Math.hypot(dx, dy) || 1;
  b.vx = dx / d * REF_SPEED; b.vy = dy / d * REF_SPEED;
  P.parry = 0; P.pcd = 0.15; P.glow = 1;
  addText(b.x, PADDLE_Y - 60, 'Parry!', '#bfffd8', 26);
  burst(b.x, PADDLE_Y, 16, ['#ffffff', '#bfffd8', '#5fe39a'], 'spark');
  sfx.shield();
  G.shake = Math.max(G.shake, 4);
}

const overlaps = (b, k) => b.x + b.r > k.x && b.x - b.r < k.x + k.w && b.y + b.r > k.y && b.y - b.r < k.y + k.h;

function stepReflected(b, o, dt) {
  const dx = o.x + BOSS_W / 2 - b.x, dy = o.y + BOSS_H / 2 - b.y, d = Math.hypot(dx, dy) || 1;
  const k = Math.min(1, dt * 4);
  b.vx += (dx / d * REF_SPEED - b.vx) * k; b.vy += (dy / d * REF_SPEED - b.vy) * k;
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.t > 3) { b.dead = true; return; }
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
  if (blocked(o, b.x, b.y + 40)) return;
  o.flash = 1;
  pushUpdate(o);
  addText(b.x, b.y + 60, 'Reflected! -2 HP', '#bfffd8', 24);
  addScore(200);
  sfx.close();
  G.shake = Math.max(G.shake, 7);
  if (coop()) { hooks.bossHit(-2); return; }
  o.hp = Math.max(0, o.hp - 2);
  afterDamage(o);
}

export function updateBoss(dt) {
  if (G.camX < bossStop() - 1) return;
  if (!G.boss) spawn();
  const o = G.boss;
  o.t += dt;
  o.mt = (o.mt || 0) + dt * (o.kind === 'lagoon' ? [1, 1.5, 1.9][o.ph] : 1);
  o.flash = Math.max(0, o.flash - dt * 4);
  if (o.anyKey > 0) o.anyKey = Math.max(0, o.anyKey - dt);
  const k = Math.min(1, o.t / ENTER);
  const ease = 1 - (1 - k) ** 3;
  const range = Math.max(0, V.VW / 2 - BOSS_W / 2 - 70);
  o.x = G.camX + V.VW / 2 - BOSS_W / 2 + Math.sin(o.mt * (0.45 + o.lvl * 0.05)) * range * k;
  o.y = -BOSS_H + (TOP + BOSS_H) * ease + Math.sin(o.t * 1.3) * 18 * k;
  updateParry(dt);

  if (o.upd !== undefined && k >= 1) {
    o.upd += dt / (o.ph >= 2 ? 17 : 24);
    if (o.upd >= 1) { o.upd = 0; forcedRestart(); }
  }
  if (o.boT !== undefined) {
    const was = bossBlackout() === 1;
    o.boT += dt;
    if (was && bossBlackout() !== 1) addText(V.VW / 2, 300, 'Display driver has successfully recovered', '#ffffff', 22, true);
  }

  if (k >= 1 && (o.orbT -= dt) <= 0) {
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
    if (b.sway) b.vx += b.sway * Math.cos(b.t * 2.4) * dt * 2;
    if (b.home && b.y < PADDLE_Y - 140) b.vx += Math.max(-1, Math.min(1, (px + P.w / 2 - b.x) / 200)) * 160 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.bounce && (b.x < G.camX + b.r || b.x > G.camX + V.VW - b.r)) { b.vx = -b.vx; b.x = Math.max(G.camX + b.r, Math.min(G.camX + V.VW - b.r, b.x)); sfx.wall(); }
    if (!G.spectate && b.y + b.r >= PADDLE_Y && b.x >= px - b.r && b.x <= px + P.w + b.r) {
      if (P.parry > 0) { reflect(b, o); continue; }
      b.dead = true;
      G.nr = { phase: 'frozen', t: 0.9 };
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
  if (coop()) { hooks.bossHit(-1); return; }
  o.hp = Math.max(0, o.hp - 1);
  afterDamage(o);
}

export function hitBoss(o, c) {
  if (o.t < ENTER) return;
  const i = [0, 1, 2].find((k) => c.cx >= o.x + btnX(k) - 8 && c.cx <= o.x + btnX(k) + BTN_W + 8);
  if (c.cy < c.oy + o.h - 2 || i === undefined) { sfx.ding(); return; }
  if (blocked(o, c.cx, c.cy + 50)) return;
  const any = o.anyKey > 0;
  const crit = any || i === o.target;
  const team = coop();
  if (team) hooks.bossHit(any ? i + 10 : i);
  else o.hp = Math.max(0, o.hp - (crit ? 3 : 1) * (breed().dmg || 1));
  o.flash = 1;
  pushUpdate(o);
  addAir(team ? AIR_GAIN.bossHit * 2 : crit ? AIR_GAIN.bossHit * 3 : AIR_GAIN.bossHit);
  if (crit && !team) spawnAir(c.cx, c.cy + 20);
  const pts = addScore(team ? 150 : crit ? 300 : 100);
  addText(c.cx, c.cy + 50, crit ? `${o.B.buttons[i]}! Critical +${pts}` : `${o.B.buttons[i]} +${pts}`, crit ? '#fff2a0' : '#ffffff', crit ? 28 : 22);
  burst(c.cx, c.cy, crit ? 26 : 12, ['#ffffff', '#cfefff', '#8fd8ff'], 'shard');
  sfx.close();
  G.shake = Math.max(G.shake, crit ? 9 : 5);
  if (team) return;
  if (crit && !any) {
    let n = i;
    while (n === i) n = (sr() * 3) | 0;
    o.target = n;
  }
  afterDamage(o);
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
  sfx.shatter(8);
  sfx.solved();
  G.shake = 18;
  spawnCapsule(o.x + o.w / 2, o.y + o.h, 1);
  unlock('boss');
  say('bossdown', { force: true });
}
