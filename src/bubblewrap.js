// Click the little bubbles drifting up the menu desktop to pop them.
import { G } from './state.js';
import { toVirtual } from './view.js';
import { sfx } from './audio.js';
import { stats, saveStats, unlock } from './achievements.js';
import { toast } from './toast.js';

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let ki = 0;

function konami(e) {
  if (G.state !== 'menu' || e.repeat || e.target.closest?.('input, textarea, select')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  ki = k === KONAMI[ki] ? ki + 1 : k === KONAMI[0] ? 1 : 0;
  if (ki < KONAMI.length) return;
  ki = 0;
  G.ambientBubbles.forEach((b, i) => { if (b.pop === undefined) setTimeout(() => { if (b.pop === undefined) { b.pop = 0; if (i % 3 === 0) sfx.pop(); } }, i * 25); });
  sfx.prism();
  toast('Cheat code accepted', 'Up, up, down, down… you have done this before.', 'balloon', 5, '🎮');
  unlock('konami');
}

export function bindBubbleWrap() {
  window.addEventListener('keydown', konami, true);
  document.getElementById('menu').addEventListener('pointerdown', (e) => {
    if (G.state !== 'menu' || e.button || e.target.closest('button, a, input, select, .menu-card, .win, .gadget, .dicon, #ctxMenu')) return;
    const v = toVirtual(e);
    let best = null, bd = Infinity;
    for (const b of G.ambientBubbles) {
      if (b.pop !== undefined) continue;
      const d = Math.hypot(b.x - v.x, b.y - v.y);
      if (d < Math.max(26, b.r * 2.5) && d < bd) { bd = d; best = b; }
    }
    if (!best) return;
    best.pop = 0;
    sfx.pop();
    stats.pops = (stats.pops || 0) + 1;
    if (stats.pops % 10 === 0) saveStats();
    if (stats.pops >= 50) unlock('bubblewrap');
  });
}
