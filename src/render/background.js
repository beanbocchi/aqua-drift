// Full-screen zone backdrops, drawn in screen pixels with parallax on camX.
import { ZONE_LEN, ZONES } from '../config.js';
import { G } from '../state.js';
import { V, ctx, pixelSpace, screenSpace, useBackdropLayer, clearGameLayer, backdropDue } from '../view.js';
import { img } from '../assets.js';
import { rng32, smooth, clamp, TAU } from '../util.js';
import { drawGlassBubble, basin } from './world.js';

// Precomputed decoration so it never flickers between frames.
const R = rng32(4242);
const CLOUDS = Array.from({ length: 7 }, () => ({ u: R(), v: 0.06 + R() * 0.32, s: 0.7 + R() * 0.8 }));
const STARS = Array.from({ length: 150 }, () => ({ u: R(), v: R() * 0.85, s: 0.5 + R() * 1.6, ph: R() * TAU }));
const BOKEH = Array.from({ length: 16 }, () => ({ u: R(), v: R(), r: 0.02 + R() * 0.05, ph: R() * TAU }));
const LAND = Array.from({ length: 7 }, () => ({ u: R(), v: -0.7 + R() * 0.9, rx: 0.12 + R() * 0.22, ry: 0.06 + R() * 0.12 }));
const FRAME_COLORS = ['#2f6fd0', '#e04a5f', '#3fb36a', '#f2c24a', '#8a5cd6', '#ffffff'];

// ---------- Aqua Lagoon (photo) ----------
function lagoon(a, cam) {
  const { W, H } = V;
  ctx.globalAlpha = a;
  const bg = img.bg;
  if (bg) {
    const sc = H / bg.height * 1.04;
    const iw = bg.width * sc, ih = bg.height * sc;
    const off = ((cam * 0.18) % (iw * 2) + iw * 2) % (iw * 2);
    for (let x = -off, k = 0; x < W; x += iw, k++) {
      ctx.save();
      if (k % 2 === 1) { ctx.translate(x + iw, 0); ctx.scale(-1, 1); ctx.drawImage(bg, 0, -ih * 0.02, iw, ih); }
      else ctx.drawImage(bg, x, -ih * 0.02, iw, ih);
      ctx.restore();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#bff1ff'); g.addColorStop(1, '#0a6aa8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(190,250,255,0.55)');
  g.addColorStop(0.45, 'rgba(60,190,240,0.28)');
  g.addColorStop(1, 'rgba(40,200,170,0.22)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  sunGlare(W * 0.72, -H * 0.05, 0.75);
  rays(cam);
}

function sunGlare(sx, sy, s) {
  const { W, H } = V;
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * 0.55);
  sg.addColorStop(0, `rgba(255,255,255,${s})`);
  sg.addColorStop(0.25, 'rgba(220,255,255,0.25)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
}

function rays(cam) {
  const { W, H } = V;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const base = (i / 6) * W * 1.3 - W * 0.15 - ((cam * 0.08) % (W * 0.22));
    const sway = Math.sin(G.t * 0.3 + i * 1.7) * W * 0.04;
    const w0 = W * (0.03 + (i % 3) * 0.015);
    const rg = ctx.createLinearGradient(0, 0, 0, H * 0.9);
    rg.addColorStop(0, 'rgba(255,255,255,0.16)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(base + sway, 0);
    ctx.lineTo(base + sway + w0, 0);
    ctx.lineTo(base + sway * 2 + w0 * 4 - W * 0.12, H * 0.9);
    ctx.lineTo(base + sway * 2 - W * 0.12, H * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------- Frutiger Aero Household (the flooded living room meme) ----------
function house(a, cam) {
  const { W, H } = V;
  ctx.globalAlpha = a;
  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#8ff7df');
  wall.addColorStop(0.45, '#4fd6c4');
  wall.addColorStop(1, '#2a93b8');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, W, H);

  const waterY = H * 0.6;
  const P = H * 1.5;                       // one room segment
  const par = cam * 0.35;
  const k0 = Math.floor(par / P) - 1;
  for (let k = k0; k * P - par < W + P; k++) {
    const x0 = k * P - par;
    const r = rng32(1000 + k);
    // fluorescent tube
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = H * 0.03;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x0 + P * 0.35, H * 0.035, P * 0.2, H * 0.012);
    ctx.restore();
    // carved wooden door
    const dx = x0 + H * 0.1, dw = H * 0.22, dy = H * 0.17;
    ctx.fillStyle = '#5a1826'; ctx.fillRect(dx - H * 0.012, dy - H * 0.012, dw + H * 0.024, H);
    ctx.fillStyle = '#7d2435'; ctx.fillRect(dx, dy, dw, H);
    ctx.strokeStyle = 'rgba(255,170,170,0.35)'; ctx.lineWidth = Math.max(1, H * 0.003);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      ctx.strokeRect(dx + H * 0.02 + j * dw * 0.31, dy + H * 0.025 + i * H * 0.07, dw * 0.25, H * 0.05);
    }
    // picture frames
    for (let i = 0; i < 6; i++) {
      const fx = x0 + H * 0.42 + i * H * 0.085, fy = H * 0.06 + (i % 2) * H * 0.025;
      ctx.fillStyle = '#d8b14a'; ctx.fillRect(fx, fy, H * 0.06, H * 0.075);
      ctx.fillStyle = FRAME_COLORS[(r() * FRAME_COLORS.length) | 0];
      ctx.fillRect(fx + H * 0.007, fy + H * 0.007, H * 0.046, H * 0.061);
    }
    // calendar
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x0 + H * 1.0, H * 0.14, H * 0.08, H * 0.12);
    ctx.fillStyle = '#e43a3a'; ctx.fillRect(x0 + H * 1.0, H * 0.14, H * 0.08, H * 0.025);
    // shelf with clutter + TV
    const sx = x0 + H * 0.42, sw = H * 0.46;
    ctx.fillStyle = '#6b3b22'; ctx.fillRect(sx, H * 0.27, sw, H * 0.014);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = ['#ffffff', '#2f7bff', '#ff5fae', '#f2c24a', '#1fbf5a'][(r() * 5) | 0];
      const bh = H * (0.025 + r() * 0.04);
      ctx.fillRect(sx + i * sw / 7 + H * 0.005, H * 0.27 - bh, sw / 7 - H * 0.012, bh);
    }
    ctx.fillStyle = '#10141c'; ctx.fillRect(sx + H * 0.05, H * 0.31, H * 0.22, H * 0.13);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(sx + H * 0.06, H * 0.32, H * 0.08, H * 0.11);
    // cabinet (bottom half sunk under the flood)
    ctx.fillStyle = '#7a4527'; ctx.fillRect(sx, H * 0.44, sw, H * 0.4);
    ctx.fillStyle = '#5e321b';
    for (let i = 0; i < 3; i++) ctx.fillRect(sx + H * 0.015 + i * sw / 3, H * 0.47, sw / 3 - H * 0.03, H * 0.3);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = ['#ffffff', '#2f7bff', '#ff5fae', '#c9f3ff'][(r() * 4) | 0];
      ctx.fillRect(sx + H * 0.26 + i * H * 0.035, H * 0.4, H * 0.028, H * 0.04);
    }
    // wooden bench with a purple patterned cushion
    const bx = x0 + H * 1.12, bw = H * 0.32;
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(bx, H * 0.47, bw, H * 0.3);
    ctx.fillStyle = '#5b3a8a'; ctx.fillRect(bx + H * 0.015, H * 0.5, bw - H * 0.03, H * 0.06);
    ctx.fillStyle = 'rgba(255,220,255,0.35)';
    for (let i = 0; i < 6; i++) ctx.fillRect(bx + H * 0.03 + i * bw * 0.15, H * 0.515, H * 0.02, H * 0.02);
  }

  // the wonderful water covering the ground
  const wg = ctx.createLinearGradient(0, waterY, 0, H);
  wg.addColorStop(0, 'rgba(70,170,215,0.82)');
  wg.addColorStop(1, 'rgba(18,70,150,0.94)');
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W + 24; x += 24) ctx.lineTo(x, waterY + Math.sin(x * 0.012 + G.t * 1.6 + cam * 0.004) * H * 0.006);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(200,245,255,0.28)';
  ctx.lineWidth = Math.max(1, H * 0.003);
  for (let i = 0; i < 9; i++) {
    const y = waterY + H * 0.03 + i * H * 0.04;
    const shift = (cam * (0.4 + i * 0.03) + G.t * 30 * (i % 2 ? 1 : -1));
    ctx.beginPath();
    for (let x = -40; x < W + 40; x += 18) {
      const yy = y + Math.sin((x + shift) * 0.03 + i) * H * 0.006;
      if ((((x + shift) / 140) | 0) % 2) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // floating pink basins
  for (let k = Math.floor((cam * 0.5) / (H * 0.9)) - 1; k * H * 0.9 - cam * 0.5 < W + H; k++) {
    const bx = k * H * 0.9 - cam * 0.5 + H * 0.3;
    const by = waterY + H * 0.02 + Math.sin(G.t * 1.8 + k) * H * 0.006;
    basin(bx, by, H * 0.07, k % 3 === 1 ? '#2f7bff' : '#ff5fae');
  }

  // the blue meme colour grade + glossy rainbow bubbles
  ctx.fillStyle = 'rgba(30,110,235,0.16)'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(40,200,255,0.12)'; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  rainbowBubble(W * 0.88, H * 0.1, H * 0.075);
  rainbowBubble(W * 0.81, H * 0.16, H * 0.038);
  rainbowBubble(W * 0.84, H * 0.25, H * 0.022);
  rainbowBubble(W * 0.875, H * 0.25, H * 0.018);
}

function rainbowBubble(x, y, r) {
  ctx.save();
  drawGlassBubble(x, y, r, false);
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, 'rgba(255,120,200,0.7)');
  g.addColorStop(0.35, 'rgba(255,240,120,0.7)');
  g.addColorStop(0.65, 'rgba(120,255,200,0.7)');
  g.addColorStop(1, 'rgba(120,160,255,0.7)');
  ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.beginPath(); ctx.arc(x, y, r * 0.96, 0, TAU); ctx.stroke();
  ctx.restore();
}

// ---------- Blissful Hills (green hill, blue sky) ----------
function hills(a, cam) {
  const { W, H } = V;
  ctx.globalAlpha = a;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1679db');
  sky.addColorStop(0.45, '#5bb8f5');
  sky.addColorStop(0.72, '#c9f0ff');
  sky.addColorStop(1, '#e8fbff');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  sunGlare(W * 0.8, H * 0.12, 0.9);

  const period = Math.max(W * 1.6, 1400);
  for (const c of CLOUDS) {
    const x = ((c.u * period - cam * 0.06 - G.t * 8) % period + period) % period - period * 0.15;
    const y = c.v * H, r = c.s * H * 0.055;
    for (const [ox, oy, k] of [[0, 0, 1], [-0.95, 0.3, 0.72], [0.95, 0.25, 0.78], [-0.4, -0.38, 0.78], [0.5, -0.32, 0.66], [1.7, 0.4, 0.5], [-1.7, 0.45, 0.48]]) {
      const cx = x + ox * r, cy = y + oy * r, rr = r * k;
      const g = ctx.createRadialGradient(cx, cy - rr * 0.3, rr * 0.1, cx, cy, rr);
      g.addColorStop(0, 'rgba(255,255,255,0.98)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.fill();
    }
  }
  hill(H * 0.66, H * 0.05, 2.2, cam * 0.08 / W * 2.2 + 1, '#a6ec6a', '#4fae2e');
  hill(H * 0.78, H * 0.06, 1.6, cam * 0.16 / W * 1.6 + 3, '#7fdc4c', '#2b8a1c');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 1; i <= 3; i++) {
    const fx = W * 0.8 - (W * 0.8 - W * 0.4) * i * 0.35, fy = H * 0.12 + H * 0.35 * i * 0.35;
    const fr = H * (0.02 + i * 0.012);
    ctx.fillStyle = ['rgba(120,255,220,0.14)', 'rgba(160,220,255,0.12)', 'rgba(200,255,160,0.1)'][i - 1];
    ctx.beginPath(); ctx.arc(fx, fy, fr, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function hill(baseY, amp, freq, shift, c1, c2) {
  const { W, H } = V;
  const pts = [];
  for (let x = 0; x <= W + 16; x += 16) {
    pts.push([x, baseY + Math.sin(x / W * freq * Math.PI + shift) * amp + Math.sin(x / W * freq * 7.2 + shift * 1.7) * amp * 0.25]);
  }
  const g = ctx.createLinearGradient(0, baseY - amp, 0, H);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, H);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = Math.max(1.5, H * 0.004);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 2) : ctx.moveTo(x, y + 2)));
  ctx.stroke();
}

// ---------- Aurora Desktop (glowing swooshes) ----------
function aurora(a, cam) {
  const { W, H } = V;
  ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#021a2b'); g.addColorStop(0.55, '#063f4f'); g.addColorStop(1, '#0c6a5e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cols = ['80,255,190', '60,200,255', '150,255,120', '90,170,255'];
  for (let k = 0; k < 4; k++) {
    for (const [lw, al] of [[H * 0.11, 0.08], [H * 0.02, 0.32]]) {
      const sg = ctx.createLinearGradient(0, 0, W, 0);
      sg.addColorStop(0, `rgba(${cols[k]},0)`);
      sg.addColorStop(0.3, `rgba(${cols[k]},${al * a})`);
      sg.addColorStop(0.7, `rgba(${cols[k]},${al * a})`);
      sg.addColorStop(1, `rgba(${cols[k]},0)`);
      ctx.strokeStyle = sg; ctx.lineWidth = lw;
      ctx.beginPath();
      for (let x = -20; x <= W + 60; x += Math.max(24, W / 36)) {
        const y = H * (0.26 + k * 0.11) + Math.sin(x / W * 2.4 + G.t * 0.25 + k * 1.3 + cam * 0.0006) * H * 0.09
          + Math.sin(x / W * 5.1 - G.t * 0.4 + k) * H * 0.025;
        if (x < 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  for (const b of BOKEH) {
    const x = ((b.u * W * 1.3 - cam * 0.05 + Math.sin(G.t * 0.2 + b.ph) * 30) % (W * 1.3) + W * 1.3) % (W * 1.3) - W * 0.15;
    const y = b.v * H + Math.cos(G.t * 0.3 + b.ph) * 20, r = b.r * H;
    const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, 'rgba(180,255,230,0.18)'); bg.addColorStop(1, 'rgba(180,255,230,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---------- Glossy Orbit (space with a shiny planet) ----------
function orbit(a, cam) {
  const { W, H } = V;
  ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#010616'); g.addColorStop(0.55, '#06205a'); g.addColorStop(1, '#0b4f9e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const span = W * 1.5;
  for (const s of STARS) {
    const x = ((s.u * span - cam * 0.02) % span + span) % span - W * 0.25;
    ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(G.t * 2 + s.ph));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, s.v * H, s.s, s.s);
  }
  ctx.globalAlpha = a;
  // planet
  const cx = W * 0.8, cy = H * 1.12, R0 = H * 0.62;
  const atm = ctx.createRadialGradient(cx, cy, R0 * 0.95, cx, cy, R0 * 1.15);
  atm.addColorStop(0, 'rgba(120,220,255,0.6)'); atm.addColorStop(1, 'rgba(120,220,255,0)');
  ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.15, 0, TAU); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R0, 0, TAU); ctx.clip();
  const body = ctx.createRadialGradient(cx - R0 * 0.35, cy - R0 * 0.45, R0 * 0.1, cx, cy, R0);
  body.addColorStop(0, '#bff6ff'); body.addColorStop(0.35, '#3fb3ea'); body.addColorStop(0.75, '#1466b8'); body.addColorStop(1, '#062f6b');
  ctx.fillStyle = body; ctx.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
  for (const l of LAND) {
    const lx = cx + (((l.u * R0 * 4 + G.t * 6 + cam * 0.01) % (R0 * 4)) - R0 * 2);
    ctx.fillStyle = 'rgba(90,200,90,0.75)';
    ctx.beginPath(); ctx.ellipse(lx, cy + l.v * R0, l.rx * R0, l.ry * R0, 0.3, 0, TAU); ctx.fill();
  }
  const sh = ctx.createLinearGradient(cx - R0, cy - R0, cx + R0, cy + R0);
  sh.addColorStop(0.5, 'rgba(0,10,40,0)'); sh.addColorStop(1, 'rgba(0,10,40,0.6)');
  ctx.fillStyle = sh; ctx.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
  const gl = ctx.createLinearGradient(0, cy - R0, 0, cy - R0 * 0.4);
  gl.addColorStop(0, 'rgba(255,255,255,0.55)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl;
  ctx.beginPath(); ctx.ellipse(cx - R0 * 0.1, cy - R0 * 0.72, R0 * 0.62, R0 * 0.26, -0.15, 0, TAU); ctx.fill();
  ctx.restore();
  // little glossy moon
  const mx = W * 0.18, my = H * 0.2, mr = H * 0.06;
  const mg = ctx.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.1, mx, my, mr);
  mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.5, '#c9d8ea'); mg.addColorStop(1, '#6d82a3');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
}

const DRAW = { lagoon, house, hills, aurora, orbit };

function drawZone(i, a, cam) {
  if (a <= 0.001) return;
  ctx.save();
  DRAW[ZONES[i % ZONES.length].key](a, cam);
  ctx.restore();
}

/** Current zone position as a float: menu slideshow, or by camera in a run. */
export function zoneBlend() {
  if (!G.level || G.state === 'menu' || G.state === 'boot') {
    const zf = G.t / 7;
    const base = Math.floor(zf);
    return { base, blend: smooth(clamp((zf - base - 0.8) / 0.2, 0, 1)) };
  }
  const zf = Math.max(0, G.camX) / ZONE_LEN;
  const base = Math.floor(zf);
  return { base, blend: smooth(clamp((zf - base - 0.88) / 0.12, 0, 1)) };
}

export function drawBackground() {
  if (backdropDue()) {
    useBackdropLayer(true);
    pixelSpace();
    const cam = (G.level && G.state !== 'menu' ? G.camX : G.t * 40) * V.S;
    const { base, blend } = zoneBlend();
    drawZone(base, 1, cam);
    drawZone(base + 1, blend, cam);
    ctx.globalAlpha = 1;
    useBackdropLayer(false);
  }
  clearGameLayer();

  screenSpace();
  for (const b of G.ambientBubbles) {
    ctx.globalAlpha = 0.35 + b.depth * 0.4;
    drawGlassBubble(b.x, b.y, b.r, false);
  }
  ctx.globalAlpha = 1;
}
