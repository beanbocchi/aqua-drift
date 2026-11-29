// The single mutable game state shared by every module.
import { PADDLE_W, FISH } from './config.js';
import { store } from './util.js';
import { RESPAWN_S } from '../shared/duel.js';

export const freshFx = () => ({ wide: 0, slow: 0, net: 0, magnet: 0, pierce: 0, buddy: 0, tiny: 0, toolbar: 0, reverse: 0, flip: 0, overclock: 0 });
export const freshInput = () => ({ dir: 0, drag: 0, px: 0, py: 0, moved: 0, launch: 0, dec: 0, acc: 0, ab: 0 });

export const freshWorld = () => ({
  state: 'boot',              // boot | menu | play | paused | crashed
  mode: 'solo',               // solo | duel | royale | coop
  breed: 'electra',             // fish class (config FISH)
  abT: 0,                     // ability cooldown left
  abOn: 0,                    // ability time left
  dashF: 0,                   // Swordfish dash: glass it can still break
  strikeW: 0,                 // Barracuda: chain window left after a Strike lands
  strikeN: 0,                 // Barracuda: Strikes landed in this chain
  strikeX: 0, strikeY: 0,     // Barracuda: where the lunge is headed (follows a moving target)
  abBuf: 0,                   // ticks an early ability press still waits to fire
  duelHold: 0,                // online countdown before the auto-launch
  spectate: false,            // online: crashed, watching / waiting for a restore
  storm: 1,
  tick: 0,
  rng: Math.random,           // world randomness; seeded per run
  in: freshInput(),           // this tick's input
  later: [],                  // scheduled world actions
  evq: [],                    // server events waiting for their tick
  fileT: 0,                   // incoming "Send file" troll, seconds until it auto-accepts
  t: 0,                       // run time
  wt: 0,                      // world time (slowed by Aero Peek)
  score: 0,
  combo: 0,
  comboT: 0,
  airHits: 0,
  runDistance: 0,
  runStartX: 0,
  level: null,
  camX: 0,
  scrollV: 0,
  aim: -1.25,
  paddle: { x: 400, w: PADDLE_W, glow: 0, v: 0 },
  platformLocked: true,
  fishes: [],                 // fishes[0] is the one the camera follows
  fx: freshFx(),
  nr: { phase: '', t: 0 },    // "Not Responding" troll: '' | warn | frozen
  flush: null,                // toilet warp animation
  basic: 0,                   // Windows Basic troll: seconds left
  cleanup: null,              // Disk Cleanup sweep: { p, n }
  winupd: 0,                  // "Configuring updates" troll: seconds left
  rain: 0,                    // spring shower: seconds left, air drains slower
  flood: { t: 0, h: 0 },      // flood troll: time left, current height
  eventT: 15,
  zoneIdx: 0,
  zoneOrder: [0, 1, 2, 3, 4],
  seed: 0,
  mod: {},
  air: 1,
  airDropT: 8,
  airWarn: 0,
  wind: 0,
  gust: { phase: 'calm', t: 4, dir: 1 },
  boss: null,
  bossOrbs: [],
  bossCleared: -1,
  bossPh: null,               // co-op: a boss phase that arrived before the boss did
  spikeT: 0,                  // Puffer: seconds until its spiky hide is back
  angel: -1,                  // Cherub: zone where the guardian angel was used
  runButterflies: 0,
  runOrbs: 0,
  slots: [],                  // shared co-op: one entry per player; empty in every other mode
  spares: 0,                  // shared co-op: team respawns left
  restoreT: 0,                // shared co-op: seconds until the boss drops a restore point
});

export const SIM_KEYS = Object.keys(freshWorld());

export const G = {
  ...freshWorld(),
  ghosts: [],                 // other players' fish
  cursors: [],                // Windows cursors aimed at your fish
  talk: { say: '', sayUntil: 0, emo: '', emoAt: 0 },  // your own chat bubble and emote
  net: { dx: 0, dy: 0 },          // online: how far a server correction moved your fish, eased out while drawing
  watching: false,            // showing someone else's world: no achievements, stats or narrator for you
  replay: false,              // re-simulating after a server correction: no sound or effects
  best: store.get('aquaDrift.best', 0),
  runBest0: 0,                // best score when the run began
  bestCam: store.get('aquaDrift.bestCam', 0),
  bestCam0: 0,                // solo distance record when the run began
  recordBeat: false,
  checkpoint: null,
  restores: 0,
  slot: null,                 // shared co-op: the slot whose state is in G right now
  me: -1,                     // shared co-op: this client's slot index
  wctx: false,                // shared co-op: running team-wide code, not one player's
  particles: [],
  texts: [],
  ambientBubbles: [],
  decor: [],                  // menu-only jumping dolphins
  shake: 0,
  keys: new Set(),
  pointer: { x: 0, y: 0, seen: false, moved: false, drag: false },
  touchDir: 0,
  padDir: 0,
};

export const primary = () => G.fishes[0] || null;
const TEAM = { r: FISH.electra.r, speed: 1, drain: 1, air: 1, score: 1, caps: 1, luck: 0 };
export const breed = () => (G.wctx ? TEAM : FISH[G.breed] || FISH.electra);

// ---------- Shared co-op: every player's own state lives in a slot and is swapped into G while that player's code runs ----------
export const PLAYER_KEYS = ['score', 'breed', 'abT', 'abOn', 'dashF', 'strikeW', 'strikeN', 'strikeX', 'strikeY', 'abBuf', 'in', 'paddle', 'fishes', 'air', 'airDropT', 'airWarn', 'spikeT', 'angel', 'spectate', 'platformLocked', 'aim', 'duelHold', 'nr'];
export const shared = () => G.slots.length > 0;

// Straight-line copies: slots swap dozens of times a tick, and a keyed loop over G is several times slower.
const putBack = new Function('G', 's', PLAYER_KEYS.map((k) => `s.${k} = G.${k};`).join(''));
const takeOut = new Function('G', 's', PLAYER_KEYS.map((k) => `G.${k} = s.${k};`).join(''));

export function leaveSlot() {
  const s = G.slot;
  if (s) putBack(G, s);
}

export function enterSlot(s) {
  if (G.slot === s) return;
  leaveSlot();
  G.slot = s;
  if (s) takeOut(G, s);
}

/** Run fn once per slot (or once, as is, outside shared co-op). `live`: skip slots that are down. */
export function eachSlot(fn, live = false) {
  if (!shared()) { if (!live || !G.spectate) fn(null, 0); return; }
  const back = G.slot, w = G.wctx;
  G.wctx = false;
  G.slots.forEach((s, i) => { enterSlot(s); if (!live || !G.spectate) fn(s, i); });
  enterSlot(back);
  G.wctx = w;
}

/** Run fn inside each of these slots (null = the one player outside shared co-op). */
export function inSlots(list, fn) {
  if (!shared()) { for (const s of list) fn(s); return; }
  const back = G.slot, w = G.wctx;
  G.wctx = false;
  for (const s of list) { enterSlot(s); fn(s); }
  enterSlot(back);
  G.wctx = w;
}

/** A slot's live values: the entered one lives in G. */
export const slotOf = (s) => (s === G.slot ? G : s);
export const liveSlots = () => (shared() ? G.slots.filter((s) => !slotOf(s).spectate) : G.spectate ? [] : [null]);
export const allPaddles = () => (shared() ? liveSlots().map((s) => slotOf(s).paddle) : [G.paddle]);
export const allFish = () => (shared() ? G.slots.flatMap((s) => slotOf(s).fishes) : G.fishes);
/** This client's own player (always true outside shared co-op). */
export const isMe = () => !shared() || (!G.wctx && G.slots[G.me] === G.slot);

/** The current player is out. Shared co-op keeps the world going: a team respawn if one is left, and only a full wipe ends the run. */
export function lose(reason = 'crash') {
  if (!shared()) { hooks.crash(reason); return; }
  const s = G.slot;
  if (!s) return;
  if (G.spectate) {
    // Left while waiting to respawn: the spare comes back and the timer stops, or nobody would ever revive or wipe.
    if (reason === 'gone' && s.respawnT > 0) { G.spares++; s.respawnT = 0; }
    checkWipe();
    return;
  }
  const f = G.fishes[0];
  G.spectate = true;
  G.fishes = [];
  G.nr = { phase: '', t: 0 };
  G.abOn = 0;
  s.why = reason;
  if (reason !== 'afk' && reason !== 'gone' && G.spares > 0) { G.spares--; s.respawnT = RESPAWN_S; } else s.respawnT = 0;
  hooks.slotDown(s, reason, f);
  checkWipe();
}

/** Shared co-op: everyone down and no respawn coming ends the run. */
export function checkWipe() {
  if (G.slots.every((q) => slotOf(q).spectate && !(q.respawnT > 0))) hooks.crash('wipe');
}

/** World randomness: seeded per run so the server and every client agree. */
export const sr = () => G.rng();
export const srand = (a, b) => a + G.rng() * (b - a);
export function sweighted(pool) {
  let sum = 0;
  for (const [, w] of pool) sum += w;
  let r = G.rng() * sum;
  for (const [k, w] of pool) if ((r -= w) <= 0) return k;
  return pool[0][0];
}

/** Late-bound callbacks so game logic never imports the flow/UI layer. */
export const hooks = { crash() {}, bossHit() {}, brick() {}, netUi() {}, watchCam: () => null, watchNext: () => null, seaSwim() {}, seaDied() {}, netPause() {}, uac() {}, restorePt() {}, slotDown() {}, airFly() {}, zone() {}, askLeave() {}, playSea: null };
