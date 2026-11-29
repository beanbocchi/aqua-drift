import { VH } from './config.js';

export const canvas = document.getElementById('game');
export const V = { W: 0, H: 0, DPR: 1, S: 1, VW: 1280, OY: 0, OX: 0, LB: 0 };
const MAX_VIS = 1.12;
let fixedW = 0;
export function setFixedWidth(w) { if (w !== fixedW) { fixedW = w; window.dispatchEvent(new Event('resize')); } }

const MAX_PX = [4.2e6, 2.4e6, 1.4e6];
let quality = 0;
let floor = 0;
export function setLite(on) { floor = on ? MAX_PX.length - 1 : 0; quality = Math.max(floor, on ? floor : 0); resizeView(); onChange(); }
let onChange = () => {};

export function onViewChange(fn) { onChange = fn; }

export function resizeView() {
  V.W = window.innerWidth; V.H = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  const budget = MAX_PX[quality];
  if (V.W * V.H * dpr * dpr > budget) dpr = Math.sqrt(budget / (V.W * V.H));
  V.DPR = dpr;
  V.S = Math.min(V.H / VH, V.W / (fixedW || 640));
  V.VW = fixedW || V.W / V.S;
  V.OX = fixedW ? (V.W - V.VW * V.S) / 2 : 0;
  V.OY = V.H - VH * V.S;
  V.LB = Math.max(0, Math.round(V.H - VH * MAX_VIS * V.S));
}

let avg = 1 / 60, slow = 0, struggle = 0;
export function reportFrame(dt) {
  if (dt > 0.25) return; // tab switch or pause hitch, not render cost
  avg += (Math.min(dt, 0.05) - avg) * 0.05;
  slow = avg > 1 / 45 ? slow + dt : 0;
  struggle = avg > 1 / 26 ? struggle + dt : 0;
  if (slow > 2 && quality < MAX_PX.length - 1) {
    quality++; slow = 0; avg = 1 / 60;
    const d = V.DPR;
    resizeView();
    if (V.DPR !== d) onChange();
  } else if (struggle > 6 && floor === 0 && quality === MAX_PX.length - 1) {
    struggle = 0;
    onStruggle();
  }
}
let onStruggle = () => {};
export function onStruggling(fn) { onStruggle = fn; }

export const viewTop = () => -V.OY / V.S;
export const toVirtual = (e) => ({ x: (e.clientX - V.OX) / V.S, y: (e.clientY - V.OY) / V.S });
