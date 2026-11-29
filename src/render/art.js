import { POPUPS, POWER } from '../config.js';
import { img } from '../assets.js';
import { rrect, rng32, TAU } from '../util.js';
import { crackWeb } from '../cracks.js';

export const FONT = '"Segoe UI", Ubuntu, Arial, sans-serif';

const linear = (g, x0, y0, x1, y1, stops) => {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
};
const radial = (g, x0, y0, r0, x1, y1, r1, stops) => {
  const gr = g.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
};
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };

export function glassBubble(g, x, y, r, strong) {
  g.fillStyle = radial(g, x, y, r * 0.15, x, y, r, [
    [0, 'rgba(255,255,255,0.02)'],
    [0.68, strong ? 'rgba(190,245,255,0.14)' : 'rgba(190,245,255,0.08)'],
    [0.92, 'rgba(225,252,255,0.5)'],
    [1, 'rgba(255,255,255,0.85)'],
  ]);
  circle(g, x, y, r); g.fill();
  g.fillStyle = linear(g, 0, y - r * 0.9, 0, y - r * 0.12, [[0, 'rgba(255,255,255,0.92)'], [1, 'rgba(255,255,255,0)']]);
  g.beginPath(); g.ellipse(x - r * 0.04, y - r * 0.5, r * 0.62, r * 0.36, 0, 0, TAU); g.fill();
  if (strong) {
    g.strokeStyle = 'rgba(150,255,230,0.55)';
    g.lineWidth = r * 0.07;
    g.beginPath(); g.arc(x, y, r * 0.82, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    circle(g, x + r * 0.5, y + r * 0.42, r * 0.07); g.fill();
  }
}

export function rainbowBubble(g, x, y, r) {
  glassBubble(g, x, y, r, false);
  g.strokeStyle = linear(g, x - r, y - r, x + r, y + r, [
    [0, 'rgba(255,120,200,0.7)'], [0.35, 'rgba(255,240,120,0.7)'], [0.65, 'rgba(120,255,200,0.7)'], [1, 'rgba(120,160,255,0.7)'],
  ]);
  g.lineWidth = Math.max(1, r * 0.07);
  circle(g, x, y, r * 0.96); g.stroke();
}

export function basin(g, x, y, s, color) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - s, y); g.lineTo(x + s, y);
  g.lineTo(x + s * 0.7, y + s * 0.45); g.lineTo(x - s * 0.7, y + s * 0.45);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.ellipse(x, y, s, s * 0.16, 0, 0, TAU); g.fill();
}

/** Pillars are drawn from cached parts: a seamless middle tile and a rounded, capped end. */
export const PILLAR_END = 48;
export const pillarTileH = () => (img.pillar ? Math.max(32, Math.round(img.pillar.height * 0.6)) : 64);

function pillarFill(g, w, h) {
  if (img.pillar) {
    const p = g.createPattern(img.pillar, 'repeat');
    if (p.setTransform) p.setTransform(new DOMMatrix().scale(0.6));
    g.fillStyle = p;
  } else g.fillStyle = '#2fb8c8';
  g.fillRect(0, 0, w, h);
  g.fillStyle = linear(g, 0, 0, w, 0, [
    [0, 'rgba(255,255,255,0.6)'], [0.2, 'rgba(255,255,255,0.16)'], [0.55, 'rgba(255,255,255,0.02)'],
    [0.85, 'rgba(0,70,110,0.18)'], [1, 'rgba(0,40,80,0.4)'],
  ]);
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.fillRect(w * 0.14, 0, w * 0.07, h);
}

export function pillarMid(g, w, h) {
  pillarFill(g, w, h);
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
  g.fillStyle = 'rgba(0,90,140,0.35)'; g.fillRect(2.5, 0, 1, h); g.fillRect(w - 3.5, 0, 1, h);
}

export function pillarEnd(g, w, cap) {
  const E = PILLAR_END, H = E + 40, y0 = cap === 'top' ? 0 : E - H;
  rrect(g, 0, y0, w, H, 16);
  g.save();
  g.clip();
  pillarFill(g, w, E);
  const capY = cap === 'top' ? 0 : E - 34;
  g.fillStyle = cap === 'top'
    ? linear(g, 0, capY, 0, capY + 34, [[0, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']])
    : linear(g, 0, capY, 0, capY + 34, [[0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0.45)']]);
  g.fillRect(0, capY, w, 34);
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.stroke();
  rrect(g, 3, y0 + 3, w - 6, H - 6, 13);
  g.strokeStyle = 'rgba(0,90,140,0.35)'; g.lineWidth = 1; g.stroke();
}

export function pillarCrack(g, seed, dmg, left, w) {
  const web = crackWeb(seed, dmg);
  g.save();
  g.beginPath(); g.rect(left, -web.radius - 4, w, web.radius * 2 + 8); g.clip();
  g.fillStyle = radial(g, 0, 0, 0, 0, 0, web.radius * 0.45, [[0, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
  circle(g, 0, 0, web.radius * 0.45); g.fill();
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [col, d, extra] of [['rgba(0,45,75,0.4)', 0.8, 0.6], ['rgba(255,255,255,0.92)', 0, 0]]) {
    g.strokeStyle = col;
    for (const ln of web.lines) {
      g.lineWidth = ln.w + extra;
      g.beginPath();
      ln.pts.forEach(([x, y], i) => (i ? g.lineTo(x + d, y + d) : g.moveTo(x + d, y + d)));
      g.stroke();
    }
  }
  g.fillStyle = 'rgba(255,255,255,0.95)';
  for (const chip of web.chips) {
    g.beginPath();
    chip.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fill();
  }
  g.restore();
}
export const crackRadius = (dmg) => 12 + dmg * 13 + 6;

function glossy(g, w, h) {
  g.fillStyle = linear(g, 0, 0, 0, h, [
    [0, 'rgba(255,255,255,0.85)'], [0.48, 'rgba(255,255,255,0.22)'], [0.5, 'rgba(255,255,255,0.04)'], [1, 'rgba(255,255,255,0.35)'],
  ]);
  g.fillRect(0, 0, w, h);
}

function plasticPath(g, w, h) {
  g.beginPath();
  if (w > h * 1.3) {
    g.moveTo(0, h * 0.18); g.lineTo(w, h * 0.18); g.lineTo(w * 0.84, h); g.lineTo(w * 0.16, h);
  } else {
    g.moveTo(2, 0); g.lineTo(w - 2, 0); g.lineTo(w - 2, h * 0.16); g.lineTo(w, h);
    g.lineTo(w * 0.7, h); g.quadraticCurveTo(w / 2, h * 0.55, w * 0.3, h); g.lineTo(0, h); g.lineTo(2, h * 0.16);
  }
  g.closePath();
}

export function brickShape(g, o) {
  if (o.plastic) plasticPath(g, o.w, o.h); else rrect(g, 0, 0, o.w, o.h, 8);
}

export function brick(g, o) {
  const { w, h } = o;
  if (o.plastic) {
    plasticPath(g, w, h);
    g.fillStyle = o.color; g.fill();
    g.save(); g.clip(); glossy(g, w, h); g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.4; g.stroke();
    if (w > h * 1.3) {
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath(); g.ellipse(w / 2, h * 0.18, w / 2, h * 0.16, 0, 0, TAU); g.fill();
    }
    if (o.maxHp > 1) {
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.font = `800 10px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('x2', w / 2, h * 0.55);
    }
    return;
  }
  rrect(g, 0, 0, w, h, 8);
  g.save();
  g.clip();
  if (img.glass) {
    const p = g.createPattern(img.glass, 'repeat');
    if (p.setTransform) p.setTransform(new DOMMatrix().scale(0.45));
    g.fillStyle = p;
  } else g.fillStyle = '#8fe8ff';
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.55; g.fillStyle = o.color; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  if (o.prism) {
    const rb = g.createLinearGradient(0, 0, w, h);
    ['#ff7b7b', '#ffc36b', '#fff27a', '#86ff95', '#77d6ff', '#9a86ff', '#f08aff'].forEach((c, i) => rb.addColorStop(i / 6, c));
    g.globalAlpha = 0.6; g.fillStyle = rb; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  }
  glossy(g, w, h);
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.6; g.stroke();
  if (o.maxHp > 1) {
    rrect(g, 4, 4, w - 8, h - 8, 5);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.2; g.stroke();
  }
}

export function hairline(g, seed, w, h) {
  const r = rng32(seed | 0);
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.4;
  g.beginPath();
  let cx = w * (0.3 + r() * 0.4), cy = 0;
  g.moveTo(cx, cy);
  while (cy < h) { cx += (r() - 0.5) * w * 0.3; cy += h * (0.2 + r() * 0.2); g.lineTo(cx, cy); }
  g.stroke();
}

function popupIcon(g, kind, x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineWidth = 2;
  const disc = (c1, c2) => { g.fillStyle = radial(g, -s * 0.3, -s * 0.3, s * 0.1, 0, 0, s, [[0, c1], [1, c2]]); circle(g, 0, 0, s); g.fill(); };
  g.font = `800 ${s * 1.3}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (kind === 'warn') {
    g.fillStyle = linear(g, 0, -s, 0, s, [[0, '#ffe680'], [1, '#f2a50c']]);
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s, s * 0.85); g.lineTo(-s, s * 0.85); g.closePath(); g.fill();
    g.fillStyle = '#222'; g.fillText('!', 0, s * 0.2);
  } else if (kind === 'error') {
    disc('#ff9a8a', '#c4180c');
    g.strokeStyle = '#fff'; g.lineWidth = s * 0.28;
    g.beginPath(); g.moveTo(-s * 0.4, -s * 0.4); g.lineTo(s * 0.4, s * 0.4); g.moveTo(s * 0.4, -s * 0.4); g.lineTo(-s * 0.4, s * 0.4); g.stroke();
  } else if (kind === 'info') {
    disc('#a8dcff', '#1565c0');
    g.fillStyle = '#fff'; g.fillText('i', 0, s * 0.05);
  } else if (kind === 'star') {
    g.fillStyle = '#ffcf33';
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.45 : s; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill();
    g.strokeStyle = '#d18a00'; g.lineWidth = 1; g.stroke();
  } else if (kind === 'smile') {
    disc('#fff6a0', '#f2b70c');
    g.fillStyle = '#5a3a00';
    g.beginPath(); g.arc(-s * 0.32, -s * 0.2, s * 0.12, 0, TAU); g.arc(s * 0.32, -s * 0.2, s * 0.12, 0, TAU); g.fill();
    g.strokeStyle = '#5a3a00'; g.lineWidth = s * 0.12;
    g.beginPath(); g.arc(0, s * 0.05, s * 0.5, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  } else if (kind === 'heart') {
    g.fillStyle = '#ff4f8a';
    g.beginPath(); g.moveTo(0, s * 0.9);
    g.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.5, -s * 1.1, 0, -s * 0.35);
    g.bezierCurveTo(s * 0.5, -s * 1.1, s * 1.4, -s * 0.1, 0, s * 0.9);
    g.fill();
  }
  g.restore();
}

export function popup(g, o, cb, P = POPUPS[o.v]) {
  const { w, h } = o;
  g.save();
  g.shadowColor = 'rgba(0,40,80,0.35)'; g.shadowBlur = 18; g.shadowOffsetY = 5;
  rrect(g, 0, 0, w, h, 8);
  g.fillStyle = 'rgba(160,210,240,0.85)'; g.fill();
  g.restore();
  g.fillStyle = linear(g, 0, 0, 0, h, [[0, 'rgba(255,255,255,0.75)'], [0.22, 'rgba(200,235,250,0.4)'], [1, 'rgba(120,190,230,0.3)']]);
  g.fill();
  g.strokeStyle = 'rgba(10,40,70,0.75)'; g.lineWidth = 1; g.stroke();
  rrect(g, 1.5, 1.5, w - 3, h - 3, 7);
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.stroke();

  g.font = `600 11px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.save(); g.shadowColor = '#ffffff'; g.shadowBlur = 6;
  g.fillStyle = '#0a2236'; g.fillText(P.title, 9, 13, w - 60);
  g.restore();

  rrect(g, cb.x, cb.y, cb.w, cb.h, 4);
  g.fillStyle = linear(g, 0, cb.y, 0, cb.y + cb.h, [[0, '#f0b3a5'], [0.45, '#d9634a'], [0.5, '#c4381c'], [1, '#e07a4c']]);
  g.fill();
  g.strokeStyle = 'rgba(90,10,0,0.7)'; g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 2;
  const mx = cb.x + cb.w / 2, my = cb.y + cb.h / 2;
  g.beginPath(); g.moveTo(mx - 4, my - 4); g.lineTo(mx + 4, my + 4); g.moveTo(mx + 4, my - 4); g.lineTo(mx - 4, my + 4); g.stroke();

  const bx = 6, by = 26, bw = w - 12, bh = h - 32;
  g.fillStyle = '#ffffff'; g.fillRect(bx, by, bw, bh);
  g.strokeStyle = 'rgba(10,40,70,0.35)'; g.lineWidth = 1; g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  popupIcon(g, P.icon, bx + 20, by + 24, 11);
  g.fillStyle = '#1e395b';
  g.font = `500 10.5px ${FONT}`; g.textAlign = 'left';
  P.lines.forEach((ln, i) => g.fillText(ln, bx + 38, by + 16 + i * 15, bw - 44));
  rrect(g, bx + bw - 52, by + bh - 22, 46, 17, 3);
  g.fillStyle = linear(g, 0, by + bh - 22, 0, by + bh - 5, [[0, '#f2f2f2'], [0.5, '#e6e6e6'], [0.51, '#d6d6d6'], [1, '#cfcfcf']]);
  g.fill();
  g.strokeStyle = '#3c7fb1'; g.stroke();
  g.fillStyle = '#000'; g.textAlign = 'center';
  g.fillText(P.ok || 'OK', bx + bw - 29, by + bh - 13);
}

/** A boss's child dialog: no close button, just in the way. */
export function modalKid(g, w, h, title) {
  popup(g, { w, h }, { x: -99, y: -99, w: 0, h: 0 }, { title, lines: ['Another window is open.', 'Close me first.'], icon: 'warn' });
}

export function uacDialog(g, w, h) {
  popup(g, { w, h }, { x: -99, y: -99, w: 0, h: 0 }, { title: 'User Account Control', lines: ['Allow Fish to close this dialog?', 'Needs two admins at once.', 'Both of you: hit me!'], icon: 'warn', ok: 'Allow' });
  g.fillStyle = 'rgba(255,214,60,0.9)'; g.fillRect(6, 26, w - 12, 4);
}

/** A small copy of the Bliss wallpaper. */
export function blissTile(g, w, h) {
  g.save();
  rrect(g, 0, 0, w, h, 4); g.clip();
  g.fillStyle = linear(g, 0, 0, 0, h, [[0, '#2f7fe0'], [0.55, '#8cc8ff'], [1, '#d8f0ff']]); g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [x, y, r] of [[0.2, 0.22, 0.09], [0.3, 0.2, 0.12], [0.7, 0.3, 0.08], [0.78, 0.27, 0.1]]) { circle(g, x * w, y * h, r * w); g.fill(); }
  g.fillStyle = linear(g, 0, h * 0.5, 0, h, [[0, '#7fd33c'], [1, '#2f8a1a']]);
  g.beginPath(); g.moveTo(0, h * 0.72); g.quadraticCurveTo(w * 0.45, h * 0.38, w, h * 0.66); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
  g.restore();
  rrect(g, 0.5, 0.5, w - 1, h - 1, 4); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(0,30,70,0.55)'; g.fillRect(4, h - 16, 56, 12);
  g.fillStyle = '#fff'; g.font = `600 9px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Bliss.jpg', 7, h - 10);
}

const BSOD_LINES = [
  'A problem has been detected', 'and Windows has been shut down', 'to prevent damage to your fish.',
  'FISH_IRQL_NOT_LESS_OR_EQUAL', 'If this is the first time you', "have seen this Stop error screen,", 'restart your bubble.', '*** STOP: 0x000000D1 (0xC0FFEE)',
];
export function bsodLine(g, w, h, i) {
  g.fillStyle = '#0018a8'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, w - 1, h - 1);
  g.fillStyle = '#f4f4ff'; g.font = `600 12px "Lucida Console", Consolas, monospace`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(BSOD_LINES[i % BSOD_LINES.length], 8, h / 2 + 1, w - 14);
}

export function restoreCapsule(g, r) {
  softGlow(g, r * 2.2, '#5fe39a88', '#5fe39a00');
  g.fillStyle = radial(g, -r * 0.3, -r * 0.35, r * 0.1, 0, 0, r, [[0, '#ffffff'], [0.35, '#5fe39a'], [1, '#1f9e55']]);
  circle(g, 0, 0, r); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = r * 0.16; g.lineCap = 'round';
  g.beginPath(); g.arc(0, 0, r * 0.5, -Math.PI * 0.9, Math.PI * 0.6); g.stroke();
  g.beginPath(); g.moveTo(-r * 0.62, -r * 0.5); g.lineTo(-r * 0.48, -r * 0.12); g.lineTo(-r * 0.12, -r * 0.3); g.stroke();
  glassBubble(g, 0, 0, r, false);
}

export function toilet(g) {
  g.fillStyle = radial(g, 0, 0, 0, 0, 0, 90, [[0, 'rgba(255,230,120,0.5)'], [1, 'rgba(255,200,80,0)']]);
  circle(g, 0, 0, 90); g.fill();
  const porcelain = (y0, y1) => linear(g, 0, y0, 0, y1, [[0, '#ffffff'], [0.6, '#e2eef6'], [1, '#a9c3d6']]);
  g.strokeStyle = 'rgba(40,80,120,0.55)'; g.lineWidth = 1.4;
  rrect(g, -36, -48, 22, 46, 5); g.fillStyle = porcelain(-48, 0); g.fill(); g.stroke();
  rrect(g, -39, -52, 28, 7, 3); g.fill(); g.stroke();
  g.beginPath();
  g.moveTo(-16, -6); g.lineTo(36, -6); g.quadraticCurveTo(34, 22, 12, 26);
  g.lineTo(14, 38); g.lineTo(-6, 38); g.lineTo(-4, 24); g.quadraticCurveTo(-16, 16, -16, -6);
  g.closePath();
  g.fillStyle = porcelain(-6, 38); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(10, -6, 27, 6, 0, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.stroke();
  g.beginPath(); g.ellipse(10, -6, 18, 3.4, 0, 0, TAU); g.fillStyle = '#5fc8f5'; g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(-33, -44, 4, 34);
  g.font = `800 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  rrect(g, -30, -80, 70, 20, 10);
  g.fillStyle = linear(g, 0, -80, 0, -60, [[0, '#fff2b0'], [0.5, '#ffc94a'], [0.51, '#f2a91c'], [1, '#ffd36b']]);
  g.fill();
  g.strokeStyle = 'rgba(140,80,0,0.6)'; g.stroke();
  g.fillStyle = '#5a3200'; g.fillText('WARP ✦', 5, -70);
}

export function pearl(g, r) {
  g.fillStyle = radial(g, 0, 0, 0, 0, 0, r * 2.4, [[0, 'rgba(255,250,200,0.5)'], [1, 'rgba(255,250,200,0)']]);
  circle(g, 0, 0, r * 2.4); g.fill();
  g.fillStyle = radial(g, -r * 0.35, -r * 0.4, r * 0.1, 0, 0, r, [[0, '#ffffff'], [0.5, '#fff1b8'], [1, '#f0b84a']]);
  circle(g, 0, 0, r); g.fill();
  glassBubble(g, 0, 0, r, false);
}

export function aquaOrb(g, r) {
  g.fillStyle = radial(g, -r * 0.25, -r * 0.35, r * 0.1, 0, 0, r, [[0, '#d9f6ff'], [0.35, '#3fa9ff'], [0.8, '#0b4fb8'], [1, '#062f78']]);
  circle(g, 0, 0, r); g.fill();
  g.fillStyle = 'rgba(140,255,170,0.45)';
  g.beginPath(); g.ellipse(0, r * 0.55, r * 0.7, r * 0.3, 0, 0, TAU); g.fill();
  g.save(); g.translate(0, r * 0.05);
  const petal = (a, c) => { g.save(); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.5, -r * 0.08, r * 0.42, -r * 0.42); g.quadraticCurveTo(r * 0.08, -r * 0.5, 0, 0); g.fill(); g.restore(); };
  petal(0, 'rgba(255,255,255,0.95)'); petal(Math.PI / 2, 'rgba(210,245,255,0.9)'); petal(Math.PI, 'rgba(255,255,255,0.95)'); petal(-Math.PI / 2, 'rgba(210,245,255,0.9)');
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath(); g.ellipse(0, -r * 0.5, r * 0.62, r * 0.32, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.4; circle(g, 0, 0, r - 0.7); g.stroke();
}

export function softGlow(g, r, inner, outer) {
  g.fillStyle = radial(g, 0, 0, 0, 0, 0, r, [[0, inner], [1, outer]]);
  circle(g, 0, 0, r); g.fill();
}

export function butterfly(g, w) {
  if (!img.butterfly) return;
  const h = w * img.butterfly.height / img.butterfly.width;
  g.shadowColor = 'rgba(255,210,70,0.8)'; g.shadowBlur = 12;
  g.drawImage(img.butterfly, -w / 2, -h / 2, w, h);
}

function capsuleIcon(g, kind, r) {
  g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff';
  g.lineWidth = r * 0.16; g.lineCap = 'round';
  g.font = `900 ${r * 0.62}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  switch (kind) {
    case 'air':
      g.fillText('O₂', 0, r * 0.04);
      break;
    case 'multi':
      for (const [dx, dy] of [[0, -0.32], [-0.32, 0.22], [0.32, 0.22]]) { circle(g, dx * r, dy * r, r * 0.2); g.fill(); }
      break;
    case 'wide': g.fillText('RAM', 0, r * 0.04); break;
    case 'slow':
      circle(g, 0, 0, r * 0.5); g.stroke();
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r * 0.32); g.moveTo(0, 0); g.lineTo(r * 0.24, r * 0.12); g.stroke();
      break;
    case 'shield':
      g.beginPath(); g.moveTo(0, -r * 0.55); g.lineTo(r * 0.45, -r * 0.35); g.lineTo(r * 0.38, r * 0.15);
      g.quadraticCurveTo(r * 0.2, r * 0.45, 0, r * 0.58); g.quadraticCurveTo(-r * 0.2, r * 0.45, -r * 0.38, r * 0.15);
      g.lineTo(-r * 0.45, -r * 0.35); g.closePath(); g.fill();
      break;
    case 'magnet':
      g.lineWidth = r * 0.26; g.lineCap = 'butt';
      g.beginPath(); g.arc(0, 0, r * 0.36, 0, Math.PI); g.stroke();
      g.beginPath(); g.moveTo(-r * 0.36, 0); g.lineTo(-r * 0.36, -r * 0.4); g.moveTo(r * 0.36, 0); g.lineTo(r * 0.36, -r * 0.4); g.stroke();
      break;
    case 'pierce':
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? r * 0.18 : r * 0.6; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fill();
      break;
    case 'shake':
      for (let k = -1; k <= 1; k++) {
        g.beginPath();
        for (let i = 0; i <= 8; i++) { const xx = -r * 0.5 + i * r * 0.125, yy = k * r * 0.3 + Math.sin(i * 1.6) * r * 0.08; if (i) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
        g.stroke();
      }
      break;
    case 'tiny': g.font = `900 ${r * 0.9}px ${FONT}`; g.fillText('$', 0, r * 0.05); break;
    case 'p2p':
      g.beginPath(); g.moveTo(0, -r * 0.5); g.lineTo(0, r * 0.2); g.moveTo(-r * 0.3, -r * 0.05); g.lineTo(0, r * 0.25); g.lineTo(r * 0.3, -r * 0.05); g.stroke();
      g.beginPath(); g.moveTo(-r * 0.42, r * 0.45); g.lineTo(r * 0.42, r * 0.45); g.stroke();
      break;
    case 'toolbar':
      circle(g, -r * 0.1, -r * 0.1, r * 0.3); g.stroke();
      g.beginPath(); g.moveTo(r * 0.12, r * 0.12); g.lineTo(r * 0.42, r * 0.42); g.stroke();
      break;
    case 'flip':
      g.lineWidth = r * 0.1;
      for (let k = 2; k >= 0; k--) {
        const ox = (k - 1) * r * 0.2, oy = (1 - k) * r * 0.16;
        g.globalAlpha = 1 - k * 0.3;
        g.beginPath(); g.moveTo(ox - r * 0.36, oy - r * 0.2); g.lineTo(ox + r * 0.2, oy - r * 0.36); g.lineTo(ox + r * 0.2, oy + r * 0.28); g.lineTo(ox - r * 0.36, oy + r * 0.36); g.closePath(); g.stroke();
      }
      g.globalAlpha = 1;
      break;
    case 'overclock':
      g.lineWidth = r * 0.12;
      g.beginPath(); g.arc(0, r * 0.12, r * 0.46, Math.PI * 0.85, Math.PI * 2.15); g.stroke();
      g.beginPath(); g.moveTo(0, r * 0.12); g.lineTo(r * 0.32, -r * 0.22); g.stroke();
      circle(g, 0, r * 0.12, r * 0.09); g.fill();
      break;
    case 'buddy':
      circle(g, -r * 0.2, -r * 0.14, r * 0.09); g.fill();
      circle(g, r * 0.2, -r * 0.14, r * 0.09); g.fill();
      g.beginPath(); g.arc(0, r * 0.02, r * 0.32, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
      break;
  }
  g.lineCap = 'butt';
}

export function capsule(g, kind, r) {
  const P = POWER[kind];
  softGlow(g, r * 2.2, P.color + '88', P.color + '00');
  g.fillStyle = radial(g, -r * 0.3, -r * 0.35, r * 0.1, 0, 0, r, [[0, '#ffffff'], [0.35, P.color], [1, P.color]]);
  circle(g, 0, 0, r); g.fill();
  capsuleIcon(g, kind, r);
  glassBubble(g, 0, 0, r, false);
}

export function dolphin(g) {
  g.fillStyle = linear(g, 0, -24, 0, 18, [[0, '#3f7fb3'], [0.5, '#86c3e8'], [1, '#eaf8ff']]);
  g.strokeStyle = 'rgba(20,70,110,0.55)'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(-54, 0); g.lineTo(-74, -15); g.quadraticCurveTo(-66, 0, -74, 15); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-2, -19); g.quadraticCurveTo(-8, -36, -22, -38); g.quadraticCurveTo(-14, -26, -18, -15); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(16, 8); g.quadraticCurveTo(8, 20, -2, 24); g.quadraticCurveTo(6, 12, 6, 7); g.closePath(); g.fill(); g.stroke();
  g.beginPath();
  g.moveTo(60, 2); g.quadraticCurveTo(48, -4, 38, -8); g.bezierCurveTo(28, -24, -10, -24, -36, -10);
  g.quadraticCurveTo(-48, -4, -58, -2); g.lineTo(-58, 2); g.quadraticCurveTo(-44, 8, -30, 11);
  g.bezierCurveTo(-5, 19, 25, 15, 40, 6); g.quadraticCurveTo(50, 5, 60, 2);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath(); g.ellipse(6, -14, 26, 4, -0.08, 0, TAU); g.fill();
  g.fillStyle = '#10283c'; circle(g, 39, -3, 2.4); g.fill();
  g.fillStyle = '#ffffff'; circle(g, 39.6, -3.6, 0.8); g.fill();
}

export function shard(g) {
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, 0, 10, 6.6);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 10, 2);
}

export function glint(g) {
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 9);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)'); glow.addColorStop(0.4, 'rgba(200,240,255,0.5)'); glow.addColorStop(1, 'rgba(160,230,255,0)');
  g.fillStyle = glow; circle(g, 0, 0, 9); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, r = i % 2 ? 2.2 : 15;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath(); g.fill();
}

export function dot(g, r) { g.fillStyle = '#ffffff'; circle(g, 0, 0, r); g.fill(); }

export function bead(g, r) {
  softGlow(g, r * 2, 'rgba(60,200,255,0.55)', 'rgba(60,200,255,0)');
  g.fillStyle = radial(g, -r * 0.3, -r * 0.3, 0, 0, 0, r, [[0, '#ffffff'], [1, '#5fd4ff']]);
  circle(g, 0, 0, r); g.fill();
}

export function scrollTrack(g, vw, h, arrowW) {
  g.fillStyle = linear(g, 0, 0, 0, h, [[0, 'rgba(226,232,236,0.92)'], [0.5, 'rgba(240,243,245,0.92)'], [1, 'rgba(250,251,252,0.92)']]);
  g.fillRect(0, 0, vw, h);
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(0, 0, vw, 1);
  g.fillStyle = 'rgba(160,170,180,0.6)'; g.fillRect(0, -1, vw, 1);
  const arrow = (x, dir) => {
    rrect(g, x + 3, 4, arrowW - 6, h - 8, 3);
    g.fillStyle = linear(g, 0, 4, 0, h - 4, [[0, '#f7f7f7'], [0.5, '#ececec'], [0.5, '#dcdcdc'], [1, '#d4d4d4']]);
    g.fill();
    g.strokeStyle = '#a0a0a0'; g.lineWidth = 1; g.stroke();
    const cx = x + arrowW / 2, cy = h / 2;
    g.fillStyle = '#4d6185';
    g.beginPath(); g.moveTo(cx - 3 * dir, cy - 5); g.lineTo(cx + 3 * dir, cy); g.lineTo(cx - 3 * dir, cy + 5); g.closePath(); g.fill();
  };
  arrow(0, -1);
  arrow(vw - arrowW, 1);
}

export const THUMB_THEME = {
  normal: { stops: [[0, '#eaf6fd'], [0.45, '#d9f0fc'], [0.5, '#bee6fd'], [1, '#a7d9f5']], edge: '#3c7fb1' },
  tiny: { stops: [[0, '#ffe9e9'], [0.45, '#ffd0d0'], [0.5, '#ffb0b0'], [1, '#ff9a9a']], edge: '#b13c3c' },
  wide: { stops: [[0, '#effde6'], [0.45, '#dcf8cc'], [0.5, '#b9ef9c'], [1, '#a6e384']], edge: '#4a9a2a' },
  hot: { stops: [[0, '#f4fcff'], [0.45, '#d3f0fe'], [0.5, '#a2dcfb'], [1, '#78c9f4']], edge: '#2a6fa3' },
};

export function thumb(g, w, h, theme) {
  const T = THUMB_THEME[theme];
  rrect(g, 0.6, 0.6, w - 1.2, h - 1.2, 4);
  g.fillStyle = linear(g, 0, 0, 0, h, T.stops); g.fill();
  g.strokeStyle = T.edge; g.lineWidth = 1.2; g.stroke();
  rrect(g, 2, 2, w - 4, h - 4, 3);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1; g.stroke();
}

export function thumbGrip(g, h, theme) {
  const edge = THUMB_THEME[theme].edge;
  for (let i = 0; i < 4; i++) {
    const lx = i * 4 + 0.5;
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.moveTo(lx + 1, 8); g.lineTo(lx + 1, h - 7); g.stroke();
    g.strokeStyle = edge;
    g.beginPath(); g.moveTo(lx, 8); g.lineTo(lx, h - 7); g.stroke();
  }
}

export function thumbGlow(g, w, h) {
  g.shadowColor = 'rgba(60,190,255,0.9)'; g.shadowBlur = 22;
  rrect(g, 0, 0, w, h, 4);
  g.fillStyle = 'rgba(180,230,255,0.9)'; g.fill();
}

export function tooltip(g, txt, tw) {
  rrect(g, 0.5, 0.5, tw - 1, 25, 5);
  g.fillStyle = linear(g, 0, 0, 0, 26, [[0, '#ffffff'], [1, '#e4ecf7']]); g.fill();
  g.strokeStyle = '#767676'; g.lineWidth = 1; g.stroke();
  g.font = `600 13px ${FONT}`;
  g.fillStyle = '#4c4c4c'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(txt, 28, 13.5);
}

export function spinner(g, r) {
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    g.fillStyle = `rgba(40,140,230,${0.15 + (i / 8) * 0.85})`;
    circle(g, Math.cos(a) * r, Math.sin(a) * r, r * 0.28); g.fill();
  }
}

export function shieldBar(g, w) {
  g.shadowColor = 'rgba(80,255,220,0.9)'; g.shadowBlur = 14;
  g.fillStyle = linear(g, 0, -3, 0, 3, [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(60,230,200,0.8)']]);
  g.fillRect(0, -3, w, 6);
}

export function toolbar(g, vw, h) {
  g.fillStyle = linear(g, 0, 0, 0, h, [[0, '#fdfeff'], [0.5, '#e3effa'], [0.51, '#cfe2f3'], [1, '#bcd6ee']]);
  g.fillRect(0, 0, vw, h);
  g.fillStyle = '#8aa6c1'; g.fillRect(0, h - 1, vw, 1);
  g.fillStyle = radial(g, 22, 18, 2, 26, 23, 14, [[0, '#ffffff'], [0.4, '#ffb347'], [1, '#e85d00']]);
  circle(g, 26, 23, 13); g.fill();
  g.font = `700 14px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = '#1e395b'; g.fillText('Fish Toolbar', 46, 23);
  const sx = 150, sw = Math.min(260, vw * 0.25);
  rrect(g, sx, 10, sw, 26, 4);
  g.fillStyle = '#ffffff'; g.fill();
  g.strokeStyle = '#8aa6c1'; g.stroke();
  g.fillStyle = '#9aa'; g.font = `italic 13px ${FONT}`;
  g.fillText('Search the web…', sx + 10, 23);
  g.font = `600 12px ${FONT}`;
  let bx = sx + sw + 14;
  for (const label of ['★ Free Smileys', '☀ Weather 72°F', '$ Get Rich Quick', '♫ Ringtones']) {
    const bw = g.measureText(label).width + 18;
    if (bx + bw > vw - 160) break;
    rrect(g, bx, 11, bw, 24, 12);
    g.fillStyle = linear(g, 0, 11, 0, 35, [[0, '#ffffff'], [1, '#dbe9f6']]); g.fill();
    g.strokeStyle = '#a9c0d6'; g.stroke();
    g.fillStyle = '#1e395b'; g.fillText(label, bx + 9, 23);
    bx += bw + 8;
  }
}

export function hintPill(g, txt, tw) {
  rrect(g, 0.5, 0.5, tw - 1, 37, 19);
  g.fillStyle = linear(g, 0, 0, 0, 38, [
    [0, 'rgba(255,255,255,0.75)'], [0.5, 'rgba(255,255,255,0.35)'], [0.51, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0.4)'],
  ]);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1; g.stroke();
  g.font = `700 17px ${FONT}`;
  g.fillStyle = '#0b4f7a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, tw / 2, 20);
}

let measureCtx = null;
export function measure(txt, font) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(txt).width;
}

export function currentStrip(g, h) {
  g.fillStyle = linear(g, 0, 0, 26, 0, [[0, 'rgba(200,245,255,0.45)'], [1, 'rgba(200,245,255,0)']]);
  g.fillRect(0, 0, 26, h);
}

export function chevron(g) {
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(5, 23); g.lineTo(12, 30); g.lineTo(5, 37); g.stroke();
}

export function bossDialog(g, B, w, h, btn) {
  g.save();
  g.shadowColor = 'rgba(0,40,90,0.45)'; g.shadowBlur = 26; g.shadowOffsetY = 8;
  rrect(g, 0, 0, w, h, 10);
  g.fillStyle = 'rgba(120,190,235,0.9)'; g.fill();
  g.restore();
  g.fillStyle = linear(g, 0, 0, 0, h, [[0, 'rgba(255,255,255,0.85)'], [0.16, 'rgba(190,230,252,0.55)'], [0.17, 'rgba(140,200,240,0.4)'], [1, 'rgba(90,160,220,0.45)']]);
  rrect(g, 0, 0, w, h, 10); g.fill();
  g.strokeStyle = 'rgba(10,40,80,0.8)'; g.lineWidth = 1.2; g.stroke();
  rrect(g, 1.5, 1.5, w - 3, h - 3, 9);
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1; g.stroke();

  g.font = `600 15px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.save(); g.shadowColor = '#fff'; g.shadowBlur = 8;
  g.fillStyle = '#06233d'; g.fillText(B.title, 14, 18, w - 80);
  g.restore();
  const cx = w - 52, cy = 6, cw = 44, ch = 22;
  rrect(g, cx, cy, cw, ch, 4);
  g.fillStyle = linear(g, 0, cy, 0, cy + ch, [[0, '#f0b3a5'], [0.45, '#d9634a'], [0.5, '#c4381c'], [1, '#e07a4c']]);
  g.fill(); g.strokeStyle = 'rgba(90,10,0,0.7)'; g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 2.4;
  const mx = cx + cw / 2, my = cy + ch / 2;
  g.beginPath(); g.moveTo(mx - 5, my - 5); g.lineTo(mx + 5, my + 5); g.moveTo(mx + 5, my - 5); g.lineTo(mx - 5, my + 5); g.stroke();

  const bx = 10, by = 36, bw = w - 20, bh = h - 46;
  g.fillStyle = '#fff'; g.fillRect(bx, by, bw, bh);
  g.fillStyle = linear(g, 0, by + bh - 66, 0, by + bh, [[0, '#f4f7fa'], [1, '#e3e9ef']]);
  g.fillRect(bx, by + bh - 66, bw, 66);
  g.strokeStyle = 'rgba(10,40,70,0.35)'; g.lineWidth = 1; g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  popupIcon(g, 'error', bx + 40, by + 42, 22);
  g.fillStyle = '#1e395b'; g.font = `500 16px ${FONT}`; g.textAlign = 'left';
  B.lines.forEach((ln, i) => g.fillText(ln, bx + 76, by + 30 + i * 24, bw - 90));

  B.buttons.forEach((label, i) => {
    const x = btn.x(i), y = btn.y;
    rrect(g, x, y, btn.w, btn.h, 4);
    g.fillStyle = linear(g, 0, y, 0, y + btn.h, [[0, '#f6f6f6'], [0.5, '#e8e8e8'], [0.51, '#d8d8d8'], [1, '#cdcdcd']]);
    g.fill();
    g.strokeStyle = '#707070'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#000'; g.font = `500 15px ${FONT}`; g.textAlign = 'center';
    g.fillText(label, x + btn.w / 2, y + btn.h / 2 + 1, btn.w - 8);
  });
}

export function errorOrb(g, r) {
  g.fillStyle = radial(g, 0, 0, 0, 0, 0, r * 1.8, [[0, 'rgba(255,90,70,0.5)'], [1, 'rgba(255,90,70,0)']]);
  circle(g, 0, 0, r * 1.8); g.fill();
  popupIcon(g, 'error', 0, 0, r);
  g.fillStyle = radial(g, -r * 0.3, -r * 0.45, 0, -r * 0.3, -r * 0.45, r * 0.7, [[0, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']]);
  circle(g, 0, 0, r); g.fill();
}

/** Windows Update nag that floats down from the update boss. */
export function nagNote(g, w, h) {
  g.save();
  g.shadowColor = 'rgba(0,40,80,0.45)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
  rrect(g, 0, 0, w, h, 7); g.fillStyle = '#f4f9ff'; g.fill();
  g.restore();
  g.fillStyle = linear(g, 0, 0, 0, 16, [[0, '#cfe6fb'], [1, '#9fc8ef']]);
  rrect(g, 0, 0, w, 16, 7); g.fill(); g.fillRect(0, 9, w, 7);
  rrect(g, 0, 0, w, h, 7); g.strokeStyle = 'rgba(20,60,110,0.7)'; g.lineWidth = 1; g.stroke();
  g.font = `700 9px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#123'; g.fillText('Windows Update', 20, 8.5);
  g.fillStyle = '#2f86d6'; g.beginPath(); g.arc(11, 8.5, 4, 0, TAU); g.fill();
  g.font = `600 12px ${FONT}`; g.textAlign = 'center';
  g.fillStyle = '#1e395b'; g.fillText('Restart now?', w / 2, 30);
}

/** A dandelion seed from Bliss.jpg's hills. */
export function seedPuff(g, r) {
  g.fillStyle = radial(g, 0, 0, 0, 0, 0, r * 1.6, [[0, 'rgba(255,70,140,0.75)'], [0.6, 'rgba(255,90,150,0.35)'], [1, 'rgba(255,90,150,0)']]);
  circle(g, 0, 0, r * 1.6); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke();
    circle(g, Math.cos(a) * r, Math.sin(a) * r, 1.6); g.fillStyle = '#fff'; g.fill();
  }
  circle(g, 0, 0, r * 0.32); g.fillStyle = '#d0245e'; g.fill();
}

// ---------- 2007 internet hazards ----------
function ieFrame(g, w, h, title, url) {
  g.save();
  g.shadowColor = 'rgba(0,40,80,0.4)'; g.shadowBlur = 18; g.shadowOffsetY = 5;
  rrect(g, 0, 0, w, h, 8);
  g.fillStyle = 'rgba(150,205,240,0.9)'; g.fill();
  g.restore();
  g.fillStyle = linear(g, 0, 0, 0, 30, [[0, 'rgba(255,255,255,0.8)'], [1, 'rgba(170,215,245,0.4)']]);
  rrect(g, 0, 0, w, 30, 8); g.fill();
  rrect(g, 0, 0, w, h, 8); g.strokeStyle = 'rgba(10,40,70,0.75)'; g.lineWidth = 1; g.stroke();
  g.font = `600 11px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#0a2236'; g.fillText(title, 9, 10, w - 40);
  rrect(g, 8, 17, w - 16, 11, 3); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = 'rgba(60,110,160,0.6)'; g.stroke();
  g.font = `400 8.5px ${FONT}`; g.fillStyle = '#2a5a8a'; g.fillText(url, 13, 22.5, w - 30);
  g.fillStyle = '#ffffff'; g.fillRect(5, 31, w - 10, h - 36);
}

function adButton(g, b, top, bottom, label, sub) {
  rrect(g, b.x, b.y, b.w, b.h, 6);
  g.fillStyle = linear(g, 0, b.y, 0, b.y + b.h, [[0, top], [0.5, bottom], [0.52, bottom], [1, top]]);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke();
  rrect(g, b.x + 2, b.y + 2, b.w - 4, b.h * 0.45, 4);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 2;
  const words = label.split(' ');
  if (b.h > b.w * 0.6 && words.length > 1) {
    g.font = `900 ${Math.min(15, b.w * 0.15)}px ${FONT}`;
    words.forEach((w, i) => g.fillText(w, b.x + b.w / 2, b.y + b.h * (0.5 + (i - (words.length - 1) / 2) * 0.26), b.w - 8));
  } else {
    g.font = `900 ${Math.min(15, b.h * 0.42)}px ${FONT}`;
    g.fillText(label, b.x + b.w / 2, b.y + b.h * (sub ? 0.4 : 0.52), b.w - 8);
  }
  if (sub) { g.font = `600 8px ${FONT}`; g.fillText(sub, b.x + b.w / 2, b.y + b.h * 0.76, b.w - 8); }
  g.restore();
  g.font = `500 7px ${FONT}`; g.fillStyle = '#9aa'; g.textAlign = 'left';
  g.fillText('Advertisement', b.x, b.y - 4);
}

const AD_STYLES = [
  ['#9cf26a', '#2f9e12', 'DOWNLOAD', 'Fast & Free!'],
  ['#ffcf6a', '#e07a10', '▶ START', 'Download'],
  ['#7fd0ff', '#1872d8', 'DOWNLOAD NOW', ''],
  ['#ff9fd0', '#d81872', 'GET IT FREE', '100% safe'],
];

/** A download site with one real link and a pile of ad buttons. slots/real come from the sim. */
export function downloadPage(g, w, h, slots, real) {
  ieFrame(g, w, h, 'FreeFishDownloads.com - Download aqua_drift_setup.exe', 'http://www.freefishdownloads.com/download.php?id=1337&ref=ad');
  let ad = 0;
  slots.forEach((b, i) => {
    if (i === real) {
      rrect(g, b.x, b.y + 2, b.w, b.h - 4, 3);
      g.fillStyle = linear(g, 0, b.y, 0, b.y + b.h, [[0, '#f6f6f6'], [1, '#dcdcdc']]);
      g.fill(); g.strokeStyle = '#8a8a8a'; g.stroke();
      g.font = `400 9.5px ${FONT}`; g.fillStyle = '#1a4fa0'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Download (6.7 MB)', b.x + b.w / 2, b.y + b.h / 2, b.w - 6);
      g.fillRect(b.x + 14, b.y + b.h / 2 + 6, b.w - 28, 0.8);
    } else {
      const s = AD_STYLES[(ad++ + i) % AD_STYLES.length];
      adButton(g, b, s[0], s[1], s[2], b.h > 30 && b.h < b.w * 0.6 ? s[3] : '');
    }
  });
  g.font = `500 7.5px ${FONT}`; g.fillStyle = '#888'; g.textAlign = 'left';
  g.fillText('aqua_drift_setup.exe · 6.7 MB · Downloads: 1,024,768', 12, h - 10, w - 20);
}

export function usedButton(g, b) {
  rrect(g, b.x, b.y, b.w, b.h, 6);
  g.fillStyle = 'rgba(235,235,235,0.97)'; g.fill();
  g.strokeStyle = '#bbb'; g.stroke();
  g.font = `600 9px ${FONT}`; g.fillStyle = '#b33'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('Ad opened in new window', b.x + b.w / 2, b.y + b.h / 2, b.w - 6);
}

/** "Your PC has issues" scanner: a huge trap button and a tiny real close box. */
export function scanPopup(g, w, h, btn, cb) {
  g.save();
  g.shadowColor = 'rgba(80,0,0,0.4)'; g.shadowBlur = 18; g.shadowOffsetY = 5;
  rrect(g, 0, 0, w, h, 6); g.fillStyle = '#c62a1a'; g.fill();
  g.restore();
  g.fillStyle = linear(g, 0, 0, 0, 24, [[0, '#ff7a5a'], [1, '#b81e10']]);
  rrect(g, 0, 0, w, 24, 6); g.fill();
  g.font = `700 11px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.fillText('⚠ WARNING! System Alert', 8, 12, w - 30);
  rrect(g, cb.x, cb.y, cb.w, cb.h, 2); g.fillStyle = '#e5806e'; g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(cb.x + 3, cb.y + 2.5); g.lineTo(cb.x + cb.w - 3, cb.y + cb.h - 2.5); g.moveTo(cb.x + cb.w - 3, cb.y + 2.5); g.lineTo(cb.x + 3, cb.y + cb.h - 2.5); g.stroke();
  g.fillStyle = '#fff8e8'; g.fillRect(4, 26, w - 8, h - 30);
  popupIcon(g, 'warn', 26, 48, 13);
  g.fillStyle = '#a01010'; g.font = `800 12px ${FONT}`; g.textAlign = 'left';
  g.fillText('Your PC has (3) issues!', 46, 42, w - 54);
  g.fillStyle = '#333'; g.font = `500 9px ${FONT}`;
  g.fillText('Spyware, bubbles and 2 viruses found.', 46, 57, w - 54);
  rrect(g, 30, 70, w - 60, 10, 3); g.fillStyle = '#ddd'; g.fill();
  rrect(g, 30, 70, (w - 60) * 0.83, 10, 3); g.fillStyle = linear(g, 0, 70, 0, 80, [[0, '#9cf26a'], [1, '#2f9e12']]); g.fill();
  g.font = `600 7.5px ${FONT}`; g.fillStyle = '#555'; g.textAlign = 'center'; g.fillText('Scanning… 83%', w / 2, 86);
  adButton(g, btn, '#9cf26a', '#2f9e12', 'SCAN NOW!', '');
  g.fillStyle = '#fff8e8'; g.fillRect(btn.x, btn.y - 9, btn.w, 7);
  g.font = `500 6.5px ${FONT}`; g.fillStyle = '#999'; g.textAlign = 'center';
  g.fillText('Recommended by 9 out of 10 fish', w / 2, h - 7);
}

/** Flashing banner ad: punch the monkey (on the left) to win. */
export function monkeyBanner(g, w, h, head) {
  rrect(g, 0, 0, w, h, 4);
  g.fillStyle = linear(g, 0, 0, w, 0, [[0, '#ffe14a'], [0.5, '#ffb000'], [1, '#ff6a00']]);
  g.fill(); g.strokeStyle = '#7a3a00'; g.lineWidth = 2; g.stroke();
  const cx = head.x + head.w / 2, cy = head.y + head.h / 2, r = head.h / 2;
  g.fillStyle = '#7a4a1e'; circle(g, cx, cy, r); g.fill();
  g.fillStyle = '#7a4a1e'; circle(g, cx - r * 0.95, cy - r * 0.1, r * 0.3); g.fill(); circle(g, cx + r * 0.95, cy - r * 0.1, r * 0.3); g.fill();
  g.fillStyle = '#f2c79a'; circle(g, cx, cy + r * 0.18, r * 0.62); g.fill();
  g.fillStyle = '#222'; circle(g, cx - r * 0.25, cy - r * 0.05, r * 0.1); g.fill(); circle(g, cx + r * 0.25, cy - r * 0.05, r * 0.1); g.fill();
  g.strokeStyle = '#5a2a00'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy + r * 0.3, r * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  g.strokeStyle = '#d00'; g.lineWidth = 2;
  circle(g, cx, cy, r + 3); g.stroke();
  g.beginPath(); g.moveTo(cx - r - 6, cy); g.lineTo(cx + r + 6, cy); g.moveTo(cx, cy - r - 6); g.lineTo(cx, cy + r + 6); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.save(); g.shadowColor = '#fff'; g.shadowBlur = 4;
  g.font = `900 17px ${FONT}`; g.fillStyle = '#c40000';
  g.fillText('PUNCH THE MONKEY!', head.x + head.w + 12, h * 0.36, w - head.w - 24);
  g.restore();
  g.font = `800 12px ${FONT}`; g.fillStyle = '#1a3a8a';
  g.fillText('WIN $20!!! Click here →', head.x + head.w + 12, h * 0.72, w - head.w - 24);
}

/** Soap-film shimmer for a bubble rim: a rainbow conic sweep that only shows near the edge. */
export function soapFilm(g, cx, cy, r) {
  const cg = g.createConicGradient(0, cx, cy);
  const cols = ['rgba(255,120,220,0.9)', 'rgba(120,240,255,0.9)', 'rgba(255,240,120,0.85)', 'rgba(170,140,255,0.9)', 'rgba(120,255,190,0.85)', 'rgba(255,120,220,0.9)'];
  cols.forEach((c, i) => cg.addColorStop(i / (cols.length - 1), c));
  g.fillStyle = cg;
  circle(g, cx, cy, r); g.fill();
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  m.addColorStop(0, 'rgba(0,0,0,0)');
  m.addColorStop(0.62, 'rgba(0,0,0,0)');
  m.addColorStop(0.86, 'rgba(0,0,0,0.75)');
  m.addColorStop(0.95, 'rgba(0,0,0,1)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m;
  circle(g, cx, cy, r); g.fill();
  g.globalCompositeOperation = 'source-over';
}

/** The update nobody asked for: a big blue dialog with a tiny close box. */
export function updatePopup(g, w, h, cb) {
  g.save();
  g.shadowColor = 'rgba(0,30,80,0.45)'; g.shadowBlur = 20; g.shadowOffsetY = 6;
  rrect(g, 0, 0, w, h, 8); g.fillStyle = 'rgba(120,180,235,0.95)'; g.fill();
  g.restore();
  g.fillStyle = linear(g, 0, 0, 0, 28, [[0, 'rgba(255,255,255,0.85)'], [1, 'rgba(140,195,240,0.5)']]);
  rrect(g, 0, 0, w, 28, 8); g.fill();
  rrect(g, 0, 0, w, h, 8); g.strokeStyle = 'rgba(10,40,90,0.7)'; g.lineWidth = 1; g.stroke();
  g.font = `600 11.5px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#0a2236';
  g.fillText('Windows Update', 30, 14);
  g.fillStyle = linear(g, 0, 6, 0, 22, [[0, '#ffd75a'], [1, '#e08a00']]);
  g.beginPath(); g.moveTo(17, 5); g.lineTo(25, 8); g.lineTo(24, 16); g.lineTo(17, 22); g.lineTo(10, 16); g.lineTo(9, 8); g.closePath(); g.fill();
  rrect(g, cb.x, cb.y, cb.w, cb.h, 2); g.fillStyle = '#d9534f'; g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(cb.x + 3, cb.y + 2.5); g.lineTo(cb.x + cb.w - 3, cb.y + cb.h - 2.5); g.moveTo(cb.x + cb.w - 3, cb.y + 2.5); g.lineTo(cb.x + 3, cb.y + cb.h - 2.5); g.stroke();
  g.fillStyle = '#f4f8fc'; g.fillRect(5, 30, w - 10, h - 35);
  g.fillStyle = '#1a3f7a'; g.font = `600 13px ${FONT}`;
  g.fillText('Installing update 3 of 37…', 18, 50, w - 36);
  g.fillStyle = '#44607e'; g.font = `400 10px ${FONT}`;
  g.fillText('Do not turn off your fish. This will take a while.', 18, 68, w - 36);
  rrect(g, 18, 82, w - 36, 12, 3); g.fillStyle = '#dde6ee'; g.fill(); g.strokeStyle = '#9fb3c6'; g.stroke();
  rrect(g, 19, 83, (w - 38) * 0.08, 10, 3); g.fillStyle = linear(g, 0, 83, 0, 93, [[0, '#8fe07a'], [1, '#2f9e12']]); g.fill();
  for (const [i, label] of [[0, 'Restart now'], [1, 'Remind me in 10 minutes']]) {
    const bw = i ? 140 : 84, bx = i ? w - 18 - bw : w - 18 - 140 - 8 - 84, by = h - 34;
    rrect(g, bx, by, bw, 22, 3);
    g.fillStyle = linear(g, 0, by, 0, by + 22, [[0, '#fbfbfb'], [1, '#dcdcdc']]); g.fill();
    g.strokeStyle = '#8a8a8a'; g.stroke();
    g.fillStyle = '#222'; g.font = `400 10px ${FONT}`; g.textAlign = 'center';
    g.fillText(label, bx + bw / 2, by + 11, bw - 6);
    g.textAlign = 'left';
  }
}

/** A seamless tile of underwater caustics: bright seams between Voronoi cells. */
export function caustic(g, n) {
  let seed = 9;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pts = Array.from({ length: 14 }, () => [r() * n, r() * n]);
  const d = g.createImageData(n, n), px = d.data;
  const T = (Math.PI * 2) / n;
  for (let y = 0; y < n; y++) for (let x0 = 0; x0 < n; x0++) {
    const x = x0 + Math.sin(y * T * 2) * n * 0.04, yy = y + Math.sin(x0 * T * 3) * n * 0.035;
    let f1 = 1e9, f2 = 1e9;
    for (const [px0, py0] of pts) for (let ox = -n; ox <= n; ox += n) for (let oy = -n; oy <= n; oy += n) {
      const dx = x - px0 - ox, dy = yy - py0 - oy, dd = dx * dx + dy * dy;
      if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
    }
    const e = Math.sqrt(f2) - Math.sqrt(f1);
    const v = Math.max(0, 1 - e / (n * 0.07)) ** 2.4;
    const i = (y * n + x0) * 4;
    px[i] = 220; px[i + 1] = 250; px[i + 2] = 255; px[i + 3] = v * 255;
  }
  g.putImageData(d, 0, 0);
}
