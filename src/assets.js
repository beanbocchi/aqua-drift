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
    loadImage('bg', 'assets/aero-lagoon.jpg'),
    loadImage('fish', 'assets/fish.png'),
    ...['puffer', 'sword', 'cherub', 'goldie', 'parrot', 'wrasse', 'tang', 'trunk', 'foureye'].map((k) => loadImage('fish-' + k, `assets/fish-${k}.png`)),
    loadImage('butterfly', 'assets/butterfly.png'),
    loadImage('dolphin', 'assets/dolphin.png'),
    loadImage('glass', 'assets/glass.jpg'),
    loadImage('pillar', 'assets/pillar.jpg'),
    loadImage('house', 'assets/aero-room.jpg'),
    loadImage('hills', 'assets/aero-hills.jpg'),
    loadImage('sky', 'assets/aero-sky.jpg'),
    loadImage('drops', 'assets/aero-drops.jpg'),
    loadImage('aurora', 'assets/aurora.jpg'),
    loadImage('earth', 'assets/aero-orbit.jpg'),
  ]);
}
