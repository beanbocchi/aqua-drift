import { musicReady, initMusic, updateMusic, setMusicVolume, setMuffled, playCustomFile, setTension } from './music.js';
import { initSfx, setSfxVolume, sfx as raw, ambience, rainPatter, setPanBias } from './sfx.js';
import { store } from './util.js';
import { settings, onSetting } from './settings.js';
import { G } from './state.js';
import { V } from './view.js';
import { hush } from './echo.js';

const quiet = () => {};
// Impacts pan toward where the bubble is on screen.
const PLACED = new Set(['paddle', 'wall', 'crack', 'clink', 'shatter', 'plastic', 'pearl', 'butterfly', 'plop', 'pop', 'dolphin', 'close', 'splash']);
const placed = {};
function follow() {
  const f = G.fishes[0];
  if (!f || G.state !== 'play') return 0;
  return Math.max(-1, Math.min(1, ((f.x - G.camX) / V.VW) * 2 - 1)) * 0.55;
}
export const sfx = new Proxy(raw, {
  get: (t, k) => {
    if (hush('s' + String(k))) return quiet;
    if (!PLACED.has(k)) return t[k];
    return (placed[k] ||= (...a) => { setPanBias(follow()); try { t[k](...a); } finally { setPanBias(0); } });
  },
});
export { musicReady };

const SFX_VOLUME = 0.6;
const MUSIC_VOLUME = 0.32;
let muted = store.get('aquaDrift.muted', false);
let ac = null;

function applyVolumes() {
  setSfxVolume(muted ? 0 : SFX_VOLUME * settings.sfx);
  setMusicVolume(muted ? 0 : MUSIC_VOLUME * settings.music);
}
onSetting((k) => { if ((k === 'music' || k === 'sfx') && ac) applyVolumes(); });

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  store.set('aquaDrift.muted', muted);
  applyVolumes();
}

let started = false;
/** Builds the sound graph before any gesture (the context waits suspended), so the first click only resumes it. */
export function prepareAudio() {
  if (ac) return ac;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  ac = new Ctx();
  initSfx(ac);
  return ac;
}

/** Must run inside a user gesture. */
export function initAudio() {
  if (!prepareAudio()) return;
  if (!started) {
    started = true;
    initMusic(ac);
    applyVolumes();
    const chime = () => { if (ac.state === 'running') raw.startup(); else setTimeout(chime, 50); };
    chime();
  }
  if (ac.state === 'suspended') ac.resume();
}

/** Swap the theme for a file the player picked. Must run inside a user gesture. */
export function useOwnMusic(file) {
  initAudio();
  return playCustomFile(file);
}

export function updateAudio(muffle, track, amb, tension = 0) {
  if (!ac) return;
  setMuffled(muffle);
  setTension(tension);
  updateMusic(track);
  if (amb && !muffle && !muted) { ambience(amb); if (G.rain > 0 && G.state === 'play' && !G.spectate) rainPatter(); }
  else if (!muted && G.state === 'menu' && document.body.classList.contains('wrain')) rainPatter(0.6);
}
