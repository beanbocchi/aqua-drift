// Aero gadget-style notifications in the bottom-right corner.
import { G } from './state.js';

const box = document.getElementById('toasts');

export function toast(title, body, kind = 'info', dur = 3.8) {
  if (G.replay) return;
  const el = document.createElement('div');
  el.className = 'toast ' + (kind === 'balloon' || kind === 'msn' ? '' : 'glass ') + kind;
  el.innerHTML = kind === 'msn'
    ? '<div class="msn-pop-title"><i class="msn-logo"></i>Aqua Messenger</div><div class="msn-pop-body"><i class="dp"></i><div class="toast-text"><div class="toast-title"></div><div class="toast-body"></div></div></div>'
    : '<div class="toast-ico"></div><div class="toast-text"><div class="toast-title"></div><div class="toast-body"></div></div>' + (kind === 'balloon' ? '<i class="balloon-x" aria-hidden="true"></i>' : '');
  el.querySelector('.toast-title').textContent = title;
  el.querySelector('.toast-body').textContent = body;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 400);
  }, dur * 1000);
  return el;
}
