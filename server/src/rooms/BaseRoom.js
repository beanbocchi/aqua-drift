import { Room, matchMaker } from '@colyseus/core';
import { RunState, Player, Boss } from '../state.js';
import {
  MAX_CHARGES, START_CHARGES, CHARGE_EVERY, TROLL_COOLDOWN, COUNTDOWN_MS, RECONNECT_S,
  NAME_MAX, CHAT_MAX, AVATARS, AFK_MS, AUTO_START_S, MODES, TARGETS, trollById, REPEAT_MS, BEHIND_DIST, BEHIND_EVERY,
} from '../../../shared/duel.js';

export const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
export const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

export class BaseRoom extends Room {
  mode = 'duel';
  trolls = true;
  state = new RunState();
  extra = new Map();

  messages = {
    ready: (c, m) => this.setReady(c, !!(m && m.ready)),
    chat: (c, m) => this.chat(c, m && m.text),
    nudge: (c) => this.lobbyNudge(c),
    pos: (c, m) => this.pos(c, m),
    dead: (c, m) => this.dead(c, m),
    troll: (c, m) => this.troll(c, m && m.kind),
    target: (c, m) => this.setTargeting(c, m && m.mode),
    bossHit: (c, m) => this.bossHit(c, m),
    virus: (c, m) => this.virus(c, m),
    ...(process.env.AQUA_DEV === '1' && { skip: (c, m) => this.skip(c.sessionId, m) }),
  };

  get cfg() { return MODES[this.mode]; }

  onCreate(options) {
    this.maxClients = this.cfg.max;
    this.state.mode = this.mode;
    this.state.boss = new Boss();
    this.state.code = clean(options.code, 8).toUpperCase();
    this.clock.setInterval(() => this.everySecond(), 1000);
    this.clock.setInterval(() => this.tick(0.05), 50);
    if (!this.state.code) {
      this.setMetadata({ ...this.metadata, quick: true });
      this.clock.setInterval(() => this.mergeQuick(), 2000);
    }
  }

  async mergeQuick() {
    if (this.clients.length !== 1 || this.state.phase !== 'lobby') return;
    const rooms = await matchMaker.query({ name: this.roomName });
    const other = rooms.find((r) => r.roomId < this.roomId && r.clients >= 1 && r.clients < r.maxClients && !r.locked && r.metadata && r.metadata.quick);
    if (other && this.clients.length === 1) this.clients[0].send('moveTo', { roomId: other.roomId });
  }

  onJoin(client, options) {
    const taken = [...this.state.players.values()].map((p) => p.avatar);
    let avatar = num(options.avatar, 0, AVATARS - 1) | 0;
    if (taken.includes(avatar)) avatar = [...Array(AVATARS).keys()].find((a) => !taken.includes(a)) ?? avatar;
    const p = new Player({ name: clean(options.name, NAME_MAX) || 'Guest', avatar });
    this.state.players.set(client.sessionId, p);
    this.extra.set(client.sessionId, { nextCharge: CHARGE_EVERY, lastTroll: 0, lastChat: 0, lastNudge: 0, lastPos: 0, lastHit: 0, attacker: null, got: {}, behind: 0 });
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
    const id = client.sessionId;
    const p = this.state.players.get(id);
    if (!p) return;
    this.system(`${p.name} has signed out.`);
    const live = this.state.phase === 'play' || this.state.phase === 'countdown';
    if (live && p.alive) this.eliminate(id, 'forfeit');
    this.state.players.delete(id);
    this.extra.delete(id);
    if (this.state.phase === 'countdown' && this.state.players.size < this.cfg.min) this.abortCountdown();
    if (live) this.checkEnd();
    else if (this.state.phase !== 'over') this.toLobby();
  }

  system(text) { this.broadcast('chat', { system: true, text }); }
  others(id) { return this.clients.filter((c) => c.sessionId !== id); }
  clientOf(id) { return this.clients.find((c) => c.sessionId === id); }
  alive() { return [...this.state.players].filter(([, p]) => p.alive); }

  everySecond() {
    const s = this.state;
    if (s.phase === 'play') { this.checkAfk(); if (this.trolls) this.catchUp(); }
    if (s.phase === 'lobby' && !s.code && this.cfg.max > 2) {
      const n = s.players.size;
      if (n >= Math.max(2, this.cfg.min)) {
        s.startIn = s.startIn ? s.startIn - 1 : AUTO_START_S;
        if (s.startIn === 0) this.start();
      } else s.startIn = 0;
    }
  }

  tick() {}

  catchUp() {
    const alive = this.alive();
    if (alive.length < 2) return;
    const lead = Math.max(...alive.map(([, p]) => p.dist));
    for (const [id, p] of alive) {
      const e = this.extra.get(id);
      if (lead - p.dist < BEHIND_DIST) { e.behind = 0; continue; }
      if (++e.behind >= BEHIND_EVERY) {
        e.behind = 0;
        if (p.charges < MAX_CHARGES) p.charges++;
      }
    }
  }

  checkAfk() {
    const now = Date.now();
    for (const [id, p] of this.state.players) {
      const e = this.extra.get(id);
      if (p.alive && p.connected && now - e.lastPos > AFK_MS) {
        this.eliminate(id, 'afk');
        this.checkEnd();
      }
    }
  }

  setReady(client, ready) {
    const s = this.state;
    const p = s.players.get(client.sessionId);
    if (!p || (s.phase !== 'lobby' && s.phase !== 'over')) return;
    if (s.phase === 'over') this.toLobby();
    p.ready = ready;
    const all = [...s.players.values()];
    if (all.length >= this.cfg.min && all.every((q) => q.ready && q.connected)) this.start();
  }

  toLobby() {
    const s = this.state;
    s.phase = 'lobby';
    s.winner = '';
    s.reason = '';
    s.startIn = 0;
    for (const p of s.players.values()) p.ready = false;
    this.unlock();
  }

  startZone() { return 0; }

  start() {
    const s = this.state;
    s.phase = 'countdown';
    s.round++;
    s.seed = (Math.random() * 0x7fffffff) | 0;
    s.winner = '';
    s.reason = '';
    s.startIn = 0;
    s.storm = 1;
    this.stormT = 0;
    const zone = this.startZone();
    for (const [id, p] of s.players) {
      Object.assign(p, {
        ready: false, alive: true, x: 0, y: 0, cam: 0, score: 0, dist: 0, air: 100, zone,
        charges: START_CHARGES, place: 0, kos: 0, respawn: 0, energy: 0,
      });
      Object.assign(this.extra.get(id), { nextCharge: CHARGE_EVERY, lastTroll: 0, lastPos: Date.now() + COUNTDOWN_MS, attacker: null, got: {}, behind: 0 });
    }
    this.onStart(zone);
    this.lock();
    this.broadcast('countdown', { ms: COUNTDOWN_MS, seed: s.seed, zone });
    this.countdown = this.clock.setTimeout(() => { this.countdown = null; s.phase = 'play'; }, COUNTDOWN_MS);
  }

  onStart() {}

  abortCountdown() {
    if (this.countdown) { this.countdown.clear(); this.countdown = null; }
    this.toLobby();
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
    for (const c of this.others(client.sessionId)) c.send('trolled', { kind: 'nudge', from: p.name });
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
    if (m && typeof m.score === 'number') p.score = num(m.score, 0, 4e9) | 0;
    if (m && typeof m.dist === 'number') p.dist = num(m.dist, 0, 1e7);
    this.eliminate(client.sessionId, clean(m && m.reason, 20) || 'crash');
    this.checkEnd();
  }

  eliminate(id, reason) {
    const p = this.state.players.get(id);
    if (!p || !p.alive) return;
    p.place = this.alive().length;
    p.alive = false;
    this.lastReason = reason;
    this.onEliminated(id, p, reason);
  }

  onEliminated() {}

  checkEnd() {
    if (this.state.phase !== 'play' && this.state.phase !== 'countdown') return;
    const alive = this.alive();
    if (alive.length > 1) return;
    const [wid, w] = alive[0] || [];
    if (w) w.place = 1;
    this.finish(wid || '', this.lastReason || 'crash');
  }

  finish(winner, reason) {
    const s = this.state;
    if (s.phase === 'over') return;
    if (this.countdown) { this.countdown.clear(); this.countdown = null; }
    s.phase = 'over';
    s.winner = winner;
    s.reason = reason;
    s.boss.active = false;
    const w = s.players.get(winner);
    if (w) { w.wins++; this.system(`${w.name} wins round ${s.round}!`); }
    for (const p of s.players.values()) p.ready = false;
    this.unlock();
  }

  setTargeting(client, mode) {
    const p = this.state.players.get(client.sessionId);
    if (p && TARGETS.some((t) => t.id === mode)) p.targeting = mode;
  }

  pickTarget(id) {
    const others = this.alive().filter(([k]) => k !== id);
    return others[(Math.random() * others.length) | 0]?.[0];
  }

  troll(client, kind) {
    const T = trollById(kind);
    const id = client.sessionId;
    const p = this.state.players.get(id);
    const e = this.extra.get(id);
    if (!this.trolls || !T || !p || this.state.phase !== 'play' || !p.alive) return;
    const now = Date.now();
    const target = this.pickTarget(id);
    const victim = target && this.state.players.get(target);
    const ve = target && this.extra.get(target);
    if (ve && now - (ve.got[kind] || 0) < REPEAT_MS) { client.send('trollDenied', { kind, why: 'repeat', to: victim.name }); return; }
    if (!target || p.charges < T.cost || now - e.lastTroll < TROLL_COOLDOWN) { client.send('trollDenied', { kind }); return; }
    ve.got[kind] = now;
    p.charges -= T.cost;
    e.lastTroll = now;
    ve.attacker = { id, t: now };
    this.clientOf(target)?.send('trolled', { kind, from: p.name });
    client.send('trollSent', { kind, to: victim.name });
  }

  bossHit() {}
  virus() {}
  skip() {}
}
