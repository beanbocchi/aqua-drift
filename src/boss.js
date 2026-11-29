import { VH, ZONE_LEN, ZONES, PADDLE_Y, AIR_GAIN } from './config.js';
import { G, hooks, sr, srand, breed } from './state.js';
import { V } from './view.js';
import { addScore, addAir } from './scoring.js';
import { spawnCapsule, spawnAir, zoneByIdx } from './level.js';
import { burst, addText } from './effects.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { say } from './narrator.js';
import { rand } from './util.js';
import { bossGate } from '../shared/run.js';

export const BOSS_W = 440, BOSS_H = 230, BTN_W = 112, BTN_H = 34;
const TOP = 140, ENTER = 1.2;

export const btnX = (i) => (BOSS_W - 3 * BTN_W - 32) / 2 + i * (BTN_W + 16);
export const BTN_Y = BOSS_H - BTN_H - 14;

const coop = () => G.mode === 'coop';

export const bossStop = () => (G.bossCleared < G.zoneIdx ? (coop() ? bossGate(G.zoneIdx) : (G.zoneIdx + 1) * ZONE_LEN - V.VW - 60) : Infinity);

/** Co-op: the server says the team closed this zone's dialog. */
export function netBossDown(z) {
  if (G.bossCleared >= z) return;
  if (G.boss && G.boss.lvl === z) defeat(G.boss);
  else G.bossCleared = z;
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
    mov: null, flash: 0, hp, maxHp: hp, lvl: z, target: 1, t: 0, orbT: 2.5,
  };
  G.level.obs.push(o);
  G.boss = o;
  G.bossOrbs = [];
  sfx.error();
  G.shake = Math.max(G.shake, 8);
  say('boss', { force: true });
}

export function updateBoss(dt) {
  if (G.camX < bossStop() - 1) return;
  if (!G.boss) spawn();
  const o = G.boss;
  o.t += dt;
  o.flash = Math.max(0, o.flash - dt * 4);
  const k = Math.min(1, o.t / ENTER);
  const ease = 1 - (1 - k) ** 3;
  const range = Math.max(0, V.VW / 2 - BOSS_W / 2 - 70);
  o.x = G.camX + V.VW / 2 - BOSS_W / 2 + Math.sin(o.t * (0.45 + o.lvl * 0.05)) * range * k;
  o.y = -BOSS_H + (TOP + BOSS_H) * ease + Math.sin(o.t * 1.3) * 18 * k;

  if (k >= 1 && (o.orbT -= dt) <= 0) {
    o.orbT = Math.max(1.1, 2.8 - o.lvl * 0.25);
    const sx = o.x + BOSS_W / 2 + srand(-140, 140), sy = o.y + BOSS_H;
    const tx = G.camX + G.paddle.x + G.paddle.w / 2 + srand(-50, 50);
    const a = Math.atan2(PADDLE_Y - sy, tx - sx), sp = 230 + o.lvl * 25;
    const shot = (da, extra = {}) => G.bossOrbs.push({ x: sx, y: sy, vx: Math.cos(a + da) * sp, vy: Math.max(sp * 0.4, Math.sin(a + da) * sp), r: 15, t: 0, ...extra });
    if (o.kind === 'house') { o.orbT *= 1.7; for (const da of [-0.28, 0, 0.28]) shot(da); }
    else if (o.kind === 'hills') shot(0, { sway: srand(-1, 1) < 0 ? -170 : 170 });
    else if (o.kind === 'aurora') shot(0, { home: 1 });
    else if (o.kind === 'orbit') shot(srand(-0.5, 0.5), { bounce: 1 });
    else shot(0);
    sfx.orb();
  }

  const px = G.camX + G.paddle.x;
  for (const b of G.bossOrbs) {
    b.t += dt;
    if (b.sway) b.vx += b.sway * Math.cos(b.t * 2.4) * dt * 2;
    if (b.home && b.y < PADDLE_Y - 140) b.vx += Math.max(-1, Math.min(1, (px + G.paddle.w / 2 - b.x) / 200)) * 160 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.bounce && (b.x < G.camX + b.r || b.x > G.camX + V.VW - b.r)) { b.vx = -b.vx; b.x = Math.max(G.camX + b.r, Math.min(G.camX + V.VW - b.r, b.x)); sfx.wall(); }
    if (!G.spectate && b.y + b.r >= PADDLE_Y && b.x >= px - b.r && b.x <= px + G.paddle.w + b.r) {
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
  o.flash = 1;
  addText(x, PADDLE_Y - 70, 'Ping! -1 HP', '#d9ffb0', 22);
  sfx.close();
  if (coop()) { hooks.bossHit(-1); return; }
  o.hp = Math.max(0, o.hp - 1);
  if (o.hp <= 0) defeat(o);
}

export function hitBoss(o, c) {
  if (o.t < ENTER) return;
  const i = [0, 1, 2].find((k) => c.cx >= o.x + btnX(k) - 8 && c.cx <= o.x + btnX(k) + BTN_W + 8);
  if (c.cy < c.oy + o.h - 2 || i === undefined) { sfx.ding(); return; }
  const crit = i === o.target;
  const team = coop();
  if (team) hooks.bossHit(i);
  else o.hp = Math.max(0, o.hp - (crit ? 3 : 1) * (breed().dmg || 1));
  o.flash = 1;
  addAir(team ? AIR_GAIN.bossHit * 2 : crit ? AIR_GAIN.bossHit * 3 : AIR_GAIN.bossHit);
  if (crit && !team) spawnAir(c.cx, c.cy + 20);
  const pts = addScore(team ? 150 : crit ? 300 : 100);
  addText(c.cx, c.cy + 50, crit ? `${o.B.buttons[i]}! Critical +${pts}` : `${o.B.buttons[i]} +${pts}`, crit ? '#fff2a0' : '#ffffff', crit ? 28 : 22);
  burst(c.cx, c.cy, crit ? 26 : 12, ['#ffffff', '#cfefff', '#8fd8ff'], 'shard');
  sfx.close();
  G.shake = Math.max(G.shake, crit ? 9 : 5);
  if (coop()) return;
  if (crit) {
    let n = i;
    while (n === i) n = (sr() * 3) | 0;
    o.target = n;
  }
  if (o.hp <= 0) defeat(o);
}

function defeat(o) {
  o.dead = true;
  G.boss = null;
  G.bossOrbs = [];
  G.bossCleared = G.zoneIdx;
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
