import { Texture, CanvasSource } from 'pixi.js';
import { V } from '../view.js';
import { img } from '../assets.js';

const cache = new Map();
const images = new Map();

export const unitRes = () => V.S * V.DPR;

export function bakeTexture(w, h, draw, { res = unitRes(), ox = 0, oy = 0 } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * res));
  c.height = Math.max(1, Math.ceil(h * res));
  // draw after: CanvasSource may clear the canvas
  const source = new CanvasSource({ resource: c, resolution: res });
  const g = c.getContext('2d');
  g.scale(res, res);
  g.translate(ox, oy);
  draw(g);
  source.update();
  return new Texture({ source });
}

export function baked(key, w, h, draw, opts) {
  let t = cache.get(key);
  if (!t) { t = bakeTexture(w, h, draw, opts); cache.set(key, t); }
  return t;
}

export function photo(key) {
  if (!img[key]) return null;
  let t = images.get(key);
  if (!t) { t = Texture.from(img[key]); images.set(key, t); }
  return t;
}

export function clearBaked() {
  for (const t of cache.values()) t.destroy(true);
  cache.clear();
}
