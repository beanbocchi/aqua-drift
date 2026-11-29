// Press Shift five times outside a run and the Sticky Keys prompt shows up, like it always did mid-game.
import { G } from './state.js';
import { sfx } from './audio.js';
import { toast } from './toast.js';
import { unlock } from './achievements.js';

const $ = (id) => document.getElementById(id);
let taps = [];

export function openSticky(on) {
  if (!on && $('stickyWin').contains(document.activeElement)) document.activeElement.blur();
  $('stickyWin').classList.toggle('hidden', !on);
  if (on) $('stickyNo').focus();
}
export const stickyOpen = () => !$('stickyWin').classList.contains('hidden');

export function bindSticky(modalOpen) {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Shift' || e.repeat || e.target.closest?.('input, textarea') || G.state === 'play' || stickyOpen() || modalOpen()) return;
    const now = performance.now();
    taps = taps.filter((t) => now - t < 2500);
    taps.push(now);
    if (taps.length < 5) return;
    taps = [];
    sfx.sticky();
    openSticky(true);
    unlock('sticky');
  });
  $('stickyYes').addEventListener('click', () => { openSticky(false); toast('Sticky Keys is on', 'Your fish is now slightly sticky. Nothing else changed.', 'balloon', 5, '⌨️'); });
  $('stickyNo').addEventListener('click', () => openSticky(false));
  $('stickyWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openSticky(false); });
  $('stickyWin').addEventListener('click', (e) => { if (e.target.id === 'stickyWin') openSticky(false); });
}
