// Royalty-free photos (see CREDITS.md). Everything else is drawn in code.
export const img = {};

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
    ...['puffer', 'sword', 'cherub', 'goldie'].map((k) => loadImage('fish-' + k, `assets/fish-${k}.png`)),
    loadImage('butterfly', 'assets/butterfly.png'),
    loadImage('glass', 'assets/glass.jpg'),
    loadImage('pillar', 'assets/pillar.jpg'),
    loadImage('house', 'assets/house.jpg'),
    loadImage('hills', 'assets/hills.jpg'),
    loadImage('aurora', 'assets/aurora.jpg'),
    loadImage('earth', 'assets/earth.jpg'),
  ]);
}
