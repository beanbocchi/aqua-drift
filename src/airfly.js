// Air won up in the level flies down into the scrollbar thumb; the water there only rises when it lands.
import { G, hooks, primary } from './state.js';
import { PADDLE_Y } from './config.js';
import { sfx } from './audio.js';

export const FLY_MS = 650;
export const flights = [];
export const airFx = { slosh: 0, caught: 0 };
let pending = 0;

/** Air the thumb should show: what is still flying has not landed yet. */
export const shownAir = () => Math.max(0, G.air - pending);

export function bindAirFly() {
  hooks.airFly = (a, x, y) => {
    if (G.replay || G.spectate) return;
    if (x !== undefined && y > PADDLE_Y - 70) airFx.caught++;
    if (x === undefined) { const f = primary(); x = f?.x; y = f?.y; }
    if (x === undefined || y > PADDLE_Y - 70 || matchMedia('(prefers-reduced-motion: reduce)').matches) { airFx.slosh = 1; return; }
    pending += a;
    flights.push({ x: x - G.camX, y, a, at: performance.now() });
  };
}

export function stepAirFly(now, dt) {
  airFx.slosh = Math.max(0, airFx.slosh - dt * 2.2);
  for (let i = flights.length - 1; i >= 0; i--) {
    if (now - flights[i].at < FLY_MS) continue;
    pending = Math.max(0, pending - flights[i].a);
    flights.splice(i, 1);
    airFx.slosh = 1;
    sfx.airIn();
  }
}

export function resetAirFly() { flights.length = 0; pending = 0; airFx.slosh = 0; }
