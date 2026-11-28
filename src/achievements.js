// Persistent achievements and lifetime stats.
import { ACHIEVEMENTS } from './config.js';
import { store } from './util.js';
import { toast } from './toast.js';
import { sfx } from './audio.js';

export const achieved = store.get('aquaDrift.ach', {});
export const stats = Object.assign({ bricks: 0, popups: 0, crashes: 0, runs: 0 }, store.get('aquaDrift.stats', {}));
const listeners = [];

export const onUnlock = (fn) => listeners.push(fn);
export const saveStats = () => store.set('aquaDrift.stats', stats);
export const unlockedCount = () => ACHIEVEMENTS.filter((a) => achieved[a.id]).length;

export function unlock(id) {
  if (achieved[id]) return;
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a) return;
  achieved[id] = Date.now();
  store.set('aquaDrift.ach', achieved);
  saveStats();
  toast(`Achievement unlocked: ${a.name}`, a.desc, 'balloon', 5);
  sfx.achievement();
  for (const fn of listeners) fn(a);
}
