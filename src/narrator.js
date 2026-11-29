// The glossy buddy narrator: meme captions (text only, no speech).
import { LINES } from './config.js';
import { settings } from './settings.js';
import { pick } from './util.js';
import { G } from './state.js';
import { drawPic } from './render/tippics.js';

const el = document.getElementById('narrator');
const cap = el.querySelector('.caption');
const pic = el.querySelector('.tip-pic');
const queue = [];
const lastSaid = {};
let busy = false;
let timer = 0;
let quiet = false;

/** Task Manager can end narrator.exe: quiet until the next run. */
export function silence(on) { quiet = on; if (on) hush(); }

/**
 * Say one random line of `key` (or every line in order with `all`).
 * Chatter is dropped while the buddy is already talking unless `force`.
 */
export function say(key, { force = false, all = false, cooldown = 12000 } = {}) {
  if (G.replay || G.watching || !settings.narrator || quiet) return;
  const now = performance.now();
  if (!force && lastSaid[key] && now - lastSaid[key] < cooldown) return;
  if (!force && busy) return;
  lastSaid[key] = now;
  const lines = LINES[key] || [key];
  if (force) { queue.length = 0; clearTimeout(timer); }
  if (all) queue.push(...lines); else queue.push(pick(lines));
  if (force || !busy) next();
}

/** A how-to-play tip: one line plus a little picture of what to do. */
export function tipSay(text, picKey, force = false) {
  if (G.replay || !settings.narrator || quiet || (busy && !force)) return;
  if (force) { queue.length = 0; clearTimeout(timer); }
  queue.push({ text, pic: picKey });
  next();
}

export const talking = () => busy;

export function hush() {
  queue.length = 0;
  clearTimeout(timer);
  busy = false;
  el.classList.remove('on');
}

function next() {
  const line = queue.shift();
  if (!line) { busy = false; el.classList.remove('on'); return; }
  busy = true;
  const text = typeof line === 'string' ? line : line.text;
  cap.textContent = text;
  pic.hidden = !line.pic;
  if (line.pic) drawPic(pic, line.pic);
  el.classList.remove('talk');
  void el.offsetWidth;
  el.classList.add('on', 'talk');
  const dur = Math.max(2400, text.split(' ').length * 360 + 1000) + (line.pic ? 1800 : 0);
  timer = setTimeout(next, dur);
}
