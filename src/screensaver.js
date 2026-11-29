// Leave the menu alone for a while and a screensaver takes over: Vista bubbles, ribbons or aurora, in turn.
import { G } from './state.js';
import { unlock } from './achievements.js';
import { settings } from './settings.js';

const IDLE_MS = 30000;
let idleAt = performance.now();
let cv = null, ctx = null, bubbles = [], ribbons = [], stars = [], curtains = [], on = false, fade = 0, last = 0, raf = 0, mode = 'aurora';
const MODES = ['bubbles', 'ribbons', 'aurora'];

function quiet() {
  return settings.saver && G.state === 'menu' && !document.hidden
    && [...document.querySelectorAll('.overlay')].every((o) => o.id === 'menu' || o.classList.contains('hidden'));
}

function spawn(w, h) {
  const n = Math.max(6, Math.min(14, Math.round((w * h) / 120000)));
  bubbles = Array.from({ length: n }, () => {
    const r = 36 + Math.random() * Math.min(110, h * 0.14);
    const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 70;
    return { x: r + Math.random() * (w - 2 * r), y: r + Math.random() * (h - 2 * r), r, vx: Math.cos(a) * s, vy: Math.sin(a) * s, hue: Math.random() * 360, wob: Math.random() * 6 };
  });
}

function spawnRibbons(w, h) {
  ribbons = Array.from({ length: 5 }, (_, i) => ({
    x: Math.random() * w, y: Math.random() * h, a: Math.random() * Math.PI * 2, va: 0,
    hue: (i * 72 + Math.random() * 40) % 360, w: 10 + Math.random() * 14, pts: [],
  }));
}

function ribbonFrame(dt, w, h, t) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = `rgba(0,6,18,${0.92 * fade})`;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const r of ribbons) {
    r.va = Math.max(-2.4, Math.min(2.4, r.va + (Math.random() - 0.5) * dt * 9));
    r.a += r.va * dt;
    r.x += Math.cos(r.a) * 240 * dt; r.y += Math.sin(r.a) * 240 * dt;
    if (r.x < 0 || r.x > w) { r.a = Math.PI - r.a; r.x = Math.max(0, Math.min(w, r.x)); }
    if (r.y < 0 || r.y > h) { r.a = -r.a; r.y = Math.max(0, Math.min(h, r.y)); }
    r.pts.push(r.x, r.y);
    if (r.pts.length > 320) r.pts.splice(0, 2);
    const n = r.pts.length / 2;
    for (let i = 1; i < n; i++) {
      const k = i / n;
      ctx.strokeStyle = `hsla(${(r.hue + k * 60 + t * 20) % 360},95%,60%,${k * 0.5 * fade})`;
      ctx.lineWidth = r.w * (0.3 + k * 0.7);
      ctx.beginPath(); ctx.moveTo(r.pts[i * 2 - 2], r.pts[i * 2 - 1]); ctx.lineTo(r.pts[i * 2], r.pts[i * 2 + 1]); ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255,255,255,${0.35 * fade})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = Math.max(0, n - 40); i < n; i++) ctx[i === Math.max(0, n - 40) ? 'moveTo' : 'lineTo'](r.pts[i * 2], r.pts[i * 2 + 1]);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function strip(hue) {
  const c = document.createElement('canvas');
  c.width = 1; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, `hsla(${hue + 40},100%,70%,0)`);
  gr.addColorStop(0.55, `hsla(${hue + 20},100%,65%,0.35)`);
  gr.addColorStop(0.92, `hsla(${hue},100%,72%,0.9)`);
  gr.addColorStop(1, `hsla(${hue},100%,80%,0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 1, 256);
  return c;
}

function spawnAurora(w, h) {
  stars = Array.from({ length: Math.round((w * h) / 9000) }, () => ({ x: Math.random() * w, y: Math.random() * h * 0.75, r: Math.random() * 1.3 + 0.3, ph: Math.random() * 6.28 }));
  curtains = [[135, 0, 0.46], [165, 2.1, 0.38], [285, 4.2, 0.3]].map(([hue, ph, y]) => ({ img: strip(hue), ph, y }));
}

function auroraFrame(w, h, t) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = fade;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#01040e'); sky.addColorStop(0.7, '#03142a'); sky.addColorStop(1, '#06283a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  for (const s of stars) { ctx.globalAlpha = fade * (0.35 + 0.35 * Math.sin(t * 1.7 + s.ph)); ctx.fillRect(s.x, s.y, s.r, s.r); }
  ctx.globalCompositeOperation = 'lighter';
  const step = Math.max(4, Math.round(w / 260));
  for (const c of curtains) {
    for (let x = 0; x < w; x += step) {
      const base = h * c.y + Math.sin(x * 0.0035 + t * 0.25 + c.ph) * h * 0.12 + Math.sin(x * 0.011 - t * 0.4 + c.ph) * h * 0.035;
      const tall = h * (0.22 + 0.12 * Math.sin(x * 0.006 + t * 0.6 + c.ph));
      const k = 0.35 + 0.65 * Math.max(0, Math.sin(x * 0.017 + t * 1.1 + c.ph) * 0.5 + Math.sin(x * 0.004 - t * 0.3) * 0.5);
      ctx.globalAlpha = fade * k * 0.8;
      ctx.drawImage(c.img, x, base - tall, step, tall);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function start(preview = false) {
  if (on) return;
  on = true;
  const kind = settings.saver ? settings.saverKind : 'cycle';
  mode = MODES.includes(kind) ? kind : MODES[(MODES.indexOf(mode) + 1) % MODES.length];
  fade = 0;
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'saver';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    ctx = cv.getContext('2d');
  }
  size();
  if (mode === 'bubbles') spawn(innerWidth, innerHeight);
  else if (mode === 'ribbons') spawnRibbons(innerWidth, innerHeight);
  else spawnAurora(innerWidth, innerHeight);
  cv.style.display = 'block';
  last = performance.now();
  raf = requestAnimationFrame(frame);
  if (!preview) unlock('saver');
}

function stop() {
  if (!on) return;
  on = false;
  cancelAnimationFrame(raf);
  cv.style.display = 'none';
}

function size() {
  const d = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * d; cv.height = innerHeight * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
}

function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
  if (d >= min || d === 0) return;
  const nx = dx / d, ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
  const ma = a.r * a.r, mb = b.r * b.r;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel > 0) return;
  const j = (2 * rel) / (ma + mb);
  a.vx += j * mb * nx; a.vy += j * mb * ny;
  b.vx -= j * ma * nx; b.vy -= j * ma * ny;
}

function draw(b, t) {
  const { x, y, r } = b;
  const wob = 1 + Math.sin(t * 2.2 + b.wob) * 0.025;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(wob, 2 - wob);
  const body = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
  body.addColorStop(0, 'rgba(255,255,255,0)');
  body.addColorStop(0.72, `hsla(${b.hue},90%,80%,0.06)`);
  body.addColorStop(0.92, `hsla(${b.hue + 60},90%,75%,0.22)`);
  body.addColorStop(1, 'rgba(255,255,255,0.55)');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  if (ctx.createConicGradient) {
    const film = ctx.createConicGradient(t * 0.6 + b.hue, 0, 0);
    for (let i = 0; i <= 6; i++) film.addColorStop(i / 6, `hsla(${(b.hue + i * 60 + t * 40) % 360},100%,70%,${i % 2 ? 0.35 : 0.12})`);
    ctx.strokeStyle = film;
    ctx.lineWidth = r * 0.09;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2); ctx.stroke();
  }
  const hi = ctx.createRadialGradient(-r * 0.38, -r * 0.42, 0, -r * 0.38, -r * 0.42, r * 0.42);
  hi.addColorStop(0, 'rgba(255,255,255,0.85)');
  hi.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hi;
  ctx.beginPath(); ctx.ellipse(-r * 0.36, -r * 0.42, r * 0.36, r * 0.22, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.arc(r * 0.5, r * 0.52, r * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function frame(now) {
  if (!on) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fade = Math.min(1, fade + dt * 0.8);
  const w = innerWidth, h = innerHeight, t = now / 1000;
  if (mode === 'ribbons') { ribbonFrame(dt, w, h, t); raf = requestAnimationFrame(frame); return; }
  if (mode === 'aurora') { auroraFrame(w, h, t); raf = requestAnimationFrame(frame); return; }
  for (const b of bubbles) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
    if (b.x > w - b.r) { b.x = w - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }
    if (b.y > h - b.r) { b.y = h - b.r; b.vy = -Math.abs(b.vy); }
  }
  for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) collide(bubbles[i], bubbles[j]);
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = fade;
  for (const b of bubbles) draw(b, t);
  ctx.globalAlpha = 1;
  raf = requestAnimationFrame(frame);
}

export function previewSaver() { idleAt = performance.now(); start(true); }

export function bindScreensaver() {
  const wake = (e) => {
    idleAt = performance.now();
    if (!on) return;
    stop();
    if (e.type === 'pointerdown' || e.type === 'keydown') { e.preventDefault(); e.stopImmediatePropagation(); eatUntil = performance.now() + 800; }
  };
  let eatUntil = 0;
  for (const ev of ['click', 'pointerup', 'keyup']) window.addEventListener(ev, (e) => {
    if (performance.now() < eatUntil) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true });
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, wake, { capture: true, passive: false });
  window.addEventListener('pointermove', (e) => { if (!on || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) wake(e); }, { capture: true });
  window.addEventListener('resize', () => { if (on) { size(); if (mode === 'aurora') spawnAurora(innerWidth, innerHeight); } });
  setInterval(() => {
    if (!quiet()) { idleAt = performance.now(); return; }
    if (!on && performance.now() - idleAt > IDLE_MS) start();
  }, 1000);
}
