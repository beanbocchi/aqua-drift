// Score, combo multiplier, and breaking obstacles.
import { COMBO_TIME } from './config.js';
import { G } from './state.js';
import { V } from './view.js';
import { spawnCapsule } from './level.js';
import { burst, addText } from './effects.js';
import { sfx } from './audio.js';
import { unlock, stats } from './achievements.js';
import { say } from './narrator.js';

export const comboMult = () => Math.min(8, 1 + Math.floor(G.combo / 3));

export function addScore(base) {
  const p = base * comboMult();
  G.score += p;
  return p;
}

function bumpCombo() {
  const before = comboMult();
  G.combo++;
  const after = comboMult();
  if (after > before) {
    addText(V.VW / 2, 190, 'Combo ×' + after, after >= 6 ? '#ffd36b' : '#ffffff', 30 + after * 2, true);
    sfx.combo(after);
    if (after === 8) { unlock('combo8'); say('combo'); }
  }
}

/** how: 'hit' | 'close' (hit the pop-up's X) | 'shake' | 'pierce' */
export function destroyObs(o, oy, how = 'hit') {
  o.dead = true;
  bumpCombo();
  G.comboT = COMBO_TIME;
  if (++G.airHits === 4) {
    unlock('trick');
    addText(V.VW / 2, 230, 'Trick Shot!', '#fff2a0', 36, true);
    say('trick', { cooldown: 30000 });
  }
  const cx = o.x + o.w / 2, cy = oy + o.h / 2;
  if (o.type === 'brick') {
    const pts = addScore(50 * o.maxHp);
    addText(cx, cy, '+' + pts, '#ffffff', 22);
    burst(cx, cy, 18, o.plastic ? [o.color, '#ffffff', o.color] : [o.color, '#ffffff', '#d8f7ff'], 'shard');
    if (o.plastic) sfx.plastic(); else sfx.shatter(comboMult());
    stats.bricks++;
    if (stats.bricks >= 100) unlock('glass100');
    spawnCapsule(cx, cy, 0.12);
    G.shake = Math.max(G.shake, 4);
  } else if (o.type === 'popup') {
    const closed = how === 'close';
    const pts = addScore(closed ? 300 : 150);
    addText(cx, cy - 10, closed ? 'Closed! +' + pts : '+' + pts, closed ? '#d9ffb0' : '#ffffff', closed ? 26 : 22);
    burst(cx, cy, 34, ['#ffffff', '#cfefff', '#8fd8ff', '#2a7bb0'], 'shard');
    if (closed) {
      sfx.close();
      stats.popups++;
      if (stats.popups >= 5) unlock('popup5');
      say('popup', { cooldown: 30000 });
    } else sfx.shatter(comboMult());
    spawnCapsule(cx, cy, 0.45);
    G.shake = Math.max(G.shake, 7);
  }
}
