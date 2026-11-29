// Headless world for the multiplayer server: the same simulation the browser runs.
import { G, SIM_KEYS, hooks, freshWorld } from '../state.js';
import { resetRun, simStep } from '../game.js';
import { queueEvent, netCrash, summary, snapshotWorld } from '../netsim.js';
import { applyGone } from '../scoring.js';
import { SIM_DT } from '../../shared/run.js';

let cur = null;

function enter(w) {
  cur = w;
  for (const k of SIM_KEYS) G[k] = w.s[k];
}

function leave(w) {
  for (const k of SIM_KEYS) w.s[k] = G[k];
  cur = null;
}

hooks.crash = (reason) => {
  if (!cur) return;
  netCrash();
  cur.dead = reason || 'crash';
};
hooks.bossHit = (i) => { if (cur && cur.onBossHit) cur.onBossHit(i, G.boss ? G.boss.lvl : -1); };
hooks.brick = (id, hp, cy) => { if (cur && cur.onBrick) cur.onBrick(id, hp, G.camX, cy); };
hooks.uac = (z) => { if (cur && cur.onUac) cur.onUac(z); };
hooks.restorePt = () => { if (cur && cur.onRestorePt) cur.onRestorePt(); };
hooks.aid = (k) => { if (cur && cur.onAid) cur.onAid(k); };

export function createWorld(seed, mode, zone, ms, breed = 'electra', map = 0) {
  Object.assign(G, freshWorld());
  G.mode = mode;
  G.breed = breed;
  G.replay = true;
  resetRun(seed, zone, map);
  G.state = 'play';
  G.spectate = false;
  G.duelHold = ms / 1000;
  const w = { s: {}, dead: '', onBossHit: null, onBrick: null, onUac: null, onRestorePt: null, onAid: null };
  leave(w);
  return w;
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
