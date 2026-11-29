const KEYS = ['lagoon', 'house', 'hills', 'aurora', 'orbit'];
const viaGraph = location.protocol !== 'file:';

const tracks = KEYS.map((key) => {
  const el = new Audio();
  el.loop = true;
  el.preload = 'auto';
  el.src = `assets/music/${key}.m4a`;
  return { key, el, gain: null, on: false, offAt: 0 };
});

let ac = null, out, tone, muffled = false, volume = 0.32, tension = 0;
let custom = null, an = null, paused = false, playing = '';
let menuPick = 'lagoon';
export const TITLES = { lagoon: 'Aquatic Ambience (Scizzie)', house: 'Editing a Mii', hills: 'Wii Fit Plaza', aurora: 'Lotus Waters', orbit: 'Forecast Channel (Night)' };

/** Menu shuffle: crossfade into a random other track from its start. */
export function nextMenuTrack() {
  const keys = KEYS.filter((k) => k !== menuPick);
  menuPick = keys[Math.floor(Math.random() * keys.length)];
  const t = tracks.find((x) => x.key === menuPick);
  try { t.el.currentTime = 0; } catch { /* not loaded yet */ }
}

export function musicReady(keys = ['lagoon'], timeout = 8000) {
  const wait = (t) => new Promise((res) => {
    if (t.el.readyState >= 4) return res();
    t.el.addEventListener('canplaythrough', res, { once: true });
    t.el.addEventListener('error', res, { once: true });
  });
  const all = Promise.all(tracks.filter((t) => keys.includes(t.key)).map(wait));
  return Promise.race([all, new Promise((res) => setTimeout(res, timeout))]);
}

export function initMusic(ctx) {
  if (ac) return;
  ac = ctx;
  out = ac.createGain(); out.gain.value = volume;
  tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 18000; tone.Q.value = 0.6;
  tone.connect(out).connect(ac.destination);
  an = ac.createAnalyser(); an.fftSize = 64; an.smoothingTimeConstant = 0.7;
  out.connect(an);
  for (const t of tracks) {
    if (viaGraph) {
      t.gain = ac.createGain(); t.gain.gain.value = 0;
      ac.createMediaElementSource(t.el).connect(t.gain).connect(tone);
    } else t.el.volume = 0;
    t.el.play().then(() => { if (!t.on) t.el.pause(); }, () => {});
  }
}

function fade(t, on) {
  const v = on ? 1 : 0;
  if (t.gain) t.gain.gain.setTargetAtTime(v, ac.currentTime, on ? 0.4 : 0.6);
}

export function updateMusic(want) {
  if (!ac || ac.state !== 'running') return;
  if (want === 'menu') {
    const t = tracks.find((x) => x.key === menuPick);
    if (t.on && t.el.duration && t.el.currentTime > t.el.duration - 2.5) nextMenuTrack();
    want = menuPick;
  }
  const target = paused || (custom && custom.url) ? null : want;
  playing = custom && custom.url ? custom.name : want;
  for (const t of tracks) {
    const on = t.key === target;
    if (on !== t.on) {
      t.on = on;
      fade(t, on);
      if (on) { t.offAt = 0; t.el.play().catch(() => {}); } else t.offAt = ac.currentTime + 3;
    }
    if (!t.gain) t.el.volume = Math.max(0, Math.min(1, t.el.volume + ((on ? volume : 0) - t.el.volume) * 0.05));
    if (!on && t.offAt && ac.currentTime > t.offAt) { t.el.pause(); t.offAt = 0; }
  }
}

export function playCustomFile(file) {
  if (!ac) return Promise.reject(new Error('audio not started'));
  if (!custom) {
    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    custom = { el, url: '' };
    if (viaGraph) ac.createMediaElementSource(el).connect(tone);
  }
  if (custom.url) URL.revokeObjectURL(custom.url);
  custom.url = URL.createObjectURL(file);
  custom.name = file.name.replace(/\.[^.]+$/, '');
  paused = false;
  const el = custom.el;
  el.src = custom.url;
  el.addEventListener('loadedmetadata', () => {
    if (el.duration > 600) el.currentTime = Math.random() * (el.duration - 300);
  }, { once: true });
  return el.play();
}
export const usingCustom = () => !!(custom && custom.url);
export const nowPlaying = () => ({ name: playing, custom: usingCustom(), paused });
/** Fills `bins` with the current spectrum (0..255). */
export function musicLevels(bins) { if (an) an.getByteFrequencyData(bins); else bins.fill(0); }
export function setMusicPaused(p) {
  paused = p;
  if (custom && custom.url) { if (p) custom.el.pause(); else custom.el.play().catch(() => {}); }
}
export function stopCustom() {
  if (!custom || !custom.url) return;
  custom.el.pause();
  URL.revokeObjectURL(custom.url);
  custom.url = '';
  custom.el.removeAttribute('src');
}

export function setMusicVolume(v) {
  volume = v;
  if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.05);
}

const toneHz = () => (muffled ? 650 : 18000 * Math.pow(1800 / 18000, tension));
export function setMuffled(on) {
  if (!ac || on === muffled) return;
  muffled = on;
  tone.frequency.setTargetAtTime(toneHz(), ac.currentTime, 0.25);
}
/** 0..1: the music closes in as the bubble runs out of air. */
export function setTension(k) {
  if (!ac || Math.abs(k - tension) < 0.02) return;
  tension = k;
  if (!muffled) tone.frequency.setTargetAtTime(toneHz(), ac.currentTime, 0.3);
}
