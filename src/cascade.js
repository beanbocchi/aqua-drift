// A Solitaire-style win cascade: fish bubbles bounce off the floor and leave trails when you set a distance record.
import { img } from './assets.js';
import { sfx } from './audio.js';
import { SKINS } from './config.js';
import { settings } from './settings.js';

const COUNT = 9;
let R = 34;
let run = null;

function sprite(fish, tint) {
  const c = document.createElement('canvas');
  const d = window.devicePixelRatio || 1;
  c.width = c.height = Math.ceil((R * 2 + 4) * d);
  const g = c.getContext('2d');
  g.scale(d, d);
  g.translate(R + 2, R + 2);
  const fill = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
  fill.addColorStop(0, 'rgba(235,252,255,0.9)');
  fill.addColorStop(0.55, 'rgba(120,215,255,0.55)');
  fill.addColorStop(1, 'rgba(20,130,220,0.8)');
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
  if (tint !== 0xffffff) { g.fillStyle = `#${tint.toString(16).padStart(6, '0')}`; g.globalAlpha = 0.45; g.fill(); g.globalAlpha = 1; }
  if (fish) {
    const s = (R * 1.35) / Math.max(fish.width, fish.height);
    g.drawImage(fish, (-fish.width * s) / 2, (-fish.height * s) / 2, fish.width * s, fish.height * s);
  }
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.95)'; g.stroke();
  g.beginPath(); g.ellipse(-R * 0.3, -R * 0.5, R * 0.42, R * 0.2, -0.4, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
  return c;
}

export function stopCascade() {
  if (!run) return;
  const { cv, raf, off } = run;
  run = null;
  cancelAnimationFrame(raf);
  off();
  cv.style.opacity = '0';
  setTimeout(() => cv.remove(), 600);
}

export function cascade(fishKey, alive) {
  stopCascade();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.id = 'cascade';
  const d = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  R = Math.round(Math.max(18, Math.min(34, H * 0.055)));
  cv.width = W * d; cv.height = H * d;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  g.scale(d, d);
  const spr = sprite(img[fishKey], (SKINS.find((k) => k.id === settings.skin) || SKINS[0]).tint), size = R * 2 + 4;
  const floor = H - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sb')) || 40);
  const balls = [];
  let spawned = 0, next = 0, t0 = performance.now(), last = t0;
  const end = () => stopCascade();
  const off = () => { removeEventListener('keydown', end, true); removeEventListener('pointerdown', end, true); };
  addEventListener('keydown', end, true);
  addEventListener('pointerdown', end, true);
  const frame = (now) => {
    if (!run) return;
    if (!alive()) { stopCascade(); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    if (spawned < COUNT && t >= next) {
      const left = spawned % 2 === 1;
      balls.push({ k: spawned, x: left ? W * 0.18 : W * 0.82, y: Math.min(180, H * 0.3), vx: (left ? 1 : -1) * (120 + Math.random() * 260), vy: -60 - Math.random() * 220 });
      spawned++;
      next = t + 0.55;
      sfx.pearl();
    }
    for (const b of balls) {
      if (b.out) continue;
      const steps = Math.ceil((Math.abs(b.vx) + Math.abs(b.vy)) * dt / 8) || 1;
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        b.vy += 1400 * h;
        b.x += b.vx * h; b.y += b.vy * h;
        if (b.y > floor - R) {
          b.y = floor - R;
          if (b.vy > 220) sfx.plink(b.k + (b.hits = (b.hits || 0) + 1), (b.x / W) * 1.6 - 0.8);
          b.vy *= -0.78;
        }
        g.drawImage(spr, b.x - size / 2, b.y - size / 2, size, size);
      }
      if (b.x < -R || b.x > W + R) b.out = true;
    }
    if (spawned === COUNT && balls.every((b) => b.out)) { stopCascade(); return; }
    run.raf = requestAnimationFrame(frame);
  };
  run = { cv, off, raf: requestAnimationFrame(frame) };
}
