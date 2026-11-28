import { G, hooks } from './state.js';
import { V, canvas, resizeView, reportFrame, onViewChange } from './view.js';
import { loadAssets } from './assets.js';
import { initAudio, updateAudio, isMuted, useOwnMusic, musicReady } from './audio.js';
import { update, stroke } from './game.js';
import { initRenderer, resizeRenderer, draw } from './render/index.js';
import { app, layers } from './render/stage.js';
import { bindInput } from './input.js';
import { bindUi, showOverlay, syncCssVars, updateHud, refreshMenu, runBoot, setSoundButtons } from './ui.js';
import { say } from './narrator.js';
import { triggerEvent } from './events.js';
import { applyPower } from './powers.js';
import {
  startGame, restartRun, restoreRun, crash, toMenu, togglePause, toggleMute, closeDialogs,
} from './flow.js';
import { clamp } from './util.js';
import { zoneByIdx } from './level.js';
import { bindSession, updateSession, openMessenger, pendingRoomCode } from './net/session.js';

hooks.crash = crash;

let rendererReady = false;
function resize() {
  resizeView();
  syncCssVars();
  if (rendererReady) resizeRenderer();
  G.paddle.x = clamp(G.paddle.x, 36, V.VW - 36 - G.paddle.w);
}
window.addEventListener('resize', resize);
onViewChange(() => rendererReady && resizeRenderer());
resize();
G.paddle.x = V.VW / 2 - G.paddle.w / 2;

let skipBoot = () => {};
const handlers = {
  start: startGame, restart: restartRun, restore: restoreRun, toMenu, togglePause, toggleMute,
  stroke, initAudio, useOwnMusic, closeDialogs, skipBoot: () => skipBoot(),
};
bindInput(handlers);
bindUi(handlers);
bindSession();
setSoundButtons(isMuted());
refreshMenu();

const ready = Promise.all([loadAssets(), musicReady(), initRenderer(canvas).then(() => { rendererReady = true; }, (err) => {
  document.getElementById('bootLine').textContent = 'Could not start WebGL: ' + err.message;
  throw err;
})]);
showOverlay('boot');
skipBoot = runBoot(ready, () => {
  G.state = 'menu';
  const code = pendingRoomCode();
  if (code) { openMessenger(code); return; }
  showOverlay('menu');
  say('menu');
});

const musicTrack = () => (!G.level || G.state === 'menu' || G.state === 'boot' ? 'lagoon' : zoneByIdx(G.zoneIdx).key);

// ---------- Loop ----------
let last = performance.now();
function frame(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw);
  last = now;
  reportFrame(raw);
  if (G.state !== 'paused') update(dt);
  updateAudio(G.state === 'paused' || G.state === 'crashed', musicTrack());
  if (G.state === 'play') updateHud();
  updateSession(dt);
  if (rendererReady) draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame((n) => { last = n; frame(n); });

// Test hook (only with ?debug in the URL).
if (/[?&]debug\b/.test(location.search)) {
  window.__aqua = { G, V, app, layers, trigger: triggerEvent, power: (k) => applyPower(k, G.camX + V.VW / 2, 300) };
}
