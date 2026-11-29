import { Container, Sprite, TilingSprite, Graphics, Texture, FillGradient, BlurFilter, ColorMatrixFilter, Rectangle, RenderTexture } from 'pixi.js';
import { ZONE_LEN, ZONES } from '../config.js';
import { G } from '../state.js';
import { V } from '../view.js';
import { img } from '../assets.js';
import { rng32, smooth, clamp, TAU } from '../util.js';
import { zoneByIdx } from '../level.js';
import { app, layers } from './stage.js';
import { settings } from '../settings.js';
import { baked, bakeTexture } from './bake.js';
import * as art from './art.js';
import { turbines, seeds, butterflies, fishSchools, rainGlass, ribbons } from './scenery.js';
import { caustics, sunRays, marineSnow } from './water.js';

const R = rng32(4242);
const STARS = Array.from({ length: 150 }, () => ({ u: R(), v: R() * 0.85, s: 0.5 + R() * 1.6, ph: R() * TAU }));
const BOKEH = Array.from({ length: 16 }, () => ({ u: R(), v: R(), r: 0.02 + R() * 0.05, ph: R() * TAU }));

const SOFT = 0.25;
const mod = (a, n) => ((a % n) + n) % n;

function vgrad(key, h, stops, w) {
  const s = new Sprite(baked(`vgrad:${key}:${h}`, 4, h, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.fillRect(0, 0, 4, h);
  }, { res: SOFT }));
  s.width = w; s.height = h;
  return s;
}

function radialSprite(key, r, stops, res = SOFT) {
  const s = new Sprite(baked(`radial:${key}:${Math.round(r)}`, r * 2, r * 2, (g) => {
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
  }, { res }));
  s.anchor.set(0.5);
  return s;
}

const glare = (W, H, x, y, s) => {
  const sp = radialSprite(`glare:${s}`, Math.max(W, H) * 0.55, [[0, `rgba(255,255,255,${s})`], [0.25, 'rgba(220,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);
  sp.position.set(x, y);
  return sp;
};

const fill = (W, H, tint, alpha, blendMode = 'normal') => {
  const s = new Sprite(Texture.WHITE);
  s.setSize(W, H); s.tint = tint; s.alpha = alpha; s.blendMode = blendMode;
  return s;
};

/** A chain of soft lens-flare ghosts from the sun through the middle of the screen. */
function lensFlare(W, H, sx, sy) {
  const g = new Graphics();
  const steps = [[0.35, 0.05, 0x9effe6, 0.12], [0.6, 0.022, 0xffffff, 0.16], [0.85, 0.04, 0xb4dcff, 0.1], [1.25, 0.075, 0xc8ffb4, 0.07], [1.5, 0.03, 0xffe6b4, 0.12]];
  for (const [k, r, color, alpha] of steps) {
    const x = sx + (W / 2 - sx) * k, y = sy + (H / 2 - sy) * k;
    g.circle(x, y, H * r).fill({ color, alpha });
    g.circle(x, y, H * r).stroke({ width: Math.max(1, H * 0.002), color: 0xffffff, alpha: alpha * 1.2 });
  }
  g.blendMode = 'add';
  return g;
}

function lagoon(W, H) {
  const c = new Container();
  let tile = null;
  const bg = img.bg;
  if (bg) {
    const pair = baked('bgpair', bg.width * 2, bg.height, (g) => {
      g.drawImage(bg, 0, 0);
      g.translate(bg.width * 2, 0); g.scale(-1, 1); g.drawImage(bg, 0, 0);
    }, { res: 1 });
    const sc = H / bg.height * 1.04;
    tile = new TilingSprite({ texture: pair, width: W, height: bg.height * sc });
    tile.tileScale.set(sc);
    tile.y = -bg.height * sc * 0.02;
    c.addChild(tile);
  } else c.addChild(vgrad('lagoonFallback', H, [[0, '#bff1ff'], [1, '#0a6aa8']], W));
  const school = fishSchools(W, H);
  c.addChild(school.root);
  const tint = vgrad('lagoonTint', H, [[0, 'rgba(190,250,255,0.3)'], [0.45, 'rgba(60,190,240,0.14)'], [1, 'rgba(40,220,190,0.2)']], W);
  tint.blendMode = 'screen';
  const flare = lensFlare(W, H, W * 0.72, H * 0.02);
  c.addChild(tint, glare(W, H, W * 0.72, -H * 0.05, 0.75), flare);

  const caus = caustics(W, H), rays = sunRays(W, H), snow = marineSnow(W, H);
  c.addChild(caus.root, rays.root, snow.root);

  return {
    root: c,
    update(cam, t) {
      if (tile) tile.tilePosition.x = -cam * 0.18;
      school.update(cam, t);
      flare.alpha = 0.75 + 0.25 * Math.sin(t * 0.4);
      caus.update(cam, t);
      rays.update(cam, t);
      snow.update(cam, t);
    },
  };
}

function photoTile(key, W, H, recolor) {
  const im = img[key];
  if (!im) return null;
  const tex = baked(`pair:${key}`, im.width * 2, im.height, (g) => {
    g.drawImage(im, 0, 0);
    g.save(); g.translate(im.width * 2, 0); g.scale(-1, 1); g.drawImage(im, 0, 0); g.restore();
    if (recolor) recolor(g, im.width * 2, im.height);
  }, { res: 1 });
  const sc = Math.max(H * 1.04 / im.height, W / (im.width * 2));
  const t = new TilingSprite({ texture: tex, width: W, height: im.height * sc });
  t.tileScale.set(sc);
  t.y = (H - im.height * sc) / 2;
  return t;
}

const RIPPLE_P = 840;
function rippleStrip(g, hS, H) {
  g.strokeStyle = 'rgba(200,245,255,0.3)';
  g.lineWidth = Math.max(1, H * 0.003);
  g.beginPath();
  for (let x = 0; x <= RIPPLE_P; x += 6) {
    const y = hS / 2 + Math.sin(x * TAU * 4 / RIPPLE_P) * H * 0.006;
    if (((x / 140) | 0) % 2) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
}

function house(W, H) {
  const c = new Container();
  const room = photoTile('house', W, H);
  if (room) c.addChild(room);
  else c.addChild(vgrad('wall', H, [[0, '#8ff7df'], [1, '#2a93b8']], W));
  c.addChild(fill(W, H, 0x1e6eeb, 0.22), fill(W, H, 0x28c8ff, 0.16, 'screen'));

  const waterY = H * 0.66;
  const water = new Graphics();
  const waterFill = new FillGradient({
    type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
    colorStops: [{ offset: 0, color: 'rgba(70,170,215,0.72)' }, { offset: 1, color: 'rgba(18,70,150,0.9)' }],
  });
  c.addChild(water);

  const hS = Math.ceil(H * 0.012 + 6);
  const ripTex = baked(`ripple:${Math.round(H)}`, RIPPLE_P, hS, (g) => rippleStrip(g, hS, H), { res: Math.min(V.DPR, 1.5) });
  const ripples = Array.from({ length: 8 }, (_, i) => {
    const s = new TilingSprite({ texture: ripTex, width: W + 80, height: hS });
    s.position.set(-40, waterY + H * 0.03 + i * H * 0.04 - hS / 2);
    s.blendMode = 'add';
    return c.addChild(s);
  });

  const bs = H * 0.07;
  const basinTex = (color) => baked(`basin:${color}:${Math.round(H)}`, bs * 2 + 4, bs * 0.7, (g) => art.basin(g, bs + 2, bs * 0.18, bs, color), { res: Math.min(V.DPR, 1.5) });
  const basinSprites = Array.from({ length: Math.ceil((W + H) / (H * 0.9)) + 2 }, () => {
    const s = new Sprite(); s.anchor.set(0.5, 0.18 / 0.7); return c.addChild(s);
  });

  const rain = rainGlass(W, H);
  c.addChild(rain.root);
  for (const [x, y, r] of [[0.88, 0.1, 0.075], [0.81, 0.16, 0.038], [0.84, 0.25, 0.022], [0.875, 0.25, 0.018]]) {
    const rr = H * r;
    const s = new Sprite(baked(`rainbow:${Math.round(rr)}`, rr * 2 + 4, rr * 2 + 4, (g) => art.rainbowBubble(g, rr + 2, rr + 2, rr), { res: Math.min(V.DPR, 1.5) }));
    s.anchor.set(0.5); s.position.set(W * x, H * y);
    c.addChild(s);
  }

  return {
    root: c,
    update(cam, t) {
      if (room) room.tilePosition.x = -cam * 0.25;
      rain.update(cam, t);
      water.clear();
      const pts = [0, H];
      for (let x = 0; x <= W + 24; x += 24) pts.push(x, waterY + Math.sin(x * 0.012 + t * 1.6 + cam * 0.004) * H * 0.006);
      pts.push(W + 24, H);
      water.poly(pts).fill(waterFill);
      ripples.forEach((s, i) => { s.tilePosition.x = -(cam * (0.4 + i * 0.03) + t * 30 * (i % 2 ? 1 : -1)) - i * 33; });
      let kb = Math.floor((cam * 0.5) / (H * 0.9)) - 1;
      for (const s of basinSprites) {
        s.texture = basinTex(mod(kb, 3) === 1 ? '#2f7bff' : '#ff5fae');
        s.position.set(kb * H * 0.9 - cam * 0.5 + H * 0.3, waterY + H * 0.02 + Math.sin(t * 1.8 + kb) * H * 0.006);
        kb++;
      }
    },
  };
}

/** Cut the photo's own sky away above the grass line so the drifting clouds show through. */
function cutSky(g, w, h) {
  const d = g.getImageData(0, 0, w, h), px = d.data;
  const y0 = Math.floor(h * 0.3), y1 = Math.floor(h * 0.6), soft = Math.max(4, h * 0.006);
  for (let x = 0; x < w; x++) {
    let edge = y1;
    for (let y = y0; y < y1; y++) {
      const i = (y * w + x) * 4;
      if (px[i + 1] > px[i + 2] + 8) { edge = y; break; }
    }
    for (let y = 0; y < edge; y++) {
      const i = (y * w + x) * 4 + 3;
      px[i] = y < edge - soft ? 0 : px[i] * (1 - (edge - y) / soft);
    }
  }
  g.putImageData(d, 0, 0);
}

function hills(W, H) {
  const c = new Container();
  const sky = photoTile('sky', W, H);
  const field = photoTile('hills', W, H, cutSky);
  if (sky) c.addChild(sky);
  const mills = turbines(W, H, field ? field.y + field.height * 0.48 : H * 0.5);
  if (field) c.addChild(mills.root, field);
  else c.addChild(vgrad('sky', H, [[0, '#1679db'], [0.6, '#c9f0ff'], [0.61, '#7fdc4c'], [1, '#2b8a1c']], W));
  c.addChild(glare(W, H, W * 0.8, H * 0.12, 0.7));
  const orbs = new Graphics();
  for (let i = 1; i <= 3; i++) {
    const fx = W * 0.8 - (W * 0.4) * i * 0.35, fy = H * 0.12 + H * 0.35 * i * 0.35;
    orbs.circle(fx, fy, H * (0.02 + i * 0.012)).fill({ color: [0x78ffdc, 0xa0dcff, 0xc8ffa0][i - 1], alpha: [0.14, 0.12, 0.1][i - 1] });
  }
  orbs.blendMode = 'add';
  const fluff = seeds(W, H), flutter = butterflies(W, H);
  c.addChild(orbs, flutter.root, fluff.root);
  return {
    root: c,
    update(cam, t) {
      if (field) { field.tilePosition.x = -cam * 0.06; mills.update(cam, t); }
      fluff.update(cam, t);
      flutter.update(cam, t);
      if (sky) sky.tilePosition.x = -cam * 0.02 - t * 6;
    },
  };
}

function aurora(W, H) {
  const c = new Container();
  const sky = photoTile('aurora', W, H);
  if (sky) c.addChild(sky);
  else c.addChild(vgrad('aurora', H, [[0, '#021a2b'], [0.55, '#063f4f'], [1, '#0c6a5e']], W));
  const bokehTex = baked('bokeh', 128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(180,255,230,0.18)'); gr.addColorStop(1, 'rgba(180,255,230,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }, { res: 0.5 });
  const ribbon = ribbons(W, H);
  c.addChild(ribbon.root);
  const bokeh = BOKEH.map(() => { const s = new Sprite(bokehTex); s.anchor.set(0.5); s.blendMode = 'add'; return c.addChild(s); });
  return {
    root: c,
    update(cam, t) {
      if (sky) sky.tilePosition.x = -cam * 0.04;
      ribbon.update(cam, t);
      bokeh.forEach((s, i) => {
        const b = BOKEH[i];
        s.position.set(mod(b.u * W * 1.3 - cam * 0.05 + Math.sin(t * 0.2 + b.ph) * 30, W * 1.3) - W * 0.15, b.v * H + Math.cos(t * 0.3 + b.ph) * 20);
        s.scale.set(b.r * H / 64);
      });
    },
  };
}

function orbit(W, H) {
  const c = new Container();
  const earth = photoTile('earth', W, H);
  if (earth) c.addChild(earth);
  else c.addChild(vgrad('orbit', H, [[0, '#010616'], [0.55, '#06205a'], [1, '#0b4f9e']], W));
  const stars = STARS.map((s) => { const sp = new Sprite(Texture.WHITE); sp.setSize(s.s, s.s); return c.addChild(sp); });
  const span = W * 1.5;
  return {
    root: c,
    update(cam, t) {
      if (earth) earth.tilePosition.x = -cam * 0.02;
      stars.forEach((sp, i) => {
        const s = STARS[i];
        sp.position.set(mod(s.u * span - cam * 0.01, span) - W * 0.25, s.v * H * 0.4);
        sp.alpha = (0.5 + 0.5 * Math.sin(t * 2 + s.ph)) * 0.8;
      });
    },
  };
}

function dew(W, H) {
  const c = new Container();
  const im = img.drops;
  const leaf = im ? new Sprite(Texture.from(im)) : null;
  const cover = im ? Math.max(W / im.width, H / im.height) * 1.08 : 1;
  if (leaf) { leaf.anchor.set(0.5); c.addChild(leaf); }
  else c.addChild(vgrad('dew', H, [[0, '#d8ff9a'], [1, '#2f9e12']], W));
  c.addChild(fill(W, H, 0x9cffd0, 0.1, 'screen'), glare(W, H, W * 0.15, H * 0.1, 0.6));
  const bokehTex = baked('dewbokeh', 128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 40, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,230,0.16)'); gr.addColorStop(0.85, 'rgba(255,255,230,0.3)'); gr.addColorStop(1, 'rgba(255,255,230,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }, { res: 0.5 });
  const bokeh = BOKEH.map(() => { const s = new Sprite(bokehTex); s.anchor.set(0.5); s.blendMode = 'add'; return c.addChild(s); });
  return {
    root: c,
    update(cam, t) {
      if (leaf) {
        leaf.scale.set(cover * (1.04 + 0.04 * Math.sin(t * 0.05)));
        leaf.position.set(W / 2 + Math.sin(t * 0.07) * W * 0.03, H / 2 + Math.cos(t * 0.06) * H * 0.02);
      }
      bokeh.forEach((s, i) => {
        const b = BOKEH[i];
        s.position.set(mod(b.u * W * 1.3 - cam * 0.12, W * 1.3) - W * 0.15, b.v * H + Math.sin(t * 0.4 + b.ph) * 14);
        s.scale.set(b.r * H * 1.6 / 64);
        s.alpha = 0.6 + 0.4 * Math.sin(t * 0.7 + b.ph);
      });
    },
  };
}

/** The player's own picture from the Photo Gallery, with a slow Ken Burns drift. */
let customTex = null;
function custom(W, H) {
  const c = new Container();
  const sp = new Sprite((customTex ??= Texture.from(img.custom)));
  sp.anchor.set(0.5);
  sp.position.set(W / 2, H / 2);
  const base = Math.max(W / img.custom.width, H / img.custom.height);
  c.addChild(sp);
  return { root: c, update(cam, t) { sp.scale.set(base * (1.06 + Math.sin(t * 0.07) * 0.04)); sp.x = W / 2 + Math.sin(t * 0.05) * W * 0.015; } };
}

const BUILD = { lagoon, house, hills, aurora, orbit, dew, custom };
const MENU = ['dew', ...ZONES.map((z) => z.key)];
const scenes = new Map();

function sceneOf(key) {
  let s = scenes.get(key);
  if (!s) {
    s = BUILD[key](V.W, V.H);
    s.root.visible = false;
    layers.backdrop.addChild(s.root);
    scenes.set(key, s);
  }
  return s;
}
const scene = (i, inGame) => sceneOf(inGame ? zoneByIdx(i).key : MENU[mod(i, MENU.length)]);

/** While the menu is up, one piece at a time: build and upload every zone scene (the run's first zone is shuffled),
 * then compile the in-run blur, so neither Play nor a zone change stalls a frame. Wall clock: G.t stands still in the menu. */
let warmAt = 0, warmRT = null, warmedBlur = false;
function warmNext(inGame) {
  const now = performance.now();
  if (inGame || now < warmAt) return;
  warmAt = now + 350;
  warmRT ??= RenderTexture.create({ width: 8, height: 8 });
  const key = ZONES.find((z) => !scenes.has(z.key))?.key;
  if (key) {
    const s = sceneOf(key);
    s.update(0, G.t);
    s.root.visible = true;
    app.renderer.render({ container: s.root, target: warmRT });
    s.root.visible = false;
    return;
  }
  if (warmedBlur) return;
  warmedBlur = true;
  const c = new Container(), dot = new Sprite(Texture.WHITE);
  dot.setSize(8, 8);
  c.addChild(dot);
  blur.strength = 4;
  c.filters = [blur, grade];
  app.renderer.render({ container: c, target: warmRT });
  c.filters = null;
  c.destroy({ children: true });
}

export const MENU_SCENES = MENU;
/** Use (or replace) the custom picture scene. */
export function setCustomScene(image) {
  img.custom = image;
  const s = scenes.get('custom');
  if (s) { s.root.destroy({ children: true }); scenes.delete('custom'); }
  customTex?.destroy(true);
  customTex = null;
  if (image && !MENU.includes('custom')) MENU.push('custom');
  if (!image && MENU.includes('custom')) MENU.splice(MENU.indexOf('custom'), 1);
}
let t0 = 0, i0 = 0, from = -1, fadeT = -9;
const shown = () => { const z = menuBlend(); return z.blend > 0.5 ? z.next : z.base; };
/** Slideshow: skip ahead now. Fixed picture: call before changing it so the old one fades out. */
export function nextWallpaper() {
  if (MENU.indexOf(settings.wallpaper) < 0) { i0 = Math.floor(i0 + (G.t - t0) / 7) + 0.8; t0 = G.t; return; }
  from = shown(); fadeT = G.t;
}
export const wallpaperFade = () => { from = shown(); fadeT = G.t; };

function menuBlend() {
  const fixed = MENU.indexOf(settings.wallpaper);
  if (fixed < 0) {
    const zf = i0 + (G.t - t0) / 7, base = Math.floor(zf);
    return { base, next: base + 1, blend: smooth(clamp((zf - base - 0.8) / 0.2, 0, 1)) };
  }
  const k = smooth(clamp((G.t - fadeT) / 0.8, 0, 1));
  if (k < 1 && from >= 0 && mod(from, MENU.length) !== fixed) return { base: from, next: fixed, blend: k };
  return { base: fixed, next: fixed + 1, blend: 0 };
}

/** A small snapshot of one menu scene for the Personalize window. */
export async function sceneThumb(key, w = 220) {
  const s = scene(MENU.indexOf(key), false);
  const vis = s.root.visible, a = s.root.alpha;
  s.root.visible = true; s.root.alpha = 1;
  s.update(G.t * 40 * V.S, G.t);
  try { return await app.renderer.extract.base64({ target: s.root, frame: new Rectangle(0, 0, V.W, V.H), resolution: w / V.W }); }
  finally { s.root.visible = vis; s.root.alpha = a; }
}

export function zoneBlend() {
  if (!G.level || G.state === 'menu' || G.state === 'boot') {
    return menuBlend();
  }
  const zf = Math.max(0, G.camX) / ZONE_LEN;
  const base = Math.floor(zf);
  return { base, blend: smooth(clamp((zf - base - 0.88) / 0.12, 0, 1)) };
}

const blur = new BlurFilter({ strength: 0, quality: 2, resolution: 0.5 });
const grade = new ColorMatrixFilter();
let focus = 0;

function pushBack(inGame) {
  focus += ((inGame && !document.body.classList.contains('lite') ? 1 : 0) - focus) * 0.08;
  if (focus < 0.01) { layers.backdrop.filters = null; return; }
  blur.strength = 4 * focus;
  grade.reset();
  grade.saturate(-0.08 * focus, true);
  grade.contrast(-0.1 * focus, true);
  grade.brightness(1 - 0.06 * focus, true);
  if (!layers.backdrop.filters) layers.backdrop.filters = [blur, grade];
}

export function syncBackdrop() {
  const cam = (G.level && G.state !== 'menu' ? G.camX : G.t * 40) * V.S;
  const { base, blend, next = base + 1 } = zoneBlend();
  const inGame = !!G.level && G.state !== 'menu' && G.state !== 'boot';
  pushBack(inGame);
  warmNext(inGame);
  const a = scene(base, inGame), b = blend > 0.001 ? scene(next, inGame) : null;
  for (const s of scenes.values()) s.root.visible = s === a || s === b;
  a.root.alpha = 1;
  a.update(cam, G.t);
  layers.backdrop.setChildIndex(a.root, 0);
  if (b && b !== a) {
    b.root.alpha = blend;
    b.update(cam, G.t);
    layers.backdrop.setChildIndex(b.root, layers.backdrop.children.length - 1);
  }
}

export function resetBackdrop() {
  for (const s of scenes.values()) s.root.destroy({ children: true });
  scenes.clear();
}
