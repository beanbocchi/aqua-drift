// Closing a window leaves a glass ghost that shrinks and fades, like Vista's close animation.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function ghost(win) {
  const r = win.getBoundingClientRect();
  if (!r.width) return;
  const g = win.cloneNode(true);
  g.removeAttribute('id');
  g.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  g.querySelectorAll('[name]').forEach((n) => n.removeAttribute('name'));
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.classList.add('win-ghost');
  Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  document.body.appendChild(g);
  setTimeout(() => g.remove(), 260);
}

export function bindWinFx() {
  const obs = new MutationObserver((list) => {
    if (calm.matches || document.body.classList.contains('lite')) return;
    for (const m of list) {
      const o = m.target;
      if (!o.classList.contains('hidden') || (m.oldValue || '').includes('hidden')) continue;
      const win = o.querySelector(':scope > .win');
      if (!win) continue;
      o.classList.remove('hidden');
      ghost(win);
      o.classList.add('hidden');
    }
    obs.takeRecords();
  });
  obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
}
