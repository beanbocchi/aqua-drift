import { G } from '../state.js';
import { V } from '../view.js';
import { rand } from '../util.js';
import { initStage, resizeStage, relayoutStage, placeWorld, renderFrame } from './stage.js';
import { clearBaked } from './bake.js';
import { syncBackdrop, resetBackdrop } from './backdrop.js';
import { syncWorld, resetWorld, causticTex } from './world.js';
import { syncHud, resetHud } from './hud.js';

let sized = null;
const screenKey = () => `${V.W}x${V.H}@${V.DPR}`;
export const initRenderer = (canvas) => { sized = { scr: screenKey(), s: V.S }; return initStage(canvas); };

/** `force`: rebuild everything even at the same size (the pictures just loaded). */
export function resizeRenderer(force = false) {
  // Pressing Play changes the visible width and nudges the scale a hair: rebuilding every texture for that froze the first frame for half a second.
  const scr = screenKey();
  if (!force && sized && sized.scr === scr && Math.abs(V.S / sized.s - 1) < 0.03) { relayoutStage(); return; }
  sized = { scr, s: V.S };
  warmed = false;
  resizeStage();
  resetBackdrop();
  resetWorld();
  resetHud();
  clearBaked();
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let warmed = false;
export function draw() {
  // The thumb and flood caustics only show in a run: bake them while the menu is up instead of on Play.
  if (!warmed && G.state === 'menu') { warmed = true; causticTex(); }
  syncBackdrop();
  const s = G.shake * (calm.matches ? 0.25 : 1);
  placeWorld(G.camX, s ? rand(-s, s) / V.S : 0, s ? rand(-s, s) / V.S : 0);
  syncWorld();
  syncHud();
  renderFrame();
}
