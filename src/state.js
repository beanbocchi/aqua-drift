// The single mutable game state shared by every module.
import { PADDLE_W, FISH } from './config.js';
import { store } from './util.js';

export const freshFx = () => ({ wide: 0, slow: 0, shield: 0, magnet: 0, pierce: 0, buddy: 0, tiny: 0, toolbar: 0, reverse: 0, flip: 0, overclock: 0 });
export const freshInput = () => ({ dir: 0, drag: 0, px: 0, py: 0, moved: 0, launch: 0, dec: 0, acc: 0, ab: 0 });

export const freshWorld = () => ({
  state: 'boot',              // boot | menu | play | paused | crashed
  mode: 'solo',               // solo | duel | royale | coop
  breed: 'electra',             // fish class (config FISH)
  abT: 0,                     // ability cooldown left
  abOn: 0,                    // ability time left
  dashF: 0,                   // Swordfish dash: glass it can still break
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
export const breed = () => FISH[G.breed] || FISH.electra;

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
export const hooks = { crash() {}, bossHit() {}, brick() {}, netUi() {}, watchCam: () => null, watchNext: () => null, seaSwim() {}, seaDied() {}, netPause() {}, uac() {}, restorePt() {}, aid() {}, airFly() {}, zone() {}, playSea: null };
