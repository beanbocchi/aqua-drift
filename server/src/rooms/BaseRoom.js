import { Room, matchMaker } from '@colyseus/core';
import { RunState, Player, Boss } from '../state.js';
import {
  MAX_CHARGES, START_CHARGES, CHARGE_EVERY, TROLL_COOLDOWN, COUNTDOWN_MS, RECONNECT_S,
  NAME_MAX, CHAT_MAX, AVATARS, AFK_MS, AUTO_START_S, MODES, TARGETS, trollById, REPEAT_MS, BEHIND_DIST, BEHIND_EVERY,
} from '../../../shared/duel.js';
import { TICK_MS, LEAD, LAG, EV_DELAY, SNAP_EVERY, unpackBatch, idleInput } from '../../../shared/netcode.js';
import { BREEDS, SKINS } from '../../../shared/run.js';
import { createWorld, stepWorld, worldEvent, worldSummary, worldSnapshot, worldInfo } from '../../sim/sim.mjs';

export const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
export const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
export const DEV = process.env.AQUA_DEV === '1';

const EMOTES = 6, NUDGE = 5, NUDGE_RANGE = 1400;

export class BaseRoom extends Room {
  mode = 'royale';
  trolls = true;
  state = new RunState();
  extra = new Map();
  hits = [];
  bricks = [];
  calls = [];
  shareRange = Infinity;

  messages = {
    ready: (c, m) => this.setReady(c, !!(m && m.ready)),
    chat: (c, m) => this.chat(c, m && m.text),
    nudge: (c) => this.lobbyNudge(c),
    in: (c, m) => this.input(c, m),
    resync: (c, m) => this.resync(c, m),
    troll: (c, m) => this.troll(c, m && m.kind),
    target: (c, m) => this.setTargeting(c, m && m.mode),
    fish: (c, m) => this.setBreed(c, m && m.breed),
    skin: (c, m) => { const p = this.state.players.get(c.sessionId); if (p && SKINS.includes(m && m.skin)) p.skin = m.skin; },
    virus: (c, m) => this.virus(c, m),
    emote: (c, m) => this.emote(c.sessionId, m && m.k),
    ...(DEV && { skip: (c, m) => this.skip(c.sessionId, m || {}) }),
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
    const p = new Player({ name: clean(options.name, NAME_MAX) || 'Guest', avatar, breed: BREEDS.includes(options.breed) ? options.breed : 'electra', skin: SKINS.includes(options.skin) ? options.skin : 'classic' });
    this.state.players.set(client.sessionId, p);
    this.extra.set(client.sessionId, { nextCharge: CHARGE_EVERY, lastTroll: 0, lastChat: 0, lastNudge: 0, attacker: null, got: {}, behind: 0, w: null });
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
  running() { return this.state.phase === 'play' || this.state.phase === 'countdown'; }
  expected(e) { return Math.floor((Date.now() - ((e && e.t0) || this.t0)) / TICK_MS); }

  // ---------- Worlds ----------

  input(client, m) {
    const e = this.extra.get(client.sessionId);
    if (!e || !e.w || !this.running() || !m || typeof m.n !== 'number') return;
    const list = unpackBatch(m.d);
    const n0 = m.n | 0;
    for (let j = 0; j < list.length; j++) {
      const t = n0 + j;
      if (t >= e.w.s.tick && e.buf.size < 480) e.buf.set(t, list[j]);
    }
    if (list.length) e.lastIn = Date.now();
    this.advance(client.sessionId, false);
  }

  /** Step a world through every buffered input it has reached, then catch it up if it fell too far behind. */
  advance(id, catchUp) {
    const e = this.extra.get(id);
    const w = e && e.w;
    if (!w) return;
    const limit = this.expected(e) + LEAD;
    const batch = [];
    let t = w.s.tick;
    while (t < limit && e.buf.has(t)) {
      e.last = e.buf.get(t);
      e.buf.delete(t);
      batch.push(e.last);
      t++;
    }
    if (catchUp) {
      const behind = this.expected(e) - LAG;
      if (t < behind) {
        while (t < behind) {
          if (e.buf.has(t)) e.last = e.buf.get(t);
          batch.push(e.buf.has(t) ? e.last : idleInput(e.last));
          e.buf.delete(t);
          t++;
        }
      }
    }
    if (!batch.length) return;
    stepWorld(w, batch);
    for (const k of e.buf.keys()) if (k < t) e.buf.delete(k);
    this.afterStep(id, e);
  }

  afterStep(id, e) {
    const w = e.w;
    if (this.hits.length) {
      const hits = this.hits;
      this.hits = [];
      for (const [hid, i, z] of hits) this.worldBossHit(hid, i, z);
    }
    if (this.calls.length) {
      const calls = this.calls;
      this.calls = [];
      for (const fn of calls) fn();
    }
    if (this.bricks.length) {
      const bricks = this.bricks;
      this.bricks = [];
      for (const [bid, oid, hp, cam, cy] of bricks) this.shareBrick(bid, oid, hp, cam, cy);
    }
    const p = this.state.players.get(id);
    if (p && !p.alive && e.reviveAt && w.s.tick >= e.reviveAt && !w.s.spectate) { p.alive = true; p.air = 100; e.reviveAt = 0; }
    if (w.dead && p && p.alive && this.state.phase === 'play') {
      const reason = w.dead;
      w.dead = '';
      this.eliminate(id, reason);
      this.checkEnd();
    } else if (w.dead && p && !p.alive) w.dead = '';
    if (w.s.tick - e.snapAt >= SNAP_EVERY && (p && (p.alive || this.mode === 'coop'))) {
      e.snapAt = w.s.tick;
      this.clientOf(id)?.send('snap', worldSummary(w));
    }
  }

  /** Schedule a world event a little ahead of the player's world so it lands on the same tick on both sides. */
  event(id, k, d = {}) {
    const e = this.extra.get(id);
    if (!e || !e.w) return;
    const ev = { t: e.w.s.tick + e.delay, k, d };
    worldEvent(e.w, ev);
    this.clientOf(id)?.send('ev', ev);
    return ev;
  }

  resync(client, m) {
    const e = this.extra.get(client.sessionId);
    if (!e || !e.w || !this.running()) return;
    if (m && typeof m.late === 'number') e.delay = Math.min(60, Math.max(e.delay, (m.late | 0) + EV_DELAY / 2));
    const now = Date.now();
    if (now - e.worldAt < 400) return;
    e.worldAt = now;
    e.snapAt = e.w.s.tick;
    client.send('world', { s: worldSnapshot(e.w) });
  }

  syncPlayers() {
    for (const [id, p] of this.state.players) {
      const e = this.extra.get(id);
      if (!e || !e.w) continue;
      const i = worldInfo(e.w);
      if (i.alive) {
        p.x = i.x; p.y = i.y; p.face = i.face < 0 ? -1 : 1; p.tilt = i.tilt;
        p.air = Math.round(i.air * 100);
      }
      p.cam = i.cam;
      p.tick = i.tick;
      p.t0 = e.tOff || 0;
      p.score = i.score;
      p.dist = i.dist;
      p.zone = i.zone;
      while (p.score >= e.nextCharge) {
        e.nextCharge += CHARGE_EVERY;
        if (p.charges < MAX_CHARGES && p.alive) p.charges++;
      }
      this.syncWorld(id, p, e, i);
    }
  }

  syncWorld() {}

  // ---------- Rounds ----------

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

  tick(dt) {
    if (!this.running()) return;
    for (const id of this.state.players.keys()) this.advance(id, true);
    this.syncPlayers();
    if (this.state.phase === 'play') this.onTick(dt);
  }

  onTick() {}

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
      if (p.alive && p.connected && now - e.lastIn > AFK_MS) {
        this.eliminate(id, 'afk');
        this.event(id, 'die');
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
    for (const e of this.extra.values()) e.w = null;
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
    this.t0 = Date.now();
    const zone = this.startZone();
    for (const [id, p] of s.players) {
      Object.assign(p, {
        ready: false, alive: true, x: 0, y: 0, cam: 0, score: 0, dist: 0, air: 100, zone,
        charges: START_CHARGES, place: 0, kos: 0, respawn: 0, energy: 0,
      });
      const w = createWorld(s.seed, this.mode, zone, COUNTDOWN_MS, p.breed);
      w.onBossHit = (i, z) => this.hits.push([id, i, z]);
      w.onBrick = (oid, hp, cam, cy) => this.bricks.push([id, oid, hp, cam, cy]);
      w.onUac = (z) => this.calls.push(() => this.worldUac(id, z));
      w.onRestorePt = () => this.calls.push(() => this.worldRestorePt(id));
      Object.assign(this.extra.get(id), {
        nextCharge: CHARGE_EVERY, lastTroll: 0, lastIn: Date.now() + COUNTDOWN_MS, attacker: null, got: {}, behind: 0,
        w, seed: s.seed, buf: new Map(), last: null, delay: EV_DELAY, snapAt: 0, worldAt: 0, reviveAt: 0, t0: this.t0, tOff: 0,
      });
    }
    this.onStart(zone);
    this.lock();
    const breeds = {};
    for (const [id, p] of s.players) breeds[id] = p.breed;
    this.broadcast('countdown', { ms: COUNTDOWN_MS, seed: s.seed, zone, breeds, ...this.countdownExtra() });
    this.countdown = this.clock.setTimeout(() => { this.countdown = null; s.phase = 'play'; }, COUNTDOWN_MS);
  }

  onStart() {}
  countdownExtra() { return {}; }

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

  /** Emotes float over your fish for everyone; the last one nudges swimmers near you. */
  emote(id, k) {
    const p = this.state.players.get(id), e = this.extra.get(id);
    if (!p || !e || !Number.isInteger(k) || k < 0 || k >= EMOTES) return;
    const now = Date.now();
    if (now - (e.emoteAt || 0) < 600 || (k === NUDGE && now - (e.nudgeAt || 0) < 5000)) return;
    e.emoteAt = now;
    this.broadcast('emote', { id, k }, { except: this.clientOf(id) });
    if (k !== NUDGE) return;
    e.nudgeAt = now;
    for (const [qid, q] of this.state.players) {
      if (qid !== id && q.connected && Math.abs(q.cam - p.cam) < NUDGE_RANGE) this.clientOf(qid)?.send('nudgedBy', { from: p.name });
    }
  }

  lobbyNudge(client) {
    const p = this.state.players.get(client.sessionId);
    const e = this.extra.get(client.sessionId);
    if (!p || this.state.phase === 'play' || Date.now() - e.lastNudge < 3000) return;
    e.lastNudge = Date.now();
    for (const c of this.others(client.sessionId)) c.send('nudged', { from: p.name });
    this.system(`${p.name} just sent a nudge!`);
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
    if (!this.running()) return;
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
    this.syncPlayers();
    s.phase = 'over';
    s.winner = winner;
    s.reason = reason;
    s.boss.active = false;
    const w = s.players.get(winner);
    if (w) { w.wins++; this.system(`${w.name} wins round ${s.round}!`); }
    for (const p of s.players.values()) p.ready = false;
    this.unlock();
  }

  setBreed(client, breed) {
    const p = this.state.players.get(client.sessionId);
    if (p && BREEDS.includes(breed) && !this.running()) p.breed = breed;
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
    this.event(target, 'troll', { kind, from: p.name });
    client.send('trollSent', { kind, to: victim.name });
  }

  skip(id, m) {
    if (!this.running()) return;
    if (m.die) this.event(id, 'die');
  }

  worldBossHit() {}
  worldUac() {}
  worldRestorePt() {}

  /** Course pieces are shared: a hit in one world lands in every other world on the same course. */
  shareBrick(id, oid, hp, cam, cy) {
    const seed = this.extra.get(id)?.seed;
    const d = Number.isFinite(cy) ? { id: oid, hp, cy } : { id: oid, hp };
    for (const [qid, e] of this.extra) {
      if (qid === id || !e.w || e.seed !== seed || Math.abs(e.w.s.camX - cam) > this.shareRange) continue;
      this.event(qid, 'brick', d);
    }
    this.mirror(id, 'brick', d);
  }

  /** Players without a world (Windows in Fish vs Windows) still see what happens on the course they watch. */
  mirror() {}
  virus() {}
}
