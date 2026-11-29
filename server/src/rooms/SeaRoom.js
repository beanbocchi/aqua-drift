import { BaseRoom } from './BaseRoom.js';
import { BREEDS } from '../../../shared/run.js';
import { EV_DELAY, TICK_MS } from '../../../shared/netcode.js';
import { createWorld, worldInfo, worldGone } from '../../sim/sim.mjs';
import { submit, dayOf } from '../leaderboard.js';

/** Everyone swims the same course all day, so today's board is a fair race. */
function daySeed(day) {
  let h = 2166136261;
  for (const ch of `aqua-${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) & 0x7fffffff;
}

const DEAD_KICK_MS = 15 * 60 * 1000;
const REGROW_MS = 60 * 1000;

/** The open sea behind the Play button: always running, drop in any time, every life starts its own run on the room's course. */
export class SeaRoom extends BaseRoom {
  mode = 'sea';
  trolls = false;
  shareRange = 2600;
  broken = new Map();
  messages = {
    ...this.messages,
    swim: (c, m) => this.swim(c.sessionId, !!(m && m.resume)),
    die: (c) => this.die(c.sessionId),
  };

  onCreate(options) {
    super.onCreate({ ...options, code: '' });
    this.setMetadata({});
    this.state.code = '';
    this.state.phase = 'play';
    this.state.seed = daySeed(dayOf(Date.now()));
    this.t0 = Date.now();
  }

  mergeQuick() {}

  swim(id, resume) {
    const p = this.state.players.get(id), e = this.extra.get(id);
    if (!p || !e || p.alive) return;
    const now = Date.now();
    const seed = daySeed(dayOf(now));
    if (seed !== this.state.seed) this.state.seed = seed;
    const cp = resume && e.cp && e.cp.seed === seed ? e.cp : null;
    const zone = cp ? cp.zone : 0;
    if (seed !== this.brokenSeed) { this.broken.clear(); this.brokenSeed = seed; }
    const w = createWorld(this.state.seed, 'sea', zone, 0, p.breed);
    w.onBrick = (oid, hp, cam, cy) => this.bricks.push([id, oid, hp, cam, cy]);
    const gone = [...this.broken.keys()];
    worldGone(w, gone);
    if (cp) w.s.score = cp.score;
    e.cp = null;
    Object.assign(e, {
      w, buf: new Map(), last: null, delay: EV_DELAY, snapAt: 0, worldAt: 0, reviveAt: 0,
      seed, t0: now, tOff: Math.round((now - this.t0) / TICK_MS), lastIn: now + 5000, deadAt: 0,
    });
    Object.assign(p, { alive: true, x: 0, y: 0, cam: zone ? w.s.camX : 0, score: w.s.score, dist: w.s.runDistance, air: 100, zone, place: 0, tick: 0, t0: e.tOff });
    this.clientOf(id)?.send('spawn', { seed: this.state.seed, zone, score: w.s.score, t0: e.tOff, breed: p.breed, gone });
  }

  die(id) {
    const p = this.state.players.get(id);
    if (p && p.alive) this.eliminate(id, 'crash');
  }

  setBreed(client, breed) {
    const p = this.state.players.get(client.sessionId);
    if (p && !p.alive && BREEDS.includes(breed)) p.breed = breed;
  }

  onEliminated(id, p, reason) {
    const e = this.extra.get(id);
    if (e && e.w) {
      const i = worldInfo(e.w);
      Object.assign(p, { score: i.score, dist: i.dist, zone: i.zone });
      e.cp = i.cleared >= 0 ? { zone: i.cleared + 1, score: Math.floor(i.score * 0.7), seed: e.seed } : null;
      e.w = null;
      e.deadAt = Date.now();
    }
    const today = !!e && e.seed === daySeed(dayOf(Date.now()));
    const rank = submit({ name: p.name, score: p.score, dist: p.dist, breed: p.breed, today });
    this.broadcast('ko', { victim: p.name, id, reason, dist: p.dist, score: p.score, rank });
  }

  /** One sea, one course: a break reaches every swimmer on today's course and grows back after a minute. Cracks stay local to nearby swimmers. */
  shareBrick(id, oid, hp, cam, cy) {
    if (hp > 0) { super.shareBrick(id, oid, hp, cam, cy); return; }
    const seed = this.extra.get(id)?.seed;
    if (seed === this.brokenSeed) this.broken.set(oid, Date.now());
    for (const [qid, e] of this.extra) if (qid !== id && e.w && e.seed === seed) this.event(qid, 'brick', { id: oid, hp: 0 });
  }

  regrow() {
    const now = Date.now();
    for (const [oid, at] of this.broken) {
      if (now - at < REGROW_MS) continue;
      this.broken.delete(oid);
      for (const [qid, e] of this.extra) if (e.w && e.seed === this.brokenSeed) this.event(qid, 'brickBack', { id: oid });
    }
  }

  checkEnd() {}
  finish() {}
  toLobby() {}

  everySecond() {
    super.everySecond();
    this.regrow();
    const now = Date.now();
    for (const [id, p] of this.state.players) {
      const e = this.extra.get(id);
      if (!p.alive && e.deadAt && now - e.deadAt > DEAD_KICK_MS) this.clientOf(id)?.leave();
    }
  }

}
