// Click the clock gadget for a Windows 7 style calendar flyout that marks the days you played.
import { stats, saveStats } from './achievements.js';

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
let shown = new Date(), tick = 0;

/** Remember that the player swam today. Returns the streak in days when today is new, else 0. */
export function markPlayed() {
  const days = Array.isArray(stats.days) ? stats.days : (stats.days = []);
  const k = dayKey();
  if (days.includes(k)) return 0;
  days.push(k);
  if (days.length > 400) days.shift();
  saveStats();
  const have = new Set(days), d = new Date();
  let n = 0;
  while (have.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

function header() {
  const d = new Date();
  $('calTime').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  $('calDate').textContent = d.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function render() {
  const grid = $('calGrid'), y = shown.getFullYear(), m = shown.getMonth();
  const played = new Set(Array.isArray(stats.days) ? stats.days : []), today = dayKey();
  $('calMonth').textContent = shown.toLocaleDateString([], { month: 'long', year: 'numeric' });
  grid.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const h = document.createElement('b');
    h.textContent = new Date(2023, 0, 1 + i).toLocaleDateString([], { weekday: 'short' }).slice(0, 2);
    grid.appendChild(h);
  }
  const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = dayKey(d);
    const c = document.createElement('span');
    c.textContent = d.getDate();
    if (d.getMonth() !== m) c.className = 'out';
    if (played.has(k)) { c.classList.add('played'); c.title = 'You swam this day'; }
    if (k === today) c.classList.add('today');
    grid.appendChild(c);
  }
  const n = played.size;
  $('calFoot').textContent = n ? `You have swum on ${n} day${n === 1 ? '' : 's'}.` : 'Swim today to mark it with a bubble.';
}

export function openCal(on) {
  const f = $('calFly');
  if (!on && f.contains(document.activeElement)) document.activeElement.blur();
  f.classList.toggle('hidden', !on);
  clearInterval(tick);
  if (!on) return;
  shown = new Date();
  header();
  render();
  tick = setInterval(header, 1000);
  $('calNext').focus();
}
export const calOpen = () => !$('calFly').classList.contains('hidden');

export function bindCal() {
  const clock = document.querySelector('#sidebar .clock');
  clock.addEventListener('click', () => openCal(!calOpen()));
  const step = (d) => { shown = new Date(shown.getFullYear(), shown.getMonth() + d, 1); render(); };
  $('calPrev').addEventListener('click', () => step(-1));
  $('calNext').addEventListener('click', () => step(1));
  $('calFly').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') openCal(false);
    else if (e.key === 'PageUp') step(-1);
    else if (e.key === 'PageDown') step(1);
  });
  document.addEventListener('pointerdown', (e) => { if (calOpen() && !e.target.closest('#calFly, #sidebar .clock')) openCal(false); }, true);
}
