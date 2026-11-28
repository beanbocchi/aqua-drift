// The glossy buddy narrator: meme captions (text only, no speech).
import { LINES } from './config.js';
import { settings } from './settings.js';
import { pick } from './util.js';
import { G } from './state.js';

const el = document.getElementById('narrator');
const cap = el.querySelector('.caption');
const queue = [];
const lastSaid = {};
let busy = false;
let timer = 0;

/**
 * Say one random line of `key` (or every line in order with `all`).
 * Chatter is dropped while the buddy is already talking unless `force`.
 */
export function say(key, { force = false, all = false, cooldown = 12000 } = {}) {
  if (G.replay || !settings.narrator) return;
  const now = performance.now();
  if (!force && lastSaid[key] && now - lastSaid[key] < cooldown) return;
  if (!force && busy) return;
  lastSaid[key] = now;
  const lines = LINES[key] || [key];
  if (force) { queue.length = 0; clearTimeout(timer); }
  if (all) queue.push(...lines); else queue.push(pick(lines));
  if (force || !busy) next();
}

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
  cap.textContent = line;
  el.classList.remove('talk');
  void el.offsetWidth;
  el.classList.add('on', 'talk');
  const dur = Math.max(2400, line.split(' ').length * 360 + 1000);
  timer = setTimeout(next, dur);
}
