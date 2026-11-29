import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { TICK_MS, packBatch } from '../../shared/netcode.js';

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
  room.onMessage('countdown', () => { b.t0 = Date.now(); b.sent = 0; });
  room.onMessage('ev', (e) => b.evs.push(e));
  for (const m of ['snap', 'world', 'chat', 'nudged', 'trollSent', 'trollDenied', 'ko', 'bossHit', 'virusSent', 'virusDenied', 'moveTo', 'uacPing']) room.onMessage(m, () => {});
  b.timer = setInterval(() => {
    if (!b.t0 || !['countdown', 'play'].includes(room.state.phase)) return;
    const now = Math.floor((Date.now() - b.t0) / TICK_MS);
    if (now <= b.sent) return;
    const p = room.state.players.get(room.sessionId);
    const fx = p ? p.x - p.cam : 640;
    let aim = fx;
    if (p && b.prev) {
      const dt = (Date.now() - b.prev.t) / 1000;
      const vx = (fx - b.prev.x) / dt, vy = (p.y - b.prev.y) / dt;
      if (dt > 0.02 && vy > 50) {
        aim = fx + vx * Math.min(2, (PY - p.y) / vy);
        for (let i = 0; i < 4; i++) aim = aim < FR ? 2 * FR - aim : aim > 1280 - FR ? 2 * (1280 - FR) - aim : aim;
      }
    }
    if (p && (!b.prev || b.prev.y !== p.y)) b.prev = { x: fx, y: p.y, t: Date.now() };
    const px = b.mode === 'die' ? (fx < 640 ? 1240 : 40) : aim;
    const list = Array.from({ length: now - b.sent }, () => ({ dir: 0, drag: 1, px, py: 300, moved: 0, launch: 0, dec: 0, acc: 0 }));
    room.send('in', { n: b.sent, d: packBatch(list) });
    b.sent = now;
  }, 50);
  b.kill = () => { b.mode = 'die'; if (DEV) room.send('skip', { die: true }); };
  b.stop = () => clearInterval(b.timer);
  return b;
}
const PY = 633, FR = 34;
const me = (r) => r.state.players.get(r.sessionId);
const DEATH_MS = DEV ? 6000 : 40000;


const seaBot = (r) => {
  const b = bot(r);
  r.onMessage('spawn', (m) => { b.spawn = m; b.t0 = Date.now(); b.sent = 0; });
  return b;
};
const c = new Client(url);
const r = await c.joinOrCreate('sea', { name: 'Nemo' });
const B = seaBot(r);
r.send('swim', {});
const end = Date.now() + Number(process.env.SECS || 90) * 1000;
let ek = 0; r.onMessage("emote", () => {}); setInterval(() => r.send("emote", { k: (ek++ % 2) ? 4 : 5 }), 2500);
setInterval(() => { const p = me(r); if (p && !p.alive) { B.spawn = null; r.send('swim', {}); } if (Date.now() > end) process.exit(0); }, 1000);
