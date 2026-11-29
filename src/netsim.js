// Online world rules shared by the browser and the server: scheduled events, crashes, snapshots.
import { VH, POPUPS } from './config.js';
import { G, hooks, sr, SIM_KEYS, shared, leaveSlot, enterSlot, inSlots, lose, allFish } from './state.js';
import { V } from './view.js';
import { remoteBrick, regrowPiece } from './scoring.js';
import { burst } from './effects.js';
import { sfx } from './audio.js';
import { rng32, bossGate } from '../shared/run.js';

const alive = () => G.state === 'play' && !G.spectate && G.level && G.fishes.length;

export function queueEvent(ev) {
  G.evq.push(ev);
}

/** Apply every scheduled event that is due before the next tick. */
export function runEvents() {
  if (!G.evq.length) return;
  const due = G.evq.filter((e) => e.t <= G.tick);
  if (!due.length) return;
  G.evq = G.evq.filter((e) => e.t > G.tick);
  for (const e of due) applyNetEvent(e.k, e.d || {});
}

function troll(kind) {
  if (!alive()) return;
  if (kind === 'nudge') {
    const d = sr() < 0.5 ? -1 : 1;
    G.paddle.x += d * 90;
    G.paddle.v += d * 1700;
    G.shake = Math.max(G.shake, 10);
  } else if (kind === 'file') G.fileT = 4;
  else if (kind === 'busy') { if (!G.nr.phase) G.nr = { phase: 'warn', t: 0.5 }; }
  else if (kind === 'scam') G.fx.tiny = Math.max(G.fx.tiny, 7);
}

/** A Windows pop-up or update lands in this world. */
function dropPopup(kind, d) {
  const f = G.fishes[0], upd = kind === 'update';
  const w = upd ? 270 : 178, h = upd ? 150 : 104;
  const placed = Number.isFinite(d.x) && Number.isFinite(d.y);
  if (!placed && !f) return;
  const ahead = placed ? 0 : G.camX + V.VW * (0.7 + sr() * 0.12);
  const cx = placed ? Math.min(G.camX + V.VW - w / 2 - 20, Math.max(G.camX + w / 2 + 60, d.x)) : ahead;
  const y = placed ? d.y - h / 2 : f.y < VH / 2 ? VH * 0.55 - h / 2 : 140;
  const hp = upd ? 6 : 3;
  const o = { type: 'popup', upd, x: cx - w / 2, y, w, h, hp, maxHp: hp, v: (sr() * POPUPS.length) | 0, mov: null, flash: 1, open: 0, ghost: true, seed: sr() * 1000 };
  if (Number.isInteger(d.pid)) o.id = d.pid;
  G.level.obs.push(o);
  burst(cx, y + h / 2, 18, upd ? ['#ffffff', '#9fd8ff', '#3b8be8'] : ['#ffffff', '#c6ff9a', '#7ad34a'], 'spark');
  sfx.error();
}

function virus(kind, d) {
  if (!alive()) return;
  if (kind === 'popup' || kind === 'update') {
    dropPopup(kind, d);
  } else if (kind === 'capsule') {
    const x = G.camX + G.paddle.x + G.paddle.w / 2 + (sr() - 0.5) * 240;
    G.level.capsules.push({ x, y: 120, kind: 'tiny', r: 17, ph: sr() * 6.28, dx: x });
    sfx.ding();
  } else if (kind === 'notresp') {
    if (!G.nr.phase) G.nr = { phase: 'warn', t: 0.9 };
  } else if (kind === 'flood') {
    G.flood.t = Math.max(G.flood.t, 7);
    sfx.flood();
  }
}

/** Shared co-op: a player went AFK or left. `gone`: their thumb leaves the rail for good. */
function slotOut(i, why = 'afk') {
  const s = G.slots[i];
  if (!s || s.gone) return;
  if (why === 'gone') s.gone = true;
  inSlots([s], () => lose(why));
}

function jumpToBoss() {
  if (!G.level) return;
  const target = bossGate(G.zoneIdx) - 10;
  const d = target - G.camX;
  if (d <= 0) return;
  G.camX = G.runDistance = target;
  for (const f of allFish()) f.x += d;
}

export function applyNetEvent(k, d) {
  if (k === 'troll') troll(d.kind);
  else if (k === 'virus') virus(d.kind, d);
  else if (k === 'storm') G.storm = d.s;
  else if (k === 'jump') jumpToBoss();
  else if (k === 'die') { if (shared()) slotOut(d.slot, d.why); else if (alive()) G.air = 1e-6; }
  else if (k === 'brick') remoteBrick(d.id, d.hp, d.cy);
  else if (k === 'brickBack') regrowPiece(d.id);
  if (!G.replay) hooks.netUi(k, d);
}

/** What a crash does to an online world (the rest is UI). The world keeps scrolling. */
export function netCrash() {
  G.spectate = true;
  G.fishes = [];
  G.fileT = 0;
  G.nr = { phase: '', t: 0 };
  if (G.mode !== 'coop' && G.boss) { G.boss.dead = true; G.boss = null; G.bossOrbs = []; }
}

/** Drop course pieces far behind the camera so worlds stay small. Deterministic on every side. */
export function pruneWorld() {
  const L = G.level;
  if (!L) return;
  const x0 = G.camX - 1600;
  L.obs = L.obs.filter((o) => o === G.boss || o.x + o.w > x0);
  for (const k of ['pearls', 'butterflies', 'toilets', 'orbs']) L[k] = L[k].filter((p) => p.x > x0);
  L.gates = L.gates.filter((g) => g.x > x0);
}

export function summary() {
  if (shared()) {
    leaveSlot();
    const out = [G.tick, Math.round(G.camX)];
    for (const s of G.slots) { const f = s.fishes[0]; out.push(f ? Math.round(f.x) : 0, f ? Math.round(f.y) : 0, Math.round(s.air * 1000), s.spectate ? 0 : 1, Math.round(s.paddle.x), s.score); }
    return out;
  }
  const f = G.fishes[0];
  return [G.tick, f ? Math.round(f.x) : 0, f ? Math.round(f.y) : 0, Math.round(G.air * 1000), G.score, G.spectate || G.state !== 'play' ? 0 : 1];
}

/** Shared co-op: after a restore, G holds this client's slot again. */
function reenter() {
  G.slot = null;
  if (shared()) enterSlot(G.slots[G.me] || G.slots[0]);
}

/** Deep copy of plain data that keeps shared references, -0, undefined and NaN. `memo`: original → copy. */
function copy(v, memo) {
  if (v === null || typeof v !== 'object') return v;
  let c = memo.get(v);
  if (c) return c;
  if (Array.isArray(v)) { c = new Array(v.length); memo.set(v, c); for (let i = 0; i < v.length; i++) c[i] = copy(v[i], memo); }
  else { c = {}; memo.set(v, c); for (const k in v) c[k] = copy(v[k], memo); }
  return c;
}

/** Copy back from a clone into the very objects it was taken from, so whatever holds them (like the renderer) keeps them. */
function put(c, back, memo) {
  if (c === null || typeof c !== 'object') return c;
  let v = memo.get(c);
  if (v) return v;
  v = back.get(c);
  if (Array.isArray(c)) {
    if (!Array.isArray(v)) v = [];
    memo.set(c, v);
    v.length = c.length;
    for (let i = 0; i < c.length; i++) v[i] = put(c[i], back, memo);
  } else {
    if (!v || Array.isArray(v)) v = {};
    memo.set(c, v);
    for (const k in v) if (!(k in c)) delete v[k];
    for (const k in c) v[k] = put(c[k], back, memo);
  }
  return v;
}

/** An exact in-memory copy of the world for rollback. */
export function cloneWorld() {
  leaveSlot();
  const o = {};
  for (const k of SIM_KEYS) if (k !== 'rng' && k !== 'level') o[k] = G[k];
  o.level = G.level ? { ...G.level, rng: null } : null;
  const memo = new Map();
  const data = copy(o, memo);
  const back = new Map();
  for (const [orig, c] of memo) back.set(c, orig === o.level ? G.level : orig);
  back.delete(data);
  return { data, back, rngS: G.rng.s, lrngS: G.level ? G.level.rng.s : 0 };
}

export function loadClone(c) {
  const o = put(c.data, c.back, new Map());
  for (const k of SIM_KEYS) if (k !== 'rng') G[k] = o[k];
  G.rng = rng32(0); G.rng.s = c.rngS;
  if (G.level) { G.level.rng = rng32(0); G.level.rng.s = c.lrngS; }
  reenter();
}

export function snapshotWorld() {
  leaveSlot();
  const o = {};
  for (const k of SIM_KEYS) o[k] = G[k];
  o.rng = G.rng.s;
  o.level = G.level ? { ...G.level, rng: G.level.rng.s } : null;
  o.boss = G.boss && G.level ? G.level.obs.indexOf(G.boss) : -1;
  return JSON.stringify(o);
}

export function restoreWorld(json) {
  const o = JSON.parse(json);
  for (const k of SIM_KEYS) G[k] = o[k];
  G.rng = rng32(0); G.rng.s = o.rng;
  if (o.level) { const ls = o.level.rng; G.level.rng = rng32(0); G.level.rng.s = ls; }
  G.boss = o.boss >= 0 && G.level ? G.level.obs[o.boss] : null;
  reenter();
}
