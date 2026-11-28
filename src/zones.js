import { AIR_DRAIN, AIR_DRAIN_STEP } from './config.js';
import { zoneByIdx } from './level.js';
import { G, hooks } from './state.js';
import { V } from './view.js';
import { addText } from './effects.js';
import { sfx } from './audio.js';
import { say } from './narrator.js';
import { lerp, rand } from './util.js';

export const zoneKey = () => zoneByIdx(G.zoneIdx).key;

export const freshZoneState = () => ({ air: 1, airWarn: 0, wind: 0, gust: { phase: 'calm', t: 4, dir: 1 } });

export function updateAir(dt) {
  G.air -= AIR_DRAIN * (1 + G.zoneIdx * AIR_DRAIN_STEP) * (G.mod.drain || 1) * dt;
  if (G.air < 0.25 && (G.airWarn -= dt) <= 0) {
    G.airWarn = 1.1;
    sfx.airLow();
    say('air', { cooldown: 30000 });
  }
  if (G.air > 0) return true;
  G.air = 0;
  hooks.crash('air');
  return false;
}

export function updateWind(dt) {
  const g = G.gust;
  if (zoneKey() !== 'hills') g.phase = 'calm';
  else if ((g.t -= dt) <= 0) {
    if (g.phase === 'calm') {
      g.phase = 'warn'; g.t = 0.9; g.dir = Math.random() < 0.5 ? -1 : 1;
      addText(V.VW / 2, 300, g.dir > 0 ? 'Gust →' : '← Gust', '#ffffff', 32, true);
      sfx.gust();
    } else if (g.phase === 'warn') { g.phase = 'blow'; g.t = rand(2, 3); }
    else { g.phase = 'calm'; g.t = rand(4, 7); }
  }
  G.wind = lerp(G.wind, g.phase === 'blow' ? g.dir : 0, 1 - Math.exp(-dt * 3));
}

export function zoneForce(f, dt) {
  const k = zoneKey();
  if (k === 'house') f.vy += 300 * dt;
  else if (k === 'hills') f.vx += G.wind * 420 * dt;
  else if (k === 'aurora') {
    const a = Math.sin(G.wt * 0.8) * 0.9 * dt, c = Math.cos(a), s = Math.sin(a);
    const vx = f.vx;
    f.vx = vx * c - f.vy * s;
    f.vy = vx * s + f.vy * c;
  }
}
