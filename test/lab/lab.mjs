// Network lab: a local game server, simulated links (lag, jitter, spikes, stalls) and headless players
// that measure what a player would feel: snaps after corrections, slow resims, late confirmations.
import { spawn } from 'node:child_process';
import net from 'node:net';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { Client } from '@colyseus/sdk';
import { TICK_MS, SEND_EVERY, packBatch } from '../../shared/netcode.js';
import { SIM_W } from '../../shared/run.js';
import { PADDLE_Y } from '../../src/config.js';

export const ROOT = resolve(import.meta.dirname, '../..');
const TMP = (process.env.CLAUDE_JOB_DIR ? process.env.CLAUDE_JOB_DIR + '/tmp' : '/tmp');
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function until(fn, ms = 20000, what = '') {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error(`timeout: ${what || fn}`); await wait(25); }
}

// ---------- Numbers ----------

/** Collects samples; `sum()` gives count, mean, p50, p95, max. */
export function stat() {
  const v = [];
  return {
    add(x) { if (Number.isFinite(x)) v.push(x); },
    get n() { return v.length; },
    raw: () => v,
    sum() {
      if (!v.length) return { n: 0, mean: 0, p50: 0, p95: 0, max: 0 };
      const s = [...v].sort((a, b) => a - b), at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
      return { n: s.length, mean: s.reduce((a, b) => a + b, 0) / s.length, p50: at(0.5), p95: at(0.95), max: s[s.length - 1] };
    },
  };
}

// ---------- Server ----------

/** A local game server in its own process (env LAB_SERVER: another checkout's server dir, for A/B runs). `stats()` reads /stats; `cpu()` is CPU ms used so far. */
export async function startServer({ port = 6890, env = {} } = {}) {
  const p = spawn(process.execPath, ['src/index.js'], {
    cwd: process.env.LAB_SERVER || resolve(ROOT, 'server'), env: { ...process.env, PORT: String(port), AQUA_STATS: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  p.stdout.on('data', (d) => { log += d; });
  p.stderr.on('data', (d) => { log += d; });
  process.on('exit', () => p.kill());
  await until(() => log.includes('server on') || p.exitCode !== null, 15000, `server start on :${port}`);
  if (p.exitCode !== null) throw new Error('server exited:\n' + log);
  const url = `http://localhost:${port}`;
  return {
    url, pid: p.pid,
    log: () => log,
    stats: (reset = false) => fetch(`${url}/stats${reset ? '?reset=1' : ''}`).then((r) => r.json()),
    cpu: () => { const f = readFileSync(`/proc/${p.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (Number(f[11]) + Number(f[12])) * 10; },
    stop: () => new Promise((r) => { if (p.exitCode !== null) return r(); p.once('exit', r); p.kill('SIGTERM'); }),
  };
}

// ---------- Links ----------

/**
 * One direction of a connection. TCP keeps order, so a late message holds back the ones behind it.
 * lag: base one-way ms; jitter: up to this much extra, random per message; spike: extra ms every ~spikeEvery ms (a lost packet's resend).
 */
export function link({ lag = 0, jitter = 0, spike = 0, spikeEvery = 0 } = {}) {
  let last = 0, nextSpike = spikeEvery ? Date.now() + spikeEvery * Math.random() : Infinity, timer = null;
  const q = [];
  // One queue drained by one timer: separate setTimeouts due at the same moment can fire out of order.
  const drain = () => {
    timer = null;
    while (q.length && q[0][0] <= Date.now()) q.shift()[1]();
    if (q.length) timer = setTimeout(drain, Math.max(0, q[0][0] - Date.now()));
  };
  return {
    pass(fn) {
      const now = Date.now();
      let at = now + lag + Math.random() * jitter;
      if (now >= nextSpike) { at += spike; nextSpike = now + spikeEvery * (0.5 + Math.random()); }
      at = Math.max(at, last);
      last = at;
      q.push([at, fn]);
      if (!timer) timer = setTimeout(drain, Math.max(0, at - now));
    },
  };
}
const direct = { pass: (fn) => fn() };

/** Join (or create) a match room through simulated links. Messages in both directions go through them. */
/** A match room by code, or the open sea (kind 'sea', code ignored). */
export async function join(url, code, { name = 'Bot', breed = 'electra', create = false, up = direct, down = direct, tab = '', kind = 'match' } = {}) {
  const c = new Client(url);
  const opts = { code, name, breed, tab };
  const room = await (kind === 'sea' ? c.joinOrCreate('sea', opts) : create ? c.create('match', opts) : c.join('match', opts));
  const send = room.send.bind(room);
  room.send = (t, m) => up.pass(() => { try { send(t, m); } catch { /* closed */ } });
  const on = room.onMessage.bind(room);
  room.on = (t, h) => on(t, (m) => down.pass(() => h(m)));
  for (const k of ['chat', 'nudged', 'emote', 'moveTo', 'ko', 'snap', 'world', 'ev', 'vin', 'tev', 'tsnap', 'tworld', 'fin', 'run', 'clk']) on(k, () => {});
  return room;
}

/** A TCP pass-through to the server whose cut(ms) drops every connection and refuses new ones for ms, like a phone losing signal. */
export function cutter(url) {
  const target = new URL(url), socks = new Set();
  let downUntil = 0;
  const srv = net.createServer((a) => {
    if (Date.now() < downUntil) { a.destroy(); return; }
    const b = net.connect(Number(target.port), target.hostname);
    socks.add(a); socks.add(b);
    a.pipe(b); b.pipe(a);
    const end = () => { a.destroy(); b.destroy(); socks.delete(a); socks.delete(b); };
    for (const s of [a, b]) { s.on('close', end); s.on('error', end); }
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({
    url: `http://127.0.0.1:${srv.address().port}`,
    cut: (ms = 0) => { downUntil = Date.now() + ms; for (const s of socks) s.destroy(); },
    close: () => { for (const s of socks) s.destroy(); srv.close(); },
  })));
}

export const roomCode = (p = 'Q') => p + Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[(Math.random() * 32) | 0]).join('');

/** Everyone votes the mode and readies up; resolves when the round is playing. */
export async function startRound(rooms, mode, map = 0) {
  await until(() => rooms[0].state.players?.size === rooms.length, 10000, 'players in room');
  for (const r of rooms) { r.send('vote', { mode, map }); r.send('ready', { on: true }); }
  await until(() => rooms[0].state.phase === 'play', 30000, 'round start');
}

// ---------- Headless co-op client ----------

let bundling = null;
/** The real client sim and rollback netcode, built once for node (DOM-only modules stubbed). */
export function clientBundle() { return (bundling ||= buildClient()); }
async function buildClient() {
  const out = resolve(TMP, `lab-client-${process.pid}.mjs`);
  const STUB = /\/(audio|narrator|toast|achievements|effects|view)\.js$/;
  await build({
    stdin: {
      contents: `export { G, freshWorld, slotOf } from './src/state.js';
export { resetRun, initSlots } from './src/game.js';
export { rbStart, rbFrames, rbSettle, rbStep, rbCheck, rbEvent, rbReset, rb, rbConfirmed } from './src/net/rollback.js';
export { clockFix } from './src/net/clock.js';`,
      resolveDir: ROOT,
    },
    bundle: true, platform: 'node', format: 'esm', outfile: out, define: { localStorage: 'undefined' }, logLevel: 'error',
    plugins: [{ name: 'headless', setup(b) { b.onResolve({ filter: STUB }, (a) => (a.importer.includes('/sim/stubs/') ? null : { path: resolve(ROOT, 'src/sim/stubs', a.path.match(STUB)[1] + '.js') })); } }],
  });
  return pathToFileURL(out).href;
}

/** Chase the landing spot of your own fish, launch, and press the ability now and then. */
export function chaseBot(c, t) {
  const G = c.G, s = G.slots[G.me], live = s === G.slot ? G : s, f = live && live.fishes[0];
  if (f && f.launched && f.vy > 0) {
    let x = f.x + f.vx * (PADDLE_Y - f.r - f.y) / f.vy - G.camX;
    for (let i = 0; i < 6; i++) x = x < f.r ? 2 * f.r - x : x > SIM_W - f.r ? 2 * (SIM_W - f.r) - x : x;
    c.want = x;
  }
  return { dir: 0, drag: 1, px: Math.round(c.want ?? SIM_W / 2), py: 300, moved: t % 7 === 0 ? 1 : 0, launch: t % 40 === 0 ? 1 : 0, dec: 0, acc: 0, ab: t % 240 === 60 ? 1 : 0 };
}

/**
 * A co-op player running the real rollback client, like a browser tab at ~60 fps.
 * stalls: [[atSec, forSec]] when the tab is hidden (no frames, no inputs; messages still arrive).
 * oneWay: ms the run message took to arrive, taken off the clock as the real client does with half its best ping.
 * Measures: rbMs (time of the frame's rollback = a hitch), depth (ticks resimulated), jumps of fish and thumbs at the shown tick
 * after each correction (own fish and thumb, teammates' fish and thumbs), finGap (ms between confirmed batches), confirmMs (input to confirmation).
 */
export async function coopClient(room, tag, { stalls = [], bot = chaseBot, oneWay = 0 } = {}) {
  const m = await import(`${await clientBundle()}?${tag}`);
  const G = m.G, sent = new Map();
  const met = { rbMs: stat(), depth: stat(), ownFish: stat(), ownThumb: stat(), mateFish: stat(), mateThumb: stat(), finGap: stat(), confirmMs: stat(), frameTicks: stat(), desync: 0, resets: 0, fins: 0, drops: 0, backMs: 0, holes: 0 };
  const c = { m, G, met, run: null, t0: 0, lastFin: 0, want: null, fresh: false };
  const live = (s) => (s === G.slot ? G : s);
  const offs = [];
  const shot = () => G.slots.map((s) => { const L = live(s), f = L.fishes[0]; return f ? [f.x, f.y, L.paddle.x] : [NaN, NaN, L.paddle.x]; });
  room.on('run', (r) => {
    Object.assign(G, m.freshWorld());
    G.mode = r.mode; G.replay = true;
    m.resetRun(r.seed, r.zone, r.map);
    G.state = 'play'; G.spectate = false; G.duelHold = r.ms / 1000;
    G.me = r.me;
    m.initSlots(r.slots, r.ms / 1000);
    m.rbStart();
    c.run = r; c.t0 = performance.now() - oneWay; offs.length = 0;
  });
  // The client's clock, as session.js keeps it: the server's tick once a second, and never ahead of our own world.
  room.on('clk', (k) => { if (c.run) c.t0 -= m.clockFix(offs, k.t + oneWay / TICK_MS - (performance.now() - c.t0) / TICK_MS) * TICK_MS; });
  room.on('fin', (f) => {
    const now = performance.now();
    if (c.lastFin) met.finGap.add(now - c.lastFin);
    c.lastFin = now; met.fins++;
    for (let t = f.t; t < f.t + 600; t++) { const at = sent.get(t); if (at === undefined) break; met.confirmMs.add(now - at); sent.delete(t); }
    if (m.rbFrames(f.t, f.f)) c.fresh = true;
  });
  const settle = () => {
    if (!c.fresh) return;
    c.fresh = false;
    const a = shot(), d = G.tick - m.rbConfirmed(), t0 = performance.now();
    const holes = m.rb.holes;
    if (!m.rbSettle()) { if (m.rb.holes > holes) met.holes++; else met.desync++; room.send('resync', {}); }
    met.rbMs.add(performance.now() - t0);
    met.depth.add(d);
    shot().forEach((p, k) => {
      const q = a[k], fj = Math.hypot(p[0] - q[0], p[1] - q[1]), tj = Math.abs(p[2] - q[2]);
      if (k === G.me) { met.ownFish.add(fj); met.ownThumb.add(tj); } else { met.mateFish.add(fj); met.mateThumb.add(tj); }
    });
  };
  room.on('tev', (e) => m.rbEvent(e));
  room.on('tsnap', (s) => { if (!m.rbCheck(s)) { met.desync++; room.send('resync', {}); } });
  room.on('tworld', (w) => { met.resets++; m.rbReset(w.s); });
  // As session.js: after a dropped connection comes back, ask for the team world.
  room.onDrop(() => { met.drops++; c.dropAt = performance.now(); });
  room.onReconnect(() => { met.backMs = Math.round(performance.now() - c.dropAt); room.send('resync', {}); });
  let pend = [], pendN = 0;
  c.timer = setInterval(() => {
    if (!c.run || !m.rb.on) return;
    const sec = (performance.now() - c.t0) / 1000;
    if (stalls.some(([at, len]) => sec >= at && sec < at + len)) return;
    let want = Math.floor((performance.now() - c.t0) / TICK_MS);
    if (G.tick > want + 1) { c.t0 -= (G.tick - want) * TICK_MS; want = G.tick; }
    if (G.tick < want) settle();
    let n = 0;
    for (; n < 12 && G.tick < want; n++) {
      const t = G.tick, i = bot(c, t);
      if (!pend.length) pendN = t;
      pend.push(i);
      sent.set(t, performance.now());
      m.rbStep(i);
      if (pend.length >= SEND_EVERY) { room.send('in', { n: pendN, d: packBatch(pend) }); pend = []; }
    }
    if (n) met.frameTicks.add(n);
  }, 16);
  c.stop = () => clearInterval(c.timer);
  return c;
}

// ---------- Cheap players (no client sim) ----------

/** Sends a plausible input stream on time, following its own fish from the synced state. Enough to load a server. */
export function drone(room, { stalls = [] } = {}) {
  const d = { t0: 0, sent: 0, gaps: stat(), last: 0 };
  room.on('run', () => { d.t0 = Date.now(); d.sent = 0; });
  room.on('vin', () => { const now = Date.now(); if (d.last) d.gaps.add(now - d.last); d.last = now; });
  d.timer = setInterval(() => {
    if (!d.t0 || (room.state.phase !== 'play' && room.state.phase !== 'countdown')) return;
    const sec = (Date.now() - d.t0) / 1000;
    if (stalls.some(([at, len]) => sec >= at && sec < at + len)) return;
    const now = Math.floor((Date.now() - d.t0) / TICK_MS);
    if (now <= d.sent) return;
    const p = room.state.players.get(room.sessionId);
    const px = p ? Math.round(p.x - p.cam) : SIM_W / 2;
    const list = Array.from({ length: Math.min(60, now - d.sent) }, () => ({ dir: 0, drag: 1, px, py: 300, moved: 0, launch: 1, dec: 0, acc: 0, ab: 0 }));
    room.send('in', { n: d.sent, d: packBatch(list) });
    d.sent += list.length;
  }, 50);
  d.stop = () => clearInterval(d.timer);
  return d;
}
