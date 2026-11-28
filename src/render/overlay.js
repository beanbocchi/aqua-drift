// Screen-fixed canvas UI: the scrollbar platform, troll toolbar, flood, hints.
import { VH, PADDLE_Y, PADDLE_H, TRACK_Y, TRACK_H, ARROW_W, TOOLBAR_H } from '../config.js';
import { G } from '../state.js';
import { V, ctx, viewTop } from '../view.js';
import { rrect, TAU } from '../util.js';

const FONT = '"Segoe UI", Ubuntu, Arial, sans-serif';

function spinner(x, y, r) {
  for (let i = 0; i < 8; i++) {
    const a = G.t * 7 + i * TAU / 8;
    ctx.fillStyle = `rgba(40,140,230,${0.15 + (i / 8) * 0.85})`;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.28, 0, TAU); ctx.fill();
  }
}

function tooltip(cx, y, txt) {
  ctx.font = `600 13px ${FONT}`;
  const tw = ctx.measureText(txt).width + 40;
  const x = Math.max(4, Math.min(V.VW - tw - 4, cx - tw / 2));
  rrect(ctx, x, y, tw, 26, 5);
  const g = ctx.createLinearGradient(0, y, 0, y + 26);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e4ecf7');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#767676'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#4c4c4c'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(txt, x + 28, y + 13.5);
  spinner(x + 14, y + 13, 6);
}

// Windows 7 style horizontal scrollbar: track + arrow buttons + glossy thumb (the platform)
export function drawScrollbar() {
  const y = TRACK_Y, h = TRACK_H;
  ctx.save();
  const tg = ctx.createLinearGradient(0, y, 0, y + h);
  tg.addColorStop(0, 'rgba(226,232,236,0.92)');
  tg.addColorStop(0.5, 'rgba(240,243,245,0.92)');
  tg.addColorStop(1, 'rgba(250,251,252,0.92)');
  ctx.fillStyle = tg;
  ctx.fillRect(0, y, V.VW, h);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(0, y, V.VW, 1);
  ctx.fillStyle = 'rgba(160,170,180,0.6)'; ctx.fillRect(0, y - 1, V.VW, 1);

  const drawArrow = (x, dir, active) => {
    rrect(ctx, x + 3, y + 4, ARROW_W - 6, h - 8, 3);
    const bg = ctx.createLinearGradient(0, y + 4, 0, y + h - 4);
    if (active) {
      bg.addColorStop(0, '#e5f5fd'); bg.addColorStop(0.5, '#d1ecfb'); bg.addColorStop(0.5, '#b4def7'); bg.addColorStop(1, '#a3d4f2');
    } else {
      bg.addColorStop(0, '#f7f7f7'); bg.addColorStop(0.5, '#ececec'); bg.addColorStop(0.5, '#dcdcdc'); bg.addColorStop(1, '#d4d4d4');
    }
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = active ? '#3c7fb1' : '#a0a0a0'; ctx.lineWidth = 1; ctx.stroke();
    const cx = x + ARROW_W / 2, cy = y + h / 2;
    ctx.fillStyle = active ? '#1d4f7a' : '#4d6185';
    ctx.beginPath();
    ctx.moveTo(cx - 3 * dir, cy - 5); ctx.lineTo(cx + 3 * dir, cy); ctx.lineTo(cx - 3 * dir, cy + 5);
    ctx.closePath(); ctx.fill();
  };
  drawArrow(0, -1, false);
  drawArrow(V.VW - ARROW_W, 1, false);

  // thumb
  const P = G.paddle;
  const x = P.x, ty = PADDLE_Y, w = P.w, th = PADDLE_H;
  const tiny = G.fx.tiny > 0, wide = G.fx.wide > 0;
  if (P.glow > 0) {
    ctx.save();
    ctx.shadowColor = 'rgba(60,190,255,' + (0.9 * P.glow) + ')';
    ctx.shadowBlur = 22 * P.glow;
    rrect(ctx, x, ty, w, th, 4);
    ctx.fillStyle = 'rgba(180,230,255,0.9)'; ctx.fill();
    ctx.restore();
  }
  rrect(ctx, x, ty, w, th, 4);
  const g = ctx.createLinearGradient(0, ty, 0, ty + th);
  if (tiny) {
    g.addColorStop(0, '#ffe9e9'); g.addColorStop(0.45, '#ffd0d0'); g.addColorStop(0.5, '#ffb0b0'); g.addColorStop(1, '#ff9a9a');
  } else if (wide) {
    g.addColorStop(0, '#effde6'); g.addColorStop(0.45, '#dcf8cc'); g.addColorStop(0.5, '#b9ef9c'); g.addColorStop(1, '#a6e384');
  } else {
    g.addColorStop(0, '#eaf6fd'); g.addColorStop(0.45, '#d9f0fc'); g.addColorStop(0.5, '#bee6fd'); g.addColorStop(1, '#a7d9f5');
  }
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = tiny ? '#b13c3c' : wide ? '#4a9a2a' : '#3c7fb1'; ctx.lineWidth = 1.2; ctx.stroke();
  rrect(ctx, x + 1.5, ty + 1.5, w - 3, th - 3, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1; ctx.stroke();
  const gx = x + w / 2 - 6;
  for (let i = 0; i < 4; i++) {
    const lx = Math.round(gx + i * 4) + 0.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.moveTo(lx + 1, ty + 8); ctx.lineTo(lx + 1, ty + th - 7); ctx.stroke();
    ctx.strokeStyle = tiny ? '#b13c3c' : wide ? '#4a9a2a' : '#3c7fb1';
    ctx.beginPath(); ctx.moveTo(lx, ty + 8); ctx.lineTo(lx, ty + th - 7); ctx.stroke();
  }

  // "Not Responding" troll
  if (G.nr.phase === 'frozen') {
    rrect(ctx, x - 2, ty - 2, w + 4, th + 4, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
    tooltip(x + w / 2, ty - 40, 'Scrollbar (Not Responding)');
  } else if (G.nr.phase === 'warn') {
    tooltip(x + w / 2, ty - 40, 'Scrollbar is busy…');
  }
  ctx.restore();
}

export function drawShield() {
  if (G.fx.shield <= 0) return;
  const blink = G.fx.shield < 3 && Math.sin(G.t * 18) < 0;
  if (blink) return;
  const y = TRACK_Y - 6;
  ctx.save();
  ctx.shadowColor = 'rgba(80,255,220,0.9)'; ctx.shadowBlur = 14;
  const g = ctx.createLinearGradient(0, y - 3, 0, y + 3);
  g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(60,230,200,0.8)');
  ctx.fillStyle = g;
  ctx.fillRect(ARROW_W, y - 3, V.VW - ARROW_W * 2, 6);
  ctx.restore();
}

/** The flood rises over everything, scrollbar included. */
export function drawFlood() {
  const h = G.flood.h;
  if (h < 1) return;
  const top = VH - h;
  ctx.save();
  const g = ctx.createLinearGradient(0, top, 0, VH);
  g.addColorStop(0, 'rgba(90,190,235,0.45)');
  g.addColorStop(1, 'rgba(20,80,170,0.6)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, VH + 80);
  for (let x = 0; x <= V.VW + 20; x += 20) ctx.lineTo(x, top + Math.sin(x * 0.02 + G.t * 2) * 5 + Math.sin(x * 0.007 - G.t) * 4);
  ctx.lineTo(V.VW, VH + 80);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= V.VW + 20; x += 20) {
    const yy = top + Math.sin(x * 0.02 + G.t * 2) * 5 + Math.sin(x * 0.007 - G.t) * 4;
    if (x) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
  }
  ctx.stroke();
  ctx.restore();
}

/** The troll "Fish Toolbar" lowers the ceiling. */
export function drawToolbar() {
  if (G.fx.toolbar <= 0) return;
  const y = viewTop(), h = TOOLBAR_H;
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#fdfeff'); g.addColorStop(0.5, '#e3effa'); g.addColorStop(0.51, '#cfe2f3'); g.addColorStop(1, '#bcd6ee');
  ctx.fillStyle = g; ctx.fillRect(0, y, V.VW, h);
  ctx.fillStyle = '#8aa6c1'; ctx.fillRect(0, y + h - 1, V.VW, 1);
  // logo orb
  const og = ctx.createRadialGradient(22, y + 18, 2, 26, y + 23, 14);
  og.addColorStop(0, '#ffffff'); og.addColorStop(0.4, '#ffb347'); og.addColorStop(1, '#e85d00');
  ctx.fillStyle = og; ctx.beginPath(); ctx.arc(26, y + 23, 13, 0, TAU); ctx.fill();
  ctx.font = `700 14px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = '#1e395b';
  ctx.fillText('Fish Toolbar', 46, y + 23);
  // search box
  const sx = 150, sw = Math.min(260, V.VW * 0.25);
  rrect(ctx, sx, y + 10, sw, 26, 4);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#8aa6c1'; ctx.stroke();
  ctx.fillStyle = '#9aa'; ctx.font = `italic 13px ${FONT}`;
  ctx.fillText('Search the web…', sx + 10, y + 23);
  ctx.font = `600 12px ${FONT}`;
  let bx = sx + sw + 14;
  for (const label of ['★ Free Smileys', '☀ Weather 72°F', '$ Get Rich Quick', '♫ Ringtones']) {
    const bw = ctx.measureText(label).width + 18;
    if (bx + bw > V.VW - 160) break;
    rrect(ctx, bx, y + 11, bw, 24, 12);
    const bg = ctx.createLinearGradient(0, y + 11, 0, y + 35);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#dbe9f6');
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = '#a9c0d6'; ctx.stroke();
    ctx.fillStyle = '#1e395b';
    ctx.fillText(label, bx + 9, y + 23);
    bx += bw + 8;
  }
  ctx.textAlign = 'right'; ctx.fillStyle = '#b13c3c';
  ctx.fillText('Uninstalling in ' + Math.ceil(G.fx.toolbar) + 's', V.VW - 14, y + 23);
  ctx.restore();
}

export function drawHint(txt) {
  ctx.save();
  ctx.font = `700 17px ${FONT}`;
  const tw = ctx.measureText(txt).width + 34;
  const x = V.VW / 2 - tw / 2, y = VH * 0.55;
  ctx.globalAlpha = 0.75 + Math.sin(G.t * 4) * 0.25;
  rrect(ctx, x, y, tw, 38, 19);
  const g = ctx.createLinearGradient(0, y, 0, y + 38);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.51, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0.4)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#0b4f7a';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(txt, V.VW / 2, y + 20);
  ctx.restore();
}

/** Slow-motion tint while Aero Peek is active. */
export function drawPeekTint() {
  if (G.fx.slow <= 0) return;
  ctx.save();
  ctx.fillStyle = 'rgba(150,130,255,0.08)';
  ctx.fillRect(0, viewTop(), V.VW, VH - viewTop());
  ctx.restore();
}

/** The left screen edge is the current: a glossy strip with chevrons flowing right. */
export function drawCurrentWall() {
  if (!G.level || G.scrollV <= 0) return;
  const top = viewTop(), h = VH - top;
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 26, 0);
  g.addColorStop(0, 'rgba(200,245,255,0.45)');
  g.addColorStop(1, 'rgba(200,245,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, top, 26, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  const off = (G.t * 60) % 60;
  for (let y = top - 60 + off; y < VH; y += 60) {
    ctx.beginPath(); ctx.moveTo(5, y); ctx.lineTo(12, y + 7); ctx.lineTo(5, y + 14); ctx.stroke();
  }
  ctx.restore();
}
