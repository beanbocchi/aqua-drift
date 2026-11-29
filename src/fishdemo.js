// A tiny looping scene in the fish tooltip that acts out the fish's ability.
import { FISH, FISH_IMG } from './config.js';

const W = 228, H = 104, TY = H - 12, TAU = Math.PI * 2;
const imgs = {};
const img = (id) => imgs[id] || (imgs[id] = Object.assign(new Image(), { src: `assets/${FISH_IMG[id]}.png` }));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const mix = (a, b, k) => a + (b - a) * k;
/** Position along a list of [time, x, y] keys, eased between them. */
function path(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) {
    const [t1, x1, y1] = keys[i], [t0, x0, y0] = keys[i - 1];
    if (t <= t1) { const k = ease((t - t0) / (t1 - t0)); return [mix(x0, x1, k), mix(y0, y1, k)]; }
  }
  return keys[keys.length - 1].slice(1);
}

let c = null, T = 0;

function rr(x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

function scene() {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#d9f7ff'); g.addColorStop(0.55, '#7fd6f5'); g.addColorStop(1, '#3fb3e6');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 6; i++) {
    const x = (i * 47 + 13) % W, y = H - ((T * 18 + i * 31) % (H + 10));
    c.beginPath(); c.arc(x, y, 1.5 + (i % 3), 0, TAU); c.fill();
  }
  c.fillStyle = 'rgba(0,60,110,0.12)'; c.fillRect(0, TY - 3, W, 14);
}

function thumb(x, tint = '#2f9dff', fill = -1, w = 54, glow = 0) {
  const y = TY - 1, h = 9;
  if (glow > 0) { c.shadowColor = `rgba(255,255,200,${glow})`; c.shadowBlur = 10; }
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#bfe8ff'); g.addColorStop(1, tint);
  rr(x - w / 2, y, w, h, 4); c.fillStyle = g; c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = 'rgba(10,70,130,0.6)'; c.lineWidth = 1; c.stroke();
  if (fill >= 0) { rr(x - w / 2 + 2, y + 2, (w - 4) * clamp01(fill), h - 4, 2); c.fillStyle = fill < 0.35 ? '#ff9a4a' : '#29b6ff'; c.fill(); }
}

function shards(x, y, age) {
  if (age > 0.7) return;
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + x * 0.13, s = 38 + ((x * 7 + i * 13) % 30);
    const px = x + Math.cos(a) * s * age, py = y + Math.sin(a) * s * age + 150 * age * age;
    c.fillStyle = `rgba(255,255,255,${1 - age / 0.7})`;
    c.beginPath(); c.moveTo(px, py - 3); c.lineTo(px + 3, py + 2); c.lineTo(px - 2, py + 2); c.fill();
  }
}

function brick(x, y, at = Infinity) {
  if (T >= at) { shards(x, y, T - at); return; }
  const g = c.createLinearGradient(0, y - 7, 0, y + 7);
  g.addColorStop(0, 'rgba(235,252,255,0.9)'); g.addColorStop(1, 'rgba(110,205,245,0.65)');
  rr(x - 14, y - 7, 28, 14, 3); c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1; c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(x - 10, y - 4, 20, 1.5);
}

function fish(id, x, y, s = 1, face = 1, a = 1) {
  const r = 13;
  c.save(); c.globalAlpha *= a; c.translate(x, y); c.scale(s, s);
  const g = c.createRadialGradient(-4, -5, 1, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,0.65)'); g.addColorStop(1, 'rgba(170,235,255,0.25)');
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = g; c.fill();
  const im = img(id);
  if (im.complete && im.naturalWidth) { const w = 22, h = w * im.naturalHeight / im.naturalWidth; c.save(); c.scale(face, 1); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore(); }
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.2; c.stroke();
  c.beginPath(); c.arc(0, 0, r - 3, -2.6, -1.7); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; c.stroke();
  c.restore();
}

function ring(x, y, r, a, color = '255,255,255', lw = 2) {
  if (a <= 0) return;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.strokeStyle = `rgba(${color},${a})`; c.lineWidth = lw; c.stroke();
}

function text(s, x, y, age, color = '#ffffff', life = 0.9) {
  if (age < 0 || age > life) return;
  c.font = '700 12px "Segoe UI", system-ui, sans-serif'; c.textAlign = 'center';
  c.globalAlpha = 1 - age / life;
  c.lineWidth = 3; c.strokeStyle = 'rgba(0,60,110,0.6)'; c.strokeText(s, x, y - age * 18);
  c.fillStyle = color; c.fillText(s, x, y - age * 18);
  c.globalAlpha = 1;
}

function bolt(x1, y1, x2, y2, a) {
  if (a <= 0) return;
  const n = 9, seed = Math.floor(T * 24);
  c.beginPath(); c.moveTo(x1, y1);
  for (let i = 1; i < n; i++) {
    const k = i / n, j = Math.sin(seed * 12.9 + i * 78.2) * 7;
    c.lineTo(mix(x1, x2, k) - (y2 - y1) / 200 * j, mix(y1, y2, k) + j);
  }
  c.lineTo(x2, y2);
  c.strokeStyle = `rgba(150,235,255,${a})`; c.lineWidth = 5; c.stroke();
  c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 2; c.stroke();
}

function lines(x, y, a) {
  c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 1.5;
  for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(x - 16, y + i * 6); c.lineTo(x - 40, y + i * 6); c.stroke(); }
}

function brackets(x, y, a, s = 1) {
  if (a <= 0) return;
  const w = 18 * s, h = 11 * s, l = 5;
  c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 2;
  c.shadowColor = 'rgba(80,220,255,0.9)'; c.shadowBlur = 6;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    c.beginPath(); c.moveTo(x + sx * w, y + sy * (h - l)); c.lineTo(x + sx * w, y + sy * h); c.lineTo(x + sx * (w - l), y + sy * h); c.stroke();
  }
  c.shadowBlur = 0;
}

function capsule(x, y, color) {
  rr(x - 9, y - 5, 18, 10, 5); c.fillStyle = color; c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1; c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x - 6, y - 3, 12, 2);
}

const MATES = ['#ff8a2a', '#4fcf3a'];

/** One per ability: draw the scene at time T (seconds, looping every `len`). */
const DEMOS = {
  hover: { len: 2.8, at: 1.3, draw(id) {
    const [x, y] = path([[0, 50, 78], [0.8, 112, 50], [1.9, 112, 50], [2.3, 176, 24], [2.8, 176, 24]], T);
    brick(176, 16, 2.3); brick(60, 22);
    thumb(50);
    const hold = T > 0.8 && T < 1.9;
    if (hold) { ring(x, y, 17 + Math.sin(T * 14) * 1.5, 0.8); ring(x, y, 22, 0.35); }
    fish(id, x, y, 1, 1, T > 2.3 ? 1 - (T - 2.3) / 0.5 : 1);
  } },
  puff: { len: 2.6, at: 1.1, draw(id) {
    const [x, y] = path([[0, 112, 84], [0.9, 112, 50]], T);
    const near = [[80, 32], [146, 32], [80, 66], [146, 66], [112, 18]];
    for (const [bx, by] of near) brick(bx, by, 1 + Math.hypot(bx - 112, by - 50) / 52 * 0.3);
    brick(204, 20);
    thumb(112);
    const k = T > 1 && T < 1.5 ? Math.sin(Math.PI * (T - 1) / 0.5) : 0;
    if (k > 0) {
      c.fillStyle = 'rgba(255,242,192,0.95)';
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU, r0 = 12 * (1 + 0.35 * k), r1 = r0 + 9 * k;
        c.beginPath(); c.moveTo(x + Math.cos(a - 0.12) * r0, y + Math.sin(a - 0.12) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.lineTo(x + Math.cos(a + 0.12) * r0, y + Math.sin(a + 0.12) * r0); c.fill();
      }
    }
    if (T > 1) ring(x, y, Math.min(52, (T - 1) / 0.3 * 52), 1 - clamp01((T - 1) / 0.6), '255,255,255', 3);
    fish(id, x, y, 1 + 0.35 * k);
    text('Puff!', x, y - 24, T - 1.05, '#fff2a0');
  } },
  dash: { len: 1.7, at: 0.85, draw(id) {
    const x = T < 0.5 ? 46 : T < 0.7 ? 46 - ease((T - 0.5) / 0.2) * 10 : T < 1.05 ? mix(36, 214, (T - 0.7) / 0.35) : 214;
    for (const bx of [104, 136, 168]) brick(bx, 50, 0.7 + (bx - 36) / 178 * 0.35);
    brick(150, 22);
    thumb(60);
    if (T > 0.7 && T < 1.05) lines(x, 50, 0.8);
    const a = T < 0.2 ? T / 0.2 : T > 1.05 ? 0 : 1;
    fish(id, x, 50, 1, 1, a);
    text('Dash!', 46, 30, T - 0.5, '#fff2a0', 0.6);
  } },
  zap: { len: 2.6, at: 0.95, draw(id) {
    const x = 44, y = 56;
    for (const [bx, at] of [[112, 0.85], [162, 0.88], [208, 0.91]]) brick(bx, y, at);
    brick(136, 24, 1.15);
    thumb(60);
    bolt(x + 14, y, W, y, T > 0.8 ? 1 - clamp01((T - 0.8) / 0.4) : 0);
    bolt(162, y, 136, 24, T > 1.1 ? 1 - clamp01((T - 1.1) / 0.3) : 0);
    fish(id, x, y, 1, 1, T < 0.25 ? T / 0.25 : T > 2.3 ? 1 - (T - 2.3) / 0.3 : 1);
    text('Zap!', x, y - 22, T - 0.82, '#bff4ff');
  } },
  strike: { len: 3, at: 0.75, draw(id) {
    const [x, y] = path([[0, 44, 78], [0.75, 70, 64], [0.9, 118, 40], [1.35, 128, 46], [1.5, 182, 24], [2.6, 196, 14]], T);
    brick(118, 40, 0.9); brick(182, 24, 1.5); brick(196, 72);
    thumb(44);
    brackets(118, 40, T > 0.1 && T < 0.9 ? 0.6 + 0.4 * Math.sin(T * 16) : 0, 1 + Math.max(0, 0.3 - T) * 2);
    brackets(182, 24, T > 1 && T < 1.5 ? 1 : 0);
    if (T > 0.9 && T < 1.5) { c.beginPath(); c.arc(x, y, 34, -1.6, 0.2); c.strokeStyle = `rgba(160,240,255,${0.7 - (T - 0.9)})`; c.lineWidth = 3; c.stroke(); }
    if ((T > 0.75 && T < 0.9) || (T > 1.35 && T < 1.5)) lines(x, y, 0.7);
    fish(id, x, y, 1, 1, T > 2.4 ? 1 - (T - 2.4) / 0.6 : 1);
    text('Chain ×2', 182, 46, T - 1.5, '#bff4ff');
  } },
  bless: { len: 2.8, at: 1.3, draw(id) {
    const fills = [0.55, mix(0.25, 0.6, ease((T - 1) / 0.5)), mix(0.3, 0.65, ease((T - 1) / 0.5))];
    const y = T < 0.6 ? 56 : T < 1 ? 56 - ease((T - 0.6) / 0.4) * 18 : 38 + ease((T - 1) / 1.2) * 18;
    thumb(114, '#2f9dff', fills[0]); thumb(40, MATES[0], fills[1]); thumb(188, MATES[1], fills[2]);
    if (T > 0.6 && T < 1.2) { ring(114, y, 18, 0.7, '255,240,190'); ring(114, y, 24, 0.35, '255,240,190'); }
    fish(id, 114, y);
    text('+15 O₂', 40, TY - 8, T - 1, '#bff4ff', 1.1);
    text('+15 O₂', 188, TY - 8, T - 1, '#bff4ff', 1.1);
  } },
  wish: { len: 2.8, at: 1.3, draw(id) {
    const xs = [40, 114, 188], tints = [MATES[0], '#2f9dff', MATES[1]];
    xs.forEach((x, i) => {
      const k = clamp01((T - 0.8 - i * 0.1) / 0.8), got = k >= 1;
      thumb(x, tints[i], -1, 54, got ? Math.max(0, 1 - (T - 1.6 - i * 0.1) * 2) : 0);
      if (T > 0.8 && !got) capsule(mix(114, x, k), mix(36, TY - 4, k * k), '#5fd12e');
    });
    if (T > 0.5 && T < 1) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + T * 6; c.fillStyle = '#fff6b0'; c.fillRect(114 + Math.cos(a) * 20 - 1.5, 30 + Math.sin(a) * 20 - 1.5, 3, 3); }
    fish(id, 114, 30);
    text('Wish!', 150, 34, T - 0.55, '#fff2a0');
  } },
  twin: { len: 2.8, at: 1.3, draw(id) {
    const at = (k) => [mix(28, 210, k), mix(80, 26, k) + Math.sin(k * 7) * 6];
    const k = clamp01(T / 2.2), [x, y] = at(k);
    brick(104, 46, 0.95); brick(150, 52, 1.35); brick(160, 26, 1.4);
    thumb(40);
    const s = ease((T - 0.4) / 0.3);
    if (s > 0) for (const d of [-1, 1]) { const [bx, by] = at(Math.max(0, k - 0.06)); c.save(); c.globalAlpha = 0.9; fish(id, bx - 4, by + d * 18, 0.6 * s); c.restore(); }
    fish(id, x, y, 1, 1, T > 2.2 ? 1 - (T - 2.2) / 0.6 : 1);
  } },
  peek: { len: 3.2, at: 1.4, draw(id) {
    const slow = T > 0.8 && T < 2.4;
    const tt = T < 0.8 ? T : T < 2.4 ? 0.8 + (T - 0.8) * 0.25 : 1.2 + (T - 2.4);
    const u = (tt * 0.9) % 1, x = mix(40, 190, u), y = 78 - Math.abs(Math.sin(u * Math.PI * 2)) * 36;
    brick(70, 20); brick(114, 20); brick(158, 20);
    thumb(x);
    if (slow) {
      const a = Math.min(1, (T - 0.8) * 4, (2.4 - T) * 4);
      c.fillStyle = `rgba(90,140,255,${0.18 * a})`; c.fillRect(0, 0, W, H);
      ring(x, y, 18, 0.6 * a, '200,220,255'); ring(x, y, 26, 0.3 * a, '200,220,255');
    }
    fish(id, x, y);
    text('Slow…', 114, 40, T - 0.85, '#dfe8ff', 1.2);
  } },
  crunch: { len: 2.8, at: 1, draw(id) {
    const [x, y] = path([[0, 40, 82], [1.6, 196, 10]], T), [x2, y2] = path([[0, 190, 82], [1.6, 30, 18]], T);
    brick(84, 62, 0.45); brick(118, 46, 0.8); brick(152, 30, 1.15); brick(142, 62, 0.45); brick(98, 34, 0.95);
    thumb(40); thumb(190, MATES[0]);
    const chomp = 1 + Math.max(0, Math.sin(T * 22)) * 0.08;
    fish(id, x2, y2, 0.9, -1, 0.55);
    fish(id, x, y, chomp, 1, T > 1.6 ? 1 - (T - 1.6) / 0.5 : 1);
  } },
};

let raf = 0, t0 = 0;
/** A canvas for the tooltip, playing this fish's demo until stopDemo(). */
export function startDemo(id) {
  stopDemo();
  const F = FISH[id], d = DEMOS[F && F.ab];
  if (!d) return null;
  const el = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
  el.className = 'fi-demo';
  el.width = W * dpr; el.height = H * dpr;
  el.style.width = `${W}px`; el.style.height = `${H}px`;
  const draw = () => {
    c = el.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    scene();
    d.draw(id);
  };
  img(id);
  if (calm.matches) { T = d.at; draw(); img(id).onload = draw; return el; }
  t0 = performance.now();
  const loop = (now) => { T = ((now - t0) / 1000) % d.len; draw(); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  return el;
}

export function stopDemo() { cancelAnimationFrame(raf); raf = 0; }
