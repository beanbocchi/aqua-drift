// Online world rules shared by the browser and the server: scheduled events, crashes, snapshots.
import { VH, POPUPS } from './config.js';
import { G, hooks, sr, SIM_KEYS } from './state.js';
import { V } from './view.js';
import { newFish } from './fish.js';
import { netBossDown, netBossPhase, netUacOk, netRestorePoint } from './boss.js';
import { remoteBrick, regrowPiece } from './scoring.js';
import { addText, burst } from './effects.js';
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

/** A Windows pop-up or update lands in this world. rnd is the world's RNG, or Math.random for a watcher's copy. */
function dropPopup(kind, d, rnd) {
  const f = G.fishes[0], upd = kind === 'update';
  const w = upd ? 270 : 178, h = upd ? 150 : 104;
  const placed = Number.isFinite(d.x) && Number.isFinite(d.y);
  if (!placed && !f) return;
  const ahead = placed ? 0 : G.camX + V.VW * (0.7 + rnd() * 0.12);
  const cx = placed ? Math.min(G.camX + V.VW - w / 2 - 20, Math.max(G.camX + w / 2 + 60, d.x)) : ahead;
  const y = placed ? d.y - h / 2 : f.y < VH / 2 ? VH * 0.55 - h / 2 : 140;
  const hp = upd ? 6 : 3;
  const o = { type: 'popup', upd, x: cx - w / 2, y, w, h, hp, maxHp: hp, v: (rnd() * POPUPS.length) | 0, mov: null, flash: 1, seed: rnd() * 1000 };
  if (Number.isInteger(d.pid)) o.id = d.pid;
  G.level.obs.push(o);
  burst(cx, y + h / 2, 18, upd ? ['#ffffff', '#9fd8ff', '#3b8be8'] : ['#ffffff', '#c6ff9a', '#7ad34a'], 'spark');
  sfx.error();
}

/** What a Windows player sees of the fish they watch: course hits and the pop-ups they dropped. */
export function applyMirror(k, d) {
  if (!G.level || !d) return;
  if (k === 'brick') remoteBrick(d.id, d.hp, d.cy);
  else if (k === 'virus' && (d.kind === 'popup' || d.kind === 'update') && Number.isFinite(d.x)) dropPopup(d.kind, d, Math.random);
}

function virus(kind, d) {
  if (!alive()) return;
  if (kind === 'popup' || kind === 'update') {
    dropPopup(kind, d, sr);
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

function respawn() {
  if (!G.spectate || G.state !== 'play') return;
  G.spectate = false;
  G.fishes = [newFish()];
  G.air = 1;
  G.nr = { phase: '', t: 0 };
  G.platformLocked = true;
  G.duelHold = 1.5;
  addText(V.VW / 2, 260, 'System restored!', '#d9ffb0', 36, true);
  sfx.power();
}

function jumpToBoss() {
  if (!G.level) return;
  const target = bossGate(G.zoneIdx) - 10;
  const d = target - G.camX;
  if (d <= 0) return;
  G.camX = G.runDistance = target;
  for (const f of G.fishes) f.x += d;
}

export function applyNetEvent(k, d) {
  if (k === 'troll') troll(d.kind);
  else if (k === 'virus') virus(d.kind, d);
  else if (k === 'storm') G.storm = d.s;
  else if (k === 'bossDown') netBossDown(d.z);
  else if (k === 'bossPhase') netBossPhase(d.z, d.ph, d.uac);
  else if (k === 'uacOk') netUacOk(d.z);
  else if (k === 'restorePt') netRestorePoint();
  else if (k === 'respawn') respawn();
  else if (k === 'jump') jumpToBoss();
  else if (k === 'die' && alive()) G.air = 1e-6;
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
  const f = G.fishes[0];
  return [G.tick, f ? Math.round(f.x) : 0, f ? Math.round(f.y) : 0, Math.round(G.air * 1000), G.score, G.spectate || G.state !== 'play' ? 0 : 1];
}

export function snapshotWorld() {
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
  if (o.level) { G.level.rng = rng32(0); G.level.rng.s = o.level.rng; }
  G.boss = o.boss >= 0 && G.level ? G.level.obs[o.boss] : null;
}
