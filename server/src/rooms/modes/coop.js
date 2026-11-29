import { RESPAWN_S, START_RESTORES } from '../../../../shared/duel.js';
import { ZONE_COUNT, bossHp } from '../../../../shared/run.js';

const ENTER = 1.2, UAC_WINDOW = 2000, RESTORE_EVERY = 9;
const pick3 = (not) => { let n = not; while (n === not) n = (Math.random() * 3) | 0; return n; };
const playing = (p) => p.connected && p.role !== 'watch';

/** Co-op: clear zones and close the boss dialogs together. Late joiners drop straight in. Called with `this` = the room. */
export const coop = {
  trolls: false,

  infect() { return false; },

  start() {
    const s = this.state;
    s.zone = 0;
    s.cleared = -1;
    s.restores = START_RESTORES;
    s.boss.active = false;
    Object.assign(this, { bossPh: 0, uacOpen: false, uacAt: new Map(), restoreT: 4, chip: 0 });
  },

  syncWorld(id, p, e, i) {
    const s = this.state;
    if (i.boss === s.cleared + 1 && i.bossT >= ENTER && !s.boss.active && s.phase === 'play') coop.spawnBoss.call(this, i.boss);
    if (!p.alive && e.reviveAt && i.alive) { p.alive = true; p.air = 100; e.reviveAt = 0; }
  },

  tick(dt) {
    const s = this.state;
    if (s.boss.active) s.boss.t += dt;
    if (this.uacOpen && s.boss.active && this.alive().length < 2) coop.uacDone.call(this, '');
    coop.tickRestorePoints.call(this, dt);
    s.cam = Math.max(0, ...[...s.players.values()].map((p) => p.cam));
    for (const [id, p] of s.players) {
      if (p.alive || p.respawn <= 0) continue;
      p.respawn = Math.max(0, p.respawn - dt);
      if (p.respawn === 0) coop.revive.call(this, id);
    }
  },

  spawnBoss(z) {
    const s = this.state;
    s.zone = z;
    const hp = bossHp(z, Math.max(1, this.alive().length));
    Object.assign(s.boss, { active: true, zone: z, hp, maxHp: hp, target: 1, t: 0 });
    this.bossPh = 0;
    this.uacOpen = false;
    this.uacAt.clear();
    this.restoreT = 4;
    for (const p of s.players.values()) p.bt = (Math.random() * 3) | 0;
  },

  /** Shared HP crossed 66% or 33%: every world enters the next phase on the same tick. */
  phaseCheck() {
    const s = this.state, b = s.boss;
    if (!b.active || b.hp <= 0) return;
    const k = b.hp / b.maxHp, ph = k <= 0.34 ? 2 : k <= 0.67 ? 1 : 0;
    if (ph <= this.bossPh) return;
    this.bossPh = ph;
    const uac = ph === 2 && this.alive().length >= 2 ? 1 : 0;
    if (uac) { this.uacOpen = true; this.uacAt.clear(); }
    for (const id of s.players.keys()) this.event(id, 'bossPhase', { z: b.zone, ph, uac });
  },

  uac(id, z) {
    const s = this.state, b = s.boss, p = s.players.get(id);
    if (!this.uacOpen || !b.active || z !== b.zone || !p || !p.alive) return;
    const now = Date.now();
    this.uacAt.set(id, now);
    const mate = [...this.uacAt].find(([k, t]) => k !== id && now - t <= UAC_WINDOW);
    if (mate) { coop.uacDone.call(this, `${s.players.get(mate[0])?.name || 'Someone'} and ${p.name}`); return; }
    this.broadcast('uacPing', { by: p.name }, { except: this.clientOf(id) });
  },

  uacDone(who) {
    const b = this.state.boss;
    this.uacOpen = false;
    this.uacAt.clear();
    for (const id of this.state.players.keys()) this.event(id, 'uacOk', { z: b.zone });
    if (who) this.system(`${who} clicked Allow together. The dialog is open to attack!`);
  },

  /** Out of restores, a dead teammate waits for the boss to fall; the boss drops restore points the living can catch. */
  stranded() {
    return [...this.state.players].filter(([k, p]) => !p.alive && playing(p) && p.respawn <= 0 && !this.extra.get(k)?.reviveAt);
  },

  tickRestorePoints(dt) {
    const s = this.state;
    if (s.phase !== 'play' || !s.boss.active || !coop.stranded.call(this).length) { this.restoreT = 4; return; }
    if ((this.restoreT -= dt) > 0) return;
    this.restoreT = RESTORE_EVERY;
    for (const [id, p] of s.players) if (p.alive) this.event(id, 'restorePt');
  },

  restorePt(id) {
    const s = this.state, p = s.players.get(id);
    if (!p || !p.alive || s.phase !== 'play') return;
    const down = coop.stranded.call(this);
    if (!down.length) return;
    const [did, d] = down[0];
    coop.revive.call(this, did);
    this.system(`${p.name} caught a restore point. ${d.name} is back!`);
  },

  bossHit(id, i, z) {
    const s = this.state, b = s.boss;
    const p = s.players.get(id);
    if (s.phase !== 'play' || !b.active || !p || z !== b.zone) return;
    const ping = i === -1, parry = i === -2, glance = i === -3;
    const any = i >= 10, btn = any ? i - 10 : i;
    const crit = !ping && !parry && !glance && (any || btn === p.bt);
    let dmg = parry ? 2 : (crit ? 3 : 1) * (!ping && p.breed === 'sword' ? 2 : 1);
    if (glance) { this.chip = (this.chip || 0) + (p.breed === 'sword' ? 2 : 1); dmg = Math.floor(this.chip / 2); this.chip %= 2; }
    b.hp = Math.max(0, b.hp - dmg);
    if (crit && !any) p.bt = pick3(btn);
    this.broadcast('bossHit', { by: p.name, crit, i }, { except: this.clientOf(id) });
    if (b.hp === 0) coop.bossDown.call(this, p.name);
    else coop.phaseCheck.call(this);
  },

  bossDown(by) {
    const s = this.state, z = s.boss.zone;
    s.boss.active = false;
    this.uacOpen = false;
    this.chip = 0;
    s.cleared = z;
    s.restores = Math.min(9, s.restores + 1);
    for (const id of s.players.keys()) this.event(id, 'bossDown', { z, by });
    for (const [id, p] of s.players) if (!p.alive && playing(p)) coop.revive.call(this, id);
    if (z >= ZONE_COUNT - 1) {
      this.system(`${by} closed the last dialog. The whole internet is clean!`);
      this.finish('', 'clear');
      return;
    }
    this.system(`${by} closed the dialog. Restore point created!`);
  },

  skip(id, m) {
    const s = this.state;
    if (s.phase !== 'play') return;
    if (m.boss) for (const k of s.players.keys()) this.event(k, 'jump');
    if (m.drain) s.restores = 0;
    if (m.phase && s.boss.active) { s.boss.hp = Math.max(1, Math.floor(s.boss.maxHp * 0.3)); coop.phaseCheck.call(this); }
    if (m.kill && s.boss.active) { s.boss.hp = 1; coop.bossHit.call(this, id, -1, s.boss.zone); }
  },

  revive(id) {
    const p = this.state.players.get(id);
    const e = this.extra.get(id);
    if (!p || p.alive || !e || e.reviveAt) return;
    p.respawn = 0;
    const ev = this.event(id, 'respawn');
    if (ev) e.reviveAt = ev.t;
    e.lastIn = Math.max(e.lastIn, Date.now() + 4000);
  },

  eliminated(id, p, reason) {
    const s = this.state;
    const e = this.extra.get(id);
    if (e) e.reviveAt = 0;
    if (reason !== 'afk' && reason !== 'forfeit' && s.restores > 0) {
      s.restores--;
      p.respawn = RESPAWN_S;
    } else p.respawn = 0;
  },

  end() {
    const s = this.state;
    if (s.phase !== 'play' || this.alive().length) return;
    if ([...s.players].some(([id, p]) => p.respawn > 0 || this.extra.get(id)?.reviveAt)) return;
    this.finish('', 'wipe');
  },
};
