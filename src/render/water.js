// Underwater light: drifting caustics, soft sun shafts and floating specks with depth.
import { Container, Sprite, TilingSprite } from 'pixi.js';
import { rng32, TAU } from '../util.js';
import { baked } from './bake.js';
import * as art from './art.js';

const mod = (a, n) => ((a % n) + n) % n;
const lite = () => document.body.classList.contains('lite');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const causticTile = () => baked('caustic:192', 192, 192, (g) => art.caustic(g, 192), { res: 1 });

/** Two caustic nets sliding past each other, bright near the surface and fading with depth. */
export function caustics(W, H, { depth = 0.7, alpha = 1 } = {}) {
  const c = new Container(), net = c.addChild(new Container());
  const h = H * depth;
  const layers = [[1.7, 0.4], [2.3, 0.28]].map(([sc, a]) => {
    const s = new TilingSprite({ texture: causticTile(), width: W, height: h });
    s.tileScale.set(sc * H / 720);
    s.alpha = a * alpha;
    s.blendMode = 'add';
    return net.addChild(s);
  });
  const fade = new Sprite(baked(`causticFade:${Math.round(h)}`, 4, h, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, h);
  }, { res: 0.25 }));
  fade.setSize(W, h);
  c.addChild(fade);
  net.mask = fade;
  return {
    root: c,
    update(cam, t) {
      c.visible = !lite();
      if (!c.visible) return;
      const k = calm.matches ? 0.2 : 1;
      layers[0].tilePosition.set(-cam * 0.22 + t * 9 * k, t * 6 * k);
      layers[1].tilePosition.set(-cam * 0.3 - t * 7 * k, t * 11 * k + Math.sin(t * 0.5) * 12);
    },
  };
}

/** Soft-edged god rays that sway and breathe. */
export function sunRays(W, H, { count = 6, alpha = 1 } = {}) {
  const c = new Container();
  const w0b = W * 0.03, rh = H * 0.92, tw = w0b * 4;
  const tex = baked(`softray:${Math.round(W)}:${Math.round(H)}`, tw, rh, (g) => {
    g.beginPath(); g.moveTo(w0b * 1.5, 0); g.lineTo(w0b * 2.5, 0); g.lineTo(tw, rh); g.lineTo(0, rh); g.closePath();
    const across = g.createLinearGradient(0, 0, tw, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)'); across.addColorStop(0.3, 'rgba(255,255,255,0.75)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)'); across.addColorStop(0.7, 'rgba(255,255,255,0.75)'); across.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = across; g.fill();
    g.globalCompositeOperation = 'destination-in';
    const down = g.createLinearGradient(0, 0, 0, rh);
    down.addColorStop(0, 'rgba(255,255,255,0.22)'); down.addColorStop(0.35, 'rgba(255,255,255,0.12)'); down.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = down; g.fillRect(0, 0, tw, rh);
  }, { res: 0.5 });
  const rays = Array.from({ length: count }, () => {
    const s = new Sprite(tex); s.anchor.set(0.5, 0); s.blendMode = 'add'; return c.addChild(s);
  });
  return {
    root: c,
    update(cam, t) {
      rays.forEach((s, i) => {
        const base = (i / count) * W * 1.3 - W * 0.15 - mod(cam * 0.08, W * 0.22);
        const sway = Math.sin(t * 0.3 + i * 1.7) * W * 0.04;
        const w0 = W * (0.03 + (i % 3) * 0.015);
        const d = sway - W * 0.12 + 1.5 * w0;
        s.x = base + sway + w0 / 2;
        s.skew.x = Math.atan(d / rh);
        s.scale.set(w0 / w0b, 1 / Math.cos(s.skew.x));
        s.alpha = alpha * (0.65 + 0.35 * Math.sin(t * 0.55 + i * 2.3) * Math.sin(t * 0.21 + i));
      });
    },
  };
}

/** Marine snow: tiny specks drifting at three depths, so the water reads as a volume. */
export function marineSnow(W, H, n = 70) {
  const R = rng32(2027);
  const r = Math.max(2, H * 0.004);
  const tex = baked(`speck:${Math.round(r)}`, r * 4, r * 4, (g) => {
    const gr = g.createRadialGradient(r * 2, r * 2, 0, r * 2, r * 2, r * 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(225,250,255,0.5)'); gr.addColorStop(1, 'rgba(200,240,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, r * 4, r * 4);
  }, { res: 1 });
  const c = new Container();
  const list = Array.from({ length: n }, () => ({ u: R(), v: R(), z: R(), ph: R() * TAU, sp: 0.4 + R() * 0.8 }));
  const sprites = list.map((p) => {
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    s.scale.set(0.5 + p.z * 1.3);
    s.alpha = 0.18 + p.z * 0.45;
    return c.addChild(s);
  });
  const span = W * 1.2;
  return {
    root: c,
    update(cam, t) {
      c.visible = !lite();
      if (!c.visible) return;
      list.forEach((p, i) => {
        const s = sprites[i];
        s.x = mod(p.u * span - cam * (0.12 + p.z * 0.4) + Math.sin(t * 0.4 * p.sp + p.ph) * 14, span) - W * 0.1;
        s.y = mod(p.v * H * 1.1 + t * (3 + p.z * 7) * p.sp, H * 1.1) - H * 0.05;
      });
    },
  };
}
