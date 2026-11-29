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
    // Zone scenes wait hidden for minutes; the default 1 min GC would drop their geometry and rebuild it on the zone change.
    gcMaxUnusedTime: 15 * 60e3,
  });
  app.ticker.stop();
  app.stage.addChild(layers.backdrop, layers.ambient, layers.world, layers.hud);
  layoutLayers();
}

export function resizeStage() {
  app.renderer.resize(V.W, V.H, V.DPR);
  layoutLayers();
}

/** Same canvas and scale, only the visible width moved (menu and play differ): place the layers again. */
export const relayoutStage = () => layoutLayers();

const clip = new Graphics();
const bezel = new Graphics();
function layoutLayers() {
  for (const l of [layers.ambient, layers.hud]) {
    l.scale.set(V.S);
    l.position.set(V.OX, V.OY);
  }
  layers.world.scale.set(V.S);
  if (V.OX > 0.5 || V.LB > 0.5) {
    clip.clear().rect(V.OX, V.LB, V.VW * V.S, V.H - V.LB).fill(0xffffff);
    if (!clip.parent) app.stage.addChild(clip);
    layers.world.mask = clip;
    layers.ambient.mask = clip;
    const x1 = V.OX + V.VW * V.S;
    bezel.clear()
      .rect(0, 0, V.OX, V.H).fill({ color: 0xffffff, alpha: 0.12 })
      .rect(x1, 0, V.W - x1, V.H).fill({ color: 0xffffff, alpha: 0.12 });
    for (const [x, d] of [[V.OX, -1], [x1, 1]]) {
      for (let i = 0; i < 10; i++) bezel.rect(d < 0 ? x - (i + 1) * 3 : x + i * 3, 0, 3, V.H).fill({ color: 0x002848, alpha: 0.05 * (1 - i / 10) });
      bezel.rect(x - 1, 0, 2, V.H).fill({ color: 0xffffff, alpha: 0.7 });
      bezel.rect(x + d * 2 - (d < 0 ? 1 : 0), 0, 1, V.H).fill({ color: 0x0a4a7a, alpha: 0.35 });
    }
    if (V.LB > 0.5) {
      const y = V.LB;
      bezel.rect(V.OX, 0, V.VW * V.S, y).fill({ color: 0xffffff, alpha: 0.12 });
      for (let i = 0; i < 10; i++) bezel.rect(V.OX, y + i * 3, V.VW * V.S, 3).fill({ color: 0x002848, alpha: 0.05 * (1 - i / 10) });
      bezel.rect(V.OX, y - 1, V.VW * V.S, 2).fill({ color: 0xffffff, alpha: 0.7 });
      bezel.rect(V.OX, y - 3, V.VW * V.S, 1).fill({ color: 0x0a4a7a, alpha: 0.35 });
    }
    if (!bezel.parent) app.stage.addChildAt(bezel, app.stage.getChildIndex(layers.hud));
  } else {
    if (bezel.parent) bezel.parent.removeChild(bezel);
    layers.world.mask = null;
    layers.ambient.mask = null;
    if (clip.parent) clip.parent.removeChild(clip);
  }
}

export function placeWorld(camX, sx, sy) {
  layers.world.position.set(V.OX + (sx - camX) * V.S, V.OY + sy * V.S);
}

export const renderFrame = () => app.render();
