// Shared co-op netcode: every client runs the one team world. The server confirms each tick's inputs for every slot;
// we keep the world as of the last confirmed tick, and on each batch of confirmed inputs rewind to it, apply them,
// and re-run the ticks since then with our own inputs and a guess (their last input) for everyone else's.
import { G } from '../state.js';
import { simStep, setInputs } from '../game.js';
import { cloneWorld, loadClone, restoreWorld, summary, queueEvent } from '../netsim.js';
import { idleInput, unpackBatch } from '../../shared/netcode.js';
import { SIM_DT } from '../../shared/run.js';
import { echo } from '../echo.js';

let conf = null, confT = 0, frames = new Map(), mine = new Map(), last = [], pendEv = [], sums = new Map(), checks = [], dirty = false, bad = false;
export const rb = { on: false, fixes: 0, desync: 0, holes: 0 };

/** Call right after the team world is built (or restored), at the tick it is at. */
export function rbStart() {
  conf = cloneWorld();
  confT = G.tick;
  frames = new Map(); mine = new Map(); last = G.slots.map(() => null); pendEv = []; sums = new Map(); checks = []; dirty = false; bad = false;
  rb.on = true;
}

export function rbStop() { rb.on = false; conf = null; frames.clear(); mine.clear(); }

const guess = (t, k) => frames.get(t)?.[k] || idleInput(last[k]);

/** This tick's inputs: ours for our slot, confirmed or guessed ones for the rest. */
export function rbInputs(own) {
  const t = G.tick;
  if (G.me >= 0 && own) mine.set(t, own);
  return G.slots.map((s, k) => (k === G.me && own && !frames.has(t) ? own : guess(t, k)));
}

/** Step the world one tick with rbInputs already set up for it. */
export function rbStep(own) {
  setInputs(rbInputs(own));
  simStep(SIM_DT);
}

/** A batch of confirmed ticks from t0: per slot, packed input batches of equal length. Applied by the next rbSettle. */
export function rbFrames(t0, perSlot) {
  if (!rb.on || !Number.isInteger(t0) || !Array.isArray(perSlot)) return false;
  const lists = perSlot.map((d) => unpackBatch(d, 600));
  const n = Math.min(...lists.map((l) => l.length));
  if (!(n > 0) || t0 > confT + 1200) return false;
  for (let j = 0; j < n; j++) if (t0 + j >= confT) frames.set(t0 + j, lists.map((l) => l[j]));
  dirty = true;
  return true;
}

/** Once per frame, before stepping: one rollback for every batch that came in since. False when the server's summaries disagree with ours. */
export function rbSettle() {
  if (rb.on && dirty) { dirty = false; rollback(); }
  // Batches waiting past a hole: some were lost (a reconnect), so only the server's world can catch us up.
  if (rb.on && frames.size && !frames.has(confT)) { bad = true; rb.holes++; }
  const ok = !bad;
  bad = false;
  return ok;
}

/** A server event for the team world, scheduled on a tick we have not confirmed yet. */
export function rbEvent(ev) {
  if (rb.on && ev && Number.isInteger(ev.t)) pendEv.push(ev);
}

/** Rewind to the confirmed world, apply every confirmed tick we now have, then re-predict up to where we were. */
function rollback() {
  const target = G.tick, was = G.replay;
  loadClone(conf);
  for (const ev of pendEv) queueEvent(ev);
  pendEv = [];
  G.replay = 'rb';
  echo.from = target - 45;
  try {
    while (frames.has(G.tick)) {
      const fr = frames.get(G.tick);
      frames.delete(G.tick);
      fr.forEach((i, k) => { last[k] = i; });
      setInputs(fr);
      simStep(SIM_DT);
      sums.set(G.tick, summary().join());
    }
    confT = G.tick;
    conf = cloneWorld();
    for (const t of mine.keys()) if (t < confT) mine.delete(t);
    for (const t of sums.keys()) if (t < confT - 600) sums.delete(t);
    if (!runChecks()) bad = true;
    while (G.tick < target) {
      setInputs(G.slots.map((s, k) => (k === G.me && mine.has(G.tick) ? mine.get(G.tick) : guess(G.tick, k))));
      simStep(SIM_DT);
    }
  } finally { G.replay = was; }
  rb.fixes++;
}

/** The server's summary of tick t; false when ours differs. */
export function rbCheck(s) {
  if (!rb.on || !Array.isArray(s)) return true;
  checks.push(s);
  return runChecks();
}

function runChecks() {
  let ok = true;
  checks = checks.filter((s) => {
    if (s[0] > confT) return true;
    const mineS = sums.get(s[0]);
    if (mineS !== undefined && mineS !== s.join()) { ok = false; rb.desync++; }
    return false;
  });
  return ok;
}

/** The server's full world, when ours drifted or we joined late. */
export function rbReset(json) {
  const target = G.tick, own = mine;
  restoreWorld(json);
  rbStart();
  mine = own;
  const was = G.replay;
  G.replay = true;
  try { while (G.tick < target) rbStep(mine.get(G.tick)); } finally { G.replay = was; }
}

export const rbConfirmed = () => confT;
