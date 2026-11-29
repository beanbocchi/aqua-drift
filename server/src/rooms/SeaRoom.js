import { BaseRoom } from './BaseRoom.js';
import { checkpointOf } from '../../../shared/run.js';
import { worldInfo, worldGone } from '../../sim/sim.mjs';
import { submit, dayOf } from '../leaderboard.js';

/** Everyone swims the same course all day, so today's board is a fair race. */
function daySeed(day) {
  let h = 2166136261;
  for (const ch of `aqua-${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) & 0x7fffffff;
}

const DEAD_KICK_MS = 15 * 60 * 1000;
const REGROW_MS = 60 * 1000;
const PAUSE_MAX_MS = 10 * 60 * 1000;

/** Open sea rules (called with `this` = the room): a crash books the run; a break stays broken for a minute. */
const sea = {
  eliminated(id, p, reason) {
    const e = this.extra.get(id);
    if (e && e.w) {
      const i = worldInfo(e.w);
      Object.assign(p, { score: i.score, dist: i.dist, zone: i.zone });
      const cp = checkpointOf(i.cleared, i.score);
      e.cp = cp && { ...cp, seed: e.seed };
      e.deadAt = Date.now();
    }
    const today = !!e && e.seed === daySeed(dayOf(Date.now()));
    const rank = submit({ name: p.name, score: p.score, dist: p.dist, breed: p.breed, today });
    this.broadcast('ko', { id, victim: p.name, reason, dist: p.dist, score: p.score, rank });
  },

  broke(oid, seed) { if (seed === this.brokenSeed) this.broken.set(oid, Date.now()); },
};

/** The open sea behind the Play button: always running, drop in any time, every life starts its own run on the room's course. */
export class SeaRoom extends BaseRoom {
  mode = 'sea';
  rules = sea;
  shareRange = 2600;
  broken = new Map();
  messages = {
    ...this.messages,
    swim: (c, m) => this.swim(c.sessionId, !!(m && m.resume)),
    die: (c) => { const e = this.extra.get(c.sessionId); if (e && Date.now() - (e.swamAt || 0) > 500) this.eliminate(c.sessionId, 'crash'); },
    pause: (c, m) => this.pause(c.sessionId, !!(m && m.on)),
  };

  onCreate(options) {
    super.onCreate({ ...options, code: '' });
    this.state.phase = 'play';
    this.state.seed = daySeed(dayOf(Date.now()));
    this.t0 = Date.now();
  }

  swim(id, resume) {
    const p = this.state.players.get(id), e = this.extra.get(id);
    if (!p || !e || p.alive || Date.now() - (e.swamAt || 0) < 1000) return;
    e.swamAt = Date.now();
    const seed = daySeed(dayOf(Date.now()));
    this.state.seed = seed;
    if (seed !== this.brokenSeed) { this.broken.clear(); this.brokenSeed = seed; }
    const cp = resume && e.cp && e.cp.seed === seed ? e.cp : null;
    const zone = cp ? cp.zone : 0;
    const w = this.spawnWorld(id, { zone });
    const gone = [...this.broken.keys()];
    worldGone(w, gone);
    if (cp) p.score = w.s.score = cp.score;
    Object.assign(e, { cp: null, deadAt: 0 });
    p.place = 0;
    this.sendRun(id, { zone, score: w.s.score, gone });
  }

  /** Pause stops this player's world clock; resuming shifts it so no ticks are owed. */
  pause(id, on) {
    const p = this.state.players.get(id), e = this.extra.get(id);
    if (!p || !e || !e.w || !p.alive) return;
    const now = Date.now();
    if (on && !e.pausedAt) e.pausedAt = now;
    else if (!on && e.pausedAt) { e.t0 += now - e.pausedAt; e.pausedAt = 0; e.lastIn = now + 2000; }
  }

  regrow() {
    const now = Date.now();
    for (const [oid, at] of this.broken) {
      if (now - at < REGROW_MS) continue;
      this.broken.delete(oid);
      this.eventAll('brickBack', { id: oid }, (q, e) => e.seed === this.brokenSeed);
    }
  }

  everySecond() {
    super.everySecond();
    this.regrow();
    const now = Date.now();
    for (const [id, p] of this.state.players) {
      const e = this.extra.get(id);
      if (!p.alive && e.deadAt && now - e.deadAt > DEAD_KICK_MS) this.clientOf(id)?.leave();
      if (e.pausedAt && now - e.pausedAt > PAUSE_MAX_MS) this.pause(id, false);
    }
  }
}
