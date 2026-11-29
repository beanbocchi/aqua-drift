// Little pictures for the narrator's tips, drawn with the game's own painters so they look like the real thing.
import * as art from './art.js';
import { img } from '../assets.js';
import { FISH_IMG } from '../config.js';
import { G } from '../state.js';
import { rrect } from '../util.js';

export const PIC_W = 180, PIC_H = 100;
const BAR_Y = PIC_H - 22, BAR_H = 16;

const lin = (g, y0, y1, stops) => { const l = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => l.addColorStop(o, c)); return l; };

function sea(g) {
  g.fillStyle = lin(g, 0, PIC_H, [[0, '#8fe2ff'], [1, '#1677c9']]);
  g.fillRect(0, 0, PIC_W, PIC_H);
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
  for (const [x, y, r] of [[18, 20, 4], [160, 16, 3], [150, 60, 5], [30, 62, 2.5]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); }
}

function bar(g, x, w, air, { low = false, mark, markRed = false } = {}) {
  g.fillStyle = 'rgba(235,245,252,0.55)'; g.fillRect(0, BAR_Y - 3, PIC_W, BAR_H + 6);
  g.save(); g.translate(x, BAR_Y); art.thumb(g, w, BAR_H, 'normal'); g.restore();
  const ix = x + 2, iy = BAR_Y + 2, iw = w - 4, ih = BAR_H - 4;
  if (air > 0) {
    rrect(g, ix, iy, iw * air, ih, 2);
    g.fillStyle = lin(g, iy, iy + ih, low ? [[0, '#ffd8cc'], [0.5, '#ff6e5a'], [1, '#c8241a']] : [[0, '#a8efff'], [0.5, '#1eb0f0'], [1, '#005cbe']]);
    g.fill();
  }
  if (mark !== undefined) { g.fillStyle = markRed ? '#ff3b2b' : '#fff'; g.fillRect(ix + iw * mark - 1, iy - 2, 2, ih + 4); }
}

function arrow(g, x0, y0, cx, cy, x1, y1, color = '#fff') {
  const a = Math.atan2(y1 - cy, x1 - cx);
  for (const [w, c] of [[5, 'rgba(0,40,90,0.55)'], [2.5, color]]) {
    g.strokeStyle = c; g.fillStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.setLineDash(w > 3 ? [] : [5, 4]);
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
    g.setLineDash([]);
    const s = w > 3 ? 9 : 7;
    g.beginPath(); g.moveTo(x1 + Math.cos(a) * 2, y1 + Math.sin(a) * 2);
    g.lineTo(x1 - Math.cos(a - 0.5) * s, y1 - Math.sin(a - 0.5) * s); g.lineTo(x1 - Math.cos(a + 0.5) * s, y1 - Math.sin(a + 0.5) * s);
    g.closePath(); g.fill();
  }
}

function key(g, x, y, label, w = 26) {
  rrect(g, x, y, w, 24, 5);
  g.fillStyle = lin(g, y, y + 24, [[0, '#ffffff'], [0.6, '#e4ecf3'], [1, '#b9c8d6']]); g.fill();
  g.strokeStyle = 'rgba(30,60,100,0.7)'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#123'; g.font = `700 ${label.length > 2 ? 10 : 13}px ${art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, x + w / 2, y + 12.5);
}

function fishBubble(g, x, y, r) {
  const f = img[FISH_IMG[G.breed] || 'fish'] || img.fish;
  if (f) { const w = r * 1.5, h = w * f.height / f.width; g.drawImage(f, x - w / 2, y - h / 2, w, h); }
  art.glassBubble(g, x, y, r, true);
}

function label(g, txt, x, y, color = '#fff') {
  g.font = `800 11px ${art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,30,70,0.8)'; g.strokeText(txt, x, y);
  g.fillStyle = color; g.fillText(txt, x, y);
}

const touch = () => document.body.classList.contains('touch');

function abilityKey(g, x, y) {
  if (!touch()) { key(g, x, y, 'Space', 46); return; }
  g.beginPath(); g.arc(x + 14, y + 12, 14, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill(); g.strokeStyle = 'rgba(30,60,100,0.7)'; g.stroke();
  label(g, 'tap', x + 14, y + 12, '#123');
}

export const PICS = {
  o2(g) {
    sea(g); bar(g, 50, 80, 0.3);
    g.save(); g.translate(90, 26); art.capsule(g, 'air', 11); g.restore();
    arrow(g, 90, 42, 92, 58, 90, BAR_Y - 4);
  },
  ability(g) {
    sea(g); bar(g, 30, 120, 0.7, { mark: 0.45 });
    abilityKey(g, 12, 22);
    arrow(g, 62, 34, 90, 20, 112, 34);
    fishBubble(g, 132, 38, 18);
    label(g, 'costs air', 90, BAR_Y - 9);
  },
  cost(g) {
    sea(g); bar(g, 30, 120, 0.22, { mark: 0.5, markRed: true });
    arrow(g, 120, 30, 100, 36, 91, BAR_Y - 6, '#ffb0a0');
    label(g, 'fill past the red line', 90, 22, '#ffd2c8');
  },
  cut(g) {
    sea(g); bar(g, 40, 80, 0.6);
    arrow(g, 6, BAR_Y + 8, 20, BAR_Y + 8, 36, BAR_Y + 8);
    arrow(g, 84, BAR_Y - 6, 70, 30, 120, 18);
    g.save(); g.globalAlpha = 0.9; art.glassBubble(g, 132, 16, 9, true); g.restore();
    label(g, 'slide on impact', 136, 50);
  },
  parry(g) {
    sea(g); bar(g, 55, 80, 0.6);
    g.save(); g.translate(95, BAR_Y - 17); art.errorOrb(g, 9); g.restore();
    key(g, 12, 18, touch() ? 'tap' : 'click', 46);
    arrow(g, 106, BAR_Y - 28, 130, 40, 150, 14);
    label(g, 'right as it lands', 70, 56);
  },
  nr(g) {
    g.fillStyle = lin(g, 0, PIC_H, [[0, '#8fe2ff'], [1, '#1677c9']]); g.fillRect(0, 0, PIC_W, PIC_H);
    g.save(); g.translate(18, 8); g.scale(0.8, 0.8);
    art.popup(g, { w: 178, h: 104 }, { x: 132, y: 0, w: 40, h: 17 }, { title: 'boss.exe (Not Responding)', lines: ['Hit me again.', 'I dare you.'], icon: 'error' });
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(0, 0, 178, 104);
    g.translate(89, 56); art.spinner(g, 12);
    g.restore();
    label(g, 'hit hit hit = frozen', 90, 93, '#fff2a0');
  },
  close(g) {
    sea(g);
    g.save(); g.translate(8, 10); g.scale(0.75, 0.75);
    art.popup(g, { w: 178, h: 104 }, { x: 132, y: 0, w: 40, h: 17 }, { title: 'FREE SMILEYS!!', lines: ['Click here to', 'win nothing.'], icon: 'smile' });
    g.restore();
    g.strokeStyle = '#fff2a0'; g.lineWidth = 2.5; rrect(g, 104, 7, 34, 18, 5); g.stroke();
    art.glassBubble(g, 160, 74, 11, true);
    arrow(g, 156, 60, 160, 36, 140, 22);
  },
  capsule(g) {
    sea(g); bar(g, 50, 80, 0.6);
    g.save(); g.translate(90, 24); art.capsule(g, 'wide', 12); g.restore();
    arrow(g, 90, 42, 92, 58, 90, BAR_Y - 4);
  },
  pearl(g) {
    sea(g);
    for (const [x, y] of [[100, 30], [126, 46], [150, 30]]) { g.save(); g.translate(x, y); art.pearl(g, 9); g.restore(); }
    fishBubble(g, 44, 48, 20);
    label(g, '+ air', 126, 74, '#bff4ff');
  },
  fall(g) {
    sea(g); bar(g, 12, 60, 0.5);
    fishBubble(g, 136, 32, 16);
    arrow(g, 76, BAR_Y + 8, 100, BAR_Y + 8, 112, BAR_Y + 8);
    arrow(g, 136, 52, 136, 64, 136, BAR_Y - 6, '#ffb0a0');
    label(g, 'scrollbar goes HERE', 112, 64);
  },
  frozen(g) {
    sea(g); bar(g, 50, 80, 0.5);
    g.fillStyle = 'rgba(255,255,255,0.72)'; rrect(g, 48, BAR_Y - 2, 84, BAR_H + 4, 4); g.fill();
    g.save(); g.translate(90, BAR_Y + 8); art.spinner(g, 5); g.restore();
    fishBubble(g, 90, 30, 15);
    arrow(g, 90, 48, 92, 58, 90, BAR_Y - 6, '#ffb0a0');
    label(g, 'Scrollbar (Not Responding)', 90, 62);
  },
  tiny(g) {
    sea(g); bar(g, 76, 28, 0.5);
    g.save(); g.translate(40, 34); art.capsule(g, 'tiny', 12); g.restore();
    fishBubble(g, 140, 38, 15);
    label(g, 'not a gift', 40, 60, '#ffd2c8');
  },
  lowair(g) {
    sea(g);
    const v = g.createRadialGradient(90, 50, 25, 90, 50, 100);
    v.addColorStop(0, 'rgba(220,30,20,0)'); v.addColorStop(1, 'rgba(220,30,20,0.7)');
    g.fillStyle = v; g.fillRect(0, 0, PIC_W, PIC_H);
    bar(g, 50, 80, 0.12, { low: true });
    fishBubble(g, 90, 36, 16);
  },
};

export function drawPic(canvas, key) {
  const d = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = PIC_W * d; canvas.height = PIC_H * d;
  const g = canvas.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, PIC_W, PIC_H);
  g.save(); rrect(g, 0, 0, PIC_W, PIC_H, 6); g.clip();
  PICS[key](g);
  g.restore();
}
