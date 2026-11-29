// Player preferences, kept in localStorage.
import { store } from './util.js';

const DEFAULTS = { music: 1, sfx: 1, narrator: true, haptics: true, saver: true, saverKind: 'cycle', lite: false, wallpaper: 'slideshow', gadgets: true, skin: 'classic', glass: 'sky', wallpaperPic: 0, sound: 'aqua' };
export const settings = { ...DEFAULTS, ...store.get('aquaDrift.settings', {}) };
const listeners = [];

export function setSetting(k, v) {
  settings[k] = v;
  store.set('aquaDrift.settings', settings);
  for (const fn of listeners) fn(k, v);
}

export const onSetting = (fn) => listeners.push(fn);
