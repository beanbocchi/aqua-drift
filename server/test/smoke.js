import assert from 'node:assert/strict';
import { Client, Callbacks } from '@colyseus/sdk';

const url = process.env.URL || 'http://localhost:6767';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout: ' + fn); await wait(30); }
};

const a = new Client(url), b = new Client(url);
const code = 'T' + Math.random().toString(36).slice(2, 6).toUpperCase();
const ra = await a.create('duel', { code, name: 'Alice', avatar: 2 });
await assert.rejects(b.join('duel', { code: 'NOPE1' }));
const rb = await b.join('duel', { code, name: 'Bob', avatar: 2 });
await until(() => ra.state.players.size === 2 && rb.state.players.size === 2);
const pa = ra.state.players.get(ra.sessionId), pb = ra.state.players.get(rb.sessionId);
assert.notEqual(pa.avatar, pb.avatar);

const got = { a: [], b: [] };
for (const [k, r] of [['a', ra], ['b', rb]]) for (const m of ['chat', 'countdown', 'trolled', 'trollSent', 'trollDenied']) r.onMessage(m, (p) => got[k].push([m, p]));

ra.send('chat', { text: 'hi bob' });
await until(() => got.b.some(([m, p]) => m === 'chat' && p.text === 'hi bob'));
rb.send('nudge');
await until(() => got.a.some(([m, p]) => m === 'trolled' && p.kind === 'nudge'));

ra.send('ready', { ready: true });
rb.send('ready', { ready: true });
await until(() => got.a.some(([m]) => m === 'countdown') && got.b.some(([m]) => m === 'countdown'));
const seedA = got.a.find(([m]) => m === 'countdown')[1].seed;
assert.equal(seedA, got.b.find(([m]) => m === 'countdown')[1].seed);
await until(() => ra.state.phase === 'play', 5000);

ra.send('pos', { x: 500, y: 300, face: 1, tilt: 0.1, cam: 200, score: 900, dist: 200, air: 80, zone: 0 });
await until(() => rb.state.players.get(ra.sessionId).x === 500);
assert.equal(rb.state.players.get(ra.sessionId).charges, 3);
ra.send('troll', { kind: 'busy' });
await until(() => got.b.some(([m, p]) => m === 'trolled' && p.kind === 'busy'));
ra.send('troll', { kind: 'nudge' });
await until(() => got.a.some(([m]) => m === 'trollDenied'));
assert.equal(rb.state.players.get(ra.sessionId).charges, 0);

rb.send('dead', { score: 100, dist: 150, reason: 'air' });
await until(() => ra.state.phase === 'over');
assert.equal(ra.state.winner, ra.sessionId);
assert.equal(ra.state.reason, 'air');
assert.equal(ra.state.players.get(ra.sessionId).wins, 1);

ra.send('ready', { ready: true }); rb.send('ready', { ready: true });
await until(() => ra.state.phase === 'countdown' && ra.state.round === 2);
await until(() => ra.state.phase === 'play', 5000);
await rb.leave(true);
await until(() => ra.state.phase === 'over' && ra.state.reason === 'forfeit');

const c = new Client(url), d = new Client(url);
const q1 = await c.joinOrCreate('duel', { code: '', name: 'Q1' });
const q2 = await d.joinOrCreate('duel', { code: '', name: 'Q2' });
assert.equal(q1.roomId, q2.roomId);
assert.notEqual(q1.roomId, ra.roomId);

const e = new Client(url), f = new Client(url);
const [r1, r2] = await Promise.all([e.create('duel', { code: '', name: 'R1' }), f.create('duel', { code: '', name: 'R2' })]);
assert.notEqual(r1.roomId, r2.roomId);
const moved = new Promise((res) => { for (const r of [r1, r2]) r.onMessage('moveTo', (m) => res([r, m.roomId])); });
const [mover, target] = await moved;
assert.notEqual(target, mover.roomId);

await Promise.all([ra.leave(), q1.leave(), q2.leave(), r1.leave(), r2.leave()]);
console.log('smoke ok');
process.exit(0);
