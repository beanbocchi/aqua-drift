import { VH } from './config.js';

export const canvas = document.getElementById('game');
export const V = { W: 0, H: 0, DPR: 1, S: 1, VW: 1280, OY: 0 };

const MAX_PX = [4.2e6, 2.4e6, 1.4e6];
let quality = 0;
let onChange = () => {};

export function onViewChange(fn) { onChange = fn; }

export function resizeView() {
  V.W = window.innerWidth; V.H = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  const budget = MAX_PX[quality];
  if (V.W * V.H * dpr * dpr > budget) dpr = Math.sqrt(budget / (V.W * V.H));
  V.DPR = dpr;
  V.S = Math.min(V.H / VH, V.W / 640);
  V.VW = V.W / V.S;
  V.OY = V.H - VH * V.S;
}

let avg = 1 / 60, slow = 0;
export function reportFrame(dt) {
  if (dt > 0.25) return; // tab switch or pause hitch, not render cost
  avg += (dt - avg) * 0.05;
  slow = avg > 1 / 45 ? slow + dt : 0;
  if (slow > 2 && quality < MAX_PX.length - 1) {
    quality++; slow = 0; avg = 1 / 60;
    resizeView();
    onChange();
  }
}

export const viewTop = () => -V.OY / V.S;
export const toVirtual = (e) => ({ x: e.clientX / V.S, y: (e.clientY - V.OY) / V.S });
