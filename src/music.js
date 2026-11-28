// "Aqua Drift Theme": an original Frutiger Aero-style song, synthesised live.
// Glossy detuned pads, an FM bell lead, pluck arpeggios, a soft house beat and
// water-drop blips, through a generated reverb and a dotted-eighth delay.
// D major, 100 BPM. Structure: intro (4 bars) then A, B, A', break, looping.

const BPM = 100;
const STEP = 60 / BPM / 4;            // one 16th note
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// Chords as MIDI notes, lowest note is the bass root.
const PROG_A = [
  [50, 54, 57, 61, 64],   // Dmaj9
  [47, 54, 57, 62, 64],   // Bm11
  [43, 59, 62, 66, 69],   // Gmaj7
  [45, 62, 64, 66, 69],   // A6sus
];
const PROG_B = [
  [43, 54, 57, 59, 62],   // Gmaj9
  [42, 57, 61, 64, 69],   // F#m7
  [40, 55, 59, 62, 66],   // Em9
  [45, 55, 62, 64, 67],   // A7sus4
];

// Melodies: one array per bar of [step, midi, length in steps].
const MEL_A = [
  [[0, 81, 2], [2, 78, 2], [4, 76, 2], [6, 78, 4], [12, 81, 2], [14, 83, 2]],
  [[0, 81, 3], [3, 78, 3], [6, 74, 4], [12, 76, 2], [14, 78, 2]],
  [[0, 76, 2], [2, 74, 2], [4, 71, 2], [6, 74, 4], [10, 76, 2], [12, 78, 4]],
  [[0, 76, 6], [8, 69, 2], [10, 71, 2], [12, 74, 2], [14, 76, 2]],
  [[0, 81, 2], [2, 78, 2], [4, 76, 2], [6, 78, 4], [12, 81, 2], [14, 83, 2]],
  [[0, 81, 3], [3, 78, 3], [6, 74, 4], [12, 76, 2], [14, 78, 2]],
  [[0, 76, 2], [2, 78, 2], [4, 81, 2], [6, 83, 4], [10, 81, 2], [12, 78, 4]],
  [[0, 74, 8], [10, 69, 2], [12, 71, 2], [14, 73, 2]],
];
const MEL_B = [
  [[0, 83, 4], [4, 81, 4], [8, 78, 4], [12, 74, 4]],
  [[0, 85, 4], [4, 81, 4], [8, 76, 6], [14, 78, 2]],
  [[0, 79, 4], [4, 78, 4], [8, 71, 4], [12, 74, 4]],
  [[0, 76, 8], [8, 74, 2], [10, 76, 2], [12, 81, 4]],
  [[0, 83, 4], [4, 81, 4], [8, 78, 4], [12, 74, 4]],
  [[0, 85, 4], [4, 81, 4], [8, 76, 6], [14, 78, 2]],
  [[0, 79, 4], [4, 78, 4], [8, 71, 4], [12, 74, 4]],
  [[0, 81, 4], [4, 83, 4], [8, 85, 4], [12, 88, 4]],
];
const DROPS = [86, 88, 90, 93, 95, 98];

// Song map: each entry is one bar.
const SONG = [];
const section = (name, prog, mel, bars) => {
  for (let i = 0; i < bars; i++) SONG.push({ name, chord: prog[i % 4], mel: mel ? mel[i % mel.length] : null });
};
section('intro', PROG_A, null, 4);
section('A', PROG_A, MEL_A, 8);
section('B', PROG_B, MEL_B, 8);
section('A2', PROG_A, MEL_A, 8);
section('break', PROG_B, MEL_B.slice(0, 4), 4);
const LOOP_FROM = 4;

let ac = null, out, tone, dry, revSend, delSend, noiseBuf;
let bar = 0, step = 0, nextT = 0, muffled = false;
let custom = null;                     // { el, url, src } when the player picked their own track

function impulse(sec) {
  const len = Math.floor(ac.sampleRate * sec);
  const b = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  return b;
}

export function initMusic(ctx) {
  if (ac) return;
  ac = ctx;
  out = ac.createGain(); out.gain.value = 0.32;
  tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 18000; tone.Q.value = 0.6;
  tone.connect(out); out.connect(ac.destination);
  dry = ac.createGain(); dry.connect(tone);
  const reverb = ac.createConvolver(); reverb.buffer = impulse(2.8);
  revSend = ac.createGain(); revSend.connect(reverb);
  const rv = ac.createGain(); rv.gain.value = 0.5; reverb.connect(rv).connect(tone);
  const delay = ac.createDelay(1); delay.delayTime.value = STEP * 3;
  const fb = ac.createGain(); fb.gain.value = 0.33;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  delSend = ac.createGain(); delSend.connect(delay);
  delay.connect(lp).connect(fb).connect(delay);
  const dl = ac.createGain(); dl.gain.value = 0.35; lp.connect(dl).connect(tone);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  nextT = ac.currentTime + 0.1;
}

/** Route a voice to the dry bus plus reverb/delay sends. */
function route(node, pan, rev, del) {
  const p = ac.createStereoPanner(); p.pan.value = pan;
  node.connect(p);
  p.connect(dry);
  if (rev) { const g = ac.createGain(); g.gain.value = rev; p.connect(g).connect(revSend); }
  if (del) { const g = ac.createGain(); g.gain.value = del; p.connect(g).connect(delSend); }
}

function voice(f, t, dur, o) {
  const { type = 'sine', vol = 0.1, a = 0.005, rel = 0, pad = false, pan = 0, rev = 0, del = 0, detune = 0, fm = 0, ratio = 2, lp = 0 } = o;
  const osc = ac.createOscillator();
  osc.type = type; osc.frequency.value = f; osc.detune.value = detune;
  const end = t + dur + rel;
  if (fm) {
    const m = ac.createOscillator(); m.frequency.value = f * ratio;
    const mg = ac.createGain();
    mg.gain.setValueAtTime(f * fm, t);
    mg.gain.exponentialRampToValueAtTime(f * fm * 0.04 + 0.01, t + Math.min(dur, 0.6));
    m.connect(mg).connect(osc.frequency);
    m.start(t); m.stop(end + 0.05);
  }
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  if (pad) { g.gain.setValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, end); }
  else g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = osc.connect(g);
  if (lp) { const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; node = g.connect(f2); }
  route(node, pan, rev, del);
  osc.start(t); osc.stop(end + 0.05);
}

function noiseHit(t, { vol, dur, type, freq, q = 0.8, rev = 0, pan = 0 }) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  route(s.connect(f).connect(g), pan, rev, 0);
  s.start(t); s.stop(t + dur + 0.05);
}

function kick(t) {
  const o = ac.createOscillator();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.55, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g).connect(dry);
  o.start(t); o.stop(t + 0.35);
}

function drop(t, m) {
  const o = ac.createOscillator();
  const f = mtof(m);
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.07);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.06, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  route(o.connect(g), Math.random() * 1.2 - 0.6, 0.6, 0.4);
  o.start(t); o.stop(t + 0.2);
}

function playStep(t) {
  const b = SONG[bar];
  const s = step;
  const full = b.name === 'A' || b.name === 'B' || b.name === 'A2';
  const chord = b.chord;

  if (s === 0) {
    // glossy detuned pad
    for (const m of chord.slice(1)) {
      for (const dt of [-9, 9]) voice(mtof(m), t, STEP * 16, { type: 'sawtooth', vol: 0.011, a: 0.35, rel: 0.7, pad: true, detune: dt, lp: 1500, rev: 0.55, pan: dt / 30 });
    }
    // occasional water drops
    for (let i = 0; i < 2; i++) if (Math.random() < 0.45) drop(t + STEP * ((Math.random() * 16) | 0), DROPS[(Math.random() * DROPS.length) | 0]);
  }

  // pluck arpeggio (8ths in intro/break, 16ths otherwise)
  if (full || s % 2 === 0) {
    const tones = chord.slice(1);
    const pat = [0, 1, 2, 3, 2, 1, 3, 2];
    const m = tones[pat[s % 8] % tones.length] + 12;
    voice(mtof(m), t, STEP * 1.6, { type: 'triangle', vol: full ? 0.022 : 0.03, pan: s % 2 ? 0.45 : -0.45, rev: 0.25, del: 0.15 });
  }

  // bell melody
  if (b.mel) {
    for (const [st, m, len] of b.mel) {
      if (st !== s) continue;
      const vol = b.name === 'break' ? 0.04 : 0.075;
      voice(mtof(m), t, STEP * len + 0.5, { vol, fm: 1.4, ratio: 3.5, rev: 0.35, del: 0.28 });
      if (b.name === 'A2') voice(mtof(m + 12), t, STEP * len + 0.3, { vol: 0.022, fm: 0.6, ratio: 2, rev: 0.4, del: 0.2 });
    }
  }

  // bass and drums
  if (full) {
    const root = mtof(chord[0] - 12);
    const bassHits = { 0: 3, 3: 2, 6: 1, 8: 3, 11: 2, 14: 2 };
    if (bassHits[s]) {
      const f = s === 6 ? root * 2 : s === 11 ? root * 1.5 : root;
      voice(f, t, STEP * bassHits[s], { type: 'triangle', vol: 0.16, a: 0.008, lp: 700 });
    }
    if (s === 0 || s === 8 || s === 10) kick(t);
    if (s === 4 || s === 12) noiseHit(t, { vol: 0.09, dur: 0.16, type: 'bandpass', freq: 1700, rev: 0.3 });
    noiseHit(t, { vol: s % 4 === 2 ? 0.035 : 0.012, dur: s % 4 === 2 ? 0.09 : 0.035, type: 'highpass', freq: 7500, pan: 0.25 });
  } else if (b.name === 'break' && s % 4 === 2) {
    noiseHit(t, { vol: 0.02, dur: 0.05, type: 'highpass', freq: 8000, pan: 0.25 });
  }
}

/** Schedule ahead; call every frame. */
export function updateMusic() {
  if (!ac || ac.state !== 'running' || usingCustom()) return;
  if (nextT < ac.currentTime - 0.5) nextT = ac.currentTime + 0.05; // resumed after a stall
  while (nextT < ac.currentTime + 0.2) {
    playStep(nextT);
    nextT += STEP;
    if (++step === 16) { step = 0; bar = bar + 1 >= SONG.length ? LOOP_FROM : bar + 1; }
  }
}

/**
 * Play a local audio/video file instead of the built-in theme. It goes through
 * the same mute and muffle chain and never leaves the player's machine.
 * Long mixes start at a random point.
 */
export function playCustomFile(file) {
  if (!ac) return Promise.reject(new Error('audio not started'));
  if (!custom) {
    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    const src = ac.createMediaElementSource(el);
    src.connect(tone);
    custom = { el, url: '', src };
  }
  if (custom.url) URL.revokeObjectURL(custom.url);
  custom.url = URL.createObjectURL(file);
  const el = custom.el;
  el.src = custom.url;
  el.addEventListener('loadedmetadata', () => {
    if (el.duration > 600) el.currentTime = Math.random() * (el.duration - 300);
  }, { once: true });
  return el.play();
}
export const usingCustom = () => !!(custom && custom.url);

export function setMusicVolume(v) { if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.05); }

/** Underwater low-pass while paused or crashed. */
export function setMuffled(on) {
  if (!ac || on === muffled) return;
  muffled = on;
  tone.frequency.setTargetAtTime(on ? 650 : 18000, ac.currentTime, 0.25);
}
