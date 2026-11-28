// World-space sprites: glass, pillars, bricks, pop-ups, toilets, fish, pickups.
import { POPUPS, POWER, PILLAR_HP } from '../config.js';
import { G } from '../state.js';
import { ctx } from '../view.js';
import { img, pat } from '../assets.js';
import { offY, popupClose } from '../level.js';
import { predictPath } from '../fish.js';
import { crackWeb } from '../cracks.js';
import { rrect, rng32, clamp, TAU } from '../util.js';

export function drawGlassBubble(x, y, r, strong) {
  const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.02)');
  g.addColorStop(0.68, strong ? 'rgba(190,245,255,0.14)' : 'rgba(190,245,255,0.08)');
  g.addColorStop(0.92, 'rgba(225,252,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0.85)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  const hg = ctx.createLinearGradient(0, y - r * 0.9, 0, y - r * 0.12);
  hg.addColorStop(0, 'rgba(255,255,255,0.92)');
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.ellipse(x - r * 0.04, y - r * 0.5, r * 0.62, r * 0.36, 0, 0, TAU); ctx.fill();
  if (strong) {
    ctx.strokeStyle = 'rgba(150,255,230,0.55)';
    ctx.lineWidth = r * 0.07;
    ctx.beginPath(); ctx.arc(x, y, r * 0.82, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(x + r * 0.5, y + r * 0.42, r * 0.07, 0, TAU); ctx.fill();
  }
}

/** A plastic wash basin seen from the side (top rim at y). */
export function basin(x, y, s, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x + s * 0.7, y + s * 0.45);
  ctx.lineTo(x - s * 0.7, y + s * 0.45);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.16, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawPillar(o) {
  const dmg = o.hp == null ? 0 : PILLAR_HP - o.hp;
  // About to go: the segment trembles.
  const x = o.x + (o.hp === 1 ? Math.sin(G.t * 60) * 1.5 : 0);
  const y = o.y + offY(o), w = o.w, h = o.h;
  ctx.save();
  rrect(ctx, x, y, w, h, 16);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = pat.pillar || '#2fb8c8';
  ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.02)');
  g.addColorStop(0.85, 'rgba(0,70,110,0.18)');
  g.addColorStop(1, 'rgba(0,40,80,0.4)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(x + w * 0.14, y, w * 0.07, h);
  if (o.cap) {
    const capY = o.cap === 'top' ? y : y + h - 34;
    const cg = ctx.createLinearGradient(0, capY, 0, capY + 34);
    if (o.cap === 'top') { cg.addColorStop(0, 'rgba(255,255,255,0.7)'); cg.addColorStop(1, 'rgba(255,255,255,0)'); }
    else { cg.addColorStop(0, 'rgba(255,255,255,0)'); cg.addColorStop(1, 'rgba(255,255,255,0.45)'); }
    ctx.fillStyle = cg; ctx.fillRect(x, capY, w, 34);
  }
  if (dmg) ctx.fillStyle = 'rgba(235,252,255,' + (dmg * 0.05) + ')', ctx.fillRect(x, y, w, h);
  if (o.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (o.flash * 0.5) + ')'; ctx.fillRect(x, y, w, h); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  rrect(ctx, x + 3, y + 3, w - 6, h - 6, 13);
  ctx.strokeStyle = 'rgba(0,90,140,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  if (dmg) {
    rrect(ctx, x, y, w, h, 16);
    ctx.clip();
    pillarCracks(o, x, y, dmg);
  }
  ctx.restore();
}

/** Spider-web fractures at every impact (geometry from cracks.js). */
function pillarCracks(o, x, y, dmg) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const c of o.cracks) {
    const web = crackWeb(c.seed, dmg);
    const cx = x + c.x, cy = y + c.y;
    // frosted halo where the glass is crushed
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, web.radius * 0.45);
    halo.addColorStop(0, 'rgba(255,255,255,0.45)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, web.radius * 0.45, 0, TAU); ctx.fill();
    // each crack: a dark refraction edge, then the bright fracture line
    for (const [col, dx, extra] of [['rgba(0,45,75,0.4)', 0.8, 0.6], ['rgba(255,255,255,0.92)', 0, 0]]) {
      ctx.strokeStyle = col;
      for (const ln of web.lines) {
        ctx.lineWidth = ln.w + extra;
        ctx.beginPath();
        ln.pts.forEach(([px, py], i) => (i ? ctx.lineTo(cx + px + dx, cy + py + dx) : ctx.moveTo(cx + px + dx, cy + py + dx)));
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const chip of web.chips) {
      ctx.beginPath();
      chip.forEach(([px, py], i) => (i ? ctx.lineTo(cx + px, cy + py) : ctx.moveTo(cx + px, cy + py)));
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}

function crack(o, x, y, w, h) {
  const r = rng32(o.seed | 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  let cx = x + w * (0.3 + r() * 0.4), cy = y;
  ctx.moveTo(cx, cy);
  while (cy < y + h) { cx += (r() - 0.5) * w * 0.3; cy += h * (0.2 + r() * 0.2); ctx.lineTo(cx, cy); }
  ctx.stroke();
}

function glossy(x, y, w, h) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.48, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  g.addColorStop(1, 'rgba(255,255,255,0.35)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}

export function drawBrick(o) {
  if (o.plastic) { drawPlastic(o); return; }
  const y = o.y + offY(o), x = o.x, w = o.w, h = o.h;
  ctx.save();
  rrect(ctx, x, y, w, h, 8);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = pat.glass || '#8fe8ff';
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = o.color;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  glossy(x, y, w, h);
  if (o.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (o.flash * 0.7) + ')'; ctx.fillRect(x, y, w, h); }
  if (o.maxHp > 1 && o.hp < o.maxHp) crack(o, x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.6; ctx.stroke();
  if (o.maxHp > 1) {
    rrect(ctx, x + 4, y + 4, w - 8, h - 8, 5);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.restore();
}

/** Household zone: bricks become plastic stools (tall) or wash basins (wide). */
function drawPlastic(o) {
  const y = o.y + offY(o), x = o.x, w = o.w, h = o.h;
  ctx.save();
  ctx.beginPath();
  if (w > h * 1.3) {
    // basin
    ctx.moveTo(x, y + h * 0.18);
    ctx.lineTo(x + w, y + h * 0.18);
    ctx.lineTo(x + w * 0.84, y + h);
    ctx.lineTo(x + w * 0.16, y + h);
  } else {
    // stool: seat + flared legs with a cut-out
    ctx.moveTo(x + 2, y);
    ctx.lineTo(x + w - 2, y);
    ctx.lineTo(x + w - 2, y + h * 0.16);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w * 0.7, y + h);
    ctx.quadraticCurveTo(x + w / 2, y + h * 0.55, x + w * 0.3, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + 2, y + h * 0.16);
  }
  ctx.closePath();
  ctx.fillStyle = o.color; ctx.fill();
  ctx.save(); ctx.clip();
  glossy(x, y, w, h);
  if (o.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (o.flash * 0.7) + ')'; ctx.fillRect(x, y, w, h); }
  if (o.maxHp > 1 && o.hp < o.maxHp) crack(o, x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (w > h * 1.3) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.18, w / 2, h * 0.16, 0, 0, TAU); ctx.fill();
  }
  if (o.maxHp > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '800 10px "Segoe UI", Ubuntu, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('x2', x + w / 2, y + h * 0.55);
  }
  ctx.restore();
}

function popupIcon(kind, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2;
  const disc = (c1, c2) => {
    const g = ctx.createRadialGradient(-s * 0.3, -s * 0.3, s * 0.1, 0, 0, s);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s, 0, TAU); ctx.fill();
  };
  ctx.font = `800 ${s * 1.3}px "Segoe UI", Ubuntu, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (kind === 'warn') {
    const g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, '#ffe680'); g.addColorStop(1, '#f2a50c');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s, s * 0.85); ctx.lineTo(-s, s * 0.85); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#222'; ctx.fillText('!', 0, s * 0.2);
  } else if (kind === 'error') {
    disc('#ff9a8a', '#c4180c');
    ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.28;
    ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.4); ctx.lineTo(s * 0.4, s * 0.4); ctx.moveTo(s * 0.4, -s * 0.4); ctx.lineTo(-s * 0.4, s * 0.4); ctx.stroke();
  } else if (kind === 'info') {
    disc('#a8dcff', '#1565c0');
    ctx.fillStyle = '#fff'; ctx.fillText('i', 0, s * 0.05);
  } else if (kind === 'star') {
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.45 : s;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d18a00'; ctx.lineWidth = 1; ctx.stroke();
  } else if (kind === 'smile') {
    disc('#fff6a0', '#f2b70c');
    ctx.fillStyle = '#5a3a00';
    ctx.beginPath(); ctx.arc(-s * 0.32, -s * 0.2, s * 0.12, 0, TAU); ctx.arc(s * 0.32, -s * 0.2, s * 0.12, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = s * 0.12;
    ctx.beginPath(); ctx.arc(0, s * 0.05, s * 0.5, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  } else if (kind === 'heart') {
    ctx.fillStyle = '#ff4f8a';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.9);
    ctx.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.5, -s * 1.1, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.5, -s * 1.1, s * 1.4, -s * 0.1, 0, s * 0.9);
    ctx.fill();
  }
  ctx.restore();
}

/** An Aero-glass pop-up window. Hitting its red X closes it instantly. */
export function drawPopup(o) {
  const x = o.x, y = o.y + offY(o), w = o.w, h = o.h, P = POPUPS[o.v];
  ctx.save();
  ctx.shadowColor = 'rgba(0,40,80,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  rrect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(160,210,240,0.85)'; ctx.fill();
  ctx.shadowColor = 'transparent';
  const fg = ctx.createLinearGradient(0, y, 0, y + h);
  fg.addColorStop(0, 'rgba(255,255,255,0.75)');
  fg.addColorStop(0.22, 'rgba(200,235,250,0.4)');
  fg.addColorStop(1, 'rgba(120,190,230,0.3)');
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(10,40,70,0.75)'; ctx.lineWidth = 1; ctx.stroke();
  rrect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 7);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();

  ctx.font = '600 11px "Segoe UI", Ubuntu, Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 6;
  ctx.fillStyle = '#0a2236';
  ctx.fillText(P.title, x + 9, y + 13, w - 60);
  ctx.shadowBlur = 0;

  const cb = popupClose(o, y);
  rrect(ctx, cb.x, cb.y, cb.w, cb.h, 4);
  const rg = ctx.createLinearGradient(0, cb.y, 0, cb.y + cb.h);
  rg.addColorStop(0, '#f0b3a5'); rg.addColorStop(0.45, '#d9634a'); rg.addColorStop(0.5, '#c4381c'); rg.addColorStop(1, '#e07a4c');
  ctx.fillStyle = rg; ctx.fill();
  ctx.strokeStyle = 'rgba(90,10,0,0.7)'; ctx.stroke();
  const pulse = 0.6 + 0.4 * Math.sin(G.t * 6 + o.seed);
  ctx.strokeStyle = `rgba(255,255,255,${0.5 * pulse})`; ctx.lineWidth = 2;
  rrect(ctx, cb.x - 3, cb.y - 3, cb.w + 6, cb.h + 6, 6); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  const mx = cb.x + cb.w / 2, my = cb.y + cb.h / 2;
  ctx.beginPath(); ctx.moveTo(mx - 4, my - 4); ctx.lineTo(mx + 4, my + 4); ctx.moveTo(mx + 4, my - 4); ctx.lineTo(mx - 4, my + 4); ctx.stroke();

  const bx = x + 6, by = y + 26, bw = w - 12, bh = h - 32;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = 'rgba(10,40,70,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  popupIcon(P.icon, bx + 20, by + 24, 11);
  ctx.fillStyle = '#1e395b';
  ctx.font = '500 10.5px "Segoe UI", Ubuntu, Arial, sans-serif';
  P.lines.forEach((ln, i) => ctx.fillText(ln, bx + 38, by + 16 + i * 15, bw - 44));
  // fake OK button
  rrect(ctx, bx + bw - 52, by + bh - 22, 46, 17, 3);
  const okg = ctx.createLinearGradient(0, by + bh - 22, 0, by + bh - 5);
  okg.addColorStop(0, '#f2f2f2'); okg.addColorStop(0.5, '#e6e6e6'); okg.addColorStop(0.51, '#d6d6d6'); okg.addColorStop(1, '#cfcfcf');
  ctx.fillStyle = okg; ctx.fill();
  ctx.strokeStyle = '#3c7fb1'; ctx.stroke();
  ctx.fillStyle = '#000'; ctx.textAlign = 'center';
  ctx.fillText('OK', bx + bw - 29, by + bh - 13);

  if (o.flash > 0) { rrect(ctx, x, y, w, h, 8); ctx.fillStyle = `rgba(255,255,255,${o.flash * 0.6})`; ctx.fill(); }
  if (o.hp < o.maxHp) {
    ctx.save(); rrect(ctx, x, y, w, h, 8); ctx.clip();
    for (let i = 0; i < o.maxHp - o.hp; i++) crack({ seed: o.seed + i * 7 }, x + i * w * 0.3, y, w * 0.5, h);
    ctx.restore();
  }
  ctx.restore();
}

/** The sponsored golden-glow toilet. Touch it to warp ahead. */
export function drawToilet(o) {
  const x = o.x, y = o.y + Math.sin(G.t * 2 + o.ph) * 5;
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 90);
  glow.addColorStop(0, 'rgba(255,230,120,0.5)'); glow.addColorStop(1, 'rgba(255,200,80,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 90, 0, TAU); ctx.fill();
  ctx.translate(x, y);
  const porcelain = (y0, y1) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#e2eef6'); g.addColorStop(1, '#a9c3d6');
    return g;
  };
  ctx.strokeStyle = 'rgba(40,80,120,0.55)'; ctx.lineWidth = 1.4;
  // tank
  rrect(ctx, -36, -48, 22, 46, 5); ctx.fillStyle = porcelain(-48, 0); ctx.fill(); ctx.stroke();
  rrect(ctx, -39, -52, 28, 7, 3); ctx.fill(); ctx.stroke();
  // bowl
  ctx.beginPath();
  ctx.moveTo(-16, -6);
  ctx.lineTo(36, -6);
  ctx.quadraticCurveTo(34, 22, 12, 26);
  ctx.lineTo(14, 38); ctx.lineTo(-6, 38); ctx.lineTo(-4, 24);
  ctx.quadraticCurveTo(-16, 16, -16, -6);
  ctx.closePath();
  ctx.fillStyle = porcelain(-6, 38); ctx.fill(); ctx.stroke();
  // seat + swirling water
  ctx.beginPath(); ctx.ellipse(10, -6, 27, 6, 0, 0, TAU);
  ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(10, -6, 18, 3.4, 0, 0, TAU);
  ctx.fillStyle = '#5fc8f5'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(10, -6, 10, 1.8, G.t * 4, 0, Math.PI * 1.4); ctx.stroke();
  // gloss
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(-33, -44, 4, 34);
  // label pill
  ctx.font = '800 12px "Segoe UI", Ubuntu, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  rrect(ctx, -30, -80, 70, 20, 10);
  const lg = ctx.createLinearGradient(0, -80, 0, -60);
  lg.addColorStop(0, '#fff2b0'); lg.addColorStop(0.5, '#ffc94a'); lg.addColorStop(0.51, '#f2a91c'); lg.addColorStop(1, '#ffd36b');
  ctx.fillStyle = lg; ctx.fill();
  ctx.strokeStyle = 'rgba(140,80,0,0.6)'; ctx.stroke();
  ctx.fillStyle = '#5a3200';
  ctx.fillText('WARP ✦', 5, -70);
  ctx.restore();
}

export function drawFish(f) {
  const sq = f.sq * 0.12;
  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.scale !== 1) ctx.scale(f.scale, f.scale);
  const sp = Math.hypot(f.vx, f.vy) || 1;
  const lagX = f.launched ? -f.vx / sp * f.r * 0.1 : 0;
  const lagY = f.launched ? -f.vy / sp * f.r * 0.1 : 0;
  if (img.fish) {
    ctx.save();
    ctx.translate(lagX, lagY + Math.sin(G.t * 5) * 1.2);
    ctx.scale(f.face, 1);
    ctx.rotate(f.tilt);
    const fw = f.r * 1.95;
    const fh = fw * img.fish.height / img.fish.width;
    const wig = 1 + Math.sin(G.t * 10) * 0.025;
    ctx.drawImage(img.fish, -fw / 2, -fh / 2, fw * wig, fh);
    ctx.restore();
  }
  ctx.scale(1 + sq, 1 - sq);
  drawGlassBubble(0, 0, f.r, true);
  if (G.fx.pierce > 0) {
    ctx.strokeStyle = `rgba(255,120,220,${0.5 + 0.4 * Math.sin(G.t * 12)})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, f.r + 4, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

export function drawPearl(p) {
  const y = p.y + offY(p) + Math.sin(G.t * 2 + p.ph) * 4;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, y, 0, p.x, y, p.r * 2.4);
  g.addColorStop(0, 'rgba(255,250,200,0.5)');
  g.addColorStop(1, 'rgba(255,250,200,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, y, p.r * 2.4, 0, TAU); ctx.fill();
  const b = ctx.createRadialGradient(p.x - p.r * 0.35, y - p.r * 0.4, p.r * 0.1, p.x, y, p.r);
  b.addColorStop(0, '#ffffff');
  b.addColorStop(0.5, '#fff1b8');
  b.addColorStop(1, '#f0b84a');
  ctx.fillStyle = b;
  ctx.beginPath(); ctx.arc(p.x, y, p.r, 0, TAU); ctx.fill();
  ctx.restore();
  drawGlassBubble(p.x, y, p.r, false);
}

export function drawButterfly(b) {
  const y = b.y + offY(b) + Math.sin(G.t * 2.4 + b.ph) * 8;
  ctx.save();
  const glow = ctx.createRadialGradient(b.x, y, 0, b.x, y, b.r * 2.3);
  glow.addColorStop(0, 'rgba(255,220,100,0.42)');
  glow.addColorStop(1, 'rgba(255,180,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(b.x, y, b.r * 2.3, 0, TAU); ctx.fill();
  if (img.butterfly) {
    const flap = 0.82 + Math.abs(Math.sin(G.t * 7 + b.ph)) * 0.18;
    const w = b.r * 2.6, h = w * img.butterfly.height / img.butterfly.width;
    ctx.translate(b.x, y);
    ctx.rotate(Math.sin(G.t * 2.2 + b.ph) * 0.13);
    ctx.scale(flap, 1);
    ctx.shadowColor = 'rgba(255,210,70,0.8)'; ctx.shadowBlur = 12;
    ctx.drawImage(img.butterfly, -w / 2, -h / 2, w, h);
  }
  ctx.restore();
}

function capsuleIcon(kind, r) {
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
  ctx.font = `900 ${r * 0.62}px "Segoe UI", Ubuntu, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  switch (kind) {
    case 'multi':
      for (const [dx, dy] of [[0, -0.32], [-0.32, 0.22], [0.32, 0.22]]) { ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.2, 0, TAU); ctx.fill(); }
      break;
    case 'wide': ctx.fillText('RAM', 0, r * 0.04); break;
    case 'slow':
      ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.32); ctx.moveTo(0, 0); ctx.lineTo(r * 0.24, r * 0.12); ctx.stroke();
      break;
    case 'shield':
      ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.45, -r * 0.35); ctx.lineTo(r * 0.38, r * 0.15);
      ctx.quadraticCurveTo(r * 0.2, r * 0.45, 0, r * 0.58); ctx.quadraticCurveTo(-r * 0.2, r * 0.45, -r * 0.38, r * 0.15);
      ctx.lineTo(-r * 0.45, -r * 0.35); ctx.closePath(); ctx.fill();
      break;
    case 'magnet':
      ctx.lineWidth = r * 0.26; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.36, 0); ctx.lineTo(-r * 0.36, -r * 0.4); ctx.moveTo(r * 0.36, 0); ctx.lineTo(r * 0.36, -r * 0.4); ctx.stroke();
      break;
    case 'pierce':
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? r * 0.18 : r * 0.6; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      break;
    case 'shake':
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) { const xx = -r * 0.5 + i * r * 0.125, yy = k * r * 0.3 + Math.sin(i * 1.6) * r * 0.08; if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); }
        ctx.stroke();
      }
      break;
    case 'tiny': ctx.font = `900 ${r * 0.9}px "Segoe UI", Ubuntu, Arial, sans-serif`; ctx.fillText('$', 0, r * 0.05); break;
    case 'toolbar':
      ctx.beginPath(); ctx.arc(-r * 0.1, -r * 0.1, r * 0.3, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.12, r * 0.12); ctx.lineTo(r * 0.42, r * 0.42); ctx.stroke();
      break;
  }
  ctx.lineCap = 'butt';
}

export function drawCapsule(c) {
  const P = POWER[c.kind], x = c.dx, y = c.y, r = c.r;
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
  glow.addColorStop(0, P.color + '88'); glow.addColorStop(1, P.color + '00');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, P.color); g.addColorStop(1, P.color);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.translate(x, y);
  capsuleIcon(c.kind, r);
  ctx.restore();
  drawGlassBubble(x, y, r, false);
  if (P.troll) {
    // pop-up-ad bait label
    const blink = Math.sin(G.t * 10) > 0;
    ctx.save();
    ctx.font = '900 11px "Segoe UI", Ubuntu, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = blink ? '#ffef3a' : '#ff3b3b';
    ctx.strokeStyle = 'rgba(80,0,0,0.8)'; ctx.lineWidth = 3;
    const label = c.kind === 'tiny' ? 'FREE!!' : 'CLICK ME';
    ctx.strokeText(label, x, y - r - 10);
    ctx.fillText(label, x, y - r - 10);
    ctx.restore();
  }
}

/** Dolphins (open water) and jumping fish (household flood). */
export function drawJumper(j) {
  ctx.save();
  ctx.translate(j.x, j.y);
  const dir = j.vx < 0 ? -1 : 1;
  ctx.scale(dir, 1);
  ctx.rotate(Math.atan2(j.vy, Math.abs(j.vx)) * 0.9);
  if (j.kind === 'fish' && img.fish) {
    const w = 96, h = w * img.fish.height / img.fish.width;
    ctx.drawImage(img.fish, -w / 2, -h / 2, w * (1 + Math.sin(G.t * 14) * 0.04), h);
    ctx.restore();
    return;
  }
  const body = ctx.createLinearGradient(0, -24, 0, 18);
  body.addColorStop(0, '#3f7fb3'); body.addColorStop(0.5, '#86c3e8'); body.addColorStop(1, '#eaf8ff');
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(20,70,110,0.55)'; ctx.lineWidth = 1.3;
  // tail fluke
  ctx.beginPath(); ctx.moveTo(-54, 0); ctx.lineTo(-74, -15); ctx.quadraticCurveTo(-66, 0, -74, 15); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // dorsal + pectoral fins
  ctx.beginPath(); ctx.moveTo(-2, -19); ctx.quadraticCurveTo(-8, -36, -22, -38); ctx.quadraticCurveTo(-14, -26, -18, -15); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(16, 8); ctx.quadraticCurveTo(8, 20, -2, 24); ctx.quadraticCurveTo(6, 12, 6, 7); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // body
  ctx.beginPath();
  ctx.moveTo(60, 2);
  ctx.quadraticCurveTo(48, -4, 38, -8);
  ctx.bezierCurveTo(28, -24, -10, -24, -36, -10);
  ctx.quadraticCurveTo(-48, -4, -58, -2);
  ctx.lineTo(-58, 2);
  ctx.quadraticCurveTo(-44, 8, -30, 11);
  ctx.bezierCurveTo(-5, 19, 25, 15, 40, 6);
  ctx.quadraticCurveTo(50, 5, 60, 2);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(6, -14, 26, 4, -0.08, 0, TAU); ctx.fill();
  ctx.fillStyle = '#10283c';
  ctx.beginPath(); ctx.arc(39, -3, 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(39.6, -3.6, 0.8, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawParticles() {
  for (const p of G.particles) {
    const a = 1 - p.life / p.max;
    ctx.globalAlpha = a;
    if (p.kind === 'shard') {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.2);
      ctx.restore();
    } else if (p.kind === 'bubble') {
      drawGlassBubble(p.x, p.y, p.size * 0.8, false);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a * 0.8 + 0.5, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawText(tx) {
  const a = clamp(1 - tx.life / tx.max, 0, 1);
  ctx.save();
  ctx.globalAlpha = Math.min(1, a * 2);
  ctx.font = '800 ' + tx.size + 'px "Segoe UI", Ubuntu, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, tx.size / 7);
  ctx.strokeStyle = 'rgba(0,80,140,0.75)';
  ctx.strokeText(tx.txt, tx.x, tx.y);
  ctx.fillStyle = tx.color;
  ctx.fillText(tx.txt, tx.x, tx.y);
  ctx.restore();
}

/** Catch & Throw: the glossy predicted path plus the hold timer around the bubble. */
export function drawAim(f, aim, holdFrac) {
  const { pts, hits } = predictPath(f.x, f.y, aim, f.r);
  ctx.save();
  for (const o of hits) {
    if (o.dead) continue;
    const oy = o.y + offY(o);
    rrect(ctx, o.x - 3, oy - 3, o.w + 6, o.h + 6, 10);
    ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.35 * Math.sin(G.t * 10)})`;
    ctx.lineWidth = 2.5; ctx.stroke();
  }
  ctx.shadowColor = 'rgba(60,200,255,0.9)'; ctx.shadowBlur = 8;
  pts.forEach((p, i) => {
    if (i === 0) return;
    const a = 1 - i / pts.length;
    ctx.globalAlpha = 0.25 + a * 0.75;
    if (p.bounce) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, TAU); ctx.stroke();
    } else {
      const r = 2.5 + a * 3.5;
      const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, 0, p.x, p.y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#5fd4ff');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  if (holdFrac > 0) {
    ctx.strokeStyle = holdFrac > 0.75 ? '#ff6b5a' : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 7, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - holdFrac)); ctx.stroke();
    ctx.lineCap = 'butt';
  }
  ctx.restore();
}
