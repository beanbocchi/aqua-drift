import { Container, Sprite, Graphics, NineSliceSprite, TilingSprite, Text, Texture, FillGradient } from 'pixi.js';
import { VH, PADDLE_Y, PADDLE_H, TRACK_Y, TRACK_H, ARROW_W, TOOLBAR_H } from '../config.js';
import { G, breed, shared } from '../state.js';
import { RAIN as RAIN_T } from '../events.js';
import { V, viewTop } from '../view.js';
import { layers } from './stage.js';
import { baked } from './bake.js';
import { Binder, SpritePool } from './binder.js';
import { makeJumper, syncJumper, textBinder, causticTex } from './world.js';
import * as art from './art.js';
import { caustics } from './water.js';
import { zoneAt } from '../level.js';
import { shownAir, stepAirFly, flights, airFx, FLY_MS } from '../airfly.js';
import { canAfford } from '../ability.js';
import { AB_FLOOR } from '../config.js';

const A = layers.ambient;
const H = layers.hud;
const ambientBubbles = new SpritePool(A);
const decor = new Binder(A, makeJumper, syncJumper);

// Holiday season: soft snow drifts over the menu wallpaper.
const snow = new SpritePool(A);
const flakes = [];
const FESTIVE = (() => { const d = new Date(); return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6) || /[?&]snow\b/.test(location.search); })();
let snowT = -1;

const peek = new Sprite(Texture.WHITE);
const sweep = new Sprite();
sweep.anchor.set(1, 0);
sweep.blendMode = 'add';
peek.tint = 0x9682ff;
const currentStrip = new Sprite();
const chevrons = new TilingSprite();
const shield = new Sprite();
const track = new Sprite();
const trackCaus = new TilingSprite();
const glow = new Sprite();
const thumb = new NineSliceSprite({ texture: Texture.EMPTY, leftWidth: 6, rightWidth: 6, topHeight: 6, bottomHeight: 6 });
const hot = new NineSliceSprite({ texture: Texture.EMPTY, leftWidth: 6, rightWidth: 6, topHeight: 6, bottomHeight: 6 });
let hotA = 0;
const grip = new Sprite();
const water = new Graphics();
const own = new Container();
const mates = new Container();
const mateViews = [];
/** Shared co-op: each player's thumb has its own color. */
export const SLOT_COLORS = [0x2f9dff, 0xff8a2a, 0x4fcf3a, 0xc46bff];
const flyLayer = new Container();
const flyPool = new SpritePool(flyLayer);
const vignette = new Sprite();
const waterFill = new FillGradient({
  type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
  colorStops: [{ offset: 0, color: 'rgba(150,235,255,0.95)' }, { offset: 0.45, color: 'rgba(20,175,240,0.9)' }, { offset: 1, color: 'rgba(0,90,190,0.95)' }],
});
const lowFill = new FillGradient({
  type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
  colorStops: [{ offset: 0, color: 'rgba(255,220,210,0.8)' }, { offset: 0.45, color: 'rgba(255,110,90,0.7)' }, { offset: 1, color: 'rgba(200,30,20,0.8)' }],
});
let lastNow = 0, beatAt = -1e9;
const frozen = new Graphics();
const tip = new Container();
const tipBox = new Sprite();
const tipSpin = new Sprite();
tipSpin.anchor.set(0.5);
tip.addChild(tipBox, tipSpin);
const flood = new Graphics();
const floodCaus = new TilingSprite();
floodCaus.blendMode = 'add';
const floodMask = new Graphics();
floodCaus.mask = floodMask;
const toolbar = new Container();
const toolbarBg = new Sprite();
const toolbarCount = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '600', fontSize: 12, fill: '#b13c3c' } });
toolbarCount.anchor.set(1, 0.5);
toolbar.addChild(toolbarBg, toolbarCount);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const rainbow = new Sprite();
rainbow.anchor.set(0.5, 1);
A.addChild(rainbow);
let rainbowT = 0, wasRain = false, rainbowAt = -1;
const rainBox = new Container();
const mist = new Sprite(Texture.WHITE);
rainBox.addChild(mist);
const rain = new SpritePool(rainBox);
const streaks = [];
const drops = [];
let rainT = -1;
const screenTexts = new Container();
const hint = new Sprite();
const controls = new Sprite();
controls.anchor.set(0.5);
hint.anchor.set(0.5, 0);
own.addChild(glow, thumb, hot, water, grip);
H.addChild(vignette, peek, sweep, currentStrip, chevrons, shield, track, trackCaus, mates, own, frozen, tip, flyLayer, flood, floodCaus, floodMask, toolbar, rainBox, screenTexts, hint, controls);
const texts = textBinder(screenTexts);

const floodFill = new FillGradient({
  type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
  colorStops: [{ offset: 0, color: 'rgba(90,190,235,0.45)' }, { offset: 1, color: 'rgba(20,80,170,0.6)' }],
});

let laidOutFor = '';
function layout() {
  const key = `${V.VW}:${V.OY}:${V.S}:${V.DPR}`;
  if (key === laidOutFor) return;
  laidOutFor = key;
  track.texture = baked(`track:${Math.round(V.VW)}`, V.VW, TRACK_H + 1, (g) => art.scrollTrack(g, V.VW, TRACK_H, ARROW_W), { oy: 1 });
  track.position.set(0, TRACK_Y - 1);
  trackCaus.texture = causticTex();
  trackCaus.setSize(V.VW - ARROW_W * 2, TRACK_H - 4);
  trackCaus.position.set(ARROW_W, TRACK_Y + 2);
  trackCaus.blendMode = 'add';
  trackCaus.alpha = 0.07;
  trackCaus.tileScale.set(0.8, 0.5);
  shield.texture = baked(`net:${Math.round(V.VW)}`, V.VW - ARROW_W * 2 + 40, 40, (g) => art.netBar(g, V.VW - ARROW_W * 2), { ox: 20, oy: 20 });
  shield.position.set(ARROW_W - 20, TRACK_Y - 6 - 20);
  toolbarBg.texture = baked(`toolbar:${Math.round(V.VW)}`, V.VW, TOOLBAR_H, (g) => art.toolbar(g, V.VW, TOOLBAR_H));
  toolbarCount.resolution = V.DPR * V.S;
  const top = viewTop();
  currentStrip.texture = baked('current', 26, 4, (g) => art.currentStrip(g, 4));
  currentStrip.position.set(0, top);
  currentStrip.height = VH - top;
  chevrons.texture = baked('chevron', 16, 60, art.chevron);
  chevrons.position.set(0, top);
  chevrons.setSize(16, VH - top);
  peek.position.set(0, top);
  peek.setSize(V.VW, VH - top);
}

/** Air is water inside the glass thumb, where the player is already looking. */
function syncAir(P) {
  const now = performance.now(), dt = Math.min(0.1, (now - (lastNow || now)) / 1000);
  lastNow = now;
  stepAirFly(now, dt);
  const play = G.state === 'play';
  const inRun = !!G.level && G.state !== 'menu' && G.state !== 'boot';
  const air = shownAir(), low = play && air < 0.25;
  const ix = P.x + 3, iy = PADDLE_Y + 3, iw = P.w - 6, ih = PADDLE_H - 6;
  const lw = iw * air;
  water.clear();
  if (inRun) water.roundRect(ix, iy, iw, ih, 3).fill({ color: 0x002850, alpha: 0.12 });
  if (inRun && lw > 1) {
    const amp = 0.8 + airFx.slosh * 3.2, ex = ix + lw;
    const pts = [ex - 3, iy];
    for (let k = 0; k <= 5; k++) {
      const y = iy + (ih * k) / 5;
      pts.push(Math.min(ix + iw, Math.max(ix, ex + Math.sin(G.t * 7 + k * 1.3) * amp)), y);
    }
    pts.push(ex - 3, iy + ih);
    water.roundRect(ix, iy, Math.max(3, lw - 2), ih, 3).fill(low ? lowFill : waterFill);
    water.poly(pts).fill(low ? lowFill : waterFill);
    water.rect(ix + 2, iy + 1, Math.max(0, lw - 5), 1.5).fill({ color: 0xffffff, alpha: 0.55 });
    if (lw > 14) {
      for (let k = 0; k < 3; k++) {
        const bx = ix + 4 + (((k * 0.31 + G.t * 0.05 * (k + 1)) % 1) * (lw - 10));
        const by = iy + ih - 2 - ((G.t * 0.9 + k * 0.37) % 1) * (ih - 4);
        water.circle(bx, by, 1.1 + (k % 2) * 0.5).stroke({ width: 1, color: 0xffffff, alpha: 0.7 });
      }
    }
  }
  const B = breed();
  if (play && B.cost && G.abT <= 0 && !(G.abOn > 0)) {
    if (canAfford(B)) {
      const cx = ix + iw * Math.max(0, air - B.cost);
      water.rect(cx, iy, Math.max(0, ix + lw - cx), ih).fill({ color: 0xffffff, alpha: 0.28 });
      water.rect(cx - 0.75, iy - 1, 1.5, ih + 2).fill({ color: 0xffffff, alpha: 0.95 });
    } else {
      const cx = ix + iw * Math.min(1, B.cost + AB_FLOOR);
      water.rect(cx - 0.75, iy - 1, 1.5, ih + 2).fill({ color: 0xff4a3a, alpha: 0.9 });
    }
  }
  water.alpha = low && !calm.matches ? 0.75 + 0.25 * Math.sin(G.t * 9) : 1;

  const flyTex = baked('capsule:air:fly', 44, 44, (g) => art.capsule(g, 'air', 13), { ox: 22, oy: 22 });
  flyPool.begin();
  for (const f of flights) {
    const t = Math.min(1, (now - f.at) / FLY_MS), e = 1 - Math.cos((t * Math.PI) / 2);
    const x1 = ix + lw, y1 = PADDLE_Y + PADDLE_H / 2;
    const cx = (f.x + x1) / 2 + Math.sign(x1 - f.x || 1) * -Math.min(140, Math.abs(x1 - f.x) * 0.3), cy = Math.min(f.y, y1) - 40;
    const u = 1 - e;
    const s = flyPool.next(flyTex);
    s.anchor.set(0.5);
    s.position.set(u * u * f.x + 2 * u * e * cx + e * e * x1, u * u * f.y + 2 * u * e * cy + e * e * y1);
    s.scale.set(t < 0.15 ? 0.6 + t * 4 : 1.2 - t * 0.55);
    s.alpha = 1;
  }
  flyPool.end();

  const k = play ? Math.max(0, (0.25 - air) / 0.25) : 0;
  vignette.visible = k > 0;
  if (k > 0) {
    vignette.texture = baked('lowVignette', 128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 30, 64, 64, 92);
      r.addColorStop(0, 'rgba(220,30,20,0)'); r.addColorStop(1, 'rgba(220,30,20,0.75)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    });
    vignette.position.set(0, viewTop());
    vignette.setSize(V.VW, VH - viewTop());
    if (now - beatAt > 1100) beatAt = now;
    const pulse = calm.matches ? 0.5 : Math.exp(-(now - beatAt) / 180);
    vignette.alpha = (0.5 + 0.5 * k) * (0.6 + 0.4 * pulse);
  }
}

function mateView(i) {
  if (mateViews[i]) return mateViews[i];
  const c = new Container();
  const body = new NineSliceSprite({ texture: Texture.EMPTY, leftWidth: 6, rightWidth: 6, topHeight: 6, bottomHeight: 6 });
  const air = new Graphics();
  const tag = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '700', fontSize: 13, fill: '#ffffff', stroke: { color: '#0a3a66', width: 3 } } });
  tag.anchor.set(0.5, 1);
  c.addChild(body, air, tag);
  mates.addChild(c);
  return (mateViews[i] = { c, body, air, tag });
}

/** Shared co-op: every other live player's thumb, faded under ours and tinted in their color, with their air inside.
 * Names hide where they would sit on our thumb or on another name. */
let matesAt = 0;
function syncMates(theme) {
  let n = 0;
  if (shared() && G.state === 'play') {
    const mine = G.spectate ? null : G.paddle, tags = [], now = performance.now();
    const k = 1 - Math.exp(-Math.min(0.1, (now - (matesAt || now)) / 1000) * 14);
    matesAt = now;
    G.slots.forEach((s, i) => {
      if (i === G.me || s.spectate || s.gone) return;
      const v = mateView(n++), sim = s.paddle;
      // Their input reaches us late, so the sim snaps their thumb on every correction: draw it easing after the sim instead.
      v.x = v.x === undefined || !v.c.visible || Math.abs(sim.x - v.x) > 400 ? sim.x : v.x + (sim.x - v.x) * k;
      const P = { x: v.x, w: sim.w }, cx = P.x + P.w / 2;
      v.c.visible = true;
      v.body.alpha = v.air.alpha = 0.32;
      v.tag.alpha = 0.8;
      v.tag.visible = !(mine && P.x < mine.x + mine.w && P.x + P.w > mine.x) && !tags.some((x) => Math.abs(x - cx) < 70);
      if (v.tag.visible) tags.push(cx);
      v.body.texture = baked(`thumb:${theme}`, 24, PADDLE_H, (g) => art.thumb(g, 24, PADDLE_H, theme));
      v.body.tint = SLOT_COLORS[i % SLOT_COLORS.length];
      v.body.position.set(P.x, PADDLE_Y);
      v.body.setSize(P.w, PADDLE_H);
      v.air.clear();
      const iw = P.w - 6, lw = iw * Math.max(0, Math.min(1, s.air));
      v.air.roundRect(P.x + 3, PADDLE_Y + 3, iw, PADDLE_H - 6, 3).fill({ color: 0x002850, alpha: 0.15 });
      if (lw > 1) v.air.roundRect(P.x + 3, PADDLE_Y + 3, lw, PADDLE_H - 6, 3).fill(s.air < 0.25 ? lowFill : waterFill);
      if (s.nr && s.nr.phase === 'frozen') v.air.roundRect(P.x - 2, PADDLE_Y - 2, P.w + 4, PADDLE_H + 4, 5).fill({ color: 0xffffff, alpha: 0.7 });
      if (v.tag.text !== s.name) { v.tag.text = s.name; v.tag.resolution = V.DPR * V.S; }
      v.tag.position.set(P.x + P.w / 2, PADDLE_Y - 4);
    });
  }
  for (let i = n; i < mateViews.length; i++) mateViews[i].c.visible = false;
}

function syncScrollbar() {
  trackCaus.tilePosition.set(-(G.camX || 0) * 0.5 + G.t * 10, Math.sin(G.t * 0.6) * 10);
  const P = G.paddle;
  own.visible = !(shared() && G.spectate);
  const theme = G.fx.tiny > 0 ? 'tiny' : G.fx.wide > 0 ? 'wide' : 'normal';
  thumb.texture = baked(`thumb:${theme}`, 24, PADDLE_H, (g) => art.thumb(g, 24, PADDLE_H, theme));
  syncMates(theme);
  thumb.position.set(P.x, PADDLE_Y);
  thumb.setSize(P.w, PADDLE_H);
  hotA += ((theme === 'normal' ? Math.min(1, Math.abs(P.v || 0) / 500) : 0) - hotA) * 0.2;
  hot.visible = hotA > 0.02;
  if (hot.visible) {
    hot.texture = baked('thumb:hot', 24, PADDLE_H, (g) => art.thumb(g, 24, PADDLE_H, 'hot'));
    hot.position.set(P.x, PADDLE_Y);
    hot.setSize(P.w, PADDLE_H);
    hot.alpha = hotA;
  }
  grip.texture = baked(`grip:${theme}`, 15, PADDLE_H, (g) => art.thumbGrip(g, PADDLE_H, theme));
  grip.position.set(Math.round(P.x + P.w / 2 - 6), PADDLE_Y);
  glow.visible = P.glow > 0;
  if (glow.visible) {
    glow.texture = baked('thumbGlow', 140, PADDLE_H + 50, (g) => art.thumbGlow(g, 100, PADDLE_H), { ox: 20, oy: 25 });
    glow.position.set(P.x - 20 * P.w / 100, PADDLE_Y - 25);
    glow.scale.set(P.w / 100, 1);
    glow.alpha = P.glow;
  }

  syncAir(P);

  const nr = G.nr.phase;
  frozen.clear();
  tip.visible = nr === 'frozen' || nr === 'warn';
  if (nr === 'frozen') frozen.roundRect(P.x - 2, PADDLE_Y - 2, P.w + 4, PADDLE_H + 4, 5).fill({ color: 0xffffff, alpha: 0.7 });
  else if (G.state === 'play' && breed().spiky && G.spikeT <= 0) {
    for (let x = P.x + 8; x < P.x + P.w - 8; x += 14) frozen.poly([x, PADDLE_Y, x + 5, PADDLE_Y - 8, x + 10, PADDLE_Y]);
    frozen.fill({ color: 0xffd36b, alpha: 0.9 }).stroke({ width: 1, color: 0x9a6a10, alpha: 0.8 });
  }
  if (tip.visible) {
    const txt = nr === 'frozen' ? 'Scrollbar (Not Responding)' : 'Scrollbar is busy…';
    const tw = art.measure(txt, `400 12px ${art.FONT}`) + 40;
    tipBox.texture = baked(`tip:${txt}`, tw, 26, (g) => art.tooltip(g, txt, tw));
    tipSpin.texture = baked('spinner', 16, 16, (g) => art.spinner(g, 6), { ox: 8, oy: 8 });
    tipSpin.position.set(14, 13);
    tipSpin.rotation = G.t * 7;
    tip.position.set(Math.max(4, Math.min(V.VW - tw - 4, P.x + P.w / 2 - tw / 2)), PADDLE_Y - 40);
  }
}

function syncSweep(playing) {
  const c = playing && G.state !== 'crashed' ? G.cleanup : null;
  sweep.visible = !!c;
  if (!c) return;
  sweep.texture = baked('sweep', 160, 64, (g) => {
    const grad = g.createLinearGradient(0, 0, 160, 0);
    grad.addColorStop(0, 'rgba(120,220,255,0)');
    grad.addColorStop(0.8, 'rgba(120,220,255,0.35)');
    grad.addColorStop(0.97, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 160, 64);
  });
  sweep.height = VH;
  sweep.x = -40 + c.p * (V.VW + 80);
  sweep.alpha = Math.min(0.8, (1 - c.p) * 6);
}

function syncFlood() {
  const h = G.flood.h;
  flood.clear(); floodMask.clear();
  floodCaus.visible = h >= 1;
  if (h < 1) return;
  const top = VH - h, t = G.t;
  const wave = (x) => top + Math.sin(x * 0.02 + t * 2) * 6 + Math.sin(x * 0.007 - t) * 5 + Math.sin(x * 0.045 + t * 3.1) * 2;
  const pts = [0, VH + 80];
  for (let x = 0; x <= V.VW + 20; x += 16) pts.push(x, wave(x));
  pts.push(V.VW + 20, VH + 80);
  flood.poly(pts).fill(floodFill);
  floodMask.poly(pts).fill(0xffffff);
  floodCaus.texture = causticTex();
  floodCaus.setSize(V.VW + 20, h + 90);
  floodCaus.position.set(0, top - 10);
  floodCaus.tilePosition.set(t * 18, t * 9);
  floodCaus.tileScale.set(1.6);
  floodCaus.alpha = 0.22;
  for (let k = 0; k < 3; k++) {
    flood.moveTo(0, wave(0) + 7 + k * 9);
    for (let x = 16; x <= V.VW + 20; x += 16) flood.lineTo(x, wave(x) + 7 + k * 9 + Math.sin(x * 0.03 - t * 2.4 + k) * 2);
    flood.stroke({ width: 1.2, color: 0xe6faff, alpha: 0.16 - k * 0.04 });
  }
  flood.moveTo(0, wave(0));
  for (let x = 16; x <= V.VW + 20; x += 16) flood.lineTo(x, wave(x));
  flood.stroke({ width: 3, color: 0xffffff, alpha: 0.85 });
  for (let x = 0; x <= V.VW; x += 36) {
    const fx = x + ((t * 30 + x * 7) % 36);
    flood.circle(fx, wave(fx) - 1, 2.2 + Math.sin(x + t * 4)).fill({ color: 0xffffff, alpha: 0.7 });
  }
}

let toolbarSecs = -1;
function syncToolbar() {
  toolbar.visible = G.fx.toolbar > 0;
  if (!toolbar.visible) return;
  toolbar.y = viewTop();
  const s = Math.ceil(G.fx.toolbar);
  if (s !== toolbarSecs) { toolbarSecs = s; toolbarCount.text = `Uninstalling in ${s}s`; }
  toolbarCount.position.set(V.VW - 14, 23);
}

const CONTROLS = {
  key: [[['Mouse'], 'or'], [['A', 'D'], 'Move'], [['Space'], 'Ability']],
  touch: [[['Hold left / right'], 'Move'], [['Fish button'], 'Ability']],
};
let controlsAt = -9;
/** While the fish drops in (or waits to launch) and a moment after, the controls sit above the scrollbar. */
function syncControls(playing) {
  const f0 = G.fishes[0];
  if (playing && G.state === 'play' && !G.spectate && f0 && (!f0.launched || f0.sink)) controlsAt = G.t;
  const left = 2.5 - (G.t - controlsAt);
  controls.visible = playing && left > 0;
  if (!controls.visible) return;
  const items = document.body.classList.contains('touch') ? CONTROLS.touch : CONTROLS.key;
  const w = art.controlsWidth(items);
  controls.texture = baked(`controls:${items.length}:${Math.round(w)}`, w, 38, (g) => art.controlsCard(g, items, w));
  controls.position.set(V.VW / 2, PADDLE_Y - 150);
  controls.alpha = Math.min(1, left / 0.6);
}

function syncHint(playing) {
  syncControls(playing);
  const f0 = G.fishes[0];
  hint.visible = playing && G.state === 'play' && f0 && !f0.launched;
  if (!hint.visible) return;
  const txt = matchMedia('(pointer: coarse)').matches
    ? 'Tap where you want to launch'
    : 'Aim with the mouse (or A / D) · click or Space to launch';
  const tw = art.measure(txt, `700 17px ${art.FONT}`) + 34;
  hint.texture = baked(`hint:${txt}`, tw, 38, (g) => art.hintPill(g, txt, tw));
  hint.position.set(V.VW / 2, VH * 0.55);
  hint.alpha = 0.75 + Math.sin(G.t * 4) * 0.25;
}

function syncAmbient(menu) {
  ambientBubbles.begin();
  const tex = baked('bubble:10', 24, 24, (g) => art.glassBubble(g, 0, 0, 10, false), { ox: 12, oy: 12 });
  for (const b of G.ambientBubbles) {
    const s = ambientBubbles.next(tex);
    s.position.set(b.x, b.y);
    const k = b.pop !== undefined ? Math.max(0, Math.min(1, b.pop / 0.25)) : 0;
    s.scale.set((b.r / 10) * (1 + k * 1.4));
    s.alpha = (0.35 + b.depth * 0.4) * (1 - k);
  }
  ambientBubbles.end();
  syncSnow(menu);
  decor.begin();
  if (menu) for (const d of G.decor) decor.bind(d);
  decor.end();
}

function syncSnow(menu) {
  snow.begin();
  if (FESTIVE && menu && !document.body.classList.contains('lite')) {
    const dt = snowT < 0 ? 0 : Math.max(0, Math.min(0.05, G.t - snowT));
    snowT = G.t;
    if (flakes.length < 60 && Math.random() < dt * 22) flakes.push({ x: Math.random() * (V.VW + 80) - 40, y: -10, r: 1.5 + Math.random() * 3.5, vy: 28 + Math.random() * 46, ph: Math.random() * 6.28 });
    const tex = baked('snowflake', 16, 16, (g) => {
      const gr = g.createRadialGradient(8, 8, 0, 8, 8, 8);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 16, 16);
    });
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.y += f.vy * dt;
      f.x += Math.sin(G.t * 0.9 + f.ph) * 18 * dt;
      if (f.y > VH + 10) { flakes.splice(i, 1); continue; }
      const sp = snow.next(tex);
      sp.position.set(f.x, f.y);
      sp.scale.set(f.r / 6);
      sp.alpha = 0.55 + f.r / 12;
    }
  } else snowT = -1;
  snow.end();
}

function syncRain(playing) {
  rain.begin();
  const lite = document.body.classList.contains('lite');
  const menuRain = !playing && G.state === 'menu' && !lite && document.body.classList.contains('wrain');
  const on = menuRain || (playing && G.state === 'play' && !G.spectate && G.rain > 0 && !lite);
  const fade = on && !menuRain ? Math.min(1, (RAIN_T - G.rain) * 2, G.rain) : 0;
  mist.visible = fade > 0;
  if (mist.visible) { mist.tint = 0xd8eeff; mist.position.set(0, viewTop()); mist.width = V.VW; mist.height = VH - viewTop(); mist.alpha = 0.1 * fade; }
  if (on || drops.length || streaks.length) {
    const dt = rainT < 0 ? 0 : Math.max(0, Math.min(0.05, G.t - rainT));
    rainT = G.t;
    if (on && drops.length < 80 && Math.random() < dt * 40) drops.push({ x: Math.random() * V.VW, y: viewTop() + Math.random() * (VH - viewTop()), r: 4 + Math.random() * 8, vy: 0, life: 0, max: 3 + Math.random() * 4, run: Math.random() < 0.3 });
    const tex = baked('raindrop', 24, 24, (g) => {
      const b = g.createRadialGradient(12, 10, 2, 12, 12, 10);
      b.addColorStop(0, 'rgba(220,245,255,0.05)'); b.addColorStop(0.7, 'rgba(120,180,215,0.38)'); b.addColorStop(1, 'rgba(10,45,80,0.85)');
      g.fillStyle = b; g.beginPath(); g.arc(12, 12, 10, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(12, 18, 6, 2.2, 0, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(8.5, 7.5, 2.6, 1.6, -0.6, 0, 6.2832); g.fill();
    }, { ox: 12, oy: 12 });
    const stex = baked('rainstreak', 4, 48, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 48);
      gr.addColorStop(0, 'rgba(230,248,255,0)'); gr.addColorStop(1, 'rgba(230,248,255,0.8)');
      g.fillStyle = gr; g.fillRect(1, 0, 2, 48);
    }, { ox: 2, oy: 24 });
    if (on && !calm.matches) for (let n = Math.random() < dt * 90 ? 2 : 0; n-- > 0;) streaks.push({ x: Math.random() * (V.VW + 200), y: viewTop() - 40, v: 900 + Math.random() * 500 });
    for (let i = streaks.length - 1; i >= 0; i--) {
      const st = streaks[i];
      st.y += st.v * dt; st.x -= st.v * 0.25 * dt;
      if (st.y > VH + 40) { streaks.splice(i, 1); continue; }
      const s = rain.next(stex);
      s.position.set(st.x, st.y); s.rotation = 0.245; s.scale.set(0.8, 1.6); s.alpha = 0.55;
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.life += dt * (on ? 1 : 2.5);
      if (d.run && d.life > 0.6) {
        d.vy = Math.min(260, d.vy + 420 * dt);
        d.y += d.vy * dt;
        d.x += Math.sin(d.y * 0.05) * 6 * dt;
        if (drops.length < 90 && Math.random() < dt * 12) drops.push({ x: d.x, y: d.y - d.r, r: d.r * 0.45, vy: 0, life: 0, max: 1.6, run: false });
      }
      if (d.life > d.max || d.y > VH + 10) { drops.splice(i, 1); continue; }
      const s = rain.next(tex);
      s.position.set(d.x, d.y);
      s.rotation = 0;
      s.scale.set((d.r / 10) * (d.vy > 40 ? 0.85 : 1), (d.r / 10) * (d.vy > 40 ? 1.25 : 1));
      s.alpha = Math.min(1, d.life * 4, (d.max - d.life) * 1.5) * 0.85;
    }
  } else rainT = -1;
  rain.end();
  const raining = playing && G.state === 'play' && !G.spectate && G.rain > 0;
  if (wasRain && !raining && playing && G.state === 'play' && !G.spectate && !lite) { rainbowT = 6; rainbowAt = G.t; }
  wasRain = raining;
  if (!playing || G.state === 'crashed') rainbowT = 0;
  const age = G.t - rainbowAt;
  rainbow.visible = rainbowT > 0 && age >= 0 && age < rainbowT;
  if (rainbow.visible) {
    rainbow.texture = baked('rainbow', 512, 260, (g) => {
      const cols = ['255,90,90', '255,170,70', '255,240,90', '110,240,120', '90,200,255', '120,110,255', '210,110,255'];
      g.lineWidth = 7;
      g.filter = 'blur(2px)';
      cols.forEach((c, i) => { g.strokeStyle = `rgba(${c},0.7)`; g.beginPath(); g.arc(256, 258, 236 - i * 7, Math.PI, 0); g.stroke(); });
    }, { res: 1 });
    rainbow.position.set(V.VW * 0.66, VH * 0.72);
    rainbow.scale.set(Math.max(0.8, V.VW / 1150));
    rainbow.alpha = Math.min(1, age / 1.2, (rainbowT - age) / 1.5) * 0.4;
  }
}

// Sharp caustics in front of the blurred lagoon backdrop while you swim there.
let nearCaus = null, nearKey = '', nearA = 0;
function syncWaterLight(playing) {
  const key = `${Math.round(V.VW)}`;
  if (key !== nearKey) {
    if (nearCaus) nearCaus.root.destroy({ children: true });
    nearCaus = caustics(V.VW, VH, { depth: 0.85, alpha: 0.34 });
    A.addChildAt(nearCaus.root, 0);
    nearKey = key;
  }
  const want = playing && G.level && zoneAt(G.camX).key === 'lagoon' ? 1 : 0;
  nearA += (want - nearA) * 0.04;
  nearCaus.root.alpha = nearA;
  nearCaus.root.visible = nearA > 0.01;
  if (nearCaus.root.visible) nearCaus.update(G.camX, G.t);
}

export function syncHud() {
  layout();
  const menu = !G.level || G.state === 'menu' || G.state === 'boot';
  const playing = !menu;
  syncAmbient(menu);
  syncScrollbar();
  peek.visible = playing && G.fx.slow > 0;
  peek.alpha = 0.08;
  const cur = playing && G.scrollV > 0;
  currentStrip.visible = chevrons.visible = cur;
  if (cur) chevrons.tilePosition.y = (G.t * 60) % 60;
  shield.visible = playing && G.fx.net > 0 && !(G.fx.net < 3 && Math.sin(G.t * 18) < 0);
  if (playing) syncFlood(); else { flood.clear(); floodMask.clear(); floodCaus.visible = false; }
  syncSweep(playing);
  syncRain(playing);
  syncWaterLight(playing);
  toolbar.visible = false;
  if (playing) syncToolbar();
  texts.begin();
  if (playing) for (const tx of G.texts) if (tx.screen) texts.bind(tx);
  texts.end();
  syncHint(playing);
}

export function resetHud() {
  laidOutFor = '';
  ambientBubbles.reset();
  decor.reset();
  texts.reset();
  rain.reset();
  drops.length = streaks.length = 0;
  rainbowT = 0;
  nearA = 0;
  nearKey = '';
  wasRain = false;
  rainT = -1;
  toolbarSecs = -1;
}
