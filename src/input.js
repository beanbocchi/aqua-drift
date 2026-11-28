// Keyboard and pointer input. Game actions are injected by main.js.
//   Mouse / drag, or A D / ← →   → scrollbar thumb (the platform); before launch, the aim
//   Click / Space / W / ↑ / Enter → launch, then swim toward the cursor
//   P / Esc                       → pause
import { G } from './state.js';
import { canvas, toVirtual } from './view.js';

const ACTION_KEYS = [' ', 'w', 'arrowup', 'enter'];

export function bindInput(h) {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
    G.keys.add(k);
    if (e.repeat) return;
    if (G.state === 'play' && ACTION_KEYS.includes(k)) { h.stroke(); return; }
    if (k === 'escape' && h.closeDialogs()) return;
    if (k === 'm') { h.toggleMute(); return; }
    if (k === 'n') { h.toggleVoice(); return; }
    switch (G.state) {
      case 'boot': if (k === 'enter' || k === ' ') h.skipBoot(); break;
      case 'menu': if (k === 'enter') h.start(); break;
      case 'crashed': if (k === 'enter' || k === ' ') h.restart(); else if (k === 'escape') h.toMenu(); break;
      case 'paused': if (k === 'p' || k === 'escape' || k === ' ') h.togglePause(); break;
      case 'play':
        if (k === 'p' || k === 'escape') h.togglePause();
        break;
    }
  });
  window.addEventListener('keyup', (e) => G.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => {
    G.keys.clear();
    if (G.state === 'play') h.togglePause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') h.togglePause(); });

  window.addEventListener('pointermove', (e) => {
    const v = toVirtual(e);
    G.pointer.x = v.x; G.pointer.y = v.y; G.pointer.seen = true; G.pointer.moved = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    h.initAudio();
    const v = toVirtual(e);
    G.pointer.x = v.x; G.pointer.y = v.y; G.pointer.seen = true;
    if (G.state !== 'play') return;
    // A mouse click is free during play, so it swims. On touch, pressing is
    // how you drag the platform, so touch players get a Swim button instead.
    if (e.pointerType === 'mouse') h.stroke();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
