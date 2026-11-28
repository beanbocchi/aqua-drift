// Aero gadget-style notifications in the bottom-right corner.
import { G } from './state.js';

const box = document.getElementById('toasts');

export function toast(title, body, kind = 'info', dur = 3.8) {
  if (G.replay) return;
  const el = document.createElement('div');
  el.className = 'toast glass ' + kind;
  el.innerHTML = '<div class="toast-ico"></div><div class="toast-text"><div class="toast-title"></div><div class="toast-body"></div></div>';
  el.querySelector('.toast-title').textContent = title;
  el.querySelector('.toast-body').textContent = body;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 400);
  }, dur * 1000);
}
