// Canvas, viewport scale and coordinate helpers.
// The world is VH virtual units tall and anchored to the bottom of the screen.
import { VH } from './config.js';

export const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d');
export const V = { W: 0, H: 0, DPR: 1, S: 1, VW: 1280, OY: 0 };

export function resizeView() {
  V.DPR = Math.min(window.devicePixelRatio || 1, 2);
  V.W = window.innerWidth; V.H = window.innerHeight;
  canvas.width = Math.round(V.W * V.DPR); canvas.height = Math.round(V.H * V.DPR);
  canvas.style.width = V.W + 'px'; canvas.style.height = V.H + 'px';
  V.S = Math.min(V.H / VH, V.W / 640);
  V.VW = V.W / V.S;
  V.OY = V.H - VH * V.S;
}

/** Virtual y of the top edge of the browser window. */
export const viewTop = () => -V.OY / V.S;
export const toVirtual = (e) => ({ x: e.clientX / V.S, y: (e.clientY - V.OY) / V.S });

/** Draw in screen pixels (backgrounds). */
export function pixelSpace() { ctx.setTransform(V.DPR, 0, 0, V.DPR, 0, 0); }
/** Draw in virtual units fixed to the screen (UI on canvas), with optional shake. */
export function screenSpace(sx = 0, sy = 0) {
  ctx.setTransform(V.DPR * V.S, 0, 0, V.DPR * V.S, V.DPR * sx, V.DPR * (V.OY + sy));
}
