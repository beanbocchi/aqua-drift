import { RoyaleRoom } from './RoyaleRoom.js';
import { num } from './BaseRoom.js';
import { FVW_ROUND_S, FVW_RAM_MAX, FVW_RAM_START, FVW_RAM_EVERY, FVW_GUARD, fvwWindows } from '../../../shared/duel.js';

/**
 * Fish vs Windows: a third of the room plays Windows and has no fish. Windows watch a fish and spend RAM
 * to drop pop-ups and updates into its course. Fish win if anyone is still swimming when the clock runs out.
 */
export class FvwRoom extends RoyaleRoom {
  mode = 'fvw';
  trolls = false;
  virusGuard = FVW_GUARD;
  winRounds = new Map();

  messages = {
    ...this.messages,
    watch: (c, m) => {
      const p = this.state.players.get(c.sessionId), to = m && typeof m.id === 'string' ? m.id : '';
      if (p && p.role === 'win' && this.state.players.get(to)?.role === 'fish') p.watch = to;
    },
    cursor: (c, m) => {
      const p = this.state.players.get(c.sessionId);
      if (!p || p.role !== 'win' || !m) return;
      p.cx = num(m.x, -1000, 1e7);
      p.cy = num(m.y, -400, 1400);
    },
  };

  canInfect(p) { return p.role === 'win'; }

  /** Windows have no world of their own: they get every course hit, and the pop-ups dropped on the fish they watch. */
  mirror(id, k, d) {
    for (const [wid, p] of this.state.players) {
      if (p.role !== 'win' || (k === 'virus' && p.watch !== id)) continue;
      this.clientOf(wid)?.send('mirror', { k, d });
    }
  }

  onStart() {
    const ids = [...this.state.players.keys()];
    const n = fvwWindows(ids.length);
    const order = ids.map((id) => [id, (this.winRounds.get(id) || 0) + Math.random() * 0.5]).sort((a, b) => a[1] - b[1]);
    const wins = new Set(order.slice(0, n).map(([id]) => id));
    this.roles = {};
    for (const [id, p] of this.state.players) {
      const win = wins.has(id);
      p.role = win ? 'win' : 'fish';
      p.watch = '';
      this.roles[id] = p.role;
      if (win) {
        this.winRounds.set(id, (this.winRounds.get(id) || 0) + 1);
        p.alive = false;
        p.energy = FVW_RAM_START;
        this.extra.get(id).w = null;
      }
    }
    this.left = FVW_ROUND_S;
    this.state.left = Math.ceil(this.left);
    this.ramT = 0;
  }

  countdownExtra() { return { roles: this.roles }; }

  onTick(dt) {
    const s = this.state;
    this.ramT += dt;
    if (this.ramT >= FVW_RAM_EVERY) {
      this.ramT = 0;
      for (const p of s.players.values()) if (p.role === 'win' && p.connected && p.energy < FVW_RAM_MAX) p.energy++;
    }
    this.left -= dt;
    s.left = Math.max(0, Math.ceil(this.left));
    if (this.left <= 0) this.teamWin('fish', 'survived');
  }

  onEliminated(id, p, reason) {
    p.energy = 0;
    const a = this.extra.get(id)?.attacker;
    const killer = a && Date.now() - a.t < 15000 ? this.state.players.get(a.id) : null;
    if (killer) killer.kos++;
    this.broadcast('ko', { killer: killer ? killer.name : '', victim: p.name, reason, virus: true, place: 0 });
  }

  checkEnd() {
    if (!this.running()) return;
    const fish = [...this.state.players.values()].filter((p) => p.role === 'fish' && p.alive);
    if (!fish.length) this.teamWin('win', 'crashed');
  }

  teamWin(team, reason) {
    const s = this.state;
    if (s.phase === 'over') return;
    for (const p of s.players.values()) if (p.role === team) p.wins++;
    this.finish(team, reason);
    this.system(team === 'fish' ? 'The fish survived Windows!' : 'Windows crashed every fish!');
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    super.onLeave(client);
    if (p && p.role === 'win' && this.running() && ![...this.state.players.values()].some((q) => q.role === 'win')) this.teamWin('fish', 'forfeit');
  }
}
