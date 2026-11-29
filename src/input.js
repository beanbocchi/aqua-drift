import { G } from './state.js';
import { canvas, toVirtual } from './view.js';

const ACTION_KEYS = ['w', 'arrowup', 'enter'];

/** Touch: hold the left or right half of the screen to slide the scrollbar. The last finger down wins. */
const touches = new Map();
function syncTouch() {
  const last = [...touches.values()].pop() || 0;
  G.touchDir = last;
  document.body.dataset.touch = last < 0 ? 'l' : last > 0 ? 'r' : '';
}

export function bindInput(h) {
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    const onControl = G.state !== 'play' && !!e.target.closest?.('button, a, select, textarea') && e.target.matches(':focus-visible');
    if ((k === ' ' && !onControl) || (k.startsWith('arrow') && !e.target.closest?.('select, textarea'))) e.preventDefault();
    G.keys.add(k);
    if (e.repeat) return;
    if (G.state === 'play' && k === ' ') { if (G.fishes[0]?.launched) h.ability(); else h.stroke(); return; }
    if (G.state === 'play' && ACTION_KEYS.includes(k)) { h.stroke(); return; }
    if (G.state === 'play' && k === 'shift') { h.ability(); return; }
    if (k === 'escape' && h.closeDialogs()) return;
    if (h.modalOpen()) return;
    if (k === 'm') { h.toggleMute(); return; }
    switch (G.state) {
      case 'boot': if (k === 'enter' || k === ' ') h.skipBoot(); break;
      case 'menu':
        if (k === 'enter' && !e.target.closest?.('button:not(.fish-card), a')) h.start();
        else if ((k === 'arrowleft' || k === 'arrowright') && !e.target.closest?.('input, select, .win')) h.cycleFish(k === 'arrowleft' ? -1 : 1);
        break;
      case 'crashed':
        if (k === 'enter' || k === ' ') { if (!onControl) { e.preventDefault(); h.restart(); } }
        else if (k === 'r') h.restore();
        else if (k === 'n') h.watch();
        else if (k === 's') h.snip();
        else if (k === 'escape') h.toMenu();
        break;
      case 'paused': if (k === 'p' || k === 'escape' || k === ' ') h.togglePause(); else if (k === 's') h.snip(); break;
      case 'play':
        if (k === 'p' || k === 'escape') h.togglePause();
        break;
    }
  });
  window.addEventListener('keyup', (e) => G.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => {
    G.keys.clear();
    touches.clear(); syncTouch();
    if (G.state === 'play') h.togglePause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') h.togglePause(); });

  window.addEventListener('pointermove', (e) => {
    const v = toVirtual(e);
    G.pointer.x = v.x; G.pointer.y = v.y; G.pointer.seen = true; G.pointer.moved = true;
  });
  const unlock = () => h.initAudio();
  window.addEventListener('pointerdown', (e) => document.body.classList.toggle('touch', e.pointerType === 'touch'), { capture: true });
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  canvas.addEventListener('pointerdown', (e) => {
    const v = toVirtual(e);
    G.pointer.x = v.x; G.pointer.y = v.y; G.pointer.seen = true;
    if (G.state === 'crashed' && G.dead) { G.pointer.drag = true; return; }
    if (G.state !== 'play') return;
    if (e.button === 2) { h.ability(); return; }
    if (e.pointerType === 'mouse') { h.stroke(); return; }
    G.pointer.moved = true;
    h.stroke();
    touches.set(e.pointerId, e.clientX < window.innerWidth / 2 ? -1 : 1);
    syncTouch();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    const side = e.clientX < window.innerWidth / 2 ? -1 : 1;
    if (touches.get(e.pointerId) !== side) { touches.set(e.pointerId, side); syncTouch(); }
  });
  const endDrag = (e) => {
    if (touches.delete(e.pointerId)) syncTouch();
    if (e.pointerType !== 'mouse' || G.state === 'crashed') G.pointer.drag = false;
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
