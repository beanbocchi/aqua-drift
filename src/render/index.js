import { G } from '../state.js';
import { V } from '../view.js';
import { rand } from '../util.js';
import { initStage, resizeStage, placeWorld, renderFrame } from './stage.js';
import { clearBaked } from './bake.js';
import { syncBackdrop, resetBackdrop } from './backdrop.js';
import { syncWorld, resetWorld } from './world.js';
import { syncHud, resetHud } from './hud.js';

export const initRenderer = (canvas) => initStage(canvas);

export function resizeRenderer() {
  resizeStage();
  resetBackdrop();
  resetWorld();
  resetHud();
  clearBaked();
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export function draw() {
  syncBackdrop();
  const s = G.shake * (calm.matches ? 0.25 : 1);
  placeWorld(G.camX, s ? rand(-s, s) / V.S : 0, s ? rand(-s, s) / V.S : 0);
  syncWorld();
  syncHud();
  renderFrame();
}
