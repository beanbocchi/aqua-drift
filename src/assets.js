// Royalty-free photos (see CREDITS.md). Everything else is drawn in code.
import { ctx } from './view.js';

export const img = {};
export const pat = {};

function loadImage(key, src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => { img[key] = i; res(); };
    i.onerror = () => res();
    i.src = src;
  });
}

export function loadAssets() {
  return Promise.all([
    loadImage('bg', 'assets/bg.jpg'),
    loadImage('fish', 'assets/fish.png'),
    loadImage('butterfly', 'assets/butterfly.png'),
    loadImage('glass', 'assets/glass.jpg'),
    loadImage('pillar', 'assets/pillar.jpg'),
  ]).then(() => {
    for (const k of ['glass', 'pillar']) {
      if (!img[k]) continue;
      pat[k] = ctx.createPattern(img[k], 'repeat');
      if (pat[k].setTransform) pat[k].setTransform(new DOMMatrix().scale(k === 'glass' ? 0.45 : 0.6));
    }
  });
}
