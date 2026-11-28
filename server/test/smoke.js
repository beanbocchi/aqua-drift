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
await until(() => rb.state.players.get(ra.sessionId).charges === 1);
await wait(1600);
got.a.length = 0;
ra.send('troll', { kind: 'busy' });
await until(() => got.a.some(([m, p]) => m === 'trollDenied' && p.why === 'repeat'));
assert.equal(rb.state.players.get(ra.sessionId).charges, 1);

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
console.log('duel ok');

const rcode = 'R' + code.slice(1);
const [x, y, z] = [new Client(url), new Client(url), new Client(url)];
const rx = await x.create('royale', { code: rcode, name: 'X' });
const ry = await y.join('royale', { code: rcode, name: 'Y' });
const rz = await z.join('royale', { code: rcode, name: 'Z' });
await until(() => rx.state.players.size === 3);
assert.equal(rx.state.mode, 'royale');
const kos = [];
rx.onMessage('ko', (m) => kos.push(m));
const zHit = [];
rz.onMessage('trolled', (m) => zHit.push(m));
for (const r of [ry, rz]) r.onMessage('trolled', () => {});
for (const r of [rx, ry, rz]) r.send('ready', { ready: true });
await until(() => rx.state.phase === 'play', 6000);
ry.send('pos', { x: 1, y: 1, cam: 900, score: 0, dist: 900, air: 100 });
rz.send('pos', { x: 1, y: 1, cam: 100, score: 0, dist: 100, air: 20 });
rx.send('pos', { x: 1, y: 1, cam: 50, score: 0, dist: 50, air: 90 });
rx.send('target', { mode: 'weakest' });
await until(() => rx.state.players.get(rx.sessionId).targeting === 'weakest');
rx.send('troll', { kind: 'nudge' });
await until(() => zHit.length === 1);
rz.send('dead', { reason: 'air' });
await until(() => kos.length === 1);
assert.equal(kos[0].killer, 'X');
await until(() => rx.state.players.get(rx.sessionId).kos === 1);
await until(() => rx.state.players.get(rz.sessionId).place === 3);
await until(() => rz.state.players.get(rz.sessionId).energy === 1);
const vGot = [];
for (const m of ['virusSent', 'virusDenied']) rz.onMessage(m, (p) => vGot.push([m, p]));
const xInf = [];
rx.onMessage('infected', (m) => xInf.push(m));
rz.send('virus', { kind: 'popup', to: rx.sessionId });
await until(() => xInf.length === 1 && xInf[0].kind === 'popup' && xInf[0].from === 'Z');
await until(() => rz.state.players.get(rz.sessionId).energy === 0);
rz.send('virus', { kind: 'popup', to: ry.sessionId });
await until(() => vGot.some(([m, p]) => m === 'virusDenied'));
rx.send('virus', { kind: 'popup', to: ry.sessionId });
await wait(200);
assert.equal(vGot.filter(([m]) => m === 'virusSent').length, 1);
ry.send('dead', { reason: 'crash' });
await until(() => rx.state.phase === 'over');
assert.equal(rx.state.winner, rx.sessionId);
await until(() => rx.state.players.get(ry.sessionId).place === 2);
await Promise.all([rx.leave(), ry.leave(), rz.leave()]);
console.log('royale ok');

const ccode = 'C' + code.slice(1);
const [u, v] = [new Client(url), new Client(url)];
const cu = await u.create('coop', { code: ccode, name: 'U' });
const cv = await v.join('coop', { code: ccode, name: 'V' });
await until(() => cu.state.players.size === 2);
const cGot = [];
for (const m of ['respawn', 'bossDown', 'bossHit', 'countdown']) cv.onMessage(m, (p) => cGot.push([m, p]));
cu.onMessage('bossDown', () => {});
cu.onMessage('bossHit', () => {});
cu.send('ready', { ready: true }); cv.send('ready', { ready: true });
await until(() => cu.state.phase === 'play', 6000);
const keep = setInterval(() => { for (const r of [cu, cv]) r.send('pos', { x: 1, y: 1 }); }, 500);
await until(() => cu.state.restores === 2);
const cam0 = cu.state.cam;
await wait(400);
assert.ok(cu.state.cam > cam0, 'co-op camera scrolls');
cv.send('dead', { reason: 'crash' });
await until(() => cu.state.players.get(cv.sessionId).respawn > 0);
await until(() => cu.state.restores === 1);
assert.notEqual(cu.state.phase, 'over');
if (process.env.DEV) {
cu.send('skip', { boss: true });
await until(() => cu.state.boss.active);
const hp0 = cu.state.boss.hp;
await wait(1300);
cu.send('bossHit', { i: (cu.state.boss.target + 1) % 3 });
await until(() => cu.state.boss.hp === hp0 - 1);
await wait(300);
cu.send('skip', { kill: true });
await until(() => cGot.some(([m]) => m === 'bossDown'));
await until(() => cu.state.cleared === 0);
await until(() => cu.state.restores === 2);
}
await until(() => cu.state.players.get(cv.sessionId).alive && cGot.some(([m]) => m === 'respawn'), 9000);
cu.send('dead', { reason: 'crash' }); cv.send('dead', { reason: 'crash' });
await until(() => [cu.sessionId, cv.sessionId].some((id) => cu.state.players.get(id).respawn > 0) || cu.state.phase === 'over');
cu.send('pos', {});
await until(() => cu.state.phase === 'over' || [...cu.state.players.values()].some((p) => p.alive), 9000);
clearInterval(keep);
await Promise.all([cu.leave(), cv.leave()]);
console.log('coop ok');

const w1 = new Client(url);
const solo = await w1.create('coop', { code: 'C' + code.slice(2) + 'Z', name: 'Solo' });
solo.onMessage('countdown', (m) => cGot.push(['solo', m]));
solo.send('ready', { ready: true });
await until(() => solo.state.phase === 'play', 6000);
solo.send('dead', { reason: 'crash' });
solo.send('dead', { reason: 'crash' });
await wait(200);
assert.equal(solo.state.restores, 1);
assert.equal(solo.state.phase, 'play');
await solo.leave();
console.log('smoke ok');
process.exit(0);
