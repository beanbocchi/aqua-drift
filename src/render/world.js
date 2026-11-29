import { Container, Sprite, Graphics, Text, Color, TilingSprite, Texture } from 'pixi.js';
import { POWER, PILLAR_HP, PILLAR_W, VH, PADDLE_Y, FISH_IMG, SKINS, ZONES, ZONE_LEN, SLOT_COLORS } from '../config.js';
import { settings } from '../settings.js';
import { G, breed, shared, enterSlot } from '../state.js';
import { dashPower, striking, strikeTarget, zapAim, chainWindow, abilityReady, CHAIN_CONE, CHAIN_WIN } from '../ability.js';
import { burst, bolts } from '../effects.js';
import { V, viewTop } from '../view.js';
import { offY, popupClose, zoneByIdx } from '../level.js';
import { predictPath } from '../fish.js';
import { clamp } from '../util.js';
import { BOSS_W, BOSS_H, BTN_W, BTN_H, BTN_Y, btnX, bossBlackout, nrFade } from '../boss.js';
import { DL_SLOTS, SCAN_BTN, MONKEY } from '../web2.js';
import { buddyPos } from '../powers.js';
import { app, layers } from './stage.js';
import { baked, bakeTexture, photo } from './bake.js';
import { Binder, SpritePool } from './binder.js';
import * as art from './art.js';

const L = layers.world;
const obstacles = new Container();
const pickups = new Container();
const aim = new Graphics();
const beadLayer = new Container();
const fishLayer = new Container();
const fx = new Container();
const textLayer = new Container();
const cursorLayer = new Container();
const shade = new Graphics();
const orbLayer = new Container();
const ribbon = new Graphics();
ribbon.blendMode = 'add';
const record = new Container();
const recordGate = new Graphics(), recordGlow = new Graphics(), recordBubbles = new Graphics();
const recordTag = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '700', fontSize: 15, fill: '#ffffff', stroke: { color: '#0a4a7a', width: 3 } } });
recordTag.anchor.set(0.5, 0);
record.addChild(recordGlow, recordBubbles, recordGate, recordTag);
const buddy = new Container();
const buddyBody = new Sprite(), buddyFace = new Text({ text: '☺', style: { fontFamily: art.FONT, fontSize: 22, fontWeight: '700', fill: '#13652c' } });
buddyBody.anchor.set(0.5); buddyFace.anchor.set(0.5, 0.55);
buddy.addChild(buddyBody, buddyFace);
const zapG = new Graphics();
zapG.blendMode = 'add';
L.addChild(obstacles, record, pickups, shade, orbLayer, aim, beadLayer, ribbon, fishLayer, buddy, fx, zapG, textLayer, cursorLayer);
const lockG = new Graphics();
lockG.blendMode = 'add';
L.addChildAt(lockG, L.getChildIndex(fishLayer));

function syncBuddy(playing) {
  const b = playing ? buddyPos() : null;
  buddy.visible = !!b;
  if (!b) return;
  buddyBody.texture = baked('buddy:18', 42, 42, (g) => art.glassBubble(g, 0, 0, 18, true), { ox: 21, oy: 21 });
  buddyBody.tint = 0x8dffa8;
  buddy.position.set(b.x, b.y);
  buddy.alpha = G.fx.buddy < 2 && Math.sin(G.t * 18) < 0 ? 0.35 : 1;
  buddyFace.rotation = Math.sin(G.t * 3) * 0.2;
}

const SKIN = Object.fromEntries(SKINS.map((s) => [s.id, s]));
const sprite = (texture, ax = 0, ay = 0) => { const s = new Sprite(texture); s.anchor.set(ax, ay); return s; };
const tints = new Map();
const tintOf = (css) => {
  let t = tints.get(css);
  if (t === undefined) { t = new Color(css).toNumber(); tints.set(css, t); }
  return t;
};

export const causticTex = () => baked('caustic', 128, 128, (g) => art.caustic(g, 128), { res: 1 });
const pillarMid = (w, TH = art.pillarTileH()) => baked(`pillarMid:${w}:${TH}`, w, TH, (g) => art.pillarMid(g, w, TH));
const pillarEnd = (w, cap) => baked(`pillarEnd:${w}:${cap}`, w, art.PILLAR_END, (g) => art.pillarEnd(g, w, cap));
/** Bakes, in the menu, what the first seconds of a run would otherwise bake on the Play frame. */
export function warmWorld() { causticTex(); pillarMid(PILLAR_W); pillarEnd(PILLAR_W, 'top'); pillarEnd(PILLAR_W, 'bottom'); }

/** Course pieces keep their view across a server correction, which replaces every object. */
const byId = (o) => o.id || o;
const pillars = new Binder(obstacles, (o) => {
  const c = new Container();
  const amp = (o.mov ? o.mov.amp : 0) + 24;
  const top = Math.max(0, viewTop() - amp - o.y);
  const bot = Math.min(o.h, VH + amp - o.y);
  const E = art.PILLAR_END, TH = art.pillarTileH();
  const endY = o.cap === 'top' && top === 0 ? 0 : o.cap === 'bottom' && bot === o.h ? o.h - E : null;
  const m0 = endY === 0 ? E : top, m1 = endY != null && endY > 0 ? endY : bot;
  const body = new Container();
  const mid = new TilingSprite({ texture: pillarMid(o.w, TH), width: o.w, height: Math.max(1, m1 - m0) });
  mid.y = m0;
  mid.tilePosition.y = (endY ?? 0) - m0;
  body.addChild(mid);
  if (endY != null) {
    const end = new Sprite(pillarEnd(o.w, o.cap));
    end.y = endY;
    body.addChild(end);
  }
  const haze = new Sprite(Texture.WHITE);
  haze.setSize(o.w, bot - top);
  const flash = new Sprite(Texture.WHITE);
  flash.setSize(o.w, bot - top);
  haze.y = flash.y = top;
  const cracks = new Container();
  haze.alpha = flash.alpha = 0;
  const caus = new TilingSprite({ texture: causticTex(), width: Math.max(1, o.w - 10), height: Math.max(1, bot - top - 24) });
  caus.position.set(5, top + 12);
  caus.blendMode = 'add';
  caus.alpha = 0.13;
  caus.tileScale.set(0.9);
  c.addChild(body, caus, haze, cracks, flash);
  c.parts = { body, haze, flash, cracks, caus, dmg: 0 };
  return c;
}, (c, o) => {
  const p = c.parts;
  const dmg = o.hp == null ? 0 : PILLAR_HP - o.hp;
  if (dmg !== p.dmg) {
    p.dmg = dmg;
    for (const s of p.cracks.removeChildren()) { s.texture.destroy(true); s.destroy(); }
    const R = art.crackRadius(dmg);
    for (const k of o.cracks || []) {
      const s = new Sprite(bakeTexture(o.w, R * 2, (g) => art.pillarCrack(g, k.seed, dmg, -k.x, o.w, -k.y, o.h), { ox: k.x, oy: R }));
      s.y = k.y - R;
      p.cracks.addChild(s);
    }
    p.haze.alpha = dmg * 0.05;
  }
  p.flash.alpha = (o.flash || 0) * 0.5;
  p.caus.tilePosition.set(-o.x * 0.3 + Math.sin(G.t * 0.7) * 18, G.t * 14);
  p.caus.visible = !document.body.classList.contains('lite');
  c.position.set(o.x + (o.hp === 1 ? Math.sin(G.t * 60) * 1.5 : 0), o.y + offY(o));
}, (c) => {
  for (const s of c.parts.cracks.children) s.texture.destroy(true);
}, byId);

const brickKey = (o) => `brick:${o.color}:${o.w}:${o.h}:${o.plastic ? 1 : 0}:${o.maxHp}:${o.prism ? 1 : 0}`;
const RAINBOW = [0xff8a8a, 0xffc06b, 0xfff47a, 0x8dff9a, 0x7fdcff, 0x9d8cff, 0xec8dff];

function addHitParts(c, o, key, shape) {
  const flash = sprite(baked(key + ':mask', o.w, o.h, (g) => { shape(g); g.fillStyle = '#fff'; g.fill(); }, { res: 1 }));
  flash.alpha = 0;
  const cracks = new Container();
  c.addChild(cracks, flash);
  c.parts = { flash, cracks, dmg: 0 };
}

function syncHits(c, o, key) {
  const p = c.parts;
  const dmg = o.maxHp - o.hp;
  if (dmg !== p.dmg) {
    p.dmg = dmg;
    p.cracks.removeChildren().forEach((s) => s.destroy());
    if (o.type === 'popup') {
      for (let i = 0; i < dmg; i++) {
        const s = sprite(baked(`${key}:${i}`, o.w * 0.5, o.h, (g) => art.hairline(g, o.seed + i * 7, o.w * 0.5, o.h)));
        s.x = i * o.w * 0.3;
        p.cracks.addChild(s);
      }
    } else if (dmg > 0) {
      p.cracks.addChild(sprite(baked(key, o.w, o.h, (g) => art.hairline(g, o.seed, o.w, o.h))));
    }
  }
  p.flash.alpha = (o.flash || 0) * (o.type === 'popup' ? 0.6 : 0.7);
}

const bricks = new Binder(obstacles, (o) => {
  const c = new Container();
  c.addChild(sprite(baked(brickKey(o), o.w, o.h, (g) => art.brick(g, o))));
  addHitParts(c, o, brickKey(o), (g) => art.brickShape(g, o));
  const tw = sprite(tex.glint(), 0.5, 0.5);
  tw.position.set(Math.min(14, o.w * 0.25), 6);
  tw.blendMode = 'add';
  c.addChild(tw);
  c.twinkle = tw;
  return c;
}, (c, o) => {
  syncHits(c, o, `bcrack:${Math.round(o.seed)}:${o.w}:${o.h}`);
  c.position.set(o.x, o.y + offY(o));
  // A wave of light sweeps across the glass every few seconds and makes each brick glint as it passes.
  const d = Math.abs((o.x - G.camX + o.y * 0.35) - ((G.t * 520) % (V.VW * 2.6) - V.VW * 0.3));
  const k = Math.max(0, 1 - d / 70, o.prism ? 0.45 + Math.sin(G.t * 5 + o.seed) * 0.3 : 0);
  c.twinkle.visible = k > 0;
  if (k > 0) { c.twinkle.alpha = k; c.twinkle.scale.set(0.7 + k * 0.9); c.twinkle.rotation = G.t * 2; }
}, null, byId);

const bossTitle = (key) => ZONES.find((z) => z.key === key)?.boss.title || 'Windows';
function kidTexture(o) {
  const { w, h } = o, opt = { ox: 20, oy: 18 };
  if (o.kid === 'uac') return baked(`kid:uac:${w}:${h}`, w + 40, h + 46, (g) => art.uacDialog(g, w, h), opt);
  if (o.kid === 'tile') return baked(`kid:tile:${w}:${h}`, w + 40, h + 46, (g) => art.blissTile(g, w, h), opt);
  if (o.kid === 'bsod') return baked(`kid:bsod:${o.line}:${w}:${h}`, w + 40, h + 46, (g) => art.bsodLine(g, w, h, o.line), opt);
  return baked(`kid:modal:${o.boss}:${w}:${h}`, w + 40, h + 46, (g) => art.modalKid(g, w, h, bossTitle(o.boss)), opt);
}

const popups = new Binder(obstacles, (o) => {
  const c = new Container();
  const cb = popupClose(o, 0);
  const rel = { x: cb.x - o.x, y: cb.y, w: cb.w, h: cb.h };
  const body = sprite(o.kid ? kidTexture(o) : o.upd
    ? baked(`upd:${o.w}:${o.h}`, o.w + 40, o.h + 46, (g) => art.updatePopup(g, o.w, o.h, rel), { ox: 20, oy: 18 })
    : o.scan
    ? baked(`scan:${o.w}:${o.h}`, o.w + 40, o.h + 46, (g) => art.scanPopup(g, o.w, o.h, SCAN_BTN, rel), { ox: 20, oy: 18 })
    : baked(`popup:${o.v}:${o.w}:${o.h}`, o.w + 40, o.h + 46, (g) => art.popup(g, o, rel), { ox: 20, oy: 18 }));
  body.position.set(-20, -18);
  const ring = new Graphics().roundRect(rel.x - 3, rel.y - 3, rel.w + 6, rel.h + 6, 6).stroke({ width: 2, color: 0xffffff });
  c.addChild(body, ring);
  addHitParts(c, o, `popup:${o.w}:${o.h}`, (g) => { g.beginPath(); g.roundRect(0, 0, o.w, o.h, 8); });
  c.parts.ring = ring;
  ring.visible = !o.kid;
  return c;
}, (c, o) => {
  syncHits(c, o, `pcrack:${Math.round(o.seed)}:${o.w}:${o.h}`);
  c.parts.ring.alpha = 0.5 * (0.6 + 0.4 * Math.sin(G.t * 6 + o.seed));
  const k = o.open ?? 1, s = 0.86 + 0.14 * (1 - (1 - k) ** 3);
  c.scale.set(s);
  c.alpha = o.ghost ? Math.min(k, 0.55) : 1;
  c.position.set(o.x + o.w * (1 - s) / 2, o.y + offY(o) + o.h * (1 - s) / 2);
}, null, byId);

const downloads = new Binder(obstacles, (o) => {
  const c = new Container();
  const body = sprite(baked(`dl:${o.real}`, o.w + 40, o.h + 46, (g) => art.downloadPage(g, o.w, o.h, DL_SLOTS, o.real), { ox: 20, oy: 18 }));
  body.position.set(-20, -18);
  const used = DL_SLOTS.map((b) => {
    const s = sprite(baked(`dlused:${b.w}:${b.h}`, b.w + 4, b.h + 4, (g) => art.usedButton(g, { x: 2, y: 2, w: b.w, h: b.h })));
    s.position.set(b.x - 2, b.y - 2); s.visible = false;
    return s;
  });
  const flash = new Graphics().roundRect(0, 0, o.w, o.h, 8).fill(0xffffff);
  c.addChild(body, ...used, flash);
  c.parts = { used, flash };
  return c;
}, (c, o) => {
  o.used.forEach((u, i) => { c.parts.used[i].visible = !!u; });
  c.parts.flash.alpha = (o.flash || 0) * 0.5;
  c.position.set(o.x, o.y + offY(o));
});

const monkeys = new Binder(obstacles, () => {
  const c = new Container();
  const body = sprite(baked('monkey', MONKEY.w + 8, MONKEY.h + 8, (g) => art.monkeyBanner(g, MONKEY.w, MONKEY.h, MONKEY.head), { ox: 4, oy: 4 }));
  body.position.set(-4, -4);
  c.addChild(body);
  c.parts = { body };
  return c;
}, (c, o) => {
  c.parts.body.alpha = 0.85 + 0.15 * Math.sin(G.t * 14);
  c.position.set(o.x, o.y);
});

const bossBtn = { x: btnX, y: BTN_Y, w: BTN_W, h: BTN_H };
const bossTex = (kind, B) => baked(`boss:${kind}`, BOSS_W + 60, BOSS_H + 70, (g) => art.bossDialog(g, B, BOSS_W, BOSS_H, bossBtn), { ox: 30, oy: 30 });
let bossWarm = '';
function warmBoss() {
  const zone = zoneByIdx(G.zoneIdx);
  if (bossWarm === zone.key || G.boss || (Math.max(0, G.camX) % ZONE_LEN) < ZONE_LEN * 0.35) return;
  bossWarm = zone.key;
  app.renderer.texture.initSource(bossTex(zone.key, zone.boss).source);
}
/** Someone else's private boss, drawn faint so their fish visibly bounces off something. */
const bossGhosts = new Binder(obstacles, () => {
  const s = new Sprite(Texture.EMPTY);
  s.alpha = 0.3;
  return s;
}, (s, o) => {
  const zone = zoneByIdx(o.lvl);
  s.texture = bossTex(zone.key, zone.boss);
  s.position.set(o.x - 30, o.y - 30);
});
const bosses = new Binder(obstacles, (o) => {
  const c = new Container();
  const body = sprite(bossTex(o.kind, o.B));
  body.position.set(-30, -30);
  const ghosts = [0, 1, 2].map((i) => { const s = sprite(body.texture); s.position.set(-30, -30); s.alpha = 0.3 - i * 0.08; s.visible = false; return s; });
  const white = new Graphics().roundRect(0, 0, BOSS_W, BOSS_H, 10).fill(0xffffff);
  white.alpha = 0;
  const glow = new Graphics();
  const hp = new Graphics();
  const upd = new Graphics();
  const updText = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '600', fontSize: 13, fill: '#1e395b' }, resolution: V.DPR * V.S });
  updText.position.set(86, BTN_Y - 42);
  updText.visible = false;
  const flash = new Graphics().roundRect(0, 0, BOSS_W, BOSS_H, 10).fill(0xffffff);
  const lock = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '800', fontSize: 16, fill: '#fff4e6', stroke: { color: '#7a3a00', width: 4 } }, resolution: V.DPR * V.S });
  lock.anchor.set(0.5, 1);
  lock.position.set(BOSS_W / 2, -26);
  const busy = new Container();
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * Math.PI * 1.5;
    busy.addChild(new Graphics().arc(0, 0, 22, a0, a0 + Math.PI * 1.5 / 14 + 0.02).stroke({ width: 7, color: i > 9 ? 0xbff2ff : 0x2b8fe8, alpha: 0.15 + 0.85 * (i / 13), cap: 'round' }));
  }
  busy.addChild(new Graphics().circle(0, 0, 22).stroke({ width: 9, color: 0x0a4a8a, alpha: 0.12 }));
  busy.position.set(BOSS_W / 2, BOSS_H / 2 + 6);
  busy.visible = false;
  c.addChild(...ghosts, body, white, glow, hp, upd, updText, busy, flash, lock);
  c.parts = { body, ghosts, white, glow, hp, upd, updText, busy, flash, lock, shown: -1, pct: -1, nr: false, hist: [] };
  return c;
}, (c, o) => {
  const p = c.parts;
  const pulse = 0.55 + 0.45 * Math.sin(G.t * 9);
  p.glow.clear();
  if (o.anyKey > 0) for (let i = 0; i < 3; i++) p.glow.roundRect(btnX(i) - 4, BTN_Y - 4, BTN_W + 8, BTN_H + 8, 7).stroke({ width: 4, color: 0xffd84a, alpha: pulse });
  else {
    const x = btnX(o.target);
    p.glow.roundRect(x - 4, BTN_Y - 4, BTN_W + 8, BTN_H + 8, 7).stroke({ width: 4, color: 0x38c8ff, alpha: pulse })
      .roundRect(x, BTN_Y, BTN_W, BTN_H, 4).fill({ color: 0x8fe0ff, alpha: 0.35 * pulse });
  }
  const fade = nrFade(o), nr = fade > 0;
  if (nr !== p.nr) {
    p.nr = nr;
    p.body.texture = nr ? baked(`boss:${o.kind}:nr`, BOSS_W + 60, BOSS_H + 70, (g) => art.bossDialog(g, { ...o.B, title: `${o.B.title} (Not Responding)` }, BOSS_W, BOSS_H, bossBtn), { ox: 30, oy: 30 }) : bossTex(o.kind, o.B);
  }
  p.white.alpha = nr ? 0.62 * fade : o.vain > 0 ? 0.18 + 0.15 * Math.abs(Math.sin(G.t * 12)) : 0;
  p.busy.visible = nr;
  if (nr) { p.busy.rotation = G.t * 7; p.busy.alpha = fade; }
  const ghosts = o.kind === 'lagoon' && o.ph > 0;
  for (const s of p.ghosts) { if (s.texture !== p.body.texture) s.texture = p.body.texture; s.visible = ghosts; }
  if (ghosts) {
    p.hist.push(o.x, o.y);
    if (p.hist.length > 40) p.hist.splice(0, p.hist.length - 40);
    p.ghosts.forEach((s, i) => {
      const j = Math.max(0, p.hist.length - 2 * (6 + i * 6));
      s.position.set(p.hist[j] - o.x - 30, p.hist[j + 1] - o.y - 30);
    });
  }
  const panic = o.panic ? 0.5 + 0.5 * Math.sin(G.t * 8) : 0;
  p.body.tint = panic ? (Math.round(255 - 110 * panic) << 16) | (Math.round(255 - 90 * panic) << 8) | 0xff : 0xffffff;
  const showUpd = o.upd !== undefined;
  p.updText.visible = showUpd;
  if (showUpd) {
    const pct = Math.floor(o.upd * 100);
    if (pct !== p.pct) {
      p.pct = pct;
      p.updText.text = `Installing update 246 of 247… ${pct}%`;
      const w = BOSS_W - 86 - 28;
      p.upd.clear().roundRect(86, BTN_Y - 24, w, 12, 3).fill({ color: 0x002244, alpha: 0.2 })
        .roundRect(86, BTN_Y - 24, Math.max(4, w * o.upd), 12, 3).fill(o.upd > 0.75 ? 0xff7a3c : 0x3fae1a);
    }
  } else if (p.pct !== -1) { p.pct = -1; p.upd.clear(); }
  if (p.shown !== o.hp) {
    p.shown = o.hp;
    const w = BOSS_W - 140, k = o.hp / o.maxHp;
    p.hp.clear().roundRect(70, -18, w, 10, 5).fill({ color: 0x002244, alpha: 0.45 })
      .roundRect(70, -18, Math.max(6, w * k), 10, 5).fill(k > 0.35 ? 0x3fd17a : 0xff5050);
  }
  p.flash.alpha = o.flash * 0.6;
  const kids = G.level.obs.reduce((n, k) => n + (k.kid && !k.dead && k.kid !== 'uac' ? 1 : 0), 0);
  p.lock.visible = kids > 0;
  if (kids) {
    const t = `🔒 Close ${kids} dialog${kids > 1 ? 's' : ''} first`;
    if (p.lock.text !== t) p.lock.text = t;
    p.lock.alpha = 0.75 + 0.25 * Math.sin(G.t * 6);
  }
  p.body.alpha = o.glitch > 0 ? (Math.random() < 0.5 ? 0.25 : 0.9) : 1;
  const j = o.glitch > 0 ? 14 : o.kind === 'orbit' && o.ph > 0 ? 2.5 : 0;
  c.position.set(o.x + (j ? (Math.random() - 0.5) * 2 * j : 0), o.y + (j && o.glitch > 0 ? (Math.random() - 0.5) * 6 : 0));
});

const orbs = new SpritePool(orbLayer);
const cue = new Graphics();
orbLayer.addChild(cue);

/** Where an error orb will land on the scrollbar, so it can be dodged. */
function syncCue() {
  cue.clear();
  if (G.spectate || G.watching) return;
  const P = G.paddle, px = G.camX + P.x;
  for (const b of G.bossOrbs) {
    if (b.ref || b.fake || b.nag || b.spin || b.vy <= 0) continue;
    const tti = (PADDLE_Y - b.r - b.y) / b.vy;
    if (tti < 0 || tti > 0.9) continue;
    const lx = b.x + b.vx * tti;
    if (lx < px - b.r || lx > px + P.w + b.r) continue;
    cue.ellipse(lx, PADDLE_Y - 4, b.r + 8, 5).fill({ color: 0xff6a6a, alpha: 0.25 + 0.45 * (1 - tti / 0.9) });
  }
}

function syncOrbs() {
  orbs.begin();
  const t = baked('errorOrb', 64, 64, (g) => art.errorOrb(g, 15), { ox: 32, oy: 32 });
  for (const b of G.bossOrbs) {
    const s = orbs.next(b.nag ? baked('nag', 128, 46, (g) => art.nagNote(g, 128, 46)) : b.seed ? baked('seed', 40, 40, (g) => art.seedPuff(g, 13), { ox: 20, oy: 20 }) : t);
    s.anchor.set(0.5);
    s.position.set(b.x, b.y);
    s.rotation = b.nag ? Math.sin(b.t * 3) * 0.08 : b.seed ? Math.sin(b.t * 2) * 0.5 : b.t * 5;
    s.scale.set(b.nag ? 1 : b.seed ? 1 : b.r / 15);
    s.alpha = b.fake ? 0.45 + 0.4 * Math.abs(Math.sin(b.t * 17 + b.x)) : 1;
    s.tint = b.ref ? 0x66ffaa : b.fake ? (Math.sin(b.t * 9) > 0 ? 0xff9cf5 : 0x9cf5ff) : b.hex ? 0x8fb4ff : 0xffffff;
  }
  orbs.end();
}

function syncShade(playing) {
  shade.clear();
  const o = playing && G.boss;
  if (!o) return;
  const bo = bossBlackout();
  const pulse = 0.35 + 0.3 * Math.abs(Math.sin(G.t * 4));
  for (const k of G.level.obs) {
    if (!k.kid || k.dead || k.kid === 'uac') continue;
    const kx = k.x + k.w / 2, ky = k.y + offY(k);
    shade.moveTo(o.x + BOSS_W / 2, o.y + BOSS_H).lineTo(kx, ky).stroke({ width: 3, color: 0xffb060, alpha: pulse })
      .roundRect(k.x - 4, ky - 4, k.w + 8, k.h + 8, 8).stroke({ width: 3, color: 0xffb060, alpha: pulse + 0.2 });
  }
  if (bo > 0) shade.rect(G.camX - 60, -60, V.VW + 120, VH + 120).fill({ color: 0x000814, alpha: 0.93 * bo });
  else if (o.panic) shade.rect(G.camX - 60, -60, V.VW + 120, VH + 120).fill({ color: 0x0018a8, alpha: 0.1 + 0.05 * Math.sin(G.t * 8) });
  const m = o.mv;
  if (m?.k === 'wall' && !m.fired) {
    const a = 0.35 + 0.3 * Math.abs(Math.sin(G.t * 10));
    shade.rect(G.camX + 10, 30, m.gap - 115 - G.camX - 10, 18).rect(m.gap + 115, 30, G.camX + V.VW - 10 - m.gap - 115, 18).fill({ color: 0x3fae1a, alpha: a });
    shade.rect(m.gap - 115, 30, 230, 18).stroke({ width: 2, color: 0xffffff, alpha: a });
  }
  if (m?.k === 'beam') {
    if (m.t < 1.1) shade.rect(m.x - 2, 0, 4, VH).fill({ color: 0xbfe9ff, alpha: 0.25 + 0.5 * Math.abs(Math.sin(G.t * 14)) });
    else if (m.t < 1.55) {
      const k = 1 - (m.t - 1.1) / 0.45;
      shade.rect(m.x - 36, 0, 72, VH).fill({ color: 0xbfe9ff, alpha: 0.35 * k }).rect(m.x - 12, 0, 24, VH).fill({ color: 0xffffff, alpha: 0.8 * k });
    }
  }
}

const toilets = new Binder(pickups, () => {
  const c = new Container();
  c.addChild(sprite(baked('toilet', 180, 180, art.toilet, { ox: 90, oy: 90 }), 0.5, 0.5));
  const swirl = new Container();
  swirl.position.set(10, -6);
  swirl.scale.set(1, 0.18);
  const arc = new Graphics().arc(0, 0, 10, 0, Math.PI * 1.4).stroke({ width: 1, color: 0xffffff, alpha: 0.9 });
  swirl.addChild(arc);
  c.addChild(swirl);
  c.parts = { arc };
  return c;
}, (c, o) => {
  c.parts.arc.rotation = G.t * 4;
  c.position.set(o.x, o.y + Math.sin(G.t * 2 + o.ph) * 5);
});

const pearls = new Binder(pickups,
  (p) => sprite(baked(`pearl:${p.r}`, p.r * 5, p.r * 5, (g) => art.pearl(g, p.r), { ox: p.r * 2.5, oy: p.r * 2.5 }), 0.5, 0.5),
  (s, p) => { s.position.set(p.x, p.y + offY(p) + Math.sin(G.t * 2 + p.ph) * 4); if (p.hue !== undefined) s.tint = RAINBOW[p.hue]; });

const butterflies = new Binder(pickups, (b) => {
  const c = new Container();
  const R = b.r * 2.3;
  c.addChild(sprite(baked(`bglow:${b.r}`, R * 2, R * 2, (g) => art.softGlow(g, R, 'rgba(255,220,100,0.42)', 'rgba(255,180,70,0)'), { ox: R, oy: R }), 0.5, 0.5));
  const w = b.r * 2.6, box = w * 1.6;
  const wing = sprite(baked(`bfly:${b.r}`, box, box, (g) => art.butterfly(g, w), { ox: box / 2, oy: box / 2 }), 0.5, 0.5);
  c.addChild(wing);
  c.parts = { wing };
  return c;
}, (c, b) => {
  const { wing } = c.parts;
  wing.rotation = Math.sin(G.t * 2.2 + b.ph) * 0.13;
  wing.scale.x = 0.82 + Math.abs(Math.sin(G.t * 7 + b.ph)) * 0.18;
  c.position.set(b.x, b.y + offY(b) + Math.sin(G.t * 2.4 + b.ph) * 8);
});

const orbs3 = new Binder(pickups, (o) => {
  const c = new Container();
  const R = o.r * 2.6;
  const glow = sprite(baked(`oglow:${o.r}`, R * 2, R * 2, (g) => art.softGlow(g, R, 'rgba(120,210,255,0.55)', 'rgba(60,150,255,0)'), { ox: R, oy: R }), 0.5, 0.5);
  const body = sprite(baked(`aquaorb:${o.r}`, o.r * 3, o.r * 3, (g) => art.aquaOrb(g, o.r), { ox: o.r * 1.5, oy: o.r * 1.5 }), 0.5, 0.5);
  const tw = sprite(tex.glint(), 0.5, 0.5);
  tw.blendMode = 'add';
  tw.position.set(-o.r * 0.4, -o.r * 0.45);
  c.addChild(glow, body, tw);
  c.parts = { glow, tw };
  return c;
}, (c, o) => {
  c.position.set(o.x, o.y + Math.sin(G.t * 2 + o.ph) * 3);
  c.parts.glow.alpha = 0.6 + Math.sin(G.t * 3) * 0.3;
  c.parts.tw.rotation = G.t * 1.5;
  c.parts.tw.scale.set(0.5 + Math.abs(Math.sin(G.t * 1.7)) * 0.6);
});

const labelStyle = (fill) => ({ fontFamily: art.FONT, fontWeight: '900', fontSize: 11, fill, stroke: { color: 'rgba(80,0,0,0.8)', width: 3 } });

const capsules = new Binder(pickups, (c) => {
  const v = new Container();
  const R = c.r * 2.2;
  v.addChild(sprite(c.restore
    ? baked(`cap:restore:${c.r}`, R * 2, R * 2, (g) => art.restoreCapsule(g, c.r), { ox: R, oy: R })
    : baked(`cap:${c.kind}:${c.r}`, R * 2, R * 2, (g) => art.capsule(g, c.kind, c.r), { ox: R, oy: R }), 0.5, 0.5));
  if (POWER[c.kind]?.troll) {
    const txt = c.kind === 'tiny' ? 'FREE!!' : 'CLICK ME';
    const [a, b] = ['#ffef3a', '#ff3b3b'].map((fill) => {
      const t = new Text({ text: txt, style: labelStyle(fill), resolution: V.DPR * V.S });
      t.anchor.set(0.5); t.y = -c.r - 10;
      v.addChild(t);
      return t;
    });
    v.parts = { a, b };
  }
  if (c.gold) v.children[0].tint = 0xffd060;
  return v;
}, (v, c) => {
  if (v.parts) { const on = Math.sin(G.t * 10) > 0; v.parts.a.visible = on; v.parts.b.visible = !on; }
  v.position.set(c.dx, c.y);
});

export function makeJumper(j) {
  const outer = new Container();
  const inner = new Container();
  outer.addChild(inner);
  outer.inner = inner;
  if (j.kind === 'fish') {
    const t = photo('fish');
    if (t) {
      const s = sprite(t, 0.5, 0.5);
      s.width = 96; s.height = 96 * t.height / t.width;
      inner.addChild(s);
      outer.fish = s;
    }
  } else {
    const t = photo('dolphin');
    if (t) {
      const s = sprite(t, 0.5, 0.55);
      s.width = 150; s.height = 150 * t.height / t.width;
      inner.addChild(s);
    }
  }
  return outer;
}

export function syncJumper(v, j) {
  v.position.set(j.x, j.y);
  v.scale.x = j.vx < 0 ? -1 : 1;
  v.inner.rotation = Math.atan2(j.vy, Math.abs(j.vx)) * 0.9;
  if (v.fish) v.fish.width = 96 * (1 + Math.sin(G.t * 14) * 0.04);
}
const jumpers = new Binder(pickups, makeJumper, syncJumper);

function makeFish(f) {
  const c = new Container();
  const body = new Container();
  const flip = new Container();
  const tilt = new Container();
  body.addChild(flip); flip.addChild(tilt);
  const t = photo(FISH_IMG[f.breed || G.breed] || 'fish') || photo('fish');
  const img = t ? sprite(t, 0, 0.5) : null;
  if (img) tilt.addChild(img);
  const d = f.r * 2 + 4;
  const bubble = sprite(baked(`bubble:strong:${f.r}`, d, d, (g) => art.glassBubble(g, 0, 0, f.r, true), { ox: d / 2, oy: d / 2 }), 0.5, 0.5);
  const ring = new Graphics().circle(0, 0, f.r + 4).stroke({ width: 4, color: 0xff78dc });
  const film = () => { const s = sprite(baked(`film:${f.r}`, d, d, (g) => art.soapFilm(g, d / 2, d / 2, f.r + 1)), 0.5, 0.5); s.blendMode = 'screen'; return s; };
  const iri = film(), iri2 = film();
  const say = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '600', fontSize: 15, fill: '#0b4f7a', wordWrap: true, wordWrapWidth: 240, align: 'center' } });
  say.anchor.set(0.5, 1);
  say.resolution = V.DPR * V.S;
  const sayBg = new Graphics();
  const emo = new Text({ text: '', style: { fontSize: 34 } });
  emo.anchor.set(0.5);
  emo.resolution = V.DPR * V.S;
  const swirl = new Graphics();
  for (let i = 0; i < 2; i++) swirl.arc(0, 0, f.r + 7, i * Math.PI, i * Math.PI + 1.9).stroke({ width: 3, color: 0xffffff, alpha: 0.85, cap: 'round' });
  swirl.visible = false;
  const dizzy = new Graphics();
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3, x = Math.cos(a) * 20, y = Math.sin(a) * 6;
    dizzy.star(x, y, 5, 5.5, 2.4).fill({ color: 0xfff2a0 }).stroke({ width: 1, color: 0xc08a00 });
  }
  dizzy.position.set(0, -f.r - 10);
  dizzy.visible = false;
  c.addChild(body, bubble, iri, iri2, ring, swirl, dizzy, sayBg, say, emo);
  c.parts = { body, flip, tilt, img, bubble, ring, swirl, dizzy, iri, iri2, say, sayBg, emo };
  c.mood = { hits: [], sq: 0, dizzy: 0, wiggle: 0, combo: 0, gasp: 0 };
  return c;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Your fish reacts: shivers and gasps when air is low, wobbles while frozen, gets dizzy after a pinball streak, wiggles when the combo climbs. */
function moodFish(c, f) {
  const m = c.mood, p = c.parts, now = performance.now() / 1000;
  if (f.sq > 0.95 && m.sq <= 0.95) { m.hits.push(now); if (m.hits.length > 6) m.hits.shift(); }
  m.sq = f.sq;
  if (m.hits.length >= 4 && now - m.hits[m.hits.length - 4] < 1.1) { m.dizzy = now + 1.3; m.hits.length = 0; }
  const tier = Math.floor((G.combo || 0) / 5);
  if (tier > m.combo) m.wiggle = now + 0.6;
  m.combo = tier;
  p.dizzy.visible = now < m.dizzy;
  if (p.dizzy.visible) { p.dizzy.rotation = Math.sin(now * 3) * 0.25; p.dizzy.x = Math.sin(now * 9) * 4; }
  if (calm.matches) return;
  const low = G.state === 'play' && G.air < 0.15 ? 1 - G.air / 0.15 : 0;
  if (low > 0) {
    p.body.x += Math.sin(now * 70) * 1.6 * low;
    if (now > m.gasp) { m.gasp = now + 0.8 - low * 0.4; burst(f.x + f.face * f.r * 0.5, f.y - 6, 2, ['#ffffff', '#cdefff'], 'bubble'); }
  }
  if (G.nr && G.nr.phase === 'frozen') p.tilt.rotation += Math.sin(now * 38) * 0.07;
  if (now < m.wiggle) p.tilt.rotation += Math.sin(now * 32) * 0.18 * (m.wiggle - now) / 0.6;
}

/** Shared co-op: run fn inside the slot that owns this fish, so ability state reads as its player's. */
function asOwner(f, fn) {
  const k = shared() ? mateKey.get(f) : undefined, s = k === undefined ? null : G.slots[k >> 4], back = G.slot;
  if (!s || s === back) return fn();
  enterSlot(s);
  try { return fn(); } finally { enterSlot(back); }
}

/** Puffer's Puff: 0 → 1 → 0 over the half second after the ability fires. A player's lead fish only. */
function puffK(f) {
  if (f.name || f !== G.fishes[0]) return 0;
  const B = breed();
  if (B.ab !== 'puff' || G.abT <= 0) return 0;
  const t = B.cd - G.abT;
  return t < 0.5 ? Math.sin(Math.PI * t / 0.5) : 0;
}

function syncFish(c, f) { asOwner(f, () => drawFish(c, f)); }

function drawFish(c, f) {
  const p = c.parts, lead = !f.name && f === G.fishes[0];
  c.position.set(f.x, f.y);
  p.swirl.visible = !!f.spin && Math.abs(f.spin) > 0.1;
  if (p.swirl.visible) { p.swirl.rotation = G.t * 16 * Math.sign(f.spin); p.swirl.alpha = Math.min(1, Math.abs(f.spin) * 1.3); }
  const pk = puffK(f);
  c.scale.set(f.scale * (1 + 0.35 * pk));
  if (pk > 0 && !p.spikes) {
    p.spikes = new Graphics();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, r0 = f.r - 2, r1 = f.r + 13, w = 0.09;
      p.spikes.poly([Math.cos(a - w) * r0, Math.sin(a - w) * r0, Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a + w) * r0, Math.sin(a + w) * r0]);
    }
    p.spikes.fill({ color: 0xfff2c0, alpha: 0.95 }).stroke({ width: 1.5, color: 0x8a6a10, alpha: 0.6 });
    c.addChildAt(p.spikes, 0);
  }
  if (p.spikes) { p.spikes.visible = pk > 0; p.spikes.alpha = pk; }
  const sp = Math.hypot(f.vx, f.vy) || 1;
  const lag = f.launched ? f.r * 0.1 / sp : 0;
  p.body.position.set(-f.vx * lag, -f.vy * lag + Math.sin(G.t * 5) * 1.2);
  p.flip.scale.x = f.face;
  p.tilt.rotation = f.tilt;
  if (lead) moodFish(c, f);
  if (p.img) {
    const fw = f.r * 1.95;
    p.img.height = fw * p.img.texture.height / p.img.texture.width;
    p.img.width = fw * (1 + Math.sin(G.t * 10) * 0.025);
    p.img.x = -fw / 2;
  }
  const sq = f.sq * 0.12;
  p.bubble.scale.set(1 + sq, 1 - sq);
  p.iri.scale.set(1 + sq, 1 - sq);
  p.iri2.scale.set(-(1 + sq), 1 - sq);
  p.iri.rotation = G.t * 0.7 + f.x * 0.002;
  p.iri2.rotation = -G.t * 0.45 + 1.7;
  const sk = SKIN[f.name ? f.skin : settings.skin] || SKINS[0];
  p.bubble.tint = sk.tint;
  p.iri.alpha = Math.min(1, (0.42 + 0.12 * Math.sin(G.t * 1.3)) * sk.film);
  p.iri2.alpha = Math.min(1, (0.22 + 0.1 * Math.sin(G.t * 0.9 + 2)) * sk.film);
  const hunt = lead && striking();
  const ram = hunt || (lead && G.dashF > 0 && G.abOn > 0);
  p.ring.visible = (G.fx.pierce > 0 || ram) && !f.name;
  p.ring.alpha = hunt ? 0.95 : ram ? 0.35 + 0.6 * dashPower() / (breed().force || 4) : 0.5 + 0.4 * Math.sin(G.t * 12);
  syncTalk(p, f, f.name ? f : lead && !mateName.has(f) ? G.talk : null);
}

/** Chat bubbles and emotes over a fish: yours from G.talk, everyone else's from their ghost. */
function syncTalk(p, f, src) {
  const now = performance.now();
  const talking = !!(src && src.say && src.sayUntil > now);
  const text = talking ? src.say : '';
  if (p.say.text !== text) {
    p.say.text = text;
    p.sayBg.clear();
    if (text) {
      const w = p.say.width + 18, h = p.say.height + 10, y = -f.r - 30;
      p.say.position.set(0, y - 5);
      p.sayBg.roundRect(-w / 2, y - h, w, h, 10).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ width: 1.5, color: 0x7fd0ff })
        .poly([-6, y, 6, y, 0, y + 7]).fill({ color: 0xffffff, alpha: 0.92 });
    }
  }
  p.say.alpha = p.sayBg.alpha = talking ? Math.min(1, (src.sayUntil - now) / 500) : 0;
  const age = src && src.emo ? (now - src.emoAt) / 1000 : 9;
  const on = age < 2.5;
  p.emo.visible = on;
  if (!on) return;
  if (p.emo.text !== src.emo) p.emo.text = src.emo;
  const pop = age < 0.25 ? 1.25 * (age / 0.25) : 1 + 0.25 * Math.max(0, 1 - (age - 0.25) / 0.2);
  p.emo.scale.set(pop / (f.scale || 1));
  p.emo.position.set(f.r * 0.95, -f.r - 14 - age * 10);
  p.emo.alpha = Math.min(1, (2.5 - age) / 0.5);
}

// Shared co-op rewinds the world, so a fresh fish can come back as a new object: key fish by slot and place, not identity.
const fishKey = (f) => (shared() ? mateKey.get(f) ?? f : f);
const fishes = new Binder(fishLayer, makeFish, syncFish, null, fishKey);

/** Shared co-op: a teammate's fish, its bubble in their color. Their name shows briefly when it (re)appears and when they save it. */
const mateName = new Map(), mateKey = new Map();
const mates = new Binder(fishLayer, (f) => {
  const c = makeFish(f);
  const tag = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '700', fontSize: 15, fill: '#ffffff', stroke: { color: '#0a4a7a', width: 3 } } });
  tag.anchor.set(0.5, 1);
  tag.position.set(0, -f.r - 8);
  tag.resolution = V.DPR * V.S;
  c.addChildAt(tag, c.children.indexOf(c.parts.sayBg));
  c.parts.tag = tag;
  return c;
}, (c, f) => {
  syncFish(c, f);
  const p = c.parts, now = performance.now(), name = mateName.get(f) || '';
  p.bubble.tint = SLOT_COLORS[(mateKey.get(f) >> 4) % SLOT_COLORS.length];
  if (c.fish !== f || now - c.seen > 500 || (c.vy > 0 && f.vy < 0 && f.y > PADDLE_Y - 140)) c.shown = now;
  c.fish = f; c.seen = now; c.vy = f.vy;
  if (p.tag.text !== name) p.tag.text = name;
  p.tag.alpha = clamp(1.6 - (now - c.shown) / 1000, 0, 1);
  p.tag.visible = p.tag.alpha > 0;
}, null, fishKey);

const ghosts = new Binder(fishLayer, (f) => {
  const c = makeFish(f);
  const tag = new Text({ text: '', style: { fontFamily: art.FONT, fontWeight: '700', fontSize: 15, fill: '#ffffff', stroke: { color: '#0a4a7a', width: 3 } } });
  tag.anchor.set(0.5, 1);
  tag.position.set(0, -f.r - 8);
  tag.resolution = V.DPR * V.S;
  c.addChildAt(tag, c.children.indexOf(c.parts.sayBg));
  c.parts.tag = tag;
  return c;
}, (c, f) => {
  syncFish(c, f);
  const p = c.parts;
  if (p.tag.text !== f.name) p.tag.text = f.name;
  p.body.alpha = p.bubble.alpha = 0.5;
  p.iri.alpha *= 0.5; p.iri2.alpha *= 0.5;
  p.tag.alpha = 0.85;
});

const tex = {
  shard: () => baked('shard', 10, 6.6, art.shard),
  dot: () => baked('dot', 16, 16, (g) => art.dot(g, 8), { ox: 8, oy: 8 }),
  bubble: () => baked('bubble:8', 20, 20, (g) => art.glassBubble(g, 0, 0, 8, false), { ox: 10, oy: 10 }),
  glint: () => baked('glint', 32, 32, art.glint, { ox: 16, oy: 16 }),
  soap: () => baked('soap:12', 28, 28, (g) => art.glassBubble(g, 0, 0, 12, false), { ox: 14, oy: 14 }),
  bead: () => baked('bead:6', 24, 24, (g) => art.bead(g, 6), { ox: 12, oy: 12 }),
  ring: () => baked('ripple', 68, 68, (g) => { g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 2.5; g.beginPath(); g.arc(34, 34, 31, 0, Math.PI * 2); g.stroke(); g.strokeStyle = 'rgba(160,230,255,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(34, 34, 27, 0, Math.PI * 2); g.stroke(); }),
};

/** Wrasse: a faint dotted line where Zap would fire, ending on the glass it bends to. */
function syncZapAim(f) {
  const [dx, dy, o] = zapAim(f);
  let end = 230;
  if (o) {
    const oy = o.y + offY(o);
    end = Math.hypot(o.x + o.w / 2 - f.x, oy + o.h / 2 - f.y);
    lockG.roundRect(o.x - 4, oy - 4, o.w + 8, o.h + 8, 6).stroke({ width: 2.4, color: 0xffffff, alpha: 0.7 + 0.25 * Math.sin(G.t * 9) });
  }
  for (let s = f.r + 10 + (G.t * 120) % 22; s < end - 6; s += 22) lockG.circle(f.x + dx * s, f.y + dy * s, 2.6);
  lockG.fill({ color: 0xffffff, alpha: o ? 0.75 : 0.35 });
}

let lockO = null, lockAt = 0;
/** Barracuda: lock-on brackets on what Strike would hit now; a fin-wide arc while a chain is ready. */
function syncLock(playing) {
  lockG.clear();
  const f = G.fishes[0];
  if (playing && f && !f.name && striking() && !f.hold) streak(f);
  if (!playing || G.state !== 'play' || G.spectate || G.watching || G.flush || !f || f.name || !f.launched || !abilityReady()) { lockO = null; return; }
  if (breed().ab === 'zap') syncZapAim(f);
  if (breed().ab !== 'strike') { lockO = null; return; }
  const cw = chainWindow() / CHAIN_WIN, p = strikeTarget(f);
  if (cw > 0) {
    const h = Math.atan2(f.vy, f.vx), r = f.r + 12;
    lockG.arc(f.x, f.y, r, h - CHAIN_CONE, h + CHAIN_CONE).stroke({ width: 8, color: 0x4ab8ff, alpha: 0.15 + 0.2 * cw, cap: 'round' });
    lockG.arc(f.x, f.y, r, h - CHAIN_CONE, h + CHAIN_CONE).stroke({ width: 2.2, color: 0xffffff, alpha: 0.4 + 0.55 * cw, cap: 'round' });
  }
  if (!p) { lockO = null; return; }
  const o = p[0];
  if (o !== lockO) { lockO = o; lockAt = G.t; }
  const k = Math.min(1, (G.t - lockAt) / 0.14), oy = o.y + offY(o);
  const pad = 5 + 16 * (1 - k) * (1 - k) + Math.sin(G.t * 7) * 1.2;
  const x0 = o.x - pad, y0 = oy - pad, x1 = o.x + o.w + pad, y1 = oy + o.h + pad;
  const L2 = Math.min(14, (x1 - x0) / 3, (y1 - y0) / 2.2);
  const cx = Math.max(o.x, Math.min(f.x, o.x + o.w)), cy = Math.max(oy, Math.min(f.y, oy + o.h));
  const dx = cx - f.x, dy = cy - f.y, d = Math.hypot(dx, dy) || 1;
  for (let s = f.r + 10 + (G.t * 90) % 20; s < d - 8; s += 20) lockG.circle(f.x + dx / d * s, f.y + dy / d * s, 1.8);
  lockG.fill({ color: 0xbff4ff, alpha: 0.32 * k });
  const corners = () => {
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      lockG.moveTo(x + sx * L2, y).lineTo(x, y).lineTo(x, y + sy * L2);
    }
  };
  const a = 0.55 + 0.45 * k;
  corners(); lockG.stroke({ width: 7, color: cw > 0 ? 0x8fe4ff : 0x4ab8ff, alpha: (cw > 0 ? 0.4 : 0.25) * a, cap: 'round', join: 'round' });
  corners(); lockG.stroke({ width: 2.2, color: 0xffffff, alpha: 0.95 * a, cap: 'round', join: 'round' });
}

/** Barracuda's lunge: speed lines trailing the fish, longest at the start. */
function streak(f) {
  const sp = Math.hypot(f.vx, f.vy) || 1, ux = f.vx / sp, uy = f.vy / sp, k = Math.min(1, G.abOn / 0.3);
  const len = 40 + 110 * k;
  for (const [off, w, a] of [[0, 9, 0.18], [0, 3.2, 0.55], [-0.55, 1.6, 0.4], [0.55, 1.6, 0.4]]) {
    const ox = -uy * f.r * off, oy = ux * f.r * off, x0 = f.x - ux * f.r * 0.6 + ox, y0 = f.y - uy * f.r * 0.6 + oy;
    lockG.moveTo(x0, y0).lineTo(x0 - ux * len * (off ? 0.7 : 1), y0 - uy * len * (off ? 0.7 : 1));
    lockG.stroke({ width: w, color: 0xe8f8ff, alpha: a * (0.4 + 0.6 * k), cap: 'round' });
  }
}

/** Zap bolts: a fresh jagged path every frame, glow then body then white core. */
function syncBolts() {
  zapG.clear();
  for (const b of bolts) {
    const a = 1 - b.life / b.max, flick = 0.6 + 0.4 * Math.random();
    const len = Math.hypot(b.x2 - b.x1, b.y2 - b.y1), n = Math.max(2, Math.round(len / (34 * Math.sqrt(b.w))));
    const nx = -(b.y2 - b.y1) / (len || 1), ny = (b.x2 - b.x1) / (len || 1);
    const pts = [b.x1, b.y1];
    for (let i = 1; i < n; i++) {
      const k = i / n, j = (Math.random() - 0.5) * 34 * b.w;
      pts.push(b.x1 + (b.x2 - b.x1) * k + nx * j, b.y1 + (b.y2 - b.y1) * k + ny * j);
    }
    pts.push(b.x2, b.y2);
    for (const [w, c, al] of [[16, 0x2f9bff, 0.28], [7, 0x8fe4ff, 0.7], [2.5, 0xffffff, 1]]) {
      zapG.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) zapG.lineTo(pts[i], pts[i + 1]);
      zapG.stroke({ width: w * b.w * (0.6 + 0.4 * a), color: c, alpha: al * a * flick, cap: 'round', join: 'round' });
    }
    zapG.circle(b.x2, b.y2, (14 * a + 6) * b.w).fill({ color: 0xbff4ff, alpha: 0.5 * a * flick });
  }
}

const particles = new SpritePool(fx);
function syncParticles() {
  particles.begin();
  for (const p of G.particles) {
    const a = 1 - p.life / p.max;
    let s;
    if (p.kind === 'ring') {
      s = particles.next(tex.ring());
      s.tint = 0xffffff; s.rotation = 0;
      const k = Math.max(0, p.life) / p.max;
      s.scale.set(p.size * (0.3 + k * 1.4) / 32, p.size * (0.3 + k * 1.4) / 32 * (p.flat || 0.32));
      s.position.set(p.x, p.y);
      s.alpha = p.life < 0 ? 0 : (1 - k) * 0.85;
      continue;
    }
    if (p.kind === 'twinkle') {
      s = particles.next(tex.glint());
      const k = Math.max(0, p.life) / p.max;
      s.tint = 0xffffff; s.rotation = p.rot;
      s.scale.set(p.size / 16 * Math.sin(Math.PI * Math.min(1, k)));
      s.position.set(p.x, p.y);
      s.alpha = p.life < 0 ? 0 : 1;
      continue;
    }
    if (p.kind === 'rainbow') {
      s = particles.next(tex.soap());
      s.tint = new Color({ h: (p.rot * 57 + p.life * 240) % 360, s: 55, v: 100 }).toNumber();
      s.rotation = 0;
      s.scale.set(p.size / 12 * (1 + Math.sin(p.life * 9) * 0.04));
      s.position.set(p.x + Math.sin(p.life * 3 + p.rot) * 6, p.y);
      s.alpha = Math.min(1, a * 1.6) * 0.9;
      continue;
    }
    if (p.kind === 'shard') {
      s = particles.next(tex.shard());
      s.tint = tintOf(p.color);
      s.rotation = p.rot;
      s.scale.set(p.size / 10);
    } else if (p.kind === 'bubble') {
      s = particles.next(tex.bubble());
      s.tint = 0xffffff; s.rotation = 0;
      s.scale.set(p.size * 0.1);
    } else {
      s = particles.next(tex.dot());
      s.tint = tintOf(p.color); s.rotation = 0;
      s.scale.set((p.size * a * 0.8 + 0.5) / 8);
    }
    s.position.set(p.x, p.y);
    s.alpha = a;
  }
  particles.end();
}

const textStyle = (tx) => ({
  fontFamily: art.FONT, fontWeight: '800', fontSize: tx.size, fill: tx.color,
  stroke: { color: 'rgba(0,80,140,0.75)', width: Math.max(3, tx.size / 7), join: 'round' },
});
const makeText = (tx) => { const t = new Text({ text: tx.txt, style: textStyle(tx), resolution: V.DPR * V.S }); t.anchor.set(0.5); return t; };
const syncText = (t, tx) => {
  t.position.set(tx.x, tx.y);
  t.alpha = Math.min(1, clamp(1 - tx.life / tx.max, 0, 1) * 2);
};
const worldTexts = new Binder(textLayer, makeText, syncText);

const ARROW = [0, 0, 0, 22, 5, 17, 9, 26, 13, 24, 9, 16, 16, 16];
const cursorViews = new Binder(cursorLayer, (c) => {
  const v = new Container();
  const g = new Graphics().poly(ARROW).fill({ color: 0xffffff }).stroke({ width: 1.6, color: 0x0a2a44, join: 'round' });
  g.scale.set(1.35);
  const tag = new Text({ text: c.name || 'Windows', style: { fontFamily: art.FONT, fontWeight: '700', fontSize: 14, fill: '#ffffff' }, resolution: V.DPR * V.S });
  tag.position.set(26, 30);
  const bg = new Graphics().roundRect(20, 27, tag.width + 12, tag.height + 6, 7).fill({ color: 0x1a6fc0, alpha: 0.85 }).stroke({ width: 1, color: 0xffffff, alpha: 0.7 });
  v.addChild(bg, tag, g);
  return v;
}, (v, c) => { v.position.set(c.x, c.y); });
export const textBinder = (parent) => new Binder(parent, makeText, syncText);

const beads = new SpritePool(beadLayer);
function syncAim() {
  aim.clear();
  beads.begin();
  const f = G.fishes[0];
  if (f && !f.launched && G.state === 'play') {
    const { pts, hits } = predictPath(f.x, f.y, G.aim, f.r);
    const pulse = 0.55 + 0.35 * Math.sin(G.t * 10);
    for (const o of hits) {
      if (!o.dead) aim.roundRect(o.x - 3, o.y + offY(o) - 3, o.w + 6, o.h + 6, 10).stroke({ width: 2.5, color: 0xffffff, alpha: pulse });
    }
    pts.forEach((p, i) => {
      if (i === 0) return;
      const a = 1 - i / pts.length;
      if (p.bounce) {
        aim.circle(p.x, p.y, 9).stroke({ width: 2, color: 0xffffff, alpha: 0.25 + a * 0.75 });
        return;
      }
      const s = beads.next(tex.bead());
      s.position.set(p.x, p.y);
      s.scale.set((2.5 + a * 3.5) / 6);
      s.alpha = 0.25 + a * 0.75;
    });
  }
  beads.end();
}

const binders = [ghosts, pillars, bricks, popups, downloads, monkeys, bossGhosts, bosses, toilets, pearls, butterflies, orbs3, capsules, jumpers, fishes, worldTexts, cursorViews];

const trails = new WeakMap();
let trailTick = -1;
const TRAIL = 14;

/** The glossy swoosh behind every swimming bubble (render-only history, never in the sim). */
function syncRibbons(list) {
  ribbon.clear();
  const ticked = G.tick !== trailTick;
  trailTick = G.tick;
  for (const [f, a] of list) {
    let t = trails.get(f);
    if (!t) trails.set(f, (t = []));
    if (!f.launched || (t[0] && Math.hypot(f.x - t[0].x, f.y - t[0].y) > 260)) t.length = 0;
    if (!f.launched) continue;
    if (!t[0] || Math.hypot(f.x - t[0].x, f.y - t[0].y) > 0.5) {
      t.unshift({ x: f.x, y: f.y });
      if (t.length > TRAIL) t.pop();
    } else if (ticked && G.state === 'play') t.pop();
    const n = t.length;
    if (n < 3) continue;
    const side = t.map((p, i) => {
      const q0 = t[Math.max(0, i - 1)], q1 = t[Math.min(n - 1, i + 1)];
      const dx = q0.x - q1.x, dy = q0.y - q1.y, l = Math.hypot(dx, dy) || 1;
      const w = f.r * 0.85 * (f.scale || 1) * (1 - i / n);
      return [-dy / l * w, dx / l * w];
    });
    for (let i = 0; i < n - 1; i++) {
      const p = t[i], q = t[i + 1], sp = side[i], sq = side[i + 1], k = 1 - i / n;
      if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < 0.5) continue;
      ribbon.poly([p.x + sp[0], p.y + sp[1], q.x + sq[0], q.y + sq[1], q.x - sq[0], q.y - sq[1], p.x - sp[0], p.y - sp[1]])
        .fill({ color: 0x7fe6ff, alpha: a * 0.22 * k });
      ribbon.moveTo(p.x + sp[0] * 0.45, p.y + sp[1] * 0.45).lineTo(q.x + sq[0] * 0.45, q.y + sq[1] * 0.45)
        .stroke({ width: 2.2 * k + 0.4, color: 0xffffff, alpha: a * 0.5 * k });
    }
  }
}

let recordKey = '';
function syncRecord(playing) {
  const x = G.bestCam0 + V.VW / 2;
  record.visible = !!(playing && G.bestCam0 > 0 && x > G.camX - 60 && x < G.camX + V.VW + 60);
  if (!record.visible) return;
  const top = viewTop(), h = VH - top;
  record.x = x;
  recordGlow.alpha = 0.75 + 0.25 * Math.sin(G.t * 2.4);
  const label = `${G.recordBeat ? 'Old best' : 'Your best'} · ${Math.floor(G.bestCam0 / 10).toLocaleString('en-US')} m`;
  const key = `${label}|${top}`;
  if (key !== recordKey) {
    recordKey = key;
    recordTag.text = label;
    const ty = top + 112, w = recordTag.width + 26;
    recordTag.position.set(0, ty + 6);
    recordGlow.clear()
      .rect(-34, top, 68, h).fill({ color: 0x9ff4ff, alpha: 0.13 })
      .rect(-12, top, 24, h).fill({ color: 0xffffff, alpha: 0.16 });
    recordGate.clear()
      .rect(-1.5, top, 3, h).fill({ color: 0xffffff, alpha: 0.55 })
      .roundRect(-w / 2, ty, w, 30, 15).fill({ color: G.recordBeat ? 0x2fb45a : 0x1f9be0, alpha: 0.75 }).stroke({ width: 1.5, color: 0xffffff, alpha: 0.9 })
      .roundRect(-w / 2 + 3, ty + 2, w - 6, 12, 8).fill({ color: 0xffffff, alpha: 0.35 });
  }
  recordBubbles.clear();
  for (let i = 0; i < 7; i++) {
    const y = (G.t * 60 + i * (h / 7)) % h;
    recordBubbles.circle(Math.sin(G.t * 2 + i) * 10, VH - y, 3 + (i % 3)).stroke({ width: 1.2, color: 0xffffff, alpha: 0.5 });
  }
}

export function syncWorld() {
  const lv = G.level;
  const playing = lv && G.state !== 'menu' && G.state !== 'boot';
  L.visible = !!playing;
  for (const b of binders) b.begin();
  if (playing) {
    const x0 = G.camX - 200, x1 = G.camX + V.VW + 200;
    for (const o of lv.obs) {
      if (o.dead || o.x > x1 || o.x + o.w < x0) continue;
      if (o.type === 'pillar') pillars.bind(o);
      else if (o.type === 'brick') bricks.bind(o);
      else if (o.type === 'popup') popups.bind(o);
      else if (o.type === 'boss') bosses.bind(o);
      else if (o.type === 'dl') downloads.bind(o);
      else if (o.type === 'monkey') monkeys.bind(o);
    }
    for (const o of lv.toilets) if (!o.taken && o.x > x0 && o.x < x1) toilets.bind(o);
    for (const p of lv.pearls) if (!p.taken && p.x > x0 && p.x < x1) pearls.bind(p);
    for (const b of lv.butterflies) if (!b.taken && b.x > x0 && b.x < x1) butterflies.bind(b);
    for (const o of lv.orbs || []) if (!o.taken && o.x > x0 && o.x < x1) orbs3.bind(o);
    for (const c of lv.capsules) capsules.bind(c);
    for (const j of lv.jumpers) jumpers.bind(j);
    for (const g of G.ghosts) {
      ghosts.bind(g);
      const b = g.boss, own = G.boss;
      if (b && b.x < x1 && b.x + BOSS_W > x0 && !(own && own.lvl === b.lvl && Math.abs(own.x - b.x) + Math.abs(own.y - b.y) < 80)) bossGhosts.bind(b);
    }
    mateName.clear(); mateKey.clear();
    if (shared()) G.slots.forEach((s, i) => s.fishes.forEach((f, j) => { mateKey.set(f, i * 16 + j); if (i !== G.me) mateName.set(f, s.name); }));
    for (const f of G.fishes) if (!mateName.has(f)) fishes.bind(f);
    for (const f of mateName.keys()) mates.bind(f);
    for (const tx of G.texts) if (!tx.screen) worldTexts.bind(tx);
    for (const c of G.cursors) cursorViews.bind(c);
  }
  for (const b of binders) b.end();
  if (playing) warmBoss();
  if (playing) syncRibbons([...G.ghosts.map((g) => [g, 0.4]), ...G.fishes.filter((f) => !mateName.has(f)).map((f) => [f, 1]), ...[...mateName.keys()].map((f) => [f, 0.8])]);
  else ribbon.clear();
  syncRecord(playing);
  syncBuddy(playing);
  if (playing) { syncOrbs(); syncCue(); } else { orbs.begin(); orbs.end(); cue.clear(); }
  syncShade(playing);
  syncParticles();
  syncLock(playing);
  syncBolts();
  syncAim();
}

export function resetWorld() {
  bossWarm = '';
  for (const b of binders) b.reset();
  particles.reset();
  orbs.reset();
  beads.reset();
  aim.clear();
}
