// The fish-in-a-bubble: creation, collision physics, and the aim-line prediction.
import { FISH_R, BASE_SPEED, PADDLE_Y, PADDLE_H, TRACK_Y, TOOLBAR_H, PADDLE_KEY_SPEED, PILLAR_HP } from './config.js';
import { dashPower, endDash, striking, strikeHit } from './ability.js';
import { G, breed, hooks, allPaddles, primary } from './state.js';
import { V, viewTop } from './view.js';
import { offY, popupClose } from './level.js';
import { destroyObs, addScore, addAir, crackPillar } from './scoring.js';
import { hitBoss, hitUac } from './boss.js';
import { hitDownload, hitScan, hitMonkey } from './web2.js';
import { say } from './narrator.js';
import { burst, addText, buzz, hitStop } from './effects.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { clamp } from './util.js';

export function newFish() {
  return { x: 0, y: 0, vx: 0, vy: 0, breed: G.breed, r: breed().r || FISH_R, speed: BASE_SPEED, launched: false, sq: 0, face: 1, tilt: 0, scale: 1 };
}

/** Rescale velocity to the fish's speed, keeping some vertical motion. */
export function normalizeSpeed(f) {
  const sp = f.speed;
  const m = Math.hypot(f.vx, f.vy) || 1;
  f.vx = f.vx / m * sp; f.vy = f.vy / m * sp;
  const minVy = sp * 0.28;
  if (Math.abs(f.vy) < minVy) {
    f.vy = (f.vy < 0 ? -1 : 1) * minVy;
    f.vx = (f.vx < 0 ? -1 : 1) * Math.sqrt(sp * sp - minVy * minVy);
  }
}

const breakable = (o) => (o.type === 'brick' || o.type === 'popup') && o.kid !== 'uac';
const ceiling = () => (G.mode === 'solo' ? viewTop() : 0) + (G.fx.toolbar > 0 ? TOOLBAR_H : 0);

/** Pure circle-vs-rect test. Returns the contact or null; never mutates. */
function contact(f, o) {
  const oy = o.y + offY(o);
  const cx = clamp(f.x, o.x, o.x + o.w), cy = clamp(f.y, oy, oy + o.h);
  const dx = f.x - cx, dy = f.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 > f.r * f.r) return null;
  let nx, ny, pen;
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = f.r - d;
  } else {
    const l = f.x - o.x, rr = o.x + o.w - f.x, tp = f.y - oy, b = oy + o.h - f.y;
    const m = Math.min(l, rr, tp, b);
    if (m === l) { nx = -1; ny = 0; pen = l + f.r; }
    else if (m === rr) { nx = 1; ny = 0; pen = rr + f.r; }
    else if (m === tp) { nx = 0; ny = -1; pen = tp + f.r; }
    else { nx = 0; ny = 1; pen = b + f.r; }
  }
  return { nx, ny, pen, cx, cy, oy };
}

function reflect(f, c) {
  f.spin = 0;
  f.x += c.nx * c.pen; f.y += c.ny * c.pen;
  const vn = f.vx * c.nx + f.vy * c.ny;
  if (vn < 0) { f.vx -= 2 * vn * c.nx; f.vy -= 2 * vn * c.ny; }
}

/** The boss's top is no shelf: a bubble landing on it heads off the nearer side instead of bouncing in place. */
function offTop(f, o, c) {
  if (o.type !== 'boss' || c.ny > -0.7) return;
  const side = f.x < o.x + o.w / 2 ? -1 : 1, sp = Math.hypot(f.vx, f.vy), min = sp * 0.5;
  if (f.vx * side < min) { f.vx = side * min; f.vy = -Math.sqrt(sp * sp - min * min); }
}

const PUSH = 160;
/** Dialogs give a little when the bubble hits them. */
function shove(o, c) {
  if (o.type !== 'popup' && o.type !== 'boss') return;
  const k = o.type === 'boss' ? 0.8 : 1;
  o.pvx = (o.pvx || 0) - c.nx * PUSH * k;
  o.pvy = (o.pvy || 0) - c.ny * PUSH * k;
}

export function updatePush(dt) {
  const d = Math.exp(-dt * 7);
  for (const o of G.level.obs) {
    if (!o.pvx && !o.pvy) continue;
    if (o.type === 'boss') { o.kx = (o.kx || 0) + o.pvx * dt; o.ky = (o.ky || 0) + o.pvy * dt; }
    else { o.x += o.pvx * dt; o.y += o.pvy * dt; }
    o.pvx *= d; o.pvy *= d;
    if (Math.abs(o.pvx) + Math.abs(o.pvy) < 1) o.pvx = o.pvy = 0;
  }
}

function hitRect(f, o) {
  const c = contact(f, o);
  if (!c) return;
  shove(o, c);
  const dmg = breed().dmg || 1;
  if (striking() && f === primary() && (breakable(o) || o.type === 'boss')) {
    strikeHit(f, o, c.cx, c.cy, c.oy);
    reflect(f, c);
    offTop(f, o, c);
    normalizeSpeed(f);
    return;
  }
  if (breakable(o) && G.fx.pierce > 0) { destroyObs(o, c.oy, 'pierce'); return; }
  const pw = dashPower();
  if (pw > 0 && (breakable(o) || (o.type === 'pillar' && !o.fixed))) {
    if (smash(o, c, pw) && dashPower() > 0) return;
    endDash();
    reflect(f, c);
    normalizeSpeed(f);
    f.sq = 1;
    return;
  }
  reflect(f, c);
  normalizeSpeed(f);
  f.sq = 1;
  endDash();

  if (o.type === 'boss') { offTop(f, o, c); hitBoss(o, c); return; }
  if (o.kid === 'uac') { hitUac(o); return; }
  if (o.type === 'dl') { hitDownload(o, c); return; }
  if (o.type === 'monkey') { hitMonkey(o, c); return; }
  if (o.scan && hitScan(o, c)) return;
  if (o.type === 'pillar' && !o.fixed) { crackPillar(o, c.cx, c.cy, c.oy, dmg); return; }
  if (!breakable(o)) {
    sfx.wall();
    burst(f.x - c.nx * f.r, f.y - c.ny * f.r, 5, ['#ffffff', '#c9f3ff'], 'bubble');
    return;
  }
  if (o.type === 'popup' && !o.kid) {
    const cb = popupClose(o, c.oy);
    if (c.cx >= cb.x - 8 && c.cx <= cb.x + cb.w + 8 && c.cy >= cb.y - 8 && c.cy <= cb.y + cb.h + 8) {
      destroyObs(o, c.oy, 'close');
      return;
    }
  }
  o.hp -= dmg; o.flash = 1;
  if (o.hp <= 0) destroyObs(o, c.oy, 'hit');
  else {
    if (o.id) hooks.brick(o.id, o.hp);
    addScore(10);
    if (o.type === 'popup') sfx.ding(); else if (o.plastic) sfx.plastic(); else sfx.clink();
  }
}

let closeAt = -9;
/** Caught on the very edge of the thumb: a little fanfare, nothing else. */
function closeCall(x) {
  if (G.replay || G.t - closeAt < 4) return;
  closeAt = G.t;
  addText(x, PADDLE_Y - 46, 'Close call!', '#fff2a0', 22);
  sfx.ding();
}

/** A dash ram: deals what is left of the push and spends it. Returns true when the glass broke. */
function smash(o, c, pw) {
  const dealt = Math.min(pw, o.hp ?? (G.mod.pillarHp || PILLAR_HP));
  G.dashF = Math.max(0, G.dashF - dealt);
  G.shake = Math.max(G.shake, 3 + dealt * 2);
  hitStop(0.03 + dealt * 0.012);
  if (o.type === 'pillar') { crackPillar(o, c.cx, c.cy, c.oy, dealt); return !!o.dead; }
  o.hp -= dealt; o.flash = 1;
  if (o.hp <= 0) { destroyObs(o, c.oy, 'pierce'); return true; }
  if (o.id) hooks.brick(o.id, o.hp);
  addScore(10);
  sfx.clink();
  return false;
}

/** Dolphins and jumping fish toss the bubble upward. */
function hitJumper(f, j) {
  const dx = f.x - j.x, dy = f.y - j.y;
  const dist = Math.hypot(dx, dy), R = j.r + f.r;
  if (dist >= R || dist < 1e-3) return;
  const nx = dx / dist, ny = dy / dist;
  f.x = j.x + nx * R; f.y = j.y + ny * R;
  const vn = f.vx * nx + f.vy * ny;
  if (vn < 0) { f.vx -= 2 * vn * nx; f.vy -= 2 * vn * ny; }
  if (ny < 0.3) f.vy = -Math.abs(f.vy) - f.speed * 0.3;
  normalizeSpeed(f);
  f.sq = 1;
  if (j.cd <= 0) {
    j.cd = 0.5;
    const pts = addScore(75);
    addText(f.x, f.y - 48, (j.kind === 'dolphin' ? 'Dolphin assist! +' : 'Fish assist! +') + pts, '#bff8ff', 22);
    sfx.dolphin();
    burst(j.x, j.y, 10, ['#ffffff', '#bdeaff'], 'bubble');
    unlock('dolphin');
  }
}

/**
 * The run scrolls on its own, so the screen is the play box. The left edge is
 * the current: it bounces the bubble forward. A pillar that pins the bubble
 * against it shatters instead of crushing the fish.
 */
function screenWalls(f) {
  const left = G.camX, right = G.camX + V.VW;
  if (f.x + f.r > right) { f.x = right - f.r; f.vx = -Math.abs(f.vx); f.sq = 1; f.spin = 0; sfx.wall(); }
  if (f.x - f.r >= left) return;
  f.x = left + f.r;
  f.vx = Math.abs(f.vx);
  f.sq = 1;
  f.spin = 0;
  sfx.wall();
  for (const o of G.level.obs) {
    if (o.dead || o.type !== 'pillar' || o.x > f.x + f.r || o.x + o.w < f.x - f.r) continue;
    if (!contact(f, o)) continue;
    for (const p of G.level.obs) if (p.type === 'pillar' && p.x === o.x) { p.dead = true; if (p.id) hooks.brick(p.id, 0); }
    burst(o.x + o.w / 2, f.y, 40, ['#ffffff', '#cfefff', '#8fd8ff'], 'shard');
    sfx.shatter(5);
    G.shake = Math.max(G.shake, 10);
    G.combo = 0;
    addText(f.x + 40, f.y - 50, 'Pillar shattered!', '#ffffff', 26);
    unlock('pillar');
    say('pillar', { cooldown: 40000 });
    break;
  }
}

/** A moving scrollbar cuts the bubble: it leaves angled with the swipe and keeps curving that way for a moment. */
const CUT = 0.38, SPIN = 520, SPIN_FADE = 2.2;

function curve(f, dt) {
  if (!f.spin) return;
  f.vx += f.spin * SPIN * dt;
  normalizeSpeed(f);
  f.spin *= Math.exp(-dt * SPIN_FADE);
  if (Math.abs(f.spin) < 0.03) f.spin = 0;
}

export function stepFish(f, dt) {
  curve(f, dt);
  f.x += f.vx * dt; f.y += f.vy * dt;

  // The top of the browser is a real wall (lowered by the troll toolbar).
  const ceil = ceiling();
  if (f.y - f.r < ceil) {
    f.y = ceil + f.r;
    f.vy = Math.abs(f.vy);
    f.sq = 1;
    f.spin = 0;
    sfx.wall();
  }

  for (const o of G.level.obs) {
    if (o.dead || o.ghost) continue;
    if (o.x > f.x + f.r + 2 || o.x + o.w < f.x - f.r - 2) continue;
    hitRect(f, o);
  }
  for (const j of G.level.jumpers) hitJumper(f, j);
  screenWalls(f);

  let over = false, touched = false;
  for (const P of allPaddles()) {
    const r = thumbHit(f, P);
    over = over || r & 1; touched = touched || r & 2;
  }
  if (touched) screenWalls(f);
  // Safety Net: catches the first fish that falls past every thumb, then tears.
  if (!touched && G.fx.net > 0 && f.vy > 0 && !over && f.y + f.r >= TRACK_Y - 6) {
    f.y = TRACK_Y - 6 - f.r;
    f.vy = -Math.abs(f.vy);
    normalizeSpeed(f);
    f.sq = 1;
    G.fx.net = 0;
    sfx.shield();
    addText(f.x, TRACK_Y - 50, 'Caught by the net!', '#bff8ea', 24);
    burst(f.x, TRACK_Y - 6, 22, ['#ffffff', '#9ff5e4', '#14c9a6'], 'spark');
  }
}

/**
 * A scrollbar thumb is a solid box. Landing on its top bounces with aim and cut;
 * anything already level with it only gets knocked sideways, never lifted on top.
 * Returns bit 1 when the fish is over this thumb and bit 2 when it touched it.
 */
function thumbHit(f, P) {
  const pw = P.w;
  const px = G.camX + P.x;
  const overPaddle = f.x >= px - f.r * 0.7 && f.x <= px + pw + f.r * 0.7;
  const top = PADDLE_Y, bot = PADDLE_Y + PADDLE_H;
  let nx = f.x - clamp(f.x, px, px + pw), ny = f.y - clamp(f.y, top, bot);
  let d = Math.hypot(nx, ny), depth = f.r - d;
  if (d === 0) {
    const out = [[f.x - px, -1, 0], [px + pw - f.x, 1, 0], [bot - f.y, 0, 1]];
    if (f.y - top <= 2) out.push([f.y - top, 0, -1]);
    const [pen, ox, oy] = out.reduce((a, b) => (b[0] < a[0] ? b : a));
    nx = ox; ny = oy; d = 1; depth = pen + f.r;
  } else { nx /= d; ny /= d; }
  const touching = depth > 0;
  if (touching && ny < -0.7 && f.vy > 0) {
    const hit = clamp((f.x - (px + pw / 2)) / (pw / 2 + f.r * 0.4), -1, 1);
    const cut = clamp((P.v || 0) / PADDLE_KEY_SPEED, -1.2, 1.2);
    const a = clamp(hit + cut * CUT, -1.15, 1.15);
    f.vx = Math.sin(a) * f.speed;
    f.vy = -Math.cos(a) * f.speed;
    const B = breed();
    f.spin = Math.abs(cut) > 0.15 ? clamp(cut * (B.spin || 1), -1.6, 1.6) : 0;
    if (Math.abs(cut) > 0.6) {
      burst(f.x, PADDLE_Y, 10, ['#ffffff', '#d6f6ff'], 'spark');
      if (B.cutAir) { addAir(B.cutAir); addText(f.x, PADDLE_Y - 36, 'Static +air', '#fff6a0', 18); }
    }
    f.y = Math.min(f.y, PADDLE_Y - f.r);
    f.sq = 1;
    P.glow = 1;
    if (Math.abs(hit) > 0.93) closeCall(f.x);
    G.airHits = 0;
    sfx.paddle(hit, G.combo || 0);
    buzz(8);
    burst(f.x, PADDLE_Y, 6, ['#ffffff', '#bde6fd'], 'bubble');
  } else if (touching && ny >= -0.7) {
    f.x += nx * depth; f.y += ny * depth;
    const rel = (f.vx - (P.v || 0)) * nx + f.vy * ny;
    if (rel < 0) {
      f.vx -= 2 * rel * nx; f.vy -= 2 * rel * ny;
      normalizeSpeed(f);
      f.spin = 0;
      f.sq = 1;
      sfx.wall();
      burst(f.x - nx * f.r, f.y - ny * f.r, 6, ['#ffffff', '#bde6fd'], 'bubble');
    }
  }
  return (overPaddle ? 1 : 0) | (touching ? 2 : 0);
}

/**
 * Side-effect-free trajectory for the launch aim line: reflects off the
 * ceiling, screen edges, pillars, bricks and pop-ups (without damaging them).
 */
export function predictPath(x, y, angle, r, maxBounces = 2, maxLen = 1100) {
  const p = { x, y, vx: Math.cos(angle), vy: Math.sin(angle), r };
  const pts = [{ x, y }];
  const hits = [];
  const ceil = ceiling();
  const STEP = 6;
  let len = 0, bounces = 0;
  while (len < maxLen && bounces <= maxBounces) {
    p.x += p.vx * STEP; p.y += p.vy * STEP; len += STEP;
    let bounced = false;
    if (p.y - r < ceil) { p.y = ceil + r; p.vy = Math.abs(p.vy); bounced = true; }
    if (p.x + r > G.camX + V.VW) { p.x = G.camX + V.VW - r; p.vx = -Math.abs(p.vx); bounced = true; }
    if (p.x - r < G.camX) { p.x = G.camX + r; p.vx = Math.abs(p.vx); bounced = true; }
    for (const o of G.level.obs) {
      if (o.dead || o.ghost || o.x > p.x + r + 2 || o.x + o.w < p.x - r - 2) continue;
      const c = contact(p, o);
      if (!c) continue;
      reflect(p, c);
      bounced = true;
      if (breakable(o)) hits.push(o);
      break;
    }
    if (len % 18 === 0) pts.push({ x: p.x, y: p.y });
    if (bounced) { bounces++; pts.push({ x: p.x, y: p.y, bounce: true }); }
    if (p.y > PADDLE_Y) break;
  }
  return { pts, hits };
}
