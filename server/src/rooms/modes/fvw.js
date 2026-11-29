import { FVW_ROUND_S, FVW_RAM_MAX, FVW_RAM_START, FVW_RAM_EVERY, FVW_GUARD, fvwWindows } from '../../../../shared/duel.js';
import { royale } from './royale.js';

/**
 * Fish vs Windows: a third of the players are Windows and have no fish. Windows watch a fish and spend RAM
 * to drop pop-ups and updates into its course. Fish win if anyone is still swimming when the clock runs out.
 */
export const fvw = {
  trolls: false,
  guard: FVW_GUARD,
  virus: royale.virus,

  infect(p) { return p.role === 'win'; },

  start(ids) {
    const n = fvwWindows(ids.length);
    const order = ids.map((id) => [id, (this.winRounds.get(id) || 0) + Math.random() * 0.5]).sort((a, b) => a[1] - b[1]);
    const wins = new Set(order.slice(0, n).map(([id]) => id));
    for (const id of ids) {
      const p = this.state.players.get(id), win = wins.has(id);
      p.role = win ? 'win' : 'fish';
      this.roles[id] = p.role;
      if (!win) continue;
      this.winRounds.set(id, (this.winRounds.get(id) || 0) + 1);
      p.alive = false;
      p.energy = FVW_RAM_START;
      this.extra.get(id).w = null;
    }
    this.left = FVW_ROUND_S;
    this.state.left = Math.ceil(this.left);
    this.ramT = 0;
  },

  tick(dt) {
    const s = this.state;
    this.ramT += dt;
    if (this.ramT >= FVW_RAM_EVERY) {
      this.ramT = 0;
      for (const p of s.players.values()) if (p.role === 'win' && p.connected && p.energy < FVW_RAM_MAX) p.energy++;
    }
    this.left -= dt;
    s.left = Math.max(0, Math.ceil(this.left));
    if (this.left <= 0) fvw.teamWin.call(this, 'fish', 'survived');
  },

  eliminated(id, p, reason) {
    p.energy = 0;
    const a = this.extra.get(id)?.attacker;
    const killer = a && Date.now() - a.t < 15000 ? this.state.players.get(a.id) : null;
    if (killer) killer.kos++;
    this.broadcast('ko', { killer: killer ? killer.name : '', victim: p.name, reason, virus: true, place: 0 });
  },

  end() {
    const ps = [...this.state.players.values()];
    if (!ps.some((p) => p.role === 'fish' && p.alive)) fvw.teamWin.call(this, 'win', 'crashed');
    else if (!ps.some((p) => p.role === 'win')) fvw.teamWin.call(this, 'fish', 'forfeit');
  },

  teamWin(team, reason) {
    const s = this.state;
    if (s.phase === 'over') return;
    for (const p of s.players.values()) if (p.role === team) p.wins++;
    this.finish(team, reason);
    this.system(team === 'fish' ? 'The fish survived Windows!' : 'Windows crashed every fish!');
  },
};
