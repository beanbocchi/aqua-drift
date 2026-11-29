import { START_RESTORES } from '../../../../shared/duel.js';

/**
 * Co-op: the whole team swims in one world (see BaseRoom's team world). Bosses, restore points and respawns
 * all happen inside that world, so the rules here only cover the lobby side. Called with `this` = the room.
 */
export const coop = {
  infect() { return false; },

  start() {
    const s = this.state;
    s.zone = 0;
    s.cleared = -1;
    s.restores = START_RESTORES;
    s.boss.active = false;
  },

  eliminated(id, p, reason) {
    this.ko(id, p, null, { reason });
  },

  skip(id, m) {
    if (this.state.phase === 'play' && m.boss) this.teamEvent('jump');
  },
};
