// Canvas, viewport scale and coordinate helpers.
// The world is VH virtual units tall and anchored to the bottom of the screen.
import { VH } from './config.js';

export const canvas = document.getElementById('game');
const mainCtx = canvas.getContext('2d');
// The zone backdrops are soft gradients and glows, so they render into a
// smaller canvas behind the game that CSS stretches to full size. The
// compositor does the scaling, which costs nothing on the canvas side.
const bgCanvas = document.getElementById('bg');
const bgCtx = bgCanvas.getContext('2d', { alpha: false });

/** The context every draw call uses; switched while the backdrop renders. */
export let ctx = mainCtx;
export const V = { W: 0, H: 0, DPR: 1, S: 1, VW: 1280, OY: 0 };

// Quality steps, lowered automatically while frames run slow.
const QUALITY = [
  { maxPx: 2.4e6, bg: 0.5 },
  { maxPx: 1.6e6, bg: 0.4 },
  { maxPx: 1.0e6, bg: 0.3 },
];
let quality = 0;

export function resizeView() {
  const q = QUALITY[quality];
  V.W = window.innerWidth; V.H = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (V.W * V.H * dpr * dpr > q.maxPx) dpr = Math.sqrt(q.maxPx / (V.W * V.H));
  V.DPR = dpr;
  canvas.width = Math.round(V.W * V.DPR); canvas.height = Math.round(V.H * V.DPR);
  canvas.style.width = V.W + 'px'; canvas.style.height = V.H + 'px';
  bgCanvas.width = Math.max(1, Math.round(canvas.width * q.bg));
  bgCanvas.height = Math.max(1, Math.round(canvas.height * q.bg));
  bgCanvas.style.width = V.W + 'px'; bgCanvas.style.height = V.H + 'px';
  V.S = Math.min(V.H / VH, V.W / 640);
  V.VW = V.W / V.S;
  V.OY = V.H - VH * V.S;
  bgTick = 0; // resizing wiped the backdrop: redraw it next frame
}

// Frame-time governor: a sustained slow average drops one quality step.
let avg = 1 / 60, slow = 0;
export function reportFrame(dt) {
  if (dt > 0.25) return; // tab switch or pause hitch, not render cost
  avg += (dt - avg) * 0.05;
  slow = avg > 1 / 45 ? slow + dt : 0;
  if (slow > 2 && quality < QUALITY.length - 1) {
    quality++; slow = 0; avg = 1 / 60;
    resizeView();
  }
}

/** Redirect drawing to the backdrop layer, or back to the screen. */
export function useBackdropLayer(on) { ctx = on ? bgCtx : mainCtx; }
/** Wipe the transparent game layer above the backdrop. */
export function clearGameLayer() {
  mainCtx.setTransform(1, 0, 0, 1, 0, 0);
  mainCtx.clearRect(0, 0, canvas.width, canvas.height);
}
/** At reduced quality the backdrop animates at half rate. */
let bgTick = 0;
export const backdropDue = () => quality === 0 || (bgTick++ & 1) === 0;

const layerScale = () => (ctx === bgCtx ? bgCanvas.width / canvas.width : 1);

/** Virtual y of the top edge of the browser window. */
export const viewTop = () => -V.OY / V.S;
export const toVirtual = (e) => ({ x: e.clientX / V.S, y: (e.clientY - V.OY) / V.S });

/** Draw in screen pixels (backgrounds). */
export function pixelSpace() { const d = V.DPR * layerScale(); ctx.setTransform(d, 0, 0, d, 0, 0); }
/** Draw in virtual units fixed to the screen (UI on canvas), with optional shake. */
export function screenSpace(sx = 0, sy = 0) {
  const d = V.DPR * layerScale();
  ctx.setTransform(d * V.S, 0, 0, d * V.S, d * sx, d * (V.OY + sy));
}
