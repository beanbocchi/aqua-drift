// Score, combo multiplier, and breaking obstacles.
import { COMBO_TIME, PILLAR_HP, AIR_GAIN, AIR_DROP, RAINBOW, PADDLE_Y } from './config.js';
import { G, sr, breed, hooks, isMe, eachSlot, shared } from './state.js';
import { V } from './view.js';
import { spawnCapsule, spawnAir, offY } from './level.js';
import { burst, addText, glassBurst, hitStop, bolt } from './effects.js';
import { sfx } from './audio.js';
import { unlock, stats, mine } from './achievements.js';
import { say } from './narrator.js';

export const comboTime = () => Math.max(1.5, COMBO_TIME - G.zoneIdx * 0.3);
/** x, y: where the air was won (defaults to the fish); the client flies it into the thumb. */
export const addAir = (a, x, y) => {
  if (G.wctx) { eachSlot(() => addAir(a), true); return; }
  const b = G.air;
  G.air = Math.min(1, G.air + (a > 0 ? a * (G.mod.airGain || 1) : a));
  if (G.air > b && isMe()) hooks.airFly(G.air - b, x, y);
};

export const comboMult = () => Math.min(8, 1 + Math.floor(G.combo / 3));

const crackSeed = (o, x, y) => (Math.imul((o.x | 0) ^ Math.imul(y | 0, 40503), 2654435761) ^ Math.imul((x | 0) + (o.cracks ? o.cracks.length : 0), 97)) >>> 0;

export function addScore(base) {
  const p = Math.round(base * comboMult() * (G.mod.score || 1) * breed().score * (G.fx.overclock > 0 ? 2 : 1));
  addPoints(p);
  return p;
}

/** Flat points for the current player. Shared co-op keeps a score per player; team-wide code pays every live one. */
export function addPoints(p) {
  if (G.wctx) { eachSlot(() => { G.score += p; }, true); return; }
  G.score += p;
}

/** Points the whole team earned (a boss down): every live player gets them. Returns what the current player got. */
export function teamScore(base) {
  let mine = 0;
  const me = G.slot;
  eachSlot((s) => { const p = addScore(base); if (!shared() || s === me) mine = p; }, true);
  return mine || Math.round(base);
}

function bumpCombo() {
  const before = comboMult();
  G.combo++;
  const after = comboMult();
  if (after > before) {
    addText(V.VW / 2, 190, 'Combo ×' + after, after >= 6 ? '#ffd36b' : '#ffffff', 30 + after * 2, true);
    sfx.combo(after);
    if (after === 8) { unlock('combo8'); say('combo'); }
  }
}

/**
 * A bounce off a pillar leaves a star crack where it landed. Cracks spread
 * with every hit; the last one shatters that pillar segment for real.
 */
export function crackPillar(o, px, py, oy, dmg0 = 1) {
  const maxHp = G.mod.pillarHp || PILLAR_HP;
  if (o.hp == null) o.hp = maxHp;
  o.hp = Math.max(0, o.hp - dmg0); o.flash = 1;
  // Impacts land on the edge; move them inside so the web shows.
  const ix = Math.min(Math.max(px - o.x, 8), o.w - 8);
  (o.cracks || (o.cracks = [])).push({ x: ix, y: py - oy, seed: crackSeed(o, ix, py - oy) });
  if (o.id) hooks.brick(o.id, o.hp, Math.round(py - oy));
  const dmg = Math.round((maxHp - o.hp) * PILLAR_HP / maxHp);
  if (o.hp > 0) {
    addScore(15);
    sfx.crack(dmg);
    burst(px, py, 5 + dmg * 2, ['#ffffff', '#cfefff', '#8fd8ff'], 'shard');
    G.shake = Math.max(G.shake, 1 + dmg);
    return;
  }
  o.dead = true;
  bumpCombo();
  G.comboT = comboTime();
  const pts = addScore(250);
  // Shards along the part of the segment that is on screen.
  const top = Math.max(oy, py - 260), bot = Math.min(oy + o.h, py + 260);
  for (let y = top; y <= bot; y += 40) burst(o.x + o.w / 2, y, 7, ['#ffffff', '#cfefff', '#8fd8ff', '#2fb8c8'], 'shard');
  burst(px, py, 24, ['#ffffff', '#e6fbff'], 'spark');
  addAir(AIR_GAIN.pillar);
  spawnAir(px, py);
  addText(px, py - 40, 'Wall smashed! +' + pts, '#ffffff', 28);
  sfx.crack(PILLAR_HP);
  sfx.shatter(7);
  G.shake = Math.max(G.shake, 12);
  hitStop(0.06);
  unlock('wall');
  say('pillar', { cooldown: 25000 });
  spawnCapsule(px, py, 0.5);
}

/** A prism brick fans out a rainbow of seven pearls. */
function prism(cx, cy) {
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.08 + (i / 6) * 0.84);
    G.level.pearls.push({ x: cx + Math.cos(a) * 78, y: cy + Math.sin(a) * 78, mov: null, taken: false, ph: i * 0.6, r: 13, hue: i });
  }
  addText(cx, cy - 34, 'Full spectrum!', '#fff7c2', 24);
  burst(cx, cy, 24, RAINBOW, 'shard');
  sfx.prism();
  unlock('prism');
  say('prism', { cooldown: 30000 });
}

/** Another fish hit this course piece in their world. hp 0 breaks it; a piece not built yet starts broken. */
export function remoteBrick(id, hp, cy) {
  const L = G.level;
  if (!L || !Number.isInteger(id) || !Number.isInteger(hp)) return;
  const o = L.obs.find((b) => b.id === id);
  if (!o) { if (!hp && id > (L.nid || 0)) (L.gone || (L.gone = [])).push(id); return; }
  const pillar = o.type === 'pillar';
  const cur = o.hp ?? (pillar ? G.mod.pillarHp || PILLAR_HP : 1);
  if (o.dead || hp >= cur) return;
  o.flash = 1;
  const cx = o.x + o.w / 2, oy = o.y + offY(o);
  if (pillar && Number.isFinite(cy)) { const y = Math.min(o.h - 8, Math.max(8, cy)); (o.cracks || (o.cracks = [])).push({ x: o.w / 2, y, seed: crackSeed(o, o.w / 2, y) }); }
  if (hp > 0) { o.hp = hp; return; }
  o.hp = 0;
  o.dead = true;
  const y = pillar && Number.isFinite(cy) ? oy + cy : oy + Math.min(o.h, 400) / 2;
  const colors = o.type === 'brick' ? (o.plastic ? [o.color, '#ffffff'] : [o.color, '#ffffff', '#d8f7ff']) : ['#ffffff', '#cfefff', '#8fd8ff'];
  burst(cx, y, pillar ? 24 : 14, colors, 'shard');
  burst(cx, y, 8, ['#c6ff9a', '#ffffff'], 'spark');
  if (o.plastic) sfx.plastic(); else sfx.shatter(pillar ? 4 : 1);
}

/** Open sea: pieces someone else broke before this world existed or got there. */
export function applyGone(ids) {
  const L = G.level;
  if (!L || !Array.isArray(ids)) return;
  for (const id of ids) {
    if (!Number.isInteger(id)) continue;
    const o = L.obs.find((b) => b.id === id);
    if (o) { o.dead = true; o.hp = 0; } else if (id > (L.nid || 0)) (L.gone || (L.gone = [])).push(id);
  }
}

/** Open sea: a broken piece grows back, unless it is on this player's screen right now. */
export function regrowPiece(id) {
  const L = G.level;
  if (!L || !Number.isInteger(id)) return;
  if (L.gone) L.gone = L.gone.filter((g) => g !== id);
  const o = L.obs.find((b) => b.id === id);
  if (!o || !o.dead || (o.x + o.w > G.camX - 60 && o.x < G.camX + V.VW + 60)) return;
  o.dead = false;
  o.flash = 0;
  o.cracks = [];
  if (o.type === 'pillar') o.hp = null; else o.hp = o.maxHp || 1;
}

/** A brick Zap broke arcs further than one broken by a bump. */
const ZAP_WIRE = 145;

/** Wrasse's Live Wire: a broken brick arcs into the `n` nearest bricks within `r` and cracks them. */
function liveWire(x, y, n, r) {
  const near = [];
  for (const o of G.level.obs) {
    if (o.dead || o.type !== 'brick' || o.kid === 'uac') continue;
    const oy = o.y + offY(o), d = Math.hypot(o.x + o.w / 2 - x, oy + o.h / 2 - y);
    if (d < r) near.push([d, o, oy]);
  }
  near.sort((a, b) => a[0] - b[0]);
  for (const [, o, oy] of near.slice(0, n)) {
    const tx = o.x + o.w / 2, ty = oy + o.h / 2;
    bolt(x, y, tx, ty, 0.5);
    burst(tx, ty, 4, ['#ffffff', '#9fe6ff', '#4ab8ff'], 'spark');
    o.hp -= 1; o.flash = 1;
    if (o.hp <= 0) destroyObs(o, oy, 'wire');
    else if (o.id) hooks.brick(o.id, o.hp);
  }
}

/** how: 'hit' | 'close' (hit the pop-up's X) | 'shake' | 'pierce' | 'zap' | 'wire' */

export function destroyObs(o, oy, how = 'hit') {
  o.dead = true;
  if (o.id) hooks.brick(o.id, 0);
  bumpCombo();
  G.comboT = comboTime();
  if (how !== 'shake' && ++G.airHits === 4) {
    unlock('trick');
    addText(V.VW / 2, 230, 'Trick Shot!', '#fff2a0', 36, true);
    say('trick', { cooldown: 30000 });
  }
  const cx = o.x + o.w / 2, cy = oy + o.h / 2;
  if (o.type === 'brick') {
    const pts = addScore(50 * o.maxHp);
    addText(cx, cy, '+' + pts, '#ffffff', 22);
    burst(cx, cy, 18, o.plastic ? [o.color, '#ffffff', o.color] : [o.color, '#ffffff', '#d8f7ff'], 'shard');
    if (o.plastic) sfx.plastic(); else { sfx.shatter(comboMult()); glassBurst(cx, cy, comboMult()); }
    if (o.prism) prism(cx, cy);
    addAir(AIR_GAIN.brick);
    if (sr() < AIR_DROP.brick) spawnAir(cx, cy);
    if (mine()) stats.bricks++;
    if (stats.bricks >= 100) unlock('glass100');
    spawnCapsule(cx, cy, 0.12);
    G.shake = Math.max(G.shake, 4);
    if (breed().wire && how !== 'wire') liveWire(cx, cy, how === 'zap' ? 2 : 1, how === 'zap' ? ZAP_WIRE : breed().wire);
  } else if (o.type === 'popup') {
    const closed = how === 'close';
    addAir(AIR_GAIN.popup);
    const pts = addScore(closed ? 300 : 150);
    addText(cx, cy - 10, closed ? 'Closed! +' + pts : '+' + pts, closed ? '#d9ffb0' : '#ffffff', closed ? 26 : 22);
    burst(cx, cy, 34, ['#ffffff', '#cfefff', '#8fd8ff', '#2a7bb0'], 'shard');
    if (closed) {
      sfx.close();
      if (mine()) stats.popups++;
      if (stats.popups >= 5) unlock('popup5');
      say('popup', { cooldown: 30000 });
    } else sfx.shatter(comboMult());
    spawnCapsule(cx, cy, 0.45);
    G.shake = Math.max(G.shake, 7);
  }
}

/** Puffer's spiky hide takes one hit for the scrollbar. */
export function spikes(x) {
  const B = breed();
  if (!B.spiky || G.spikeT > 0) return false;
  G.spikeT = B.spiky;
  addText(x, PADDLE_Y - 50, 'Spiked!', '#ffe08a', 24);
  burst(x, PADDLE_Y, 16, ['#ffffff', '#ffe08a', '#e0a040'], 'spark');
  sfx.shield();
  return true;
}
