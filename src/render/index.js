// Frame composition: background → world (camera space) → screen-fixed UI.
import { G } from '../state.js';
import { V, ctx, canvas, screenSpace } from '../view.js';
import { rand } from '../util.js';
import { drawBackground } from './background.js';
import {
  drawPillar, drawBrick, drawPopup, drawToilet, drawPearl, drawButterfly,
  drawCapsule, drawJumper, drawFish, drawParticles, drawText, drawAim,
} from './world.js';
import {
  drawScrollbar, drawShield, drawFlood, drawToolbar, drawHint, drawPeekTint, drawCurrentWall,
} from './overlay.js';

export function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground();

  const L = G.level;
  if (!L || G.state === 'menu' || G.state === 'boot') {
    screenSpace();
    for (const d of G.decor) drawJumper(d);
    drawScrollbar();
    return;
  }

  const sx = G.shake ? rand(-G.shake, G.shake) : 0;
  const sy = G.shake ? rand(-G.shake, G.shake) : 0;
  screenSpace(sx, sy);
  ctx.translate(-G.camX, 0);
  const vx0 = G.camX - 200, vx1 = G.camX + V.VW + 200;
  const visible = (o) => !o.dead && o.x < vx1 && o.x + o.w > vx0;
  for (const o of L.obs) if (o.type === 'pillar' && visible(o)) drawPillar(o);
  for (const o of L.obs) if (o.type === 'brick' && visible(o)) drawBrick(o);
  for (const o of L.obs) if (o.type === 'popup' && visible(o)) drawPopup(o);
  for (const o of L.toilets) if (!o.taken && o.x > vx0 && o.x < vx1) drawToilet(o);
  for (const p of L.pearls) if (!p.taken && p.x > vx0 && p.x < vx1) drawPearl(p);
  for (const b of L.butterflies) if (!b.taken && b.x > vx0 && b.x < vx1) drawButterfly(b);
  for (const c of L.capsules) drawCapsule(c);
  for (const j of L.jumpers) drawJumper(j);
  const f0 = G.fishes[0];
  if (f0 && !f0.launched && G.state === 'play') drawAim(f0, G.aim, 0);
  for (const f of G.fishes) drawFish(f);
  drawParticles();
  for (const tx of G.texts) if (!tx.screen) drawText(tx);

  screenSpace();
  drawPeekTint();
  drawCurrentWall();
  drawShield();
  drawScrollbar();
  drawFlood();
  drawToolbar();
  for (const tx of G.texts) if (tx.screen) drawText(tx);
  if (G.state === 'play' && f0 && !f0.launched) {
    drawHint(matchMedia('(pointer: coarse)').matches
      ? 'Drag to aim · tap Swim to launch'
      : 'Aim with the mouse (or A / D) · click or Space to launch');
  }
}
