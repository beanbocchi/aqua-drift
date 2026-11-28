// Glass fracture geometry, independent of any renderer. A crack is a spider
// web around the impact: radial cracks that kink a little and taper, ring
// segments between neighbouring radials, and a crushed centre. More damage
// means longer radials and more rings.
import { rng32, TAU } from './util.js';

/** Point at distance d along a polyline (clamped to its end). */
function along(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (d <= l) return [x0 + (x1 - x0) * (d / l), y0 + (y1 - y0) * (d / l)];
    d -= l;
  }
  return pts[pts.length - 1];
}

/**
 * Returns { lines: [{ pts: [[x, y]...], w }], chips: [[[x, y]...]], radius }
 * with coordinates relative to the impact point.
 */
export function crackWeb(seed, dmg) {
  const r = rng32(seed);
  const L = 12 + dmg * 13;
  const n = 7 + ((r() * 4) | 0);
  const rays = [];
  for (let i = 0; i < n; i++) {
    let a = (i / n) * TAU + (r() - 0.5) * 0.5;
    const len = L * (0.55 + r() * 0.5);
    const pts = [[0, 0]];
    let x = 0, y = 0;
    for (let s = 0; s < 4; s++) {
      a += (r() - 0.5) * 0.3;
      const step = (len / 4) * (0.8 + r() * 0.4);
      x += Math.cos(a) * step; y += Math.sin(a) * step;
      pts.push([x, y]);
    }
    rays.push({ pts, len });
  }

  const lines = rays.map((ray) => ({ pts: ray.pts, w: 1.3 }));
  // Concentric ring segments, bowed slightly toward the centre.
  const rings = [0.3, 0.58, 0.85].slice(0, Math.min(3, dmg));
  for (const k of rings) {
    for (let i = 0; i < n; i++) {
      if (r() < 0.3) continue;
      const a = rays[i], b = rays[(i + 1) % n];
      const ra = k * L * (0.9 + r() * 0.2), rb = k * L * (0.9 + r() * 0.2);
      if (ra > a.len || rb > b.len) continue;
      const p = along(a.pts, ra), q = along(b.pts, rb);
      const mid = [(p[0] + q[0]) / 2 * 0.88, (p[1] + q[1]) / 2 * 0.88];
      lines.push({ pts: [p, mid, q], w: 0.9 });
    }
  }

  // Crushed centre: a few tiny glass chips.
  const chips = [];
  const cr = 2.5 + dmg * 0.8;
  for (let j = 0; j < 3 + dmg; j++) {
    const a = r() * TAU, d = r() * cr;
    const cx = Math.cos(a) * d, cy = Math.sin(a) * d, s = 1 + r() * 2;
    chips.push([[cx - s, cy - s * 0.4], [cx + s * 0.6, cy - s], [cx + s * 0.3, cy + s * 0.8]]);
  }
  return { lines, chips, radius: L };
}
