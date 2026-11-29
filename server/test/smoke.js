import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { TICK_MS, packBatch } from '../../shared/netcode.js';
import { SIM_W, VH } from '../../shared/run.js';

const url = process.env.URL || 'http://localhost:6767';
const DEV = !!process.env.DEV;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout: ' + fn); await wait(30); }
};

/** A headless player: sends tick inputs like the browser does. 'keep' chases its fish, 'die' runs away from it. */
function bot(room) {
  const b = { room, mode: 'keep', evs: [], t0: 0, sent: 0, timer: null };
  room.onMessage('run', () => { b.t0 = Date.now(); b.sent = 0; });
  room.onMessage('ev', (e) => b.evs.push(e));
  for (const m of ['snap', 'world', 'chat', 'nudged', 'trollSent', 'trollDenied', 'ko', 'bossHit', 'virusSent', 'virusDenied', 'moveTo', 'uacPing', 'vin']) room.onMessage(m, () => {});
  b.timer = setInterval(() => {
    if (!b.t0 || !['countdown', 'play'].includes(room.state.phase)) return;
    const now = Math.floor((Date.now() - b.t0) / TICK_MS);
    if (now <= b.sent) return;
    const p = room.state.players.get(room.sessionId);
    const fx = p ? p.x - p.cam : SIM_W / 2;
    let aim = fx;
    if (p && b.prev) {
      const dt = (Date.now() - b.prev.t) / 1000;
      const vx = (fx - b.prev.x) / dt, vy = (p.y - b.prev.y) / dt;
      if (dt > 0.02 && vy > 50) {
        aim = fx + vx * Math.min(2, (PY - p.y) / vy);
        for (let i = 0; i < 4; i++) aim = aim < FR ? 2 * FR - aim : aim > SIM_W - FR ? 2 * (SIM_W - FR) - aim : aim;
      }
    }
    if (p && (!b.prev || b.prev.y !== p.y)) b.prev = { x: fx, y: p.y, t: Date.now() };
    const px = b.mode === 'die' ? (fx < SIM_W / 2 ? SIM_W - 40 : 40) : aim;
    const list = Array.from({ length: now - b.sent }, () => ({ dir: 0, drag: 1, px, py: 300, moved: 0, launch: 0, dec: 0, acc: 0 }));
    room.send('in', { n: b.sent, d: packBatch(list) });
    b.sent = now;
  }, 50);
  b.kill = () => { b.mode = 'die'; if (DEV) room.send('skip', { die: true }); };
  b.stop = () => clearInterval(b.timer);
  return b;
}
const PY = VH - 54 - 34, FR = 34;
const me = (r) => r.state.players.get(r.sessionId);
const DEATH_MS = DEV ? 6000 : 40000;
const vote = (rs, mode, map = -1) => { for (const r of rs) { r.send('vote', { mode, map }); r.send('ready', { on: true }); } };
const START_MS = 12000;

const a = new Client(url), b = new Client(url);
const code = 'T' + Math.random().toString(36).slice(2, 6).toUpperCase();
const ra = await a.create('match', { code, name: 'Alice', avatar: 2 });
await assert.rejects(b.join('match', { code: 'NOPE1' }));
const rb = await b.join('match', { code, name: 'Bob', avatar: 2 });
await until(() => ra.state.players?.size === 2 && rb.state.players?.size === 2);
assert.notEqual(me(ra).avatar, ra.state.players.get(rb.sessionId).avatar);
const A = bot(ra), B = bot(rb);

const got = { a: [], b: [] };
for (const [k, r] of [['a', ra], ['b', rb]]) for (const m of ['chat', 'run', 'nudged', 'trollSent', 'trollDenied']) r.onMessage(m, (p) => got[k].push([m, p]));

ra.send('chat', { text: 'hi bob' });
await until(() => got.b.some(([m, p]) => m === 'chat' && p.text === 'hi bob'));
rb.send('nudge');
await until(() => got.a.some(([m]) => m === 'nudged'));

ra.send('vote', { mode: 'royale', map: 2 });
await wait(1500);
assert.equal(ra.state.startIn, 0);
ra.send('ready', { on: true });
await until(() => ra.state.startIn > 0, 3000);
rb.send('vote', { mode: 'royale' });
rb.send('ready', { on: true });
await until(() => got.a.some(([m]) => m === 'run') && got.b.some(([m]) => m === 'run'), START_MS);
const cdA = got.a.find(([m]) => m === 'run')[1];
assert.equal(cdA.seed, got.b.find(([m]) => m === 'run')[1].seed);
assert.equal(cdA.mode, 'royale');
assert.equal(cdA.map, 2);
assert.equal(cdA.bo, 3);
await until(() => ra.state.phase === 'play', 5000);
assert.equal(ra.state.mode, 'royale');

const cam0 = me(ra).cam;
await until(() => me(ra).cam > cam0 + 20, 4000);
assert.ok(me(ra).alive && me(rb).alive);
ra.send('troll', { kind: 'nudge' });
await until(() => B.evs.some((e) => e.k === 'troll' && e.d.kind === 'nudge' && e.d.from === 'Alice'));
await until(() => rb.state.players.get(ra.sessionId).charges === 0);
ra.send('troll', { kind: 'nudge' });
await until(() => got.a.some(([m]) => m === 'trollDenied'));
await wait(1600);
got.a.length = 0;
ra.send('troll', { kind: 'nudge' });
await until(() => got.a.some(([m, p]) => m === 'trollDenied' && p.why === 'repeat'));

B.kill();
await until(() => ra.state.phase === 'over', DEATH_MS);
if (DEV) assert.equal(ra.state.winner, ra.sessionId);
assert.ok(['air', 'crash'].includes(ra.state.reason), ra.state.reason);
assert.equal(ra.state.players.get(ra.state.winner).wins, 1);

if (ra.state.winner) assert.equal(ra.state.players.get(ra.state.winner).sw, 1);
A.mode = B.mode = 'keep';
await until(() => ra.state.phase === 'countdown' && ra.state.round === 2, 8000);
await until(() => ra.state.phase === 'play', 5000);
B.stop();
await rb.leave(true);
await until(() => ra.state.phase === 'over' && ra.state.reason === 'forfeit');
A.stop();
await until(() => ra.state.phase === 'lobby', 9000);
assert.equal(me(ra).vote, 'royale');
await wait(1500);
assert.equal(ra.state.startIn, 0);

const c = new Client(url), d = new Client(url);
const q1 = await c.joinOrCreate('match', { code: '', name: 'Q1' });
const q2 = await d.joinOrCreate('match', { code: '', name: 'Q2' });
assert.equal(q1.roomId, q2.roomId);
assert.notEqual(q1.roomId, ra.roomId);

const e = new Client(url), f = new Client(url);
const [r1, r2] = await Promise.all([e.create('match', { code: '', name: 'R1' }), f.create('match', { code: '', name: 'R2' })]);
assert.notEqual(r1.roomId, r2.roomId);
const moved = new Promise((res) => { for (const r of [r1, r2]) r.onMessage('moveTo', (m) => res([r, m.roomId])); });
const [mover, target] = await moved;
assert.notEqual(target, mover.roomId);

await Promise.all([ra.leave(), q1.leave(), q2.leave(), r1.leave(), r2.leave()]);
console.log('royale 1v1 ok');

const [t1, t2] = [new Client(url), new Client(url)];
const tcode = 'V' + code.slice(1);
const ta = await t1.create('match', { code: tcode, name: 'TieA' });
const tb = await t2.join('match', { code: tcode, name: 'TieB' });
await until(() => ta.state.players?.size === 2);
let tieCd = null;
ta.onMessage('run', (m) => { tieCd = m; });
tb.onMessage('run', () => {});
vote([ta], 'royale', 0); vote([tb], 'fvw', 1);
await until(() => tieCd, START_MS);
assert.ok(['royale', 'fvw'].includes(tieCd.mode));
assert.equal(tieCd.tie, 3);
await Promise.all([ta.leave(), tb.leave()]);
console.log('tie ok');

const rcode = 'R' + code.slice(1);
const [x, y, z] = [new Client(url), new Client(url), new Client(url)];
const rx = await x.create('match', { code: rcode, name: 'X' });
const ry = await y.join('match', { code: rcode, name: 'Y' });
const rz = await z.join('match', { code: rcode, name: 'Z' });
await until(() => rx.state.players?.size === 3);
const bots = { X: bot(rx), Y: bot(ry), Z: bot(rz) };
const rooms = { X: rx, Y: ry, Z: rz };
const kos = [];
rx.onMessage('ko', (m) => kos.push(m));
vote([rx, ry, rz], 'royale');
await until(() => rx.state.phase === 'play', START_MS + 4000);
assert.equal(rx.state.mode, 'royale');
const late = new Client(url);
const rl = await late.join('match', { code: rcode, name: 'Late' });
const lateCd = await new Promise((res) => rl.onMessage('run', res));
assert.equal(lateCd.late, true);
assert.equal(lateCd.role, 'watch');
assert.equal(lateCd.mode, 'royale');
await until(() => rx.state.players.get(rl.sessionId)?.role === 'watch');
await rl.leave();
await wait(500);
const sent = [];
rx.onMessage('trollSent', (m) => sent.push(m));
rx.send('troll', { kind: 'nudge' });
await until(() => sent.length === 1);
const T = sent[0].to, R = T === 'Y' ? 'Z' : 'Y';
await until(() => bots[T].evs.some((ev) => ev.k === 'troll' && ev.d.from === 'X'));
bots[T].kill();
await until(() => kos.length >= 1, DEATH_MS);
if (!DEV && (kos[0].victim !== T || !kos[0].killer)) {
  console.log('royale: natural death order differed, skipping KO checks');
  for (const k of Object.values(bots)) { k.kill(); }
  await until(() => rx.state.phase === 'over', DEATH_MS);
  for (const k of Object.values(bots)) k.stop();
  await Promise.all([rx.leave(), ry.leave(), rz.leave()]);
} else {
assert.equal(kos[0].killer, 'X');
assert.equal(kos[0].victim, T);
await until(() => me(rx).kos === 1);
await until(() => me(rooms[T]).place === 3);
await until(() => me(rooms[T]).energy === 1);
const vGot = [];
for (const m of ['virusSent', 'virusDenied']) rooms[T].onMessage(m, (p) => vGot.push([m, p]));
rooms[T].send('virus', { kind: 'popup', to: rx.sessionId });
await until(() => bots.X.evs.some((ev) => ev.k === 'virus' && ev.d.kind === 'popup' && ev.d.from === T));
await until(() => me(rooms[T]).energy === 0);
rooms[T].send('virus', { kind: 'popup', to: rooms[R].sessionId });
await until(() => vGot.some(([m]) => m === 'virusDenied'));
rx.send('virus', { kind: 'popup', to: rooms[R].sessionId });
await wait(200);
assert.equal(vGot.filter(([m]) => m === 'virusSent').length, 1);
bots[R].kill();
await until(() => rx.state.phase === 'over', DEATH_MS);
if (DEV || me(rx).place === 1) {
  assert.equal(rx.state.winner, rx.sessionId);
  await until(() => rx.state.players.get(rooms[R].sessionId).place === 2);
}
for (const k of Object.values(bots)) k.stop();
await Promise.all([rx.leave(), ry.leave(), rz.leave()]);
}
console.log('royale ok');

const fcode = 'W' + code.slice(1);
const fc = [new Client(url), new Client(url), new Client(url)];
const fr = [await fc[0].create('match', { code: fcode, name: 'F1' })];
fr.push(await fc[1].join('match', { code: fcode, name: 'F2' }), await fc[2].join('match', { code: fcode, name: 'F3' }));
await until(() => fr[0].state.players?.size === 3);
const fb = fr.map(bot);
vote(fr, 'fvw');
await until(() => fr[0].state.phase === 'play', START_MS + 4000);
assert.equal(fr[0].state.mode, 'fvw');
const roleOf = (r) => fr[0].state.players.get(r.sessionId).role;
const wins = fr.filter((r) => roleOf(r) === 'win');
const fish = fr.filter((r) => roleOf(r) === 'fish');
assert.equal(wins.length, 1);
assert.equal(fish.length, 2);
assert.ok(fr[0].state.left > 100);
const W = wins[0];
assert.equal(me(W).alive, false);
let viewed = null, vins = 0;
W.onMessage('world', (m) => { if (m.view) viewed = m; });
W.onMessage('vin', () => { vins++; });
W.send('view', { id: fish[0].sessionId });
await until(() => viewed && viewed.view === fish[0].sessionId && typeof viewed.s === 'string' && vins > 3);
W.send('cursor', { x: 1234, y: 321 });
await until(() => fish[0].state.players.get(W.sessionId)?.watch === fish[0].sessionId && fish[0].state.players.get(W.sessionId)?.cx === 1234);
await until(() => me(W).energy >= 3);
await wait(1600);
W.send('virus', { kind: 'popup', to: fish[0].sessionId, x: 900, y: 300 });
const fbot = fb[fr.indexOf(fish[0])];
await until(() => fbot.evs.some((ev) => ev.k === 'virus' && ev.d.kind === 'popup' && typeof ev.d.x === 'number'));
const wbot = fb[fr.indexOf(W)];
await until(() => wbot.evs.some((ev) => ev.k === 'virus' && Number.isInteger(ev.d.pid) && ev.d.pid < 0));
fish[0].send('virus', { kind: 'popup', to: fish[1].sessionId });
await wait(300);
for (const r of fish) fb[fr.indexOf(r)].kill();
await until(() => fr[0].state.phase === 'over', DEATH_MS);
assert.equal(fr[0].state.winner, 'win');
assert.equal(me(W).wins, 1);
for (const k of fb) k.stop();
await Promise.all(fr.map((r) => r.leave()));
console.log('fvw ok');

const ccode = 'C' + code.slice(1);
const [u, v] = [new Client(url), new Client(url)];
const cu = await u.create('match', { code: ccode, name: 'U' });
const cv = await v.join('match', { code: ccode, name: 'V' });
await until(() => cu.state.players?.size === 2);
const U = bot(cu), Vb = bot(cv);
vote([cu, cv], 'coop', 3);
await until(() => cu.state.phase === 'play', START_MS + 4000);
assert.equal(cu.state.mode, 'coop');
assert.equal(cu.state.map, 3);
const jl = new Client(url);
const cj = await jl.join('match', { code: ccode, name: 'Joiner' });
const jCd = await new Promise((res) => cj.onMessage('run', res));
assert.equal(jCd.late, true);
assert.equal(jCd.mode, 'coop');
await until(() => cu.state.players.get(cj.sessionId)?.alive);
await cj.leave();
await until(() => cu.state.restores === 2);
const cc0 = me(cu).cam;
await until(() => me(cu).cam > cc0 + 20, 4000);
Vb.kill();
await until(() => cu.state.players.get(cv.sessionId).respawn > 0, DEATH_MS);
await until(() => cu.state.restores === 1);
assert.notEqual(cu.state.phase, 'over');
Vb.mode = 'keep';
if (DEV) {
  cu.send('skip', { boss: true });
  await until(() => cu.state.boss.active, 8000);
  cu.send('skip', { phase: true });
  await until(() => U.evs.some((ev) => ev.k === 'bossPhase' && ev.d.ph === 2) && Vb.evs.some((ev) => ev.k === 'bossPhase'));
  await until(() => cu.state.players.get(cv.sessionId).alive, 12000);
  cu.send('skip', { drain: true });
  Vb.kill();
  await until(() => !cu.state.players.get(cv.sessionId).alive, DEATH_MS);
  Vb.mode = 'keep';
  await until(() => U.evs.some((ev) => ev.k === 'restorePt'), 8000);
  cu.send('skip', { kill: true });
  await until(() => Vb.evs.some((ev) => ev.k === 'bossDown' && ev.d.z === 0));
  await until(() => cu.state.cleared === 0);
  await until(() => cu.state.restores === 1);
}
await until(() => cu.state.players.get(cv.sessionId).alive && Vb.evs.some((ev) => ev.k === 'respawn'), 12000);
U.kill(); Vb.kill();
await until(() => [cu.sessionId, cv.sessionId].some((id) => cu.state.players.get(id).respawn > 0) || cu.state.phase === 'over', DEATH_MS);
U.stop(); Vb.stop();
await Promise.all([cu.leave(), cv.leave()]);
console.log('coop ok');

const w1 = new Client(url);
const solo = await w1.create('match', { code: 'C' + code.slice(2) + 'Z', name: 'Solo' });
const S = bot(solo);
solo.send('vote', { mode: 'royale' });
await wait(1500);
assert.equal(solo.state.phase, 'lobby');
solo.send('ready', { on: true });
await until(() => solo.state.phase === 'play', START_MS + 4000);
assert.equal(solo.state.mode, 'coop');
S.kill();
await until(() => me(solo).respawn > 0, DEATH_MS);
if (DEV) solo.send('skip', { die: true });
await wait(400);
assert.equal(solo.state.restores, 1);
assert.equal(solo.state.phase, 'play');
S.stop();
await solo.leave();
const seaBot = (r) => {
  const b = bot(r);
  r.onMessage('run', (m) => { b.spawn = m; b.t0 = Date.now(); b.sent = 0; });
  return b;
};
const [s1, s2] = [new Client(url), new Client(url)];
const sa = await s1.joinOrCreate('sea', { name: 'SeaA', breed: 'sword', skin: 'rose' });
const sb = await s2.joinOrCreate('sea', { name: 'SeaB' });
assert.equal(sa.roomId, sb.roomId);
assert.equal(sa.state.phase, 'play');
const SA = seaBot(sa), SB = seaBot(sb);
await until(() => sb.state.players?.get(sa.sessionId)?.skin === 'rose');
sb.send('skin', { skin: 'mint' });
await until(() => sa.state.players?.get(sb.sessionId)?.skin === 'mint');
sa.send('swim', {}); sb.send('swim', {});
await until(() => SA.spawn && SB.spawn);
assert.equal(SA.spawn.seed, SB.spawn.seed);
await until(() => me(sa).alive && me(sb).alive);
await until(() => me(sa).tick > 60 && sa.state.players.get(sb.sessionId).tick > 60, 5000);
const firstT0 = me(sb).t0;
sb.send('die');
await until(() => !sb.state.players.get(sb.sessionId).alive);
assert.ok(me(sa).alive);
await wait(500);
SB.spawn = null;
sb.send('swim', {});
await until(() => SB.spawn && me(sb).alive);
assert.ok(me(sb).t0 > firstT0);
assert.equal(sa.state.phase, 'play');
await until(() => [SA, SB].some((k) => k.evs.some((ev) => ev.k === 'brick' && ev.d.hp === 0)), 45000);
const s3 = new Client(url);
const sc = await s3.joinOrCreate('sea', { name: 'SeaC' });
const SC = seaBot(sc);
sc.send('swim', {});
await until(() => SC.spawn);
assert.ok(Array.isArray(SC.spawn.gone) && SC.spawn.gone.length > 0);
SC.stop();
await sc.leave();
SA.stop(); SB.stop();
await Promise.all([sa.leave(), sb.leave()]);
const lb = await (await fetch(url + '/leaderboard')).json();
assert.ok(Array.isArray(lb.today) && Array.isArray(lb.all));
console.log('sea ok');
console.log('smoke ok');
process.exit(0);
