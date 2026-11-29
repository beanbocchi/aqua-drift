// Aero gadget-style notifications in the bottom-right corner.
import { G } from './state.js';

const box = document.getElementById('toasts');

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
  for (const t of box.children) if (t.dataset.key === el.dataset.key) { t.remove(); break; }
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 400);
  }, dur * 1000);
  return el;
}
