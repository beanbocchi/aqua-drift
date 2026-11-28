// Particles, floating score text, and screen shake.
import { G } from './state.js';
import { rand, TAU } from './util.js';

export function burst(x, y, n, colors, kind) {
  if (G.replay) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = rand(60, kind === 'spark' ? 420 : 260);
    G.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (kind === 'bubble' ? 80 : 0),
      life: 0, max: rand(0.5, 1.1), size: rand(3, kind === 'shard' ? 10 : 7),
      color: colors[(Math.random() * colors.length) | 0], kind, rot: rand(0, TAU), vr: rand(-10, 10),
    });
  }
}

/** World-space text by default; `screen` text is fixed to the viewport. */
export function addText(x, y, txt, color = '#ffffff', size = 24, screen = false) {
  if (G.replay) return;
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
    p.vx *= 1 - dt * 2.2; p.vy *= 1 - dt * 2.2;
    if (p.kind === 'shard') p.vy += 500 * dt;
    if (p.kind === 'bubble') p.vy -= 120 * dt;
    p.rot += p.vr * dt;
  }
  G.particles = G.particles.filter((p) => p.life < p.max);
  if (G.particles.length > 600) G.particles.splice(0, G.particles.length - 600);
  for (const tx of G.texts) { tx.life += dt; tx.y -= (tx.screen ? 14 : 40) * dt; }
  G.texts = G.texts.filter((tx) => tx.life < tx.max);
  G.shake = Math.max(0, G.shake - dt * 40);
}
