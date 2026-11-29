// Caught air bubbles fly up into the air gauge; the gauge only fills when they land.
import { G, hooks } from './state.js';
import { V, canvas } from './view.js';

const FLY_MS = 720;
let pending = 0;

/** Air the gauge should show: what is still flying has not landed yet. */
export const shownAir = () => Math.max(0, G.air - pending);

function fly(x, y, a) {
  const orb = document.getElementById('airBar');
  const to = orb?.getBoundingClientRect();
  if (!to || !to.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cr = canvas.getBoundingClientRect();
  const x0 = cr.left + V.OX + (x - G.camX) * V.S, y0 = cr.top + V.OY + y * V.S;
  const x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
  const cx = (x0 + x1) / 2 + (x0 < x1 ? -1 : 1) * Math.min(220, Math.abs(x1 - x0) * 0.35), cy = Math.min(y0, y1) + (y0 - y1) * 0.15;
  const el = document.createElement('div');
  el.className = 'air-fly';
  el.textContent = 'O₂';
  document.body.appendChild(el);
  const frames = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, u = 1 - t;
    const px = u * u * x0 + 2 * u * t * cx + t * t * x1, py = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const s = i === 0 ? 0.6 : t < 0.15 ? 1.25 : 1.15 - t * 0.6;
    frames.push({ transform: `translate(${px}px, ${py}px) translate(-50%, -50%) scale(${s.toFixed(3)})`, offset: t });
  }
  pending += a;
  const anim = el.animate(frames, { duration: FLY_MS, easing: 'cubic-bezier(.45,0,.75,1)' });
  let done = false;
  const land = () => {
    if (done) return;
    done = true;
    pending = Math.max(0, pending - a);
    el.remove();
    orb.classList.remove('gulp');
    void orb.offsetWidth;
    orb.classList.add('gulp');
    setTimeout(() => orb.classList.remove('gulp'), 360);
  };
  anim.onfinish = land;
  setTimeout(land, FLY_MS + 400);
}

export function bindAirFly() {
  hooks.airFly = (x, y, a) => { if (!G.replay && !G.spectate) fly(x, y, a); };
}

export function resetAirFly() { pending = 0; }
