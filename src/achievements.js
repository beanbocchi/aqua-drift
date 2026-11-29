// Persistent achievements and lifetime stats.
import { ACHIEVEMENTS, SKINS } from './config.js';
import { store } from './util.js';
import { G } from './state.js';
import { toast } from './toast.js';
import { sfx } from './audio.js';

export const achieved = store.get('aquaDrift.ach', {});
export const stats = Object.assign({ bricks: 0, popups: 0, crashes: 0, runs: 0 }, store.get('aquaDrift.stats', {}));
const listeners = [];

export const onUnlock = (fn) => listeners.push(fn);
export const saveStats = () => store.set('aquaDrift.stats', stats);
export const unlockedCount = () => ACHIEVEMENTS.filter((a) => achieved[a.id]).length;

/** Progress counts for you only: not while re-simulating, and not while watching someone else. */
export const mine = () => !G.replay && !G.watching;

export function unlock(id) {
  if (!mine() || achieved[id]) return;
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a) return;
  achieved[id] = Date.now();
  store.set('aquaDrift.ach', achieved);
  saveStats();
  const skin = SKINS.find((k) => k.ach === id);
  toast(`Achievement unlocked: ${a.name}`, skin ? `${a.desc}. New bubble color: ${skin.name}!` : a.desc, 'balloon', skin ? 7 : 5);
  sfx.achievement();
  for (const fn of listeners) fn(a);
}
