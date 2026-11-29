import { matchMaker } from '@colyseus/core';
import { BaseRoom, num } from './BaseRoom.js';
import {
  MODES, VOTE_MODES, MATCH_MAX, LOBBY_S, AGAIN_S, OVER_S, BO_GAP_S, BO_PLAYERS, VOTE_GRACE_S, SIT_S, DROP_MS,
  COUNTDOWN_MS, START_CHARGES,
} from '../../../shared/duel.js';
import { ZONE_COUNT } from '../../../shared/run.js';
import { royale } from './modes/royale.js';
import { fvw } from './modes/fvw.js';
import { coop } from './modes/coop.js';

const RULES = { royale, fvw, coop };
const MAPS = [...Array(ZONE_COUNT).keys()];
const any = (list) => list[(Math.random() * list.length) | 0];

/** Most votes wins, a tie is a coin flip, no votes at all is a random pick. */
function tally(votes, all) {
  if (!votes.length) return { v: any(all), tie: false };
  const n = new Map();
  for (const v of votes) n.set(v, (n.get(v) || 0) + 1);
  const top = Math.max(...n.values());
  const best = [...n].filter(([, c]) => c === top).map(([v]) => v);
  return { v: any(best), tie: best.length > 1 };
}

/**
 * The one multiplayer room. Lobby: everyone votes a mode and a map, and voting is being ready.
 * When every active player has voted, a short countdown starts the round; a newcomer pauses it until they vote.
 * In public rooms, whoever does not vote in time sits the round out so nobody can stall it.
 * After a round the same votes carry over and the next one starts on its own. Small Battle Royales are best of 3.
 */
export class MatchRoom extends BaseRoom {
  winRounds = new Map();
  again = false;
  rules = royale;

  messages = {
    ...this.messages,
    vote: (c, m) => this.vote(c.sessionId, m),
    cursor: (c, m) => {
      const p = this.state.players.get(c.sessionId);
      if (!p || p.role !== 'win' || !m) return;
      p.cx = num(m.x, -1000, 1e7);
      p.cy = num(m.y, -400, 1400);
    },
  };

  onCreate(options) {
    super.onCreate(options);
    this.maxClients = MATCH_MAX;
    this.state.mode = '';
    if (!this.state.code) {
      this.setMetadata({ ...this.metadata, quick: true });
      this.clock.setInterval(() => this.mergeQuick(), 2000);
    }
  }

  /** A lone player in a public room moves into an older public room that has people waiting. */
  async mergeQuick() {
    if (this.clients.length !== 1 || this.state.phase !== 'lobby' || this.state.startIn) return;
    const rooms = await matchMaker.query({ name: this.roomName });
    const other = rooms.find((r) => r.roomId < this.roomId && r.clients >= 1 && r.clients < r.maxClients && r.metadata && r.metadata.quick);
    if (other && this.clients.length === 1) this.clients[0].send('moveTo', { roomId: other.roomId });
  }

  onJoin(client, options) {
    super.onJoin(client, options);
    const s = this.state, id = client.sessionId;
    const p = s.players.get(id), e = this.extra.get(id);
    e.voteBy = Date.now() + VOTE_GRACE_S * 1000 + (s.phase === 'over' ? OVER_S * 1000 : 0);
    s.startIn = 0;
    if (this.running()) {
      p.sit = true;
      if (this.cfg.dropIn) this.dropIn(id);
      else this.watchIn(id);
    }
  }

  afterLeave(id, p, live) {
    if (live) this.checkEnd();
    if (!this.state.code && !this.clients.length) this.state.startIn = 0;
  }

  vote(id, m) {
    const s = this.state, p = s.players.get(id);
    if (!p || !m) return;
    if (typeof m.mode === 'string' && (m.mode === '' || m.mode === 'any' || VOTE_MODES.includes(m.mode))) p.vote = m.mode;
    if (Number.isInteger(m.map) && m.map >= -1 && m.map < ZONE_COUNT) p.map = m.map;
    const e = this.extra.get(id);
    if (e) e.afk = false;
    if (s.phase === 'lobby') {
      if (p.vote) p.sit = false;
      else s.startIn = 0;
    } else if (s.phase === 'play' && this.cfg.dropIn && p.sit && p.vote) this.dropIn(id);
  }

  everySecond() {
    super.everySecond();
    const s = this.state;
    if (s.phase !== 'lobby') return;
    const now = Date.now();
    const here = [...s.players].filter(([, p]) => p.connected);
    if (!s.code) for (const [id, p] of here) if (!p.vote && !p.sit && now > this.extra.get(id).voteBy) p.sit = true;
    const voters = here.filter(([, p]) => !p.sit).map(([, p]) => p);
    const go = voters.length > 0 && voters.every((p) => p.vote) && (voters.length >= 2 || voters[0].vote === 'coop');
    if (!go) { s.startIn = 0; return; }
    if (!s.startIn) { s.startIn = this.again ? AGAIN_S : LOBBY_S; return; }
    if (--s.startIn === 0) this.start(false);
  }

  roster() { return [...this.state.players].filter(([, p]) => p.connected && !p.sit).map(([id]) => id); }

  /** Pick the round from the votes of the players in it. */
  pick(ids) {
    const ps = ids.map((id) => this.state.players.get(id));
    const ok = VOTE_MODES.filter((k) => ps.length >= MODES[k].min);
    const mode = tally(ps.map((p) => p.vote).filter((v) => ok.includes(v)), ok);
    const map = tally(ps.map((p) => p.map).filter((v) => v >= 0), MAPS);
    return { mode: mode.v, map: map.v, tie: (mode.tie ? 1 : 0) | (map.tie ? 2 : 0) };
  }

  /** `again`: the next round of a best-of-3 keeps its mode, map and roster. */
  start(again) {
    const s = this.state;
    const ids = this.roster();
    if (!ids.length) return;
    if (!again) {
      const r = this.pick(ids);
      this.mode = r.mode;
      s.map = r.map;
      s.tie = r.tie;
      s.bo = r.mode === 'royale' && ids.length <= BO_PLAYERS ? 3 : 0;
      for (const p of s.players.values()) p.sw = 0;
    } else s.tie = 0;
    s.mode = this.mode;
    this.rules = RULES[this.mode];
    this.again = false;
    s.phase = 'countdown';
    s.round++;
    s.seed = (Math.random() * 0x7fffffff) | 0;
    s.winner = '';
    s.reason = '';
    s.startIn = 0;
    s.storm = 1;
    this.stormT = 0;
    this.virusT = 0;
    this.t0 = Date.now();
    const inRound = new Set(ids);
    for (const [id, p] of s.players) {
      Object.assign(p, {
        alive: false, x: 0, y: 0, cam: 0, score: 0, dist: 0, air: 100, zone: 0,
        charges: START_CHARGES, place: 0, kos: 0, respawn: 0, energy: 0, role: inRound.has(id) ? '' : 'watch', watch: '',
      });
      Object.assign(this.extra.get(id), { w: null, view: '' });
    }
    this.rule('start', ids);
    for (const id of ids) if (s.players.get(id).role !== 'win') this.spawnWorld(id, { ms: COUNTDOWN_MS, t0: this.t0 });
    for (const id of s.players.keys()) this.sendRun(id, { ms: COUNTDOWN_MS, tie: s.tie, bo: s.bo });
    this.countdown = this.clock.setTimeout(() => { this.countdown = null; if (s.phase === 'countdown') s.phase = 'play'; }, COUNTDOWN_MS);
  }

  /** Co-op takes newcomers straight in at the start of the zone the team is on. */
  dropIn(id) {
    const s = this.state, p = s.players.get(id), e = this.extra.get(id);
    if (!p || !e || e.w) return;
    const zone = Math.max(0, s.cleared + 1);
    p.sit = false;
    p.role = '';
    this.spawnWorld(id, { zone, ms: DROP_MS });
    this.sendRun(id, { zone, ms: DROP_MS, late: true });
    this.system(`${p.name} jumped in to help!`);
  }

  /** Royale and Fish vs Windows: a newcomer watches the round (and can play virus in Battle Royale). */
  watchIn(id) {
    const p = this.state.players.get(id);
    Object.assign(p, { alive: false, role: 'watch', energy: 0 });
    this.sendRun(id, { ms: Math.max(0, COUNTDOWN_MS - (Date.now() - this.t0)), late: true });
  }

  finish(winner, reason) {
    const s = this.state;
    if (!this.running()) return;
    if (this.countdown) { this.countdown.clear(); this.countdown = null; }
    this.syncPlayers();
    s.phase = 'over';
    s.winner = winner;
    s.reason = reason;
    s.boss.active = false;
    const w = s.players.get(winner);
    if (w) { w.wins++; this.system(`${w.name} wins round ${s.round}!`); }
    if (s.bo && w) w.sw++;
    const left = this.roster().length;
    const more = s.bo && left >= 2 && ![...s.players.values()].some((p) => p.sw >= 2);
    if (this.next) this.next.clear();
    this.next = this.clock.setTimeout(() => { this.next = null; if (more && this.roster().length >= 2) this.start(true); else this.toLobby(); }, (more ? BO_GAP_S : OVER_S) * 1000);
  }

  toLobby() {
    const s = this.state, now = Date.now();
    s.phase = 'lobby';
    s.winner = '';
    s.reason = '';
    s.startIn = 0;
    s.bo = 0;
    s.boss.active = false;
    for (const [id, p] of s.players) {
      const e = this.extra.get(id);
      Object.assign(p, { sit: false, role: '', alive: false, sw: 0, watch: '' });
      if (e) { e.w = null; e.view = ''; e.voteBy = now + SIT_S * 1000; if (e.afk) p.vote = ''; }
    }
    this.again = true;
  }
}
