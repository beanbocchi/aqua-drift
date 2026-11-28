// Living details layered over the zone photos: turbines, seeds and butterflies on the hills,
// fish schools in the lagoon, rain on the household window and Vista-style ribbons in the aurora.
import { Container, Sprite, Graphics } from 'pixi.js';
import { rng32, TAU } from '../util.js';
import { baked } from './bake.js';

const mod = (a, n) => ((a % n) + n) % n;
const R = rng32(777);
const pick = (n, f) => Array.from({ length: n }, f);

export function turbines(W, H, baseY = H * 0.5) {
  const c = new Container();
  const list = pick(4, (_, i) => ({ u: i / 4 + R() * 0.12, s: 0.7 + R() * 0.5, ph: R() * TAU, sp: 0.8 + R() * 0.6 }));
  const parts = list.map(() => {
    const pole = new Graphics(), rotor = new Graphics();
    c.addChild(pole, rotor);
    return { pole, rotor };
  });
  const span = W * 1.6;
  return {
    root: c,
    update(cam, t) {
      list.forEach((tb, i) => {
        const { pole, rotor } = parts[i];
        const h = H * 0.22 * tb.s, x = mod(tb.u * span - cam * 0.05, span) - W * 0.3, base = baseY;
        const top = base - h;
        pole.clear()
          .poly([x - h * 0.018, base, x + h * 0.018, base, x + h * 0.008, top, x - h * 0.008, top]).fill({ color: 0xf4fbff, alpha: 0.92 })
          .roundRect(x - h * 0.03, top - h * 0.018, h * 0.07, h * 0.036, h * 0.015).fill({ color: 0xffffff });
        rotor.clear();
        const a0 = t * tb.sp + tb.ph, L = h * 0.42;
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * TAU) / 3, ca = Math.cos(a), sa = Math.sin(a), w = h * 0.016;
          rotor.poly([x - sa * w, top + ca * w, x + ca * L, top + sa * L, x + sa * w, top - ca * w]).fill({ color: 0xffffff, alpha: 0.95 });
        }
        rotor.circle(x, top, h * 0.014).fill({ color: 0xd8e8f4 });
      });
    },
  };
}

export function seeds(W, H) {
  const r = Math.max(5, H * 0.012);
  const tex = baked(`seed:${Math.round(r)}`, r * 2.4, r * 3.4, (g) => {
    g.translate(r * 1.2, r * 1.2);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(0.6, r * 0.06);
    for (let k = 0; k < 14; k++) {
      const a = -Math.PI + (k / 13) * Math.PI;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.9); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(0, -r * 0.2, r, r * 0.55, 0, Math.PI, 0); g.fill();
    g.strokeStyle = 'rgba(240,240,220,0.9)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, r * 1.7); g.stroke();
    g.fillStyle = '#c9b48a'; g.beginPath(); g.ellipse(0, r * 1.9, r * 0.12, r * 0.28, 0, 0, TAU); g.fill();
  }, { res: 1.5 });
  const c = new Container();
  const list = pick(18, () => ({ u: R(), v: 0.15 + R() * 0.6, s: 0.6 + R() * 0.8, ph: R() * TAU, sp: 0.5 + R() }));
  const sprites = list.map(() => { const s = new Sprite(tex); s.anchor.set(0.5, 0.35); return c.addChild(s); });
  const span = W * 1.3;
  return {
    root: c,
    update(cam, t) {
      sprites.forEach((s, i) => {
        const d = list[i];
        s.position.set(mod(d.u * span - cam * 0.15 * d.s - t * 22 * d.sp, span) - W * 0.15, d.v * H + Math.sin(t * 0.8 * d.sp + d.ph) * H * 0.03);
        s.rotation = Math.sin(t * 1.3 + d.ph) * 0.35;
        s.scale.set(d.s);
        s.alpha = 0.55 + 0.35 * d.s;
      });
    },
  };
}

export function butterflies(W, H) {
  const r = Math.max(9, H * 0.026);
  const wing = (color) => baked(`wing:${color}:${Math.round(r)}`, r * 1.2, r * 2, (g) => {
    g.fillStyle = color;
    g.beginPath(); g.ellipse(r * 0.55, r * 0.6, r * 0.55, r * 0.6, -0.4, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(r * 0.45, r * 1.45, r * 0.38, r * 0.45, 0.4, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath(); g.arc(r * 0.6, r * 0.5, r * 0.12, 0, TAU); g.fill();
  }, { res: 1.5 });
  const colors = ['#ffb21f', '#4fb8ff', '#ff7ad1'];
  const c = new Container();
  const list = colors.map((col, i) => {
    const b = new Container();
    const l = new Sprite(wing(col)), rr = new Sprite(wing(col));
    l.anchor.set(1, 0.5); rr.anchor.set(1, 0.5); rr.scale.x = -1;
    const body = new Graphics().roundRect(-r * 0.08, -r * 0.6, r * 0.16, r * 1.2, r * 0.08).fill({ color: 0x3a2a1a });
    b.addChild(l, rr, body);
    c.addChild(b);
    return { b, l, rr, ph: i * 2.1 + R(), u: 0.2 + i * 0.28, v: 0.62 + R() * 0.15 };
  });
  return {
    root: c,
    update(cam, t) {
      for (const f of list) {
        const x = mod(f.u * W * 1.4 - cam * 0.2 + Math.sin(t * 0.35 + f.ph) * W * 0.1, W * 1.4) - W * 0.2;
        const y = f.v * H + Math.sin(t * 0.9 + f.ph * 2) * H * 0.06 + Math.sin(t * 7 + f.ph) * H * 0.006;
        f.b.position.set(x, y);
        f.b.rotation = Math.sin(t * 0.7 + f.ph) * 0.4;
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(t * 11 + f.ph));
        f.l.scale.x = flap; f.rr.scale.x = -flap;
      }
    },
  };
}

export function fishSchools(W, H) {
  const s = Math.max(10, H * 0.022);
  const tex = baked(`schoolfish:${Math.round(s)}`, s * 2.2, s, (g) => {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(s * 0.95, s * 0.5, s * 0.8, s * 0.32, 0, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(s * 1.65, s * 0.5); g.lineTo(s * 2.15, s * 0.12); g.lineTo(s * 2.05, s * 0.5); g.lineTo(s * 2.15, s * 0.88); g.closePath(); g.fill();
  }, { res: 1.5 });
  const c = new Container();
  const schools = pick(3, (_, i) => ({ u: i / 3 + R() * 0.2, v: 0.25 + R() * 0.5, sp: 26 + R() * 30, tint: [0x1d6fa8, 0x2a8fc0, 0x135a8c][i], depth: 0.5 + i * 0.25,
    fish: pick(11, () => ({ dx: (R() - 0.5) * 3.2, dy: (R() - 0.5) * 1.6, ph: R() * TAU })) }));
  const sprites = schools.map((sc) => sc.fish.map(() => { const sp = new Sprite(tex); sp.anchor.set(0.5); sp.tint = sc.tint; return c.addChild(sp); }));
  const span = W * 1.8;
  return {
    root: c,
    update(cam, t) {
      schools.forEach((sc, i) => {
        const cx = mod(sc.u * span - cam * 0.1 * sc.depth - t * sc.sp, span) - W * 0.4;
        const cy = sc.v * H + Math.sin(t * 0.25 + i) * H * 0.06;
        const k = H * 0.045 * sc.depth;
        sc.fish.forEach((f, j) => {
          const sp = sprites[i][j];
          sp.position.set(cx + f.dx * k + Math.sin(t * 1.4 + f.ph) * k * 0.15, cy + f.dy * k + Math.cos(t * 1.1 + f.ph) * k * 0.2);
          sp.scale.set(sc.depth * (1 + Math.sin(t * 9 + f.ph) * 0.04), sc.depth);
          sp.alpha = 0.18 + sc.depth * 0.14;
        });
      });
    },
  };
}

export function rainGlass(W, H) {
  const c = new Container();
  const r = Math.max(3, H * 0.006);
  const tex = baked(`raindrop:${Math.round(r)}`, r * 2.4, r * 3, (g) => {
    const gr = g.createRadialGradient(r * 0.9, r * 1.3, 0, r * 1.2, r * 1.6, r * 1.3);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(210,245,255,0.35)'); gr.addColorStop(1, 'rgba(120,200,240,0.05)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(r * 1.2, 0); g.quadraticCurveTo(r * 2.4, r * 1.8, r * 1.2, r * 3); g.quadraticCurveTo(0, r * 1.8, r * 1.2, 0); g.fill();
  }, { res: 1.5 });
  const drops = pick(26, () => ({ u: R(), v: R(), s: 0.6 + R() * 1.1, sp: R() < 0.4 ? 0.05 + R() * 0.12 : 0, ph: R() * TAU }));
  const trails = new Graphics();
  c.addChild(trails);
  const sprites = drops.map(() => { const s = new Sprite(tex); s.anchor.set(0.5, 0.8); return c.addChild(s); });
  return {
    root: c,
    update(cam, t) {
      trails.clear();
      sprites.forEach((s, i) => {
        const d = drops[i];
        const fall = d.sp ? mod(d.v + t * d.sp * (0.6 + 0.4 * Math.sin(t * 2 + d.ph) ** 2), 1.15) - 0.1 : d.v;
        const x = mod(d.u * W - cam * 0.02, W), y = fall * H * 0.62;
        s.position.set(x, y);
        s.scale.set(d.s);
        s.alpha = 0.7;
        if (d.sp && y > 0) trails.moveTo(x, Math.max(0, y - H * 0.08)).lineTo(x, y - r * d.s * 2).stroke({ width: r * 0.5 * d.s, color: 0xe6fbff, alpha: 0.18 });
      });
    },
  };
}

export function ribbons(W, H) {
  const c = new Container();
  const g = new Graphics();
  g.blendMode = 'add';
  c.addChild(g);
  const bands = [
    { y: 0.32, amp: 0.09, th: 0.07, f: 1.3, sp: 0.18, color: 0x7dffd8, a: 0.13 },
    { y: 0.4, amp: 0.07, th: 0.05, f: 1.8, sp: -0.12, color: 0x9fd8ff, a: 0.12 },
    { y: 0.27, amp: 0.05, th: 0.03, f: 2.6, sp: 0.25, color: 0xd4a8ff, a: 0.1 },
  ];
  const N = 48;
  return {
    root: c,
    update(cam, t) {
      g.clear();
      for (const b of bands) {
        const top = [], bot = [], hi = [];
        for (let i = 0; i <= N; i++) {
          const x = (i / N) * (W + 80) - 40;
          const p = (x / W) * b.f * TAU + t * b.sp + cam * 0.0006;
          const y = H * (b.y + Math.sin(p) * b.amp + Math.sin(p * 0.37 + t * 0.1) * b.amp * 0.6);
          const th = H * b.th * (0.55 + 0.45 * Math.sin(p * 1.7 + t * 0.3));
          top.push(x, y - th / 2); bot.unshift(x, y + th / 2); hi.unshift(x, y - th / 2 + H * 0.004);
        }
        g.poly([...top, ...bot]).fill({ color: b.color, alpha: b.a });
        g.poly([...top, ...hi]).fill({ color: 0xffffff, alpha: b.a * 0.5 });
      }
    },
  };
}
