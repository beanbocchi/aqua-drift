// Click the little bubbles drifting up the menu desktop to pop them.
import { G } from './state.js';
import { toVirtual } from './view.js';
import { sfx } from './audio.js';
import { stats, saveStats, unlock } from './achievements.js';

export function bindBubbleWrap() {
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
