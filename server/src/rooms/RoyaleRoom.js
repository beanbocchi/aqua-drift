import { BaseRoom } from './BaseRoom.js';
import { MAX_CHARGES, KO_WINDOW, KO_CHARGES, STORM_EVERY, STORM_STEP } from '../../../shared/duel.js';

export class RoyaleRoom extends BaseRoom {
  mode = 'royale';

  tick(dt) {
    const s = this.state;
    if (s.phase !== 'play') return;
    this.stormT += dt;
    if (this.stormT < STORM_EVERY) return;
    this.stormT = 0;
    s.storm = Math.round((s.storm + STORM_STEP) * 100) / 100;
    this.broadcast('storm', { storm: s.storm });
    this.system(`Bandwidth upgrade! Everyone now scrolls at ${Math.round(s.storm * 100)}% speed.`);
  }

  pickTarget(id) {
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
  }

  onEliminated(id, p, reason) {
    const a = this.extra.get(id)?.attacker;
    const killer = a && Date.now() - a.t < KO_WINDOW ? this.state.players.get(a.id) : null;
    if (killer && killer.alive) {
      killer.kos++;
      killer.charges = Math.min(MAX_CHARGES, killer.charges + KO_CHARGES);
      this.broadcast('ko', { killer: killer.name, victim: p.name, place: p.place });
    } else this.broadcast('ko', { victim: p.name, reason, place: p.place });
  }
}
