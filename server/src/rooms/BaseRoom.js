import { Room } from '@colyseus/core';
import { bump } from '../stats.js';
import { RunState, Player, Boss } from '../state.js';
import {
  RECONNECT_S, NAME_MAX, CHAT_MAX, AVATARS, AFK_MS, MODES, TARGETS, KO_WINDOW, EMOTES, NUDGE_EMOTE, EMOTE_MS, NUDGE_MS,
} from '../../../shared/duel.js';
import { TICK_MS, LEAD, LAG, EV_DELAY, SNAP_EVERY, unpackBatch, packBatch, idleInput } from '../../../shared/netcode.js';
import { BREEDS, SKINS, breedFor, ZONE_COUNT } from '../../../shared/run.js';
import { createWorld, stepWorld, worldEvent, worldSummary, worldSnapshot, worldInfo, createSharedWorld, stepShared, sharedInfo } from '../../sim/sim.mjs';

export const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
export const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
export const DEV = process.env.AQUA_DEV === '1';

const NUDGE_RANGE = 1400;

/** Shared co-op: how many ticks past due the team world waits for a slow player before using their last input. */
const TEAM_WAIT = 30;
/** Input i with the button presses of a late input p added. */
const press = (i, p) => ({ ...i, launch: i.launch | p.launch, ab: i.ab | p.ab, dec: i.dec | p.dec, acc: i.acc | p.acc });
const TEAM_MAX = 4;

const GOING_AWAY = 1001;

/**
 * Most modes run one server world per swimming player, stepped from that player's inputs.
 * Shared co-op (`this.sw`) runs one team world instead, stepped once every slot's input for a tick is in.
 * Mode differences live in `rules` (called with `this` = the room); everything else is shared:
 * spawning worlds, the event channel, shared course pieces, and viewers who watch someone else's world.
 */
export class BaseRoom extends Room {
  mode = 'royale';
  rules = {};
  state = new RunState();
  extra = new Map();
  calls = [];
  shareRange = Infinity;

  messages = {
    chat: (c, m) => this.chat(c, m && m.text),
    nudge: (c) => this.lobbyNudge(c),
    in: (c, m) => this.input(c, m),
    resync: (c, m) => this.resync(c, m),
    view: (c, m) => { const e = this.extra.get(c.sessionId), now = Date.now(); if (!e || now - (e.worldAt || 0) < 400) return; e.worldAt = now; this.view(c.sessionId, m && m.id); },
    troll: (c, m) => this.rule('troll', c, m && m.kind),
    target: (c, m) => this.setTargeting(c, m && m.mode),
    fish: (c, m) => this.setBreed(c, m && m.breed),
    skin: (c, m) => { const p = this.state.players.get(c.sessionId); if (p && SKINS.includes(m && m.skin)) p.skin = m.skin; },
    virus: (c, m) => this.rule('virus', c, m || {}),
    emote: (c, m) => this.emote(c.sessionId, m && m.k),
    ...(DEV && { skip: (c, m) => this.skip(c.sessionId, m || {}) }),
  };

  get cfg() { return MODES[this.mode] || {}; }
  rule(k, ...a) { const f = this.rules[k]; return f ? f.apply(this, a) : undefined; }

  onCreate(options) {
    this.maxClients = this.cfg.max || 8;
    this.state.mode = this.mode;
    this.state.boss = new Boss();
    this.state.code = clean(options.code, 8).toUpperCase();
    this.clock.setInterval(() => this.everySecond(), 1000);
    this.clock.setInterval(() => this.tick(0.05), 50);
  }

  /** A name nobody else in the room has: "Coral" becomes "Coral 2". A reloaded tab keeps its own. */
  freeName(base, tab) {
    const used = new Set();
    for (const [id, p] of this.state.players) if (!tab || this.extra.get(id)?.tab !== tab) used.add(p.name);
    let name = base;
    for (let k = 2; used.has(name); k++) name = `${base.slice(0, NAME_MAX - String(k).length - 1)} ${k}`;
    return name;
  }

  onJoin(client, options) {
    const taken = [...this.state.players.values()].map((p) => p.avatar);
    let avatar = num(options.avatar, 0, AVATARS - 1) | 0;
    if (taken.includes(avatar)) avatar = [...Array(AVATARS).keys()].find((a) => !taken.includes(a)) ?? avatar;
    const tab = typeof options.tab === 'string' ? options.tab.slice(0, 40) : '';
    const p = new Player({ name: this.freeName(clean(options.name, NAME_MAX) || 'Guest', tab), avatar, breed: BREEDS.includes(options.breed) ? options.breed : 'electra', skin: SKINS.includes(options.skin) ? options.skin : 'classic' });
    // The same tab back after a reload: drop the seat its old session still holds, so it never shows up twice.
    if (tab) for (const e of this.extra.values()) if (e.tab === tab && e.rc) { e.rc.reject?.(); e.rc = null; }
    this.state.players.set(client.sessionId, p);
    this.extra.set(client.sessionId, { lastChat: 0, lastNudge: 0, attacker: null, got: {}, w: null, view: '', tab, rc: null });
    this.system(`${p.name} has signed in.`);
  }

  /** A closed or reloaded tab (1001) is gone at once; only a lost connection keeps its seat for a while. */
  onDrop(client, code) {
    if (code === GOING_AWAY || code === 1000) return;
    const p = this.state.players.get(client.sessionId), e = this.extra.get(client.sessionId);
    if (p) p.connected = false;
    const rc = this.allowReconnection(client, this.state.phase === 'lobby' ? 3 : RECONNECT_S);
    rc.catch?.(() => {});
    if (e) e.rc = rc;
  }

  onReconnect(client) {
    const id = client.sessionId, p = this.state.players.get(id), e = this.extra.get(id);
    if (p) p.connected = true;
    if (e) e.rc = null;
    // Dropped in the lobby and back after the round began: no world, no slot, so watch it.
    if (p && e && this.running() && !e.w && !e.view && !(this.sw && this.sw.ids.includes(id)) && this.watchIn) this.watchIn(id);
  }

  onLeave(client) {
    const id = client.sessionId;
    const p = this.state.players.get(id);
    if (!p) return;
    this.system(`${p.name} has signed out.`);
    const live = this.running();
    const k = this.sw ? this.sw.ids.indexOf(id) : -1;
    if (live && k >= 0) this.teamEvent('die', { slot: k, why: 'gone' });
    if (live && p.alive) this.eliminate(id, 'forfeit');
    this.state.players.delete(id);
    this.extra.delete(id);
    this.afterLeave(id, p, live);
  }

  afterLeave() {}

  system(text) { this.broadcast('chat', { system: true, text }); }
  others(id) { return this.clients.filter((c) => c.sessionId !== id); }
  clientOf(id) { return this.clients.find((c) => c.sessionId === id); }
  alive() { return [...this.state.players].filter(([, p]) => p.alive); }
  running() { return this.state.phase === 'play' || this.state.phase === 'countdown'; }
  tickAt(ms) { return Math.round((ms - this.t0) / TICK_MS); }
  expected(e) { return Math.floor((((e && e.pausedAt) || Date.now()) - ((e && e.t0) || this.t0)) / TICK_MS); }
  viewers(id) { return this.clients.filter((c) => this.extra.get(c.sessionId)?.view === id); }

  // ---------- Worlds ----------

  /** Give a player a fresh world on the room's course. `t0` is when its tick 0 is; `grace` is extra time before AFK counts. */
  spawnWorld(id, { zone = 0, ms = 0, t0 = Date.now(), grace = 4000 } = {}) {
    const s = this.state, p = s.players.get(id), e = this.extra.get(id);
    p.breed = breedFor(this.mode, p.breed);
    const w = createWorld(s.seed, this.mode, zone, ms, p.breed, Math.max(0, s.map));
    w.onBossHit = (i, z) => this.calls.push(() => this.rule('bossHit', id, i, z));
    w.onBrick = (oid, hp, cam, cy) => this.calls.push(() => this.shareBrick(id, oid, hp, cam, cy));
    w.onUac = (z) => this.calls.push(() => this.rule('uac', id, z));
    w.onRestorePt = () => this.calls.push(() => this.rule('restorePt', id));
    Object.assign(e, {
      w, seed: s.seed, buf: new Map(), last: null, delay: EV_DELAY, snapAt: 0, worldAt: 0, reviveAt: 0,
      t0, tOff: this.tickAt(t0), lastIn: Date.now() + ms + grace, view: '', attacker: null, got: {}, afk: false,
    });
    Object.assign(p, { alive: true, x: 0, y: 0, cam: w.s.camX, score: w.s.score, dist: w.s.runDistance, air: 100, zone, respawn: 0, tick: 0, t0: e.tOff });
    this.rule('spawned', id, e);
    return w;
  }

  /** The one "your run starts" message: an own world, a slot in the team world, or (role win/watch) a run you will watch. */
  sendRun(id, m = {}) {
    const s = this.state, p = s.players.get(id), e = this.extra.get(id);
    if (!p || !e) return;
    const team = this.sw && { slots: this.sw.list, me: this.sw.ids.indexOf(id), t0: this.sw.tOff };
    this.clientOf(id)?.send('run', {
      seed: s.seed, map: Math.max(0, s.map), mode: this.mode, breed: p.breed, role: p.role, zone: 0, ms: 0,
      t0: e.w ? e.tOff : this.tickAt(Date.now()), ...team, ...m,
    });
  }

  // ---------- Shared co-op: the team world ----------

  spawnShared(ids, { ms = 0, t0 = Date.now() } = {}) {
    const s = this.state;
    const list = ids.slice(0, TEAM_MAX).map((id) => {
      const p = s.players.get(id);
      p.breed = breedFor(this.mode, p.breed);
      return { id, name: p.name, breed: p.breed };
    });
    const w = createSharedWorld(s.seed, 0, ms, list, Math.max(0, s.map));
    this.sw = { w, list, ids: list.map((p) => p.id), buf: list.map(() => new Map()), last: list.map(() => null), late: list.map(() => null), t0, tOff: this.tickAt(t0), snapAt: 0 };
    for (const id of ids) {
      const p = s.players.get(id), e = this.extra.get(id);
      if (!this.sw.ids.includes(id)) { p.role = 'watch'; continue; }
      Object.assign(e, { w: null, buf: new Map(), last: null, lastIn: Date.now() + ms + 4000, view: '', attacker: null, got: {}, afk: false, t0, tOff: this.sw.tOff });
      Object.assign(p, { alive: true, x: 0, y: 0, cam: 0, score: 0, dist: 0, air: 100, zone: 0, respawn: 0, tick: 0, t0: this.sw.tOff });
    }
  }

  teamInput(id, e, m) {
    const sw = this.sw, k = sw.ids.indexOf(id);
    if (k < 0) return;
    const list = unpackBatch(m.d), b = sw.buf[k], n0 = m.n | 0, now = sw.w.s.tick;
    for (let j = 0; j < list.length; j++) {
      const i = list[j];
      if (n0 + j >= now) { if (b.size < 480) b.set(n0 + j, sw.late[k] ? press(i, sw.late[k]) : i); if (sw.late[k] && b.has(n0 + j)) sw.late[k] = null; }
      else if (i.launch || i.ab || i.dec || i.acc) sw.late[k] = sw.late[k] ? press(i, sw.late[k]) : i;
    }
    if (list.length) e.lastIn = Date.now();
    this.advanceTeam(false);
  }

  /** A slot the team world waits for: its player is here and has not left the round. */
  waitsFor(k) {
    const p = this.state.players.get(this.sw.ids[k]);
    return !!p && p.connected && !this.sw.w.s.slots[k].gone;
  }

  /** Step every tick whose inputs are all in; past TEAM_WAIT, a missing input repeats that player's last one. Everyone gets the confirmed frames. */
  advanceTeam(catchUp) {
    const sw = this.sw, w = sw.w;
    const now = this.expected(sw), limit = now + LEAD, force = catchUp ? now - TEAM_WAIT : -Infinity;
    const t0 = w.s.tick, frames = [];
    for (let t = t0; t < limit; t++) {
      const ready = sw.buf.every((b, k) => b.has(t) || !this.waitsFor(k));
      if (!ready && t >= force) break;
      frames.push(sw.buf.map((b, k) => {
        const i = b.get(t);
        b.delete(t);
        if (i) sw.last[k] = i;
        else if (this.waitsFor(k)) bump('teamForced');
        return i || idleInput(sw.last[k]);
      }));
    }
    if (!frames.length) return;
    bump('teamTicks', frames.length);
    stepShared(w, frames);
    for (const b of sw.buf) for (const t of b.keys()) if (t < w.s.tick) b.delete(t);
    this.broadcast('fin', { t: t0, f: sw.ids.map((id, k) => packBatch(frames.map((fr) => fr[k]))) });
    this.afterTeamStep();
  }

  afterTeamStep() {
    const sw = this.sw, w = sw.w;
    while (this.calls.length) this.calls.shift()();
    for (const [k, why] of w.downs.splice(0)) {
      const id = sw.ids[k], p = this.state.players.get(id);
      if (p && p.alive) { p.alive = false; this.rule('eliminated', id, p, why); }
    }
    if (w.s.tick - sw.snapAt >= SNAP_EVERY) {
      sw.snapAt = w.s.tick;
      this.broadcast('tsnap', worldSummary(w));
    }
    if (this.state.phase !== 'play') return;
    if (w.s.bossCleared >= ZONE_COUNT - 1) this.finish('', 'clear');
    else if (w.dead) this.finish('', 'wipe');
  }

  /** A server event for the team world, on the next tick it steps. */
  teamEvent(k, d = {}) {
    const w = this.sw && this.sw.w;
    if (!w) return;
    const ev = { t: w.s.tick, k, d };
    worldEvent(w, ev);
    this.broadcast('tev', ev);
  }

  syncTeam() {
    const s = this.state, i = sharedInfo(this.sw.w);
    s.zone = i.zone;
    s.cleared = i.cleared;
    s.restores = i.spares;
    Object.assign(s.boss, { active: i.boss >= 0, zone: Math.max(0, i.boss), hp: Math.min(255, i.bossHp), maxHp: Math.min(255, i.bossMax) });
    i.slots.forEach((q, k) => {
      const p = s.players.get(q.id);
      if (!p) return;
      if (q.alive) { p.x = q.x; p.y = q.y; p.face = q.face < 0 ? -1 : 1; p.tilt = q.tilt; p.air = Math.round(q.air * 100); }
      if (q.alive && !p.alive && this.state.phase === 'play') p.alive = true;
      Object.assign(p, { cam: i.cam, tick: i.tick, t0: this.sw.tOff, score: q.score, dist: i.dist, zone: i.zone, respawn: q.respawn });
    });
  }

  input(client, m) {
    const e = this.extra.get(client.sessionId);
    if (!e || !this.running() || !m || typeof m.n !== 'number') return;
    if (this.sw) { this.teamInput(client.sessionId, e, m); return; }
    if (!e.w) return;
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
    const t0 = w.s.tick;
    let t = t0;
    while (t < limit && e.buf.has(t)) {
      e.last = e.buf.get(t);
      e.buf.delete(t);
      batch.push(e.last);
      t++;
    }
    const behind = catchUp ? this.expected(e) - LAG : -Infinity;
    while (t < behind) {
      if (!e.buf.has(t)) bump('worldForced');
      if (e.buf.has(t)) e.last = e.buf.get(t);
      batch.push(e.buf.has(t) ? e.last : idleInput(e.last));
      e.buf.delete(t);
      t++;
    }
    if (!batch.length) return;
    bump('worldTicks', batch.length);
    stepWorld(w, batch);
    for (const k of e.buf.keys()) if (k < t) e.buf.delete(k);
    const vs = this.viewers(id);
    if (vs.length) { const msg = { t: t0, d: packBatch(batch) }; for (const c of vs) c.send('vin', msg); }
    this.afterStep(id, e);
  }

  /** World callbacks fire while the shared sim state belongs to that world, so their effects run here, in order. */
  afterStep(id, e) {
    const w = e.w;
    while (this.calls.length) this.calls.shift()();
    const p = this.state.players.get(id);
    if (p && !p.alive && e.reviveAt && w.s.tick >= e.reviveAt && !w.s.spectate) { p.alive = true; p.air = 100; e.reviveAt = 0; }
    if (w.dead && p && p.alive && this.state.phase === 'play') {
      const reason = w.dead;
      w.dead = '';
      this.eliminate(id, reason);
      this.checkEnd();
    } else if (w.dead && p && !p.alive) w.dead = '';
    if (w.s.tick - e.snapAt >= SNAP_EVERY && p && (p.alive || this.cfg.respawn)) {
      e.snapAt = w.s.tick;
      const sum = worldSummary(w);
      this.clientOf(id)?.send('snap', sum);
      for (const c of this.viewers(id)) c.send('snap', sum);
    }
  }

  /** Schedule a world event a little ahead of the player's world so it lands on the same tick on both sides (and for anyone watching it). */
  event(id, k, d = {}) {
    const e = this.extra.get(id);
    if (!e || !e.w) return;
    const ev = { t: Math.max(e.w.s.tick, this.expected(e)) + e.delay, k, d };
    worldEvent(e.w, ev);
    this.clientOf(id)?.send('ev', ev);
    for (const c of this.viewers(id)) c.send('ev', ev);
    return ev;
  }

  /** The same event in every world that passes `only(id, extra)`. */
  eventAll(k, d = {}, only = () => true) {
    for (const [id, e] of this.extra) if (e.w && only(id, e)) this.event(id, k, d);
  }

  resync(client, m) {
    bump('resync');
    const e = this.extra.get(client.sessionId);
    if (!e || !this.running()) return;
    const now = Date.now();
    if (now - (e.worldAt || 0) < 400) return;
    if (this.sw) { e.worldAt = now; client.send('tworld', { s: worldSnapshot(this.sw.w), t0: this.sw.tOff }); return; }
    if (!e.w) { if (e.view) { e.worldAt = now; this.view(client.sessionId, e.view); } return; }
    if (m && typeof m.late === 'number') e.delay = Math.min(60, Math.max(e.delay, (m.late | 0) + EV_DELAY / 2));
    e.worldAt = now;
    e.snapAt = e.w.s.tick;
    client.send('world', { s: worldSnapshot(e.w) });
  }

  /** Watch someone else's world: its snapshot now, then every input batch and event it gets. */
  view(id, to) {
    const p = this.state.players.get(id), e = this.extra.get(id);
    if (this.sw) {
      if (p && e && !this.sw.ids.includes(id) && this.running()) { e.view = 'team'; this.clientOf(id)?.send('tworld', { s: worldSnapshot(this.sw.w), t0: this.sw.tOff, view: true }); }
      return;
    }
    const te = typeof to === 'string' && to !== id ? this.extra.get(to) : null;
    if (!p || !e || e.w || !te || !te.w || !this.running()) return;
    e.view = to;
    if (p.role === 'win') p.watch = to;
    this.clientOf(id)?.send('world', { s: worldSnapshot(te.w), view: to, t0: te.tOff });
  }

  syncPlayers() {
    if (this.sw) { this.syncTeam(); return; }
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
      if (this.cfg.ownBoss) { p.bz = i.alive ? i.boss : -1; if (i.boss >= 0) { p.bx = i.bx; p.by = i.by; } }
      this.rule('syncWorld', id, p, e, i);
    }
  }

  // ---------- Rounds ----------

  everySecond() {
    if (this.running()) this.sendClocks();
    if (this.state.phase !== 'play') return;
    this.checkAfk();
    for (const e of this.extra.values()) if (e.delay > EV_DELAY) e.delay--;
    this.rule('second');
  }

  /** The tick each player's world should be at by the room clock, so a client that started late, or drifted over a pause, gets back on time. */
  sendClocks() {
    for (const c of this.clients) {
      const id = c.sessionId, e = this.extra.get(id);
      const t = this.sw && this.sw.ids.includes(id) ? this.expected(this.sw) : e && e.w ? this.expected(e) : -1;
      if (t >= 0) c.send('clk', { t });
    }
  }

  tick(dt) {
    if (!this.running()) return;
    if (this.sw) this.advanceTeam(true);
    else for (const id of this.state.players.keys()) this.advance(id, true);
    this.syncPlayers();
    if (this.state.phase === 'play') this.rule('tick', dt);
  }

  checkAfk() {
    const now = Date.now();
    for (const [id, p] of this.state.players) {
      const e = this.extra.get(id);
      const k = this.sw ? this.sw.ids.indexOf(id) : -1;
      if (k >= 0 && p.alive && p.connected && now - e.lastIn > AFK_MS) { e.lastIn = now; e.afk = true; this.teamEvent('die', { slot: k, why: 'afk' }); continue; }
      if (p.alive && p.connected && e.w && !e.pausedAt && now - e.lastIn > AFK_MS) {
        this.event(id, 'die');
        this.eliminate(id, 'afk');
        this.checkEnd();
      }
    }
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
    if (!p || !e || !Number.isInteger(k) || k < 0 || k >= EMOTES.length) return;
    const now = Date.now();
    if (now - (e.emoteAt || 0) < EMOTE_MS || (k === NUDGE_EMOTE && now - (e.nudgeAt || 0) < NUDGE_MS)) return;
    e.emoteAt = now;
    this.broadcast('emote', { id, k }, { except: this.clientOf(id) });
    if (k !== NUDGE_EMOTE) return;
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

  /** A fish is out. Without respawns its world stops here; the player watches someone else from now on. */
  eliminate(id, reason) {
    const p = this.state.players.get(id), e = this.extra.get(id);
    if (!p || !p.alive) return;
    p.place = this.alive().length;
    p.alive = false;
    this.lastReason = reason;
    if (e && reason === 'afk') e.afk = true;
    this.rule('eliminated', id, p, reason);
    if (e && !this.cfg.respawn) e.w = null;
  }

  checkEnd() { if (this.running()) this.rule('end'); }

  /** Who gets the KO: whoever last attacked this player, if it was recent. */
  killer(id) {
    const a = this.extra.get(id)?.attacker;
    return a && Date.now() - a.t < KO_WINDOW ? a.id : '';
  }

  ko(id, p, killer, m) {
    const by = killer ? this.killer(id) : '';
    this.broadcast('ko', { id, victim: p.name, place: p.place, ...(killer && { by, killer: killer.name }), ...m });
  }

  setBreed(client, breed) {
    const p = this.state.players.get(client.sessionId), e = this.extra.get(client.sessionId);
    if (p && BREEDS.includes(breed) && !p.alive && !e?.w) p.breed = breed;
  }

  setTargeting(client, mode) {
    const p = this.state.players.get(client.sessionId);
    if (p && TARGETS.some((t) => t.id === mode)) p.targeting = mode;
  }

  skip(id, m) {
    if (!this.running()) return;
    if (m.die && this.sw) this.teamEvent('die', { slot: this.sw.ids.indexOf(id), why: 'crash' });
    else if (m.die) this.event(id, 'die');
    this.rule('skip', id, m);
  }

  /** Course pieces are shared: a hit in one world lands in every other world on the same course. Cracks only travel `shareRange`. */
  shareBrick(id, oid, hp, cam, cy) {
    const seed = this.extra.get(id)?.seed;
    const d = Number.isFinite(cy) ? { id: oid, hp, cy } : { id: oid, hp };
    const range = hp > 0 ? this.shareRange : Infinity;
    this.eventAll('brick', d, (q, e) => q !== id && e.seed === seed && Math.abs(e.w.s.camX - cam) <= range);
    if (hp <= 0) this.rule('broke', oid, seed);
  }
}
