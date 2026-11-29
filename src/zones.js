import { AIR_DRAIN, AIR_DRAIN_STEP, AIR_DROP } from './config.js';
import { zoneByIdx, spawnAir } from './level.js';
import { G, hooks, sr, srand, breed } from './state.js';
import { V } from './view.js';
import { addText, burst } from './effects.js';
import { sfx } from './audio.js';
import { say } from './narrator.js';
import { toast } from './toast.js';
import { lerp, rand } from './util.js';

export const zoneKey = () => zoneByIdx(G.zoneIdx).key;

export const freshZoneState = () => ({ air: 1, airDropT: 8, airWarn: 0, wind: 0, gust: { phase: 'calm', t: 4, dir: 1 } });

function dropAir(dt) {
  if ((G.airDropT -= dt) > 0) return;
  const low = G.air < AIR_DROP.low;
  G.airDropT = G.boss ? (low ? AIR_DROP.bossLow : AIR_DROP.boss) : low ? AIR_DROP.lowEvery : AIR_DROP.every;
  if (G.boss) { spawnAir(G.boss.x + G.boss.w * srand(0.2, 0.8), G.boss.y + G.boss.h); return; }
  const px = G.paddle.x + G.paddle.w / 2;
  const spread = V.VW * 0.32;
  const sx = Math.max(90, Math.min(V.VW - 90, px + (sr() < 0.5 ? -1 : 1) * (spread * 0.4 + sr() * spread)));
  spawnAir(G.camX + sx, 70);
}

let lowAirAt = 0;
export function updateAir(dt) {
  dropAir(dt);
  G.air -= AIR_DRAIN * (1 + G.zoneIdx * AIR_DRAIN_STEP) * (G.mod.drain || 1) * breed().drain * (G.boss ? AIR_DROP.bossDrain : 1) * (G.rain > 0 ? 0.5 : 1) * dt;
  if (G.air < 0.25 && (G.airWarn -= dt) <= 0) {
    G.airWarn = 1.1;
    sfx.airLow();
    say('air', { cooldown: 30000 });
    if (!G.replay && !G.spectate && Date.now() - lowAirAt > 90000) {
      lowAirAt = Date.now();
      toast('Your bubble is running low', 'You might want to grab an air bubble soon.', 'balloon', 4, '🔋');
    }
  }
  const B = breed();
  if (B.angel && G.air < 0.12 && G.angel !== G.zoneIdx && !G.spectate) {
    G.angel = G.zoneIdx;
    G.air = Math.max(G.air, 0) + B.angel;
    const f = G.fishes[0];
    if (f) { addText(f.x, f.y - f.r - 40, 'Guardian angel! +30% air', '#fff2a0', 24); burst(f.x, f.y, 26, ['#ffffff', '#fff2a0', '#bff4ff'], 'spark'); }
    sfx.solved();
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
      g.phase = 'warn'; g.t = 0.9; g.dir = sr() < 0.5 ? -1 : 1;
      addText(V.VW / 2, 300, g.dir > 0 ? 'Gust →' : '← Gust', '#ffffff', 32, true);
      sfx.gust();
    } else if (g.phase === 'warn') { g.phase = 'blow'; g.t = srand(2, 3); }
    else { g.phase = 'calm'; g.t = srand(4, 7); }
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
