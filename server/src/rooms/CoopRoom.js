import { BaseRoom, num } from './BaseRoom.js';
import { RESPAWN_S, START_RESTORES } from '../../../shared/duel.js';
import { ZONE_LEN, ZONE_COUNT, bossGate, bossHp, modFor, scrollSpeed } from '../../../shared/run.js';

export class CoopRoom extends BaseRoom {
  mode = 'coop';
  trolls = false;
  checkpoint = 0;

  startZone() { return this.checkpoint; }

  onStart(zone) {
    const s = this.state;
    s.cam = zone * ZONE_LEN;
    s.zone = zone;
    s.cleared = zone - 1;
    s.restores = START_RESTORES;
    s.scrollV = 0;
    s.boss.active = false;
    this.mod = modFor(s.seed);
  }

  tick(dt) {
    const s = this.state;
    if (s.phase !== 'play') return;
    const gate = s.cleared < s.zone ? bossGate(s.zone) : Infinity;
    if (s.cam >= gate) {
      s.cam = gate;
      s.scrollV = 0;
      if (!s.boss.active) this.spawnBoss();
      s.boss.t += dt;
    } else {
      s.scrollV = scrollSpeed(s.zone, s.cam, this.mod.scroll || 1);
      s.cam = Math.min(gate, s.cam + s.scrollV * dt);
    }
    const z = Math.floor(s.cam / ZONE_LEN);
    if (z > s.zone) s.zone = z;
    for (const [id, p] of s.players) {
      if (p.alive || p.respawn <= 0) continue;
      p.respawn = Math.max(0, p.respawn - dt);
      if (p.respawn === 0) this.revive(id);
    }
  }

  spawnBoss() {
    const s = this.state;
    const hp = bossHp(s.zone, Math.max(1, this.alive().length));
    Object.assign(s.boss, { active: true, zone: s.zone, hp, maxHp: hp, target: 1, t: 0 });
  }

  bossHit(client, m) {
    const s = this.state, b = s.boss;
    const p = s.players.get(client.sessionId);
    const e = this.extra.get(client.sessionId);
    if (s.phase !== 'play' || !b.active || !p || !p.alive || b.t < 1.2) return;
    const now = Date.now();
    if (now - e.lastHit < 250) return;
    e.lastHit = now;
    const ping = m && m.i === -1;
    const i = ping ? -1 : num(m && m.i, 0, 2) | 0;
    const crit = !ping && i === b.target;
    b.hp = Math.max(0, b.hp - (crit ? 3 : 1));
    if (crit) {
      let n = i;
      while (n === i) n = (Math.random() * 3) | 0;
      b.target = n;
    }
    this.broadcast('bossHit', { by: p.name, crit, i }, { except: client });
    if (b.hp === 0) this.bossDown(p.name);
  }

  bossDown(by) {
    const s = this.state;
    s.boss.active = false;
    s.cleared = s.zone;
    this.checkpoint = s.zone + 1;
    s.restores = Math.min(9, s.restores + 1);
    for (const [id, p] of s.players) if (!p.alive && p.connected) this.revive(id);
    this.broadcast('bossDown', { by, zone: s.zone });
    if (s.zone >= ZONE_COUNT - 1) {
      this.checkpoint = 0;
      this.system(`${by} closed the last dialog. The whole internet is clean!`);
      this.finish('', 'clear');
      return;
    }
    this.system(`${by} closed the dialog. Restore point created!`);
  }

  skip(id, m) {
    const s = this.state;
    if (s.phase !== 'play') return;
    if (m && m.boss) { s.cam = bossGate(s.zone); return; }
    if (m && m.kill) { s.boss.hp = 1; this.bossHit(this.clientOf(id), { i: s.boss.target }); }
  }

  revive(id) {
    const p = this.state.players.get(id);
    if (!p || p.alive) return;
    p.alive = true;
    p.respawn = 0;
    p.air = 100;
    this.extra.get(id).lastPos = Date.now() + 4000;
    this.clientOf(id)?.send('respawn', {});
  }

  onEliminated(id, p, reason) {
    const s = this.state;
    if (reason !== 'afk' && reason !== 'forfeit' && s.restores > 0) {
      s.restores--;
      p.respawn = RESPAWN_S;
    } else p.respawn = 0;
  }

  checkEnd() {
    const s = this.state;
    if (s.phase !== 'play') return;
    if (this.alive().length) return;
    if ([...s.players.values()].some((p) => p.respawn > 0)) return;
    this.finish('', 'wipe');
  }
}
