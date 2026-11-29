// A rollback resim re-runs ticks the player already saw. An effect from one plays only if nothing like it showed
// around that tick, so a teammate's Puff or Zap still shows (a little late) and our own effects never double.
import { G, shared } from './state.js';

const seen = new Map();
/** Resim ticks older than this stay silent: too late to be worth showing. */
export const echo = { from: 0 };

/** True when this effect should not play. */
export function hush(kind, x = 0, y = 0) {
  if (!shared()) return !!G.replay;
  if (G.replay && (G.replay !== 'rb' || G.tick < echo.from)) return true;
  const k = `${kind}|${Math.round(x / 40)}|${Math.round(y / 40)}`, t = seen.get(k);
  if (G.replay && t !== undefined && Math.abs(G.tick - t) < 24) return true;
  seen.set(k, G.tick);
  if (seen.size > 400) for (const [key, at] of seen) if (Math.abs(at - G.tick) > 120) seen.delete(key);
  return false;
}
