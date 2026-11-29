// Aero gadget-style notifications in the bottom-right corner, one at a time.
import { G } from './state.js';

const box = document.getElementById('toasts');
const queue = [];
let cur = null, timer = 0, endAt = 0;

export function toast(title, body, kind = 'info', dur = 3.8, ico = '') {
  if (G.replay) return;
  const el = document.createElement('div');
  el.className = 'toast ' + (kind === 'balloon' || kind === 'msn' ? '' : 'glass ') + kind;
  el.innerHTML = kind === 'msn'
    ? '<div class="msn-pop-title"><i class="msn-logo"></i>Aqua Messenger</div><div class="msn-pop-body"><i class="dp"></i><div class="toast-text"><div class="toast-title"></div><div class="toast-body"></div></div></div>'
    : '<div class="toast-ico"></div><div class="toast-text"><div class="toast-title"></div><div class="toast-body"></div></div>' + (kind === 'balloon' ? '<i class="balloon-x" aria-hidden="true"></i>' : '');
  el.querySelector('.toast-title').textContent = title;
  el.querySelector('.toast-body').textContent = body;
  if (ico) el.querySelector('.toast-ico').dataset.ico = ico;
  el.dataset.key = `${kind}\n${title}\n${body}`;
  el.dur = dur * 1000;
  if (cur && cur.dataset.key === el.dataset.key) { hold(cur, el.dur); return cur; }
  const i = queue.findIndex((q) => q.dataset.key === el.dataset.key);
  if (i >= 0) queue.splice(i, 1);
  queue.push(el);
  while (queue.length > 3) queue.shift();
  if (!cur) next();
  else hold(cur, Math.min(endAt - performance.now(), 1200));
  return el;
}

function hold(el, ms) {
  clearTimeout(timer);
  endAt = performance.now() + ms;
  timer = setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }, Math.max(0, ms));
}

function next() {
  cur = queue.shift() || null;
  if (!cur) return;
  box.appendChild(cur);
  hold(cur, queue.length ? Math.min(cur.dur, 1800) : cur.dur);
}

new MutationObserver(() => { if (cur && !cur.isConnected) { clearTimeout(timer); next(); } }).observe(box, { childList: true });

/** Drops the toasts that only make sense on the menu (marked with data-menu) once a round starts. */
export function dropMenuToasts() {
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].dataset.menu) queue.splice(i, 1);
  if (cur && cur.dataset.menu) cur.remove();
}
