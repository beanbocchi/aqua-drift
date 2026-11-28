// One shared AudioContext for the synthesised SFX and the theme song.
import { initMusic, updateMusic, setMusicVolume, setMuffled, playCustomFile } from './music.js';
import { initSfx, setSfxVolume, sfx } from './sfx.js';
import { store } from './util.js';

export { sfx };

const SFX_VOLUME = 0.6;
const MUSIC_VOLUME = 0.32;
let muted = store.get('aquaDrift.muted', false);
let ac = null;

function applyVolumes() {
  setSfxVolume(muted ? 0 : SFX_VOLUME);
  setMusicVolume(muted ? 0 : MUSIC_VOLUME);
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  store.set('aquaDrift.muted', muted);
  applyVolumes();
}

/** Must run inside a user gesture. */
export function initAudio() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx();
    initSfx(ac);
    initMusic(ac);
    applyVolumes();
  }
  if (ac.state === 'suspended') ac.resume();
}

/** Swap the theme for a file the player picked. Must run inside a user gesture. */
export function useOwnMusic(file) {
  initAudio();
  return playCustomFile(file);
}

export function updateAudio(muffle) {
  if (!ac || muted) return;
  setMuffled(muffle);
  updateMusic();
}
