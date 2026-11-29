// Co-op support fish: a Cherub's Bless reaches the teammate's world; outside co-op a support fish falls back to Electra.
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { TICK_MS, packBatch } from '../../shared/netcode.js';
import { SIM_W } from '../../shared/run.js';

const url = process.env.URL || 'http://localhost:6767';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout: ' + fn); await wait(30); } };

function player(room, abAt = -1) {
  const p = { evs: [], runs: [], t0: 0, sent: 0 };
  room.onMessage('run', (m) => { p.runs.push(m); p.t0 = Date.now(); p.sent = 0; });
  room.onMessage('ev', (e) => p.evs.push(e));
  for (const m of ['snap', 'world', 'chat', 'nudged', 'bossHit', 'moveTo', 'uacPing', 'vin']) room.onMessage(m, () => {});
  p.timer = setInterval(() => {
    if (!p.t0 || !['countdown', 'play'].includes(room.state.phase)) return;
    const now = Math.floor((Date.now() - p.t0) / TICK_MS);
    if (now <= p.sent) return;
    const me = room.state.players.get(room.sessionId);
    const px = me ? me.x - me.cam : SIM_W / 2;
    const list = [];
    for (let t = p.sent; t < now; t++) list.push({ dir: 0, drag: 1, px, py: 300, moved: 0, launch: t % 30 === 0 ? 1 : 0, dec: 0, acc: 0, ab: abAt >= 0 && t >= abAt && t % 20 === 0 ? 1 : 0 });
    room.send('in', { n: p.sent, d: packBatch(list) });
    p.sent = now;
  }, 50);
  return p;
}

const code = 'A' + Math.random().toString(36).slice(2, 6).toUpperCase();
const ra = await new Client(url).create('match', { code, name: 'Angel', breed: 'cherub' });
const rb = await new Client(url).join('match', { code, name: 'Bob', breed: 'electra' });
await until(() => ra.state.players?.size === 2);
const A = player(ra, 400), B = player(rb);
for (const r of [ra, rb]) { r.send('vote', { mode: 'coop', map: 0 }); r.send('ready', { on: true }); }
await until(() => A.runs.length && B.runs.length);
assert.equal(A.runs[0].breed, 'cherub');
await until(() => B.evs.some((e) => e.k === 'aid'), 40000);
const ev = B.evs.find((e) => e.k === 'aid');
assert.equal(ev.d.k, 'bless');
assert.equal(ev.d.by, 'Angel');
assert.ok(!A.evs.some((e) => e.k === 'aid'));
console.log('aid ok', ev);
for (const p of [A, B]) clearInterval(p.timer);
ra.leave(); rb.leave();

const code2 = 'B' + Math.random().toString(36).slice(2, 6).toUpperCase();
const rc = await new Client(url).create('match', { code: code2, name: 'C', breed: 'tang' });
const rd = await new Client(url).join('match', { code: code2, name: 'D', breed: 'puffer' });
await until(() => rc.state.players?.size === 2);
const C = player(rc), D = player(rd);
for (const r of [rc, rd]) { r.send('vote', { mode: 'royale', map: 0 }); r.send('ready', { on: true }); }
await until(() => C.runs.length && D.runs.length);
assert.equal(C.runs[0].breed, 'electra');
assert.equal(D.runs[0].breed, 'puffer');
console.log('fallback ok');
for (const p of [C, D]) clearInterval(p.timer);
rc.leave(); rd.leave();
await wait(200);
process.exit(0);
