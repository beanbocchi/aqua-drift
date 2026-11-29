// The small bar a Play crash leaves on screen instead of a dialog.
import { G, hooks } from './state.js';

const bar = document.getElementById('deadBar');
let h = {};

export function bindDeadBar(handlers) {
  h = handlers;
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    e.preventDefault();
    ({ swim: h.restart, resume: h.restore, watch: h.watch, menu: h.toMenu, snip: h.snip }[b.dataset.a] || (() => {}))();
  });
}

const btn = (a, key, label) => `<button type="button" class="pill-btn" data-a="${a}"><kbd>${key}</kbd>${label}</button>`;

export function showDeadBar() {
  const d = G.dead;
  if (!d) return;
  const cp = G.checkpoint;
  const watching = d.watch && hooks.watchName ? hooks.watchName(d.watch) : '';
  const canWatch = G.mode === 'sea';
  bar.innerHTML = `<div class="dead-stats"><b></b><span></span></div><div class="dead-acts">${btn('swim', 'Space', 'Swim again')}${cp ? btn('resume', 'R', `Zone ${cp.zone + 1}`) : ''}${canWatch ? btn('watch', 'Tab', watching ? 'Next' : 'Watch') : ''}${btn('snip', 'S', 'Snip')}${btn('menu', 'Esc', 'Menu')}</div><div class="dead-hint"></div>`;
  bar.querySelector('.dead-stats b').textContent = `${d.metres.toLocaleString('en-US')} m${d.record ? ' (record!)' : ''} · ${d.score.toLocaleString('en-US')} pts${d.isBest ? ' · new best!' : ''}${d.rank ? ` · #${d.rank} today 🏆` : ''}`;
  bar.querySelector('.dead-stats span').textContent = (d.reason === 'air' ? 'Ran out of air' : 'Fell through the scrollbar') + (G.runOrbs ? ` · Aqua Orbs ${Math.min(5, G.runOrbs)}/5` : '');
  bar.querySelector('.dead-hint').textContent = watching ? `Watching ${watching}` : (document.body.classList.contains('touch') ? 'Drag to look around' : 'A/D or drag to look around');
  bar.classList.remove('hidden');
}

export function hideDeadBar() { bar.classList.add('hidden'); }
