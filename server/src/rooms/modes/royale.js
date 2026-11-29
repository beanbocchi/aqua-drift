import {
  MAX_CHARGES, KO_WINDOW, KO_CHARGES, STORM_EVERY, STORM_STEP,
  virusById, VIRUS_MAX, VIRUS_EVERY, VIRUS_GUARD, VIRUS_COOLDOWN,
} from '../../../../shared/duel.js';

const VH = 720;

/** Battle Royale: the last fish swimming wins. The out (and anyone watching) play viruses. Called with `this` = the room. */
export const royale = {
  trolls: true,
  guard: VIRUS_GUARD,

  infect(p) { return !p.alive; },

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
    for (const id of s.players.keys()) this.event(id, 'storm', { s: s.storm });
    this.system(`Bandwidth upgrade! Everyone now scrolls at ${Math.round(s.storm * 100)}% speed.`);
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

  eliminated(id, p, reason) {
    p.energy = 1;
    const a = this.extra.get(id)?.attacker;
    const killer = a && Date.now() - a.t < KO_WINDOW ? this.state.players.get(a.id) : null;
    if (killer) {
      killer.kos++;
      if (killer.alive) killer.charges = Math.min(MAX_CHARGES, killer.charges + KO_CHARGES);
      this.broadcast('ko', { killer: killer.name, victim: p.name, place: p.place, virus: !killer.alive });
    } else this.broadcast('ko', { victim: p.name, reason, place: p.place });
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
    const V = virusById(m && m.kind);
    if (s.phase !== 'play' || !p || !this.canInfect(p) || !V) return;
    const to = m && typeof m.to === 'string' ? m.to : '';
    const victim = s.players.get(to);
    if (!victim || !victim.alive || to === id) { client.send('virusDenied', { kind: V.id, why: 'gone' }); return; }
    const now = Date.now(), ve = this.extra.get(to);
    if (now - (ve.lastVirus || 0) < this.virusGuard) { client.send('virusDenied', { kind: V.id, why: 'guard', to: victim.name }); return; }
    if (p.energy < V.cost || now - (e.lastVirusSent || 0) < VIRUS_COOLDOWN) { client.send('virusDenied', { kind: V.id }); return; }
    p.energy -= V.cost;
    e.lastVirusSent = now;
    ve.lastVirus = now;
    ve.attacker = { id, t: now };
    const d = { kind: V.id, from: p.name };
    if (V.pos && Number.isFinite(m.x) && Number.isFinite(m.y)) { d.x = Math.round(m.x); d.y = Math.round(Math.min(VH - 300, Math.max(70, m.y))); }
    if (V.pos) d.pid = -(this.pidSeq = (this.pidSeq || 0) + 1);
    this.event(to, 'virus', d);
    this.mirror(to, 'virus', d);
    client.send('virusSent', { kind: V.id, to: victim.name });
  },
};
