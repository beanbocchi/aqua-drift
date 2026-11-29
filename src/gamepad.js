// Gamepad support: the stick or d-pad slides the scrollbar, face buttons map onto the keyboard controls.
import { G } from './state.js';
import { sfx } from './audio.js';
import { toast } from './toast.js';

const held = new Set();
let pad = null;

const padName = (p) => (p.id.replace(/\s*\(.*$/, '').trim() || 'Game controller').slice(0, 40);

function press(key, down) {
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key, bubbles: true, cancelable: true }));
}

function keyFor(b) {
  const menu = G.state === 'menu' || G.state === 'boot';
  switch (b) {
    case 0: return menu ? 'Enter' : ' ';
    case 1: return 'Escape';
    case 2: case 5: case 7: return 'e';
    case 3: return G.state === 'crashed' ? 'r' : null;
    case 8: return G.state === 'crashed' || G.state === 'paused' ? 's' : null;
    case 9: return menu ? 'Enter' : 'p';
    default: return null;
  }
}

export function pollPad() {
  if (!pad) return;
  const p = navigator.getGamepads?.()[pad.index];
  if (!p || !p.connected) { G.padDir = 0; return; }
  const x = p.axes[0] || 0;
  const left = p.buttons[14]?.pressed || x < -0.35, right = p.buttons[15]?.pressed || x > 0.35;
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  if (dir && dir !== G.padDir && G.state === 'menu') { const k = dir < 0 ? 'ArrowLeft' : 'ArrowRight'; press(k, true); press(k, false); }
  G.padDir = dir;
  p.buttons.forEach((btn, i) => {
    if (btn.pressed === held.has(i)) return;
    if (btn.pressed) {
      held.add(i);
      const k = keyFor(i);
      if (k) { held.add('k' + i); pad.keys[i] = k; press(k, true); }
    } else {
      held.delete(i);
      if (held.delete('k' + i)) press(pad.keys[i], false);
    }
  });
}

export function rumble(ms) {
  if (!pad || G.replay) return;
  const p = navigator.getGamepads?.()[pad.index];
  const dur = Array.isArray(ms) ? ms.reduce((a, b) => a + b, 0) : ms;
  p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: Math.min(400, dur), strongMagnitude: 0.6, weakMagnitude: 0.4 }).catch(() => {});
}

export function bindGamepad() {
  window.addEventListener('gamepadconnected', (e) => {
    pad = { index: e.gamepad.index, keys: {} };
    held.clear();
    sfx.usbIn();
    toast('Device connected', `${padName(e.gamepad)} is ready to swim. A launches, B goes back.`, 'info', 5, '🎮');
  });
  window.addEventListener('gamepaddisconnected', (e) => {
    if (!pad || e.gamepad.index !== pad.index) return;
    for (const [i, k] of Object.entries(pad.keys)) if (held.has('k' + i)) press(k, false);
    pad = null;
    held.clear();
    G.padDir = 0;
    sfx.usbOut();
    toast('Device disconnected', 'Your controller swam away.', 'info', 4, '🎮');
  });
}
