/* Aqua Drift — a Frutiger Aero brick-breaker side-scroller.
 * The fish rides inside a glass bubble (the ball). The platform is a
 * Windows 7 style scrollbar thumb. The course scrolls by itself; click to make
 * the fish swim toward the cursor. A glossy buddy narrates in the "beautiful frutiger aero
 * household" meme voice.
 */
import { G, hooks } from './state.js';
import { V, resizeView } from './view.js';
import { loadAssets } from './assets.js';
import { initAudio, updateAudio, isMuted, useOwnMusic } from './audio.js';
import { update, stroke } from './game.js';
import { draw } from './render/index.js';
import { bindInput } from './input.js';
import { bindUi, showOverlay, syncCssVars, updateHud, refreshMenu, runBoot, setSoundButtons } from './ui.js';
import { voiceEnabled, say } from './narrator.js';
import { triggerEvent } from './events.js';
import { applyPower } from './powers.js';
import {
  startGame, restartRun, crash, toMenu, togglePause, toggleMute, toggleVoice, closeDialogs,
} from './flow.js';
import { clamp } from './util.js';

hooks.crash = crash;

function resize() {
  resizeView();
  syncCssVars();
  G.paddle.x = clamp(G.paddle.x, 36, V.VW - 36 - G.paddle.w);
}
window.addEventListener('resize', resize);
resize();
G.paddle.x = V.VW / 2 - G.paddle.w / 2;

let skipBoot = () => {};
const handlers = {
  start: startGame, restart: restartRun, toMenu, togglePause, toggleMute, toggleVoice,
  stroke, initAudio, useOwnMusic, closeDialogs, skipBoot: () => skipBoot(),
};
bindInput(handlers);
bindUi(handlers);
setSoundButtons(isMuted(), voiceEnabled());
refreshMenu();

const ready = loadAssets();
showOverlay('boot');
skipBoot = runBoot(ready, () => {
  G.state = 'menu';
  showOverlay('menu');
  say('menu');
});

// ---------- Loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.state !== 'paused') update(dt);
  updateAudio(G.state === 'paused' || G.state === 'crashed');
  if (G.state === 'play') updateHud();
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame((n) => { last = n; frame(n); });

// Test hook (only with ?debug in the URL).
if (/[?&]debug\b/.test(location.search)) {
  window.__aqua = { G, V, trigger: triggerEvent, power: (k) => applyPower(k, G.camX + V.VW / 2, 300) };
}
