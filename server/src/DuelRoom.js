import { Room, matchMaker } from '@colyseus/core';
import { DuelState, Player } from './state.js';
import {
  MAX_CHARGES, START_CHARGES, CHARGE_EVERY, TROLL_COOLDOWN, COUNTDOWN_MS, RECONNECT_S,
  NAME_MAX, CHAT_MAX, AVATARS, AFK_MS, trollById,
} from '../../shared/duel.js';

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

export class DuelRoom extends Room {
  maxClients = 2;
  state = new DuelState();
  extra = new Map();

  messages = {
    ready: (c, m) => this.setReady(c, !!(m && m.ready)),
    chat: (c, m) => this.chat(c, m && m.text),
    nudge: (c) => this.lobbyNudge(c),
    pos: (c, m) => this.pos(c, m),
    dead: (c, m) => this.dead(c, m),
    troll: (c, m) => this.troll(c, m && m.kind),
  };

  onCreate(options) {
    this.state.code = clean(options.code, 8).toUpperCase();
    this.clock.setInterval(() => this.checkAfk(), 2000);
    if (this.state.code) return;
    this.setMetadata({ ...this.metadata, quick: true });
    this.clock.setInterval(() => this.mergeQuick(), 2000);
  }

  async mergeQuick() {
    if (this.clients.length !== 1 || this.state.phase !== 'lobby') return;
    const rooms = await matchMaker.query({ name: 'duel' });
    const other = rooms.find((r) => r.roomId < this.roomId && r.clients === 1 && !r.locked && r.metadata && r.metadata.quick);
    if (other && this.clients.length === 1) this.clients[0].send('moveTo', { roomId: other.roomId });
  }

  onJoin(client, options) {
    const taken = [...this.state.players.values()].map((p) => p.avatar);
    let avatar = num(options.avatar, 0, AVATARS - 1) | 0;
    if (taken.includes(avatar)) avatar = [...Array(AVATARS).keys()].find((a) => !taken.includes(a)) ?? 0;
    const p = new Player({ name: clean(options.name, NAME_MAX) || 'Guest', avatar });
    this.state.players.set(client.sessionId, p);
    this.extra.set(client.sessionId, { nextCharge: CHARGE_EVERY, lastTroll: 0, lastChat: 0, lastNudge: 0 });
    this.system(`${p.name} has signed in.`);
    if (this.state.phase === 'over') this.toLobby();
  }

  onDrop(client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = false;
    this.allowReconnection(client, this.state.phase === 'lobby' ? 3 : RECONNECT_S);
  }

  onReconnect(client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = true;
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    this.system(`${p.name} has signed out.`);
    const playing = this.state.phase === 'play' || this.state.phase === 'countdown';
    this.state.players.delete(client.sessionId);
    this.extra.delete(client.sessionId);
    if (this.countdown) { this.countdown.clear(); this.countdown = null; }
    if (playing) {
      const [other] = this.state.players.keys();
      this.finish(other || '', 'forfeit');
    } else this.toLobby();
  }

  checkAfk() {
    if (this.state.phase !== 'play') return;
    const now = Date.now();
    for (const [id, p] of this.state.players) {
      const e = this.extra.get(id);
      if (p.alive && p.connected && now - e.lastPos > AFK_MS) {
        p.alive = false;
        const other = [...this.state.players.keys()].find((k) => k !== id);
        this.finish(other || '', 'afk');
        return;
      }
    }
  }

  system(text) { this.broadcast('chat', { system: true, text }); }

  others(client) { return this.clients.filter((c) => c.sessionId !== client.sessionId); }

  setReady(client, ready) {
    const p = this.state.players.get(client.sessionId);
    if (!p || (this.state.phase !== 'lobby' && this.state.phase !== 'over')) return;
    if (this.state.phase === 'over') this.toLobby();
    p.ready = ready;
    const all = [...this.state.players.values()];
    if (all.length === 2 && all.every((q) => q.ready && q.connected)) this.start();
  }

  toLobby() {
    this.state.phase = 'lobby';
    this.state.winner = '';
    this.state.reason = '';
    for (const p of this.state.players.values()) p.ready = false;
    this.unlock();
  }

  start() {
    const s = this.state;
    s.phase = 'countdown';
    s.round++;
    s.seed = (Math.random() * 0xffffffff) >>> 0;
    s.winner = '';
    s.reason = '';
    for (const [id, p] of s.players) {
      Object.assign(p, { ready: false, alive: true, x: 0, y: 0, cam: 0, score: 0, dist: 0, air: 100, zone: 0, charges: START_CHARGES });
      Object.assign(this.extra.get(id), { nextCharge: CHARGE_EVERY, lastTroll: 0, lastPos: Date.now() + COUNTDOWN_MS });
    }
    this.lock();
    this.broadcast('countdown', { ms: COUNTDOWN_MS, seed: s.seed });
    this.countdown = this.clock.setTimeout(() => { this.countdown = null; s.phase = 'play'; }, COUNTDOWN_MS);
  }

  chat(client, text) {
    const p = this.state.players.get(client.sessionId);
    const e = this.extra.get(client.sessionId);
    const msg = clean(text, CHAT_MAX);
    if (!p || !msg || Date.now() - e.lastChat < 400) return;
    e.lastChat = Date.now();
    this.broadcast('chat', { from: client.sessionId, name: p.name, text: msg });
  }

  lobbyNudge(client) {
    const p = this.state.players.get(client.sessionId);
    const e = this.extra.get(client.sessionId);
    if (!p || this.state.phase === 'play' || Date.now() - e.lastNudge < 3000) return;
    e.lastNudge = Date.now();
    for (const c of this.others(client)) c.send('trolled', { kind: 'nudge', from: p.name });
    this.system(`${p.name} just sent a nudge!`);
  }

  pos(client, m) {
    const p = this.state.players.get(client.sessionId);
    if (!p || !m || this.state.phase !== 'play' || !p.alive) return;
    p.x = num(m.x, -1e7, 1e7);
    p.y = num(m.y, -2000, 3000);
    p.face = m.face < 0 ? -1 : 1;
    p.tilt = num(m.tilt, -2, 2);
    p.cam = num(m.cam, 0, 1e7);
    p.score = num(m.score, 0, 4e9) | 0;
    p.dist = num(m.dist, 0, 1e7);
    p.air = num(m.air, 0, 100) | 0;
    p.zone = num(m.zone, 0, 255) | 0;
    const e = this.extra.get(client.sessionId);
    e.lastPos = Date.now();
    while (p.score >= e.nextCharge) {
      e.nextCharge += CHARGE_EVERY;
      if (p.charges < MAX_CHARGES) p.charges++;
    }
  }

  dead(client, m) {
    const p = this.state.players.get(client.sessionId);
    if (!p || this.state.phase !== 'play' || !p.alive) return;
    p.alive = false;
    if (m) { p.score = num(m.score, 0, 4e9) | 0; p.dist = num(m.dist, 0, 1e7); }
    const other = [...this.state.players.keys()].find((id) => id !== client.sessionId);
    this.finish(other || '', clean(m && m.reason, 20) || 'crash');
  }

  finish(winner, reason) {
    const s = this.state;
    if (s.phase === 'over') return;
    s.phase = 'over';
    s.winner = winner;
    s.reason = reason;
    const w = s.players.get(winner);
    if (w) { w.wins++; this.system(`${w.name} wins round ${s.round}!`); }
    for (const p of s.players.values()) p.ready = false;
    this.unlock();
  }

  troll(client, kind) {
    const T = trollById(kind);
    const p = this.state.players.get(client.sessionId);
    const e = this.extra.get(client.sessionId);
    if (!T || !p || this.state.phase !== 'play' || !p.alive) return;
    const now = Date.now();
    if (p.charges < T.cost || now - e.lastTroll < TROLL_COOLDOWN) { client.send('trollDenied', { kind }); return; }
    p.charges -= T.cost;
    e.lastTroll = now;
    for (const c of this.others(client)) c.send('trolled', { kind, from: p.name });
    client.send('trollSent', { kind });
  }
}
