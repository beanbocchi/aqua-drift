// The single mutable game state shared by every module.
import { PADDLE_W } from './config.js';
import { store } from './util.js';

export const freshFx = () => ({ wide: 0, slow: 0, shield: 0, magnet: 0, pierce: 0, tiny: 0, toolbar: 0, reverse: 0 });

export const G = {
  state: 'boot',              // boot | menu | play | paused | crashed
  mode: 'solo',               // solo | duel | royale | coop
  duelHold: 0,                // online countdown before the auto-launch
  ghosts: [],                 // other players' fish
  spectate: false,            // co-op: crashed, waiting for a restore
  storm: 1,
  net: { cam: 0, v: 0, at: 0, cleared: -1, boss: { active: false, hp: 0, maxHp: 0, target: 1 } },
  t: 0,                       // real time
  wt: 0,                      // world time (slowed by Aero Peek)
  score: 0,
  best: store.get('aquaDrift.best', 0),
  runBest0: 0,                // best score when the run began
  combo: 0,
  runDistance: 0,
  runStartX: 0,
  level: null,
  camX: 0,
  paddle: { x: 400, w: PADDLE_W, glow: 0, v: 0 },
  platformLocked: true,
  fishes: [],                 // fishes[0] is the one the camera follows
  particles: [],
  texts: [],
  ambientBubbles: [],
  decor: [],                  // menu-only jumping dolphins
  shake: 0,
  fx: freshFx(),
  nr: { phase: '', t: 0 },    // "Not Responding" troll: '' | warn | frozen
  flush: null,                // toilet warp animation
  flood: { t: 0, h: 0 },      // flood troll: time left, current height
  eventT: 15,
  zoneIdx: 0,
  zoneOrder: [0, 1, 2, 3, 4],
  seed: 0,
  checkpoint: null,
  restores: 0,
  mod: {},
  air: 1,
  airWarn: 0,
  wind: 0,
  gust: { phase: 'calm', t: 4, dir: 1 },
  boss: null,
  bossOrbs: [],
  bossCleared: -1,
  runButterflies: 0,
  keys: new Set(),
  pointer: { x: 0, y: 0, seen: false, moved: false, drag: false },
};

export const primary = () => G.fishes[0] || null;

/** Late-bound callbacks so game logic never imports the flow/UI layer. */
export const hooks = { crash() {}, duelCrash() {}, bossHit() {} };
