import { schema, t } from '@colyseus/schema';

export const Player = schema({
  name: t.string().default(''),
  avatar: t.uint8().default(0),
  ready: t.boolean().default(false),
  connected: t.boolean().default(true),
  alive: t.boolean().default(false),
  x: t.float32().default(0),
  y: t.float32().default(0),
  face: t.int8().default(1),
  tilt: t.float32().default(0),
  cam: t.float32().default(0),
  score: t.uint32().default(0),
  dist: t.float32().default(0),
  air: t.uint8().default(100),
  zone: t.uint8().default(0),
  charges: t.uint8().default(0),
  wins: t.uint8().default(0),
  place: t.uint8().default(0),
  kos: t.uint8().default(0),
  targeting: t.string().default('random'),
  respawn: t.float32().default(0),
  energy: t.uint8().default(0),
}, 'Player');

export const Boss = schema({
  active: t.boolean().default(false),
  zone: t.uint8().default(0),
  hp: t.uint8().default(0),
  maxHp: t.uint8().default(0),
  target: t.uint8().default(1),
  t: t.float32().default(0),
}, 'Boss');

export const RunState = schema({
  mode: t.string().default('duel'),
  phase: t.string().default('lobby'),
  code: t.string().default(''),
  seed: t.uint32().default(0),
  round: t.uint8().default(0),
  winner: t.string().default(''),
  reason: t.string().default(''),
  startIn: t.uint8().default(0),
  storm: t.float32().default(1),
  cam: t.float32().default(0),
  scrollV: t.float32().default(0),
  zone: t.uint8().default(0),
  cleared: t.int16().default(-1),
  restores: t.uint8().default(0),
  boss: Boss,
  players: t.map(Player),
}, 'RunState');
