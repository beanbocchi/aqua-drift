import { Sprite, Texture } from 'pixi.js';

export class Binder {
  constructor(parent, create, update, dispose = null, key = null) {
    this.parent = parent;
    this.create = create;
    this.update = update;
    this.dispose = dispose;
    this.key = key;
    this.map = new Map();
    this.frame = 0;
  }

  begin() { this.frame++; }

  bind(obj) {
    const k = this.key ? this.key(obj) : obj;
    let e = this.map.get(k);
    if (!e) {
      e = { view: this.create(obj), seen: 0 };
      this.parent.addChild(e.view);
      this.map.set(k, e);
    }
    e.seen = this.frame;
    this.update(e.view, obj);
    return e.view;
  }

  end() {
    for (const [obj, e] of this.map) {
      if (e.seen === this.frame) continue;
      this.kill(e.view);
      this.map.delete(obj);
    }
  }

  reset() {
    for (const e of this.map.values()) this.kill(e.view);
    this.map.clear();
  }

  kill(view) {
    if (this.dispose) this.dispose(view);
    view.destroy({ children: true });
  }
}

export class SpritePool {
  constructor(parent) { this.parent = parent; this.items = []; this.used = 0; }

  begin() { this.used = 0; }

  next(texture) {
    let s = this.items[this.used];
    if (!s) {
      s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5);
      this.items.push(s);
      this.parent.addChild(s);
    }
    this.used++;
    s.visible = true;
    if (s.texture !== texture) s.texture = texture;
    return s;
  }

  end() { for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false; }

  reset() { for (const s of this.items) s.destroy(); this.items = []; this.used = 0; }
}
