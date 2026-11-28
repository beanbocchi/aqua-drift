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

export function pillar(g, w, h, cap) {
  rrect(g, 0, 0, w, h, 16);
  g.save();
  g.clip();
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
  if (cap) {
    const capY = cap === 'top' ? 0 : h - 34;
    g.fillStyle = cap === 'top'
      ? linear(g, 0, capY, 0, capY + 34, [[0, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']])
      : linear(g, 0, capY, 0, capY + 34, [[0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0.45)']]);
    g.fillRect(0, capY, w, 34);
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.stroke();
  rrect(g, 3, 3, w - 6, h - 6, 13);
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

export function popup(g, o, cb) {
  const { w, h } = o, P = POPUPS[o.v];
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
  g.fillText('OK', bx + bw - 29, by + bh - 13);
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
    case 'toolbar':
      circle(g, -r * 0.1, -r * 0.1, r * 0.3); g.stroke();
      g.beginPath(); g.moveTo(r * 0.12, r * 0.12); g.lineTo(r * 0.42, r * 0.42); g.stroke();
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
