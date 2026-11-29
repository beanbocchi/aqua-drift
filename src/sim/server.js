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

/** Step a world once per input. */
export function stepWorld(w, inputs) {
  enter(w);
  try {
    for (const i of inputs) { G.in = i; simStep(SIM_DT); }
  } finally { leave(w); }
}

export function worldEvent(w, ev) {
  enter(w);
  queueEvent(ev);
  leave(w);
}

export function worldGone(w, ids) {
  enter(w);
  applyGone(ids);
  leave(w);
}

export function worldSummary(w) {
  enter(w);
  const s = summary();
  leave(w);
  return s;
}

export function worldSnapshot(w) {
  enter(w);
  const s = snapshotWorld();
  leave(w);
  return s;
}

export function worldInfo(w) {
  const s = w.s, f = s.fishes[0];
  return {
    tick: s.tick, alive: !s.spectate && s.state === 'play', x: f ? f.x : 0, y: f ? f.y : 0, face: f ? f.face : 1, tilt: f ? f.tilt : 0,
    cam: s.camX, score: s.score, dist: s.runDistance, air: s.air, zone: s.zoneIdx, boss: s.boss ? s.boss.lvl : -1,
    bossT: s.boss ? s.boss.t : 0, cleared: s.bossCleared, launched: !!(f && f.launched),
  };
}
