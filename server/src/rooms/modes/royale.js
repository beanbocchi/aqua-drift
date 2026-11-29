import {
  MAX_CHARGES, KO_CHARGES, STORM_EVERY, STORM_STEP, CHARGE_EVERY, TROLL_COOLDOWN, REPEAT_MS, BEHIND_DIST, BEHIND_EVERY,
  trollById, virusById, VIRUS_MAX, VIRUS_EVERY, VIRUS_COOLDOWN,
} from '../../../../shared/duel.js';
import { VH } from '../../../../shared/run.js';

/** Battle Royale: the last fish swimming wins. The out (and anyone watching) play viruses. Called with `this` = the room. */
export const royale = {
  infect(p) { return !p.alive; },

  spawned(id, e) { Object.assign(e, { nextCharge: CHARGE_EVERY, lastTroll: 0, behind: 0 }); },

  syncWorld(id, p, e) {
    while (p.score >= e.nextCharge) {
      e.nextCharge += CHARGE_EVERY;
      if (p.charges < MAX_CHARGES && p.alive) p.charges++;
    }
  },

  tick(dt) {
    const s = this.state;
    this.virusT = (this.virusT || 0) + dt;
    if (this.virusT >= VIRUS_EVERY) {
      this.virusT = 0;
      for (const p of s.players.values()) if (!p.alive && p.connected && p.energy < VIRUS_MAX) p.energy++;
    }
    this.stormT += dt;
    if (this.stormT < STORM_EVERY) return;
    this.stormT = 0;
    s.storm = Math.round((s.storm + STORM_STEP) * 100) / 100;
    this.eventAll('storm', { s: s.storm });
    this.system(`Bandwidth upgrade! Everyone now scrolls at ${Math.round(s.storm * 100)}% speed.`);
  },

  /** Whoever falls far behind the leader gets a charge every few seconds. */
  second() {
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
  },

  target(id) {
    const me = this.state.players.get(id);
    const others = this.alive().filter(([k]) => k !== id);
    if (!others.length) return null;
    const by = (f) => others.reduce((a, b) => (f(b[1]) > f(a[1]) ? b : a))[0];
    if (me.targeting === 'leader') return by((p) => p.dist);
    if (me.targeting === 'weakest') return by((p) => -p.air);
    if (me.targeting === 'revenge') {
      const a = this.extra.get(id).attacker;
      if (a && others.some(([k]) => k === a.id)) return a.id;
    }
    return others[(Math.random() * others.length) | 0][0];
  },

  troll(client, kind) {
    const T = trollById(kind);
    const id = client.sessionId;
    const p = this.state.players.get(id);
    const e = this.extra.get(id);
    if (!T || !p || this.state.phase !== 'play' || !p.alive) return;
    const now = Date.now();
    const target = royale.target.call(this, id);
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
  },

  eliminated(id, p, reason) {
    p.energy = 1;
    const killer = this.state.players.get(this.killer(id));
    this.ko(id, p, killer, { reason, virus: !!killer && !killer.alive });
    if (!killer) return;
    killer.kos++;
    if (killer.alive) killer.charges = Math.min(MAX_CHARGES, killer.charges + KO_CHARGES);
  },

  end() {
    const alive = this.alive();
    if (alive.length > 1) return;
    const [wid, w] = alive[0] || [];
    if (w) w.place = 1;
    this.finish(wid || '', this.lastReason || 'crash');
  },

  virus(client, m) {
    const s = this.state, id = client.sessionId;
    const p = s.players.get(id), e = this.extra.get(id);
    const V = virusById(m.kind);
    if (s.phase !== 'play' || !p || !this.rule('infect', p) || !V) return;
    const to = typeof m.to === 'string' ? m.to : '';
    const victim = s.players.get(to);
    if (!victim || !victim.alive || to === id) { client.send('virusDenied', { kind: V.id, why: 'gone' }); return; }
    const now = Date.now(), ve = this.extra.get(to);
    if (now - (ve.lastVirus || 0) < this.cfg.guard) { client.send('virusDenied', { kind: V.id, why: 'guard', to: victim.name }); return; }
    if (p.energy < V.cost || now - (e.lastVirusSent || 0) < VIRUS_COOLDOWN) { client.send('virusDenied', { kind: V.id }); return; }
    p.energy -= V.cost;
    e.lastVirusSent = now;
    ve.lastVirus = now;
    ve.attacker = { id, t: now };
    const d = { kind: V.id, from: p.name };
    if (V.pos && Number.isFinite(m.x) && Number.isFinite(m.y)) { d.x = Math.round(m.x); d.y = Math.round(Math.min(VH - 300, Math.max(70, m.y))); }
    if (V.pos) d.pid = -(this.pidSeq = (this.pidSeq || 0) + 1);
    this.event(to, 'virus', d);
    client.send('virusSent', { kind: V.id, to: victim.name });
  },
};
