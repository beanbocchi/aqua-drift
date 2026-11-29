// Headless world for the multiplayer server: the same simulation the browser runs.
import { G, SIM_KEYS, hooks, freshWorld, enterSlot, leaveSlot } from '../state.js';
import { resetRun, simStep, initSlots, setInputs } from '../game.js';
import { queueEvent, netCrash, summary, snapshotWorld } from '../netsim.js';
import { applyGone } from '../scoring.js';
import { SIM_DT } from '../../shared/run.js';

let cur = null;

function enter(w) {
  cur = w;
  for (const k of SIM_KEYS) G[k] = w.s[k];
  G.slot = null;
  G.wctx = false;
  G.me = -1;
  if (G.slots.length) enterSlot(G.slots[0]);
}

function leave(w) {
  leaveSlot();
  for (const k of SIM_KEYS) w.s[k] = G[k];
  G.slot = null;
  cur = null;
}

hooks.crash = (reason) => {
  if (!cur) return;
  if (!G.slots.length) netCrash();
  cur.dead = reason || 'crash';
};
hooks.slotDown = (s, reason) => { if (cur && cur.downs) cur.downs.push([G.slots.indexOf(s), reason]); };
hooks.bossHit = (i) => { if (cur && cur.onBossHit) cur.onBossHit(i, G.boss ? G.boss.lvl : -1); };
hooks.brick = (id, hp, cy) => { if (cur && cur.onBrick) cur.onBrick(id, hp, G.camX, cy); };
hooks.uac = (z) => { if (cur && cur.onUac) cur.onUac(z); };
hooks.restorePt = () => { if (cur && cur.onRestorePt) cur.onRestorePt(); };

export function createWorld(seed, mode, zone, ms, breed = 'electra', map = 0) {
  Object.assign(G, freshWorld());
  G.mode = mode;
  G.breed = breed;
  G.replay = true;
  resetRun(seed, zone, map);
  G.state = 'play';
  G.spectate = false;
  G.duelHold = ms / 1000;
  const w = { s: {}, dead: '', onBossHit: null, onBrick: null, onUac: null, onRestorePt: null };
  leave(w);
  return w;
}

/** Shared co-op: one world for the whole team, one slot per player ({ id, name, breed }), in slot order. */
export function createSharedWorld(seed, zone, ms, players, map = 0) {
  Object.assign(G, freshWorld());
  G.mode = 'coop';
  G.replay = true;
  G.me = -1;
  resetRun(seed, zone, map);
  G.state = 'play';
  G.spectate = false;
  G.duelHold = ms / 1000;
  initSlots(players, ms / 1000);
  const w = { s: {}, dead: '', shared: true, downs: [] };
  leave(w);
  return w;
}

/** Step the team world once per frame; a frame is every slot's input for that tick. */
export const stepShared = (w, frames) => inWorld(w, () => { for (const fr of frames) { setInputs(fr); simStep(SIM_DT); } });

export function sharedInfo(w) {
  const s = w.s;
  return {
    tick: s.tick, cam: s.camX, score: s.slots.reduce((t, p) => t + p.score, 0), dist: s.runDistance, zone: s.zoneIdx, spares: s.spares, cleared: s.bossCleared,
    boss: s.boss ? s.boss.lvl : -1, bossHp: s.boss ? s.boss.hp : 0, bossMax: s.boss ? s.boss.maxHp : 0,
    slots: s.slots.map((p) => {
      const f = p.fishes[0];
      return { id: p.id, alive: !p.spectate, gone: p.gone, x: f ? f.x : 0, y: f ? f.y : 0, face: f ? f.face : 1, tilt: f ? f.tilt : 0, air: p.air, respawn: p.respawnT || 0, score: p.score };
    }),
  };
}

/** Run `fn` with the shared sim state swapped to world `w`. */
function inWorld(w, fn) {
  enter(w);
  try { return fn(); } finally { leave(w); }
}

/** Step a world once per input. */
export const stepWorld = (w, inputs) => inWorld(w, () => { for (const i of inputs) { G.in = i; simStep(SIM_DT); } });
export const worldEvent = (w, ev) => inWorld(w, () => queueEvent(ev));
export const worldGone = (w, ids) => inWorld(w, () => applyGone(ids));
export const worldSummary = (w) => inWorld(w, summary);
export const worldSnapshot = (w) => inWorld(w, snapshotWorld);

export function worldInfo(w) {
  const s = w.s, f = s.fishes[0];
  return {
    tick: s.tick, alive: !s.spectate && s.state === 'play', x: f ? f.x : 0, y: f ? f.y : 0, face: f ? f.face : 1, tilt: f ? f.tilt : 0,
    cam: s.camX, score: s.score, dist: s.runDistance, air: s.air, zone: s.zoneIdx, boss: s.boss ? s.boss.lvl : -1, bx: s.boss ? s.boss.x : 0, by: s.boss ? s.boss.y : 0,
    bossT: s.boss ? s.boss.t : 0, cleared: s.bossCleared,
  };
}
