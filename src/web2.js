// 2007 internet hazards: download pages full of fake buttons, "your PC has issues" scanners,
// adware bursts, a punch-the-monkey banner and the free_song.mp3 gamble. Shared simulation.
import { SPAWN_FLOOR, POPUPS, POWER, CAPSULE_POOL } from './config.js';
import { G, hooks, sr, sweighted, breed } from './state.js';
import { V } from './view.js';
import { addScore, addAir } from './scoring.js';
import { spawnAir, nextId } from './level.js';
import { applyPower } from './powers.js';
import { burst, addText } from './effects.js';
import { sfx } from './audio.js';
import { say } from './narrator.js';
import { toast } from './toast.js';

export const DL_W = 300, DL_H = 178;
// Button slots on a download page (relative to the window).
export const DL_SLOTS = [
  { x: 18, y: 40, w: 172, h: 40 },
  { x: 200, y: 44, w: 84, h: 70 },
  { x: 18, y: 92, w: 172, h: 34 },
  { x: 40, y: 140, w: 120, h: 22 },
];
export const SCAN_BTN = { x: 30, y: 92, w: 160, h: 28 };
export const MONKEY = { w: 270, h: 62, head: { x: 8, y: 6, w: 56, h: 50 } };

const GOOD = CAPSULE_POOL.filter(([k]) => !POWER[k].troll && k !== 'p2p');
const BAD = CAPSULE_POOL.filter(([k]) => POWER[k].troll);

export function addDownloadPage(level, x, y, r) {
  level.obs.push({ ...nextId(level), type: 'dl', x: x - DL_W / 2, y, w: DL_W, h: DL_H, real: (r() * DL_SLOTS.length) | 0, used: [0, 0, 0, 0], mov: null, flash: 0, seed: r() * 1000 });
}

export function addScanPopup(level, x, y, r) {
  level.obs.push({ ...nextId(level), type: 'popup', scan: true, x: x - 110, y, w: 220, h: 132, hp: 4, maxHp: 4, v: 0, mov: null, flash: 0, seed: r() * 1000 });
}

export function addMonkey(level, x, y, r) {
  level.obs.push({ ...nextId(level), type: 'monkey', x: x - MONKEY.w / 2, x0: x - MONKEY.w / 2, y, w: MONKEY.w, h: MONKEY.h, amp: 120 + r() * 80, spd: 0.9 + r() * 0.6, ph: r() * 6.28, mov: null, flash: 0, seed: r() * 1000 });
}

/** A course piece is used up: gone here, and in every other world on this course. */
function gone(o) {
  o.dead = true;
  if (o.id) hooks.brick(o.id, 0);
}

const inside = (c, o, oy, b, pad = 8) => c.cx >= o.x + b.x - pad && c.cx <= o.x + b.x + b.w + pad && c.cy >= oy + b.y - pad && c.cy <= oy + b.y + b.h + pad;

function adPopup(x, y) {
  const w = 178, h = 104;
  G.level.obs.push({ type: 'popup', x: x - w / 2, y: Math.max(90, Math.min(SPAWN_FLOOR - h, y)), w, h, hp: 2, maxHp: 2, v: (sr() * POPUPS.length) | 0, mov: null, flash: 1, open: 0, ghost: true, seed: sr() * 1000 });
}

/** The bubble hit a download page. Returns true when it was handled (always bounces first). */
export function hitDownload(o, c) {
  const i = DL_SLOTS.findIndex((b, k) => !o.used[k] && inside(c, o, c.oy, b));
  if (i < 0) { sfx.wall(); return; }
  const cx = o.x + DL_SLOTS[i].x + DL_SLOTS[i].w / 2, cy = c.oy + DL_SLOTS[i].y;
  if (i === o.real) {
    gone(o);
    const pts = addScore(500);
    addText(cx, cy - 20, `Real download! +${pts}`, '#d9ffb0', 28);
    burst(cx, cy, 30, ['#ffffff', '#7ee04a', '#d9ffb0'], 'spark');
    applyPower(sweighted(GOOD), cx, cy);
    spawnAir(cx, cy + 30);
    sfx.close();
    say('dlreal', { cooldown: 30000 });
    return;
  }
  o.used[i] = 1;
  o.flash = 1;
  addText(cx, cy - 16, 'That was an ad', '#ffd2d2', 22);
  adPopup(o.x + o.w + 140, c.oy + sr() * 120);
  sfx.error();
  if (o.used.filter(Boolean).length >= DL_SLOTS.length - 1) {
    gone(o);
    addText(o.x + o.w / 2, c.oy + 40, '404 Not Found', '#ffffff', 26);
    burst(o.x + o.w / 2, c.oy + o.h / 2, 20, ['#ffffff', '#cfefff'], 'shard');
  }
  say('dlfake', { cooldown: 20000 });
}

/** The big green "Scan now" button installs adware. Returns true when it was pressed. */
export function hitScan(o, c) {
  if (!inside(c, o, c.oy, SCAN_BTN, 4)) return false;
  gone(o);
  G.fx.toolbar = Math.max(G.fx.toolbar, 8);
  addText(o.x + o.w / 2, c.oy + 40, 'Installing PC Cleaner Pro 2007…', '#ffd2d2', 22);
  adPopup(o.x + o.w + 160, c.oy - 40);
  adPopup(o.x + o.w + 340, c.oy + 80);
  sfx.scam();
  toast('PC Cleaner Pro 2007', 'Found 1,337 problems. Buy the full version to fix them!', 'bad');
  say('scan', { cooldown: 20000 });
  return true;
}

export function hitMonkey(o, c) {
  if (!inside(c, o, c.oy, MONKEY.head, 10)) { sfx.wall(); return; }
  gone(o);
  const pts = addScore(300);
  addText(o.x + 40, c.oy - 10, `You punched the monkey! +${pts}`, '#fff2a0', 26);
  addAir(0.08);
  burst(o.x + 36, c.oy + 30, 26, ['#ffffff', '#ffd36b', '#ff8b45'], 'spark');
  sfx.combo(4);
  say('monkey', { cooldown: 30000 });
}

export function updateWeb2() {
  for (const o of G.level.obs) {
    if (o.type === 'monkey' && !o.dead) o.x = o.x0 + Math.sin(G.wt * o.spd + o.ph) * o.amp;
  }
}

/** free_song.mp3 from a file-sharing app: a coin flip between a power-up and a troll. */
export function openMp3(x, y) {
  const good = sr() < 0.5 + (breed().luck || 0) * 0.5;
  const kind = sweighted(good ? GOOD : BAD);
  addText(x, y - 56, good ? 'free_song.mp3: it was real!' : 'free_song.mp3.exe', good ? '#d9ffb0' : '#ffd2d2', 20);
  applyPower(kind, x, y);
}

/** Adware: three "helpful offers" open at once ahead of the bubble. */
export function adwareBurst() {
  const x = G.camX + V.VW * 0.78;
  for (let i = 0; i < 3; i++) adPopup(x + i * 70, 100 + i * 90);
  toast('FishBar Deluxe', 'Thanks for installing! We added 3 offers you will love.', 'bad');
  sfx.error();
  say('adware', { cooldown: 30000 });
}
