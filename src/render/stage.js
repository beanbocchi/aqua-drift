import { Application, Container, Graphics } from 'pixi.js';
import { V } from '../view.js';

export const app = new Application();

export const layers = {
  backdrop: new Container({ label: 'backdrop' }),
  ambient: new Container({ label: 'ambient' }),
  world: new Container({ label: 'world' }),
  hud: new Container({ label: 'hud' }),
};

export async function initStage(canvas) {
  await app.init({
    canvas,
    preference: 'webgl',
    powerPreference: 'high-performance',
    width: V.W,
    height: V.H,
    resolution: V.DPR,
    autoDensity: true,
    antialias: V.DPR < 1.5,
    background: 0x0a6aa8,
    autoStart: false,
    sharedTicker: false,
  });
  app.ticker.stop();
  app.stage.addChild(layers.backdrop, layers.ambient, layers.world, layers.hud);
  layoutLayers();
}

export function resizeStage() {
  app.renderer.resize(V.W, V.H, V.DPR);
  layoutLayers();
}

const clip = new Graphics();
function layoutLayers() {
  for (const l of [layers.ambient, layers.hud]) {
    l.scale.set(V.S);
    l.position.set(V.OX, V.OY);
  }
  layers.world.scale.set(V.S);
  if (V.OX > 0.5) {
    clip.clear().rect(V.OX, 0, V.VW * V.S, V.H).fill(0xffffff);
    if (!clip.parent) app.stage.addChild(clip);
    layers.world.mask = clip;
    layers.ambient.mask = clip;
  } else {
    layers.world.mask = null;
    layers.ambient.mask = null;
    if (clip.parent) clip.parent.removeChild(clip);
  }
}

export function placeWorld(camX, sx, sy) {
  layers.world.position.set(V.OX + (sx - camX) * V.S, V.OY + sy * V.S);
}

export const renderFrame = () => app.render();
