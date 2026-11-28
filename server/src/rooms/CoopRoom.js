import { BaseRoom } from './BaseRoom.js';
import { RESPAWN_S, START_RESTORES } from '../../../shared/duel.js';
import { ZONE_COUNT, bossHp } from '../../../shared/run.js';

const ENTER = 1.2;

export class CoopRoom extends BaseRoom {
  mode = 'coop';
  trolls = false;
  checkpoint = 0;

  startZone() { return this.checkpoint; }

  onStart(zone) {
    const s = this.state;
    s.zone = zone;
    s.cleared = zone - 1;
    s.restores = START_RESTORES;
    s.boss.active = false;
  }

  syncWorld(id, p, e, i) {
    const s = this.state;
    if (i.boss === s.cleared + 1 && i.bossT >= ENTER && !s.boss.active && s.phase === 'play') this.spawnBoss(i.boss);
    if (!p.alive && e.reviveAt && i.alive) { p.alive = true; p.air = 100; e.reviveAt = 0; }
  }

  onTick(dt) {
    const s = this.state;
    if (s.boss.active) s.boss.t += dt;
    s.cam = Math.max(0, ...[...s.players.values()].map((p) => p.cam));
    for (const [id, p] of s.players) {
      if (p.alive || p.respawn <= 0) continue;
      p.respawn = Math.max(0, p.respawn - dt);
      if (p.respawn === 0) this.revive(id);
    }
  }

  spawnBoss(z) {
    const s = this.state;
    s.zone = z;
    const hp = bossHp(z, Math.max(1, this.alive().length));
    Object.assign(s.boss, { active: true, zone: z, hp, maxHp: hp, target: 1, t: 0 });
  }

  worldBossHit(id, i, z) {
    const s = this.state, b = s.boss;
    const p = s.players.get(id);
    if (s.phase !== 'play' || !b.active || !p || z !== b.zone) return;
    const ping = i === -1;
    const crit = !ping && i === b.target;
    b.hp = Math.max(0, b.hp - (crit ? 3 : 1) * (!ping && p.breed === 'sword' ? 2 : 1));
    if (crit) {
      let n = i;
      while (n === i) n = (Math.random() * 3) | 0;
      b.target = n;
    }
    this.broadcast('bossHit', { by: p.name, crit, i }, { except: this.clientOf(id) });
    if (b.hp === 0) this.bossDown(p.name);
  }

  bossDown(by) {
    const s = this.state, z = s.boss.zone;
    s.boss.active = false;
    s.cleared = z;
    this.checkpoint = z + 1;
    s.restores = Math.min(9, s.restores + 1);
    for (const id of s.players.keys()) this.event(id, 'bossDown', { z, by });
    for (const [id, p] of s.players) if (!p.alive && p.connected) this.revive(id);
    if (z >= ZONE_COUNT - 1) {
      this.checkpoint = 0;
      this.system(`${by} closed the last dialog. The whole internet is clean!`);
      this.finish('', 'clear');
      return;
    }
    this.system(`${by} closed the dialog. Restore point created!`);
  }

  skip(id, m) {
    super.skip(id, m);
    const s = this.state;
    if (s.phase !== 'play') return;
    if (m.boss) for (const k of s.players.keys()) this.event(k, 'jump');
    if (m.kill && s.boss.active) { s.boss.hp = 1; this.worldBossHit(id, -1, s.boss.zone); }
  }

  revive(id) {
    const p = this.state.players.get(id);
    const e = this.extra.get(id);
    if (!p || p.alive || !e || e.reviveAt) return;
    p.respawn = 0;
    const ev = this.event(id, 'respawn');
    if (ev) e.reviveAt = ev.t;
    e.lastIn = Math.max(e.lastIn, Date.now() + 4000);
  }

  onEliminated(id, p, reason) {
    const s = this.state;
    const e = this.extra.get(id);
    if (e) e.reviveAt = 0;
    if (reason !== 'afk' && reason !== 'forfeit' && s.restores > 0) {
      s.restores--;
      p.respawn = RESPAWN_S;
    } else p.respawn = 0;
  }

  checkEnd() {
    const s = this.state;
    if (s.phase !== 'play') return;
    if (this.alive().length) return;
    if ([...s.players].some(([id, p]) => p.respawn > 0 || this.extra.get(id)?.reviveAt)) return;
    this.finish('', 'wipe');
  }
}
