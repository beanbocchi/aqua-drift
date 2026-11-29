// Particles, floating score text, and screen shake.
import { G } from './state.js';
import { rand, TAU } from './util.js';
import { settings } from './settings.js';
import { rumble } from './gamepad.js';
import { hush } from './echo.js';

export function burst(x, y, n, colors, kind) {
  if (hush('b' + kind + colors[0], x, y)) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = rand(60, kind === 'spark' ? 420 : 260);
    G.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (kind === 'bubble' ? 80 : 0),
      life: 0, max: rand(0.5, 1.1), size: rand(3, kind === 'shard' ? 10 : 7),
      color: colors[(Math.random() * colors.length) | 0], kind, rot: rand(0, TAU), vr: rand(-10, 10),
    });
  }
}

let hold = 0;
/** A few frames of freeze on a big impact. Solo only: shared worlds never hold their clock. */
export function hitStop(s) {
  if (G.replay || G.mode !== 'solo' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  hold = Math.max(hold, s);
}
export function takeHitStop(dt) {
  if (hold <= 0) return false;
  hold -= dt;
  return true;
}

/** A short vibration on phones, only when the player is using touch. */
export function buzz(ms) {
  if (settings.haptics) rumble(ms);
  if (G.replay || !settings.haptics || !navigator.vibrate || !document.body.classList.contains('touch')) return;
  try { navigator.vibrate(ms); } catch { /* not allowed */ }
}

/** Glass breaking: twinkling glints and a few soap bubbles that shimmer through the rainbow. */
export function glassBurst(x, y, combo = 1) {
  if (hush('glass', x, y)) return;
  const n = Math.min(10, 4 + combo);
  for (let i = 0; i < n; i++) {
    G.particles.push({ x: x + rand(-34, 34), y: y + rand(-16, 16), vx: rand(-30, 30), vy: rand(-50, 10), life: -rand(0, 0.25), max: rand(0.45, 0.8), size: rand(8, 16), kind: 'twinkle', rot: rand(0, TAU), vr: rand(-3, 3), color: '#ffffff' });
  }
  for (let i = 0; i < 3; i++) {
    G.particles.push({ x: x + rand(-24, 24), y: y + rand(-8, 8), vx: rand(-50, 50), vy: rand(-110, -50), life: 0, max: rand(1.2, 1.9), size: rand(7, 13), kind: 'rainbow', rot: rand(0, TAU), vr: 0, color: '#ffffff' });
  }
}

/** The fish hitting the water: ripples on the surface, droplets thrown up and bubbles rising. */
export function splash(x, y) {
  if (hush('splash', x, y)) return;
  for (let i = 0; i < 3; i++) G.particles.push({ x, y, vx: 0, vy: 0, life: -i * 0.14, max: 1.1, size: 44 + i * 14, kind: 'ring', rot: 0, vr: 0, color: '#ffffff' });
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + rand(-0.9, 0.9), s = rand(180, 420);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.5, 0.9), size: rand(3, 6), kind: 'drop', rot: 0, vr: 0, color: ['#ffffff', '#c9f3ff', '#8fe0ff'][i % 3] });
  }
  for (let i = 0; i < 12; i++) {
    G.particles.push({ x: x + rand(-30, 30), y: y + rand(10, 70), vx: rand(-20, 20), vy: rand(-140, -60), life: 0, max: rand(0.9, 1.6), size: rand(3, 8), kind: 'bubble', rot: 0, vr: 0, color: '#ffffff' });
  }
}

/** Puffer's Puff: a shockwave that grows out to the radius it breaks glass in. */
export function puffWave(x, y, r) {
  if (hush('puff', x, y)) return;
  for (let i = 0; i < 2; i++) G.particles.push({ x, y, vx: 0, vy: 0, life: -i * 0.08, max: 0.45 + i * 0.12, size: r * 0.61, kind: 'ring', rot: 0, vr: 0, color: '#ffffff', flat: 1 });
}

/** Wrasse's Zap: lightning bolts, redrawn jagged every frame until they fade. */
export const bolts = [];
export function bolt(x1, y1, x2, y2, w = 1) {
  if (hush('bolt', x2, y2)) return;
  bolts.push({ x1, y1, x2, y2, life: 0, max: 0.38, w });
}

/** The fish's bubble popping: a ring, flung droplets and a few soap-film shards. */
export function popBubble(x, y, r) {
  if (hush('pop', x, y)) return;
  G.particles.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.4, size: r * 1.7, kind: 'ring', rot: 0, vr: 0, color: '#ffffff', flat: 1 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + rand(-0.15, 0.15), s = rand(160, 340);
    G.particles.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0, max: rand(0.35, 0.65), size: rand(2.5, 5), kind: 'drop', rot: 0, vr: 0, color: ['#ffffff', '#c9f3ff', '#8fe0ff'][i % 3] });
  }
  for (let i = 0; i < 4; i++) {
    G.particles.push({ x: x + rand(-r, r) * 0.6, y: y + rand(-r, r) * 0.6, vx: rand(-60, 60), vy: rand(-120, -40), life: 0, max: rand(0.9, 1.4), size: rand(6, 11), kind: 'rainbow', rot: 0, vr: 0, color: '#ffffff' });
  }
}

/** World-space text by default; `screen` text is fixed to the viewport. */
export function addText(x, y, txt, color = '#ffffff', size = 24, screen = false) {
  if (hush('t' + txt, x, y)) return;
  G.texts.push({ x, y, txt, color, size, life: 0, max: screen ? 1.8 : 1.0, screen });
}

/** MSN-style nudge: shakes the whole page, not just the canvas. */
export function nudgeScreen() {
  if (G.replay) return;
  document.body.classList.remove('nudging');
  void document.body.offsetWidth;
  document.body.classList.add('nudging');
  setTimeout(() => document.body.classList.remove('nudging'), 600);
}

export function updateEffects(dt) {
  for (const p of G.particles) {
    p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind !== 'drop') { p.vx *= 1 - dt * 2.2; p.vy *= 1 - dt * 2.2; }
    if (p.kind === 'shard') p.vy += 500 * dt;
    if (p.kind === 'drop') p.vy += 900 * dt;
    if (p.kind === 'bubble') p.vy -= 120 * dt;
    if (p.kind === 'rainbow') { p.vy -= 30 * dt; p.vx *= 1 - dt; }
    p.rot += p.vr * dt;
  }
  G.particles = G.particles.filter((p) => p.life < p.max);
  if (G.particles.length > 600) G.particles.splice(0, G.particles.length - 600);
  for (const tx of G.texts) { tx.life += dt; tx.y -= (tx.screen ? 14 : 40) * dt; }
  G.texts = G.texts.filter((tx) => tx.life < tx.max);
  G.shake = Math.max(0, G.shake - dt * 40);
  for (const b of bolts) b.life += dt;
  for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].life >= bolts[i].max) bolts.splice(i, 1);
}
