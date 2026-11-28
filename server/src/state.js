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
}, 'Player');

export const DuelState = schema({
  phase: t.string().default('lobby'),
  code: t.string().default(''),
  seed: t.uint32().default(0),
  round: t.uint8().default(0),
  winner: t.string().default(''),
  reason: t.string().default(''),
  players: t.map(Player),
}, 'DuelState');
