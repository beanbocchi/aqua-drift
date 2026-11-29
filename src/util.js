export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
/** Air as O₂: an integer 0–100. */
export const o2 = (v) => `${Math.round(v * 100)} O₂`;
export const smooth = (x) => x * x * (3 - 2 * x);

export function pickWeighted(pool) {
  let sum = 0;
  for (const [, w] of pool) sum += w;
  let r = Math.random() * sum;
  for (const [k, w] of pool) if ((r -= w) <= 0) return k;
  return pool[0][0];
}

// Small deterministic PRNG (mulberry32) for the generated course.
export { rng32 } from '../shared/run.js';

export function rrect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};
