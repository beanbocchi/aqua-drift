// Frutiger Aero sound effects, synthesised with Web Audio: FM glass bells,
// water bloops, filtered-noise splashes and soft pads, all in D major
// pentatonic so they sit in key with the theme, through a shared reverb.

let ac = null, out, dry, rev, echo, noiseBuf, bias = 0, pearlAt = -1, pearlRun = 0;
export const setPanBias = (p) => { bias = p; };

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
// D major pentatonic from D5 upward.
const PENT = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98, 100];
const note = (i) => mtof(PENT[Math.max(0, Math.min(PENT.length - 1, i))]);
const rnd = (a, b) => a + Math.random() * (b - a);

export const SCHEMES = {
  aqua: { name: 'Aqua', tr: 1, dur: 1, ratio: 3.5, idx: 1, part: 2.76, wave: 'sine', vol: 1 },
  garden: { name: 'Garden', tr: 0.5, dur: 0.5, ratio: 1, idx: 0.9, part: 3.93, wave: 'sine', vol: 1.3 },
  musicbox: { name: 'Music Box', tr: 2, dur: 1.4, ratio: 7.1, idx: 0.35, part: 5.4, wave: 'sine', vol: 0.7 },
  quirky: { name: 'Quirky', tr: 1, dur: 0.45, ratio: 2, idx: 0, part: 2, wave: 'square', vol: 0.28 },
};
let S = SCHEMES.aqua;
export const setScheme = (id) => { S = SCHEMES[id] || SCHEMES.aqua; };

function impulse(sec) {
  const len = Math.floor(ac.sampleRate * sec);
  const b = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
  }
  return b;
}

export function initSfx(ctx) {
  if (ac) return;
  ac = ctx;
  out = ac.createGain(); out.gain.value = 0.6;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  // Voices are written quiet so layers never clip; make them up here.
  const makeup = ac.createGain(); makeup.gain.value = 4;
  out.connect(makeup).connect(comp).connect(ac.destination);
  dry = ac.createGain(); dry.connect(out);
  const conv = ac.createConvolver(); conv.buffer = impulse(1.9);
  rev = ac.createGain(); rev.connect(conv);
  const wet = ac.createGain(); wet.gain.value = 0.42; conv.connect(wet).connect(out);
  const d = ac.createDelay(1); d.delayTime.value = 0.17;
  const fb = ac.createGain(); fb.gain.value = 0.28;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4000;
  echo = ac.createGain(); echo.connect(d);
  d.connect(lp).connect(fb).connect(d);
  const ew = ac.createGain(); ew.gain.value = 0.3; lp.connect(ew).connect(out);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
}

export function setSfxVolume(v) { if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.03); }

/** Connect a voice to the dry bus plus reverb and echo sends. */
function send(node, { pan = 0, wet = 0.35, ech = 0 } = {}) {
  const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan + bias));
  node.connect(p);
  p.connect(dry);
  if (wet) { const g = ac.createGain(); g.gain.value = wet; p.connect(g).connect(rev); }
  if (ech) { const g = ac.createGain(); g.gain.value = ech; p.connect(g).connect(echo); }
}

function env(t, a, dur, vol) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
  return g;
}

/** Glassy FM bell with an inharmonic partial. */
function bell(dt, f, { vol = 0.08, dur = 0.7, idx = 1.1, pan = 0, wet = 0.4, ech = 0.2 } = {}) {
  const t = ac.currentTime + dt;
  f *= S.tr; dur *= S.dur; vol *= S.vol;
  const car = ac.createOscillator(); car.frequency.value = f; car.type = S.wave;
  const mod = ac.createOscillator(); mod.frequency.value = f * S.ratio;
  const mg = ac.createGain();
  mg.gain.setValueAtTime(f * idx * S.idx + 0.01, t);
  mg.gain.exponentialRampToValueAtTime(f * 0.02 + 0.01, t + dur * 0.6);
  mod.connect(mg).connect(car.frequency);
  const g = env(t, 0.004, dur, vol);
  car.connect(g);
  const part = ac.createOscillator(); part.frequency.value = f * S.part;
  const pg = env(t, 0.002, dur * 0.35, vol * 0.25);
  part.connect(pg);
  const mix = ac.createGain();
  g.connect(mix); pg.connect(mix);
  send(mix, { pan, wet, ech });
  for (const o of [car, mod, part]) { o.start(t); o.stop(t + dur + 0.1); }
}

/** A bubble: a sine that glides up quickly. */
function bloop(dt, f0, f1, { vol = 0.15, dur = 0.09, pan = 0, wet = 0.25, type = 'sine' } = {}) {
  const t = ac.currentTime + dt;
  const o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
  send(o.connect(env(t, 0.004, dur, vol)), { pan, wet });
  o.start(t); o.stop(t + dur + 0.05);
}

/** Filtered noise: splashes, whooshes, sparkle. */
function wash(dt, { dur = 0.3, vol = 0.1, type = 'bandpass', f0 = 1200, f1 = 0, q = 0.9, a = 0.01, pan = 0, wet = 0.3 } = {}) {
  const t = ac.currentTime + dt;
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  send(s.connect(f).connect(env(t, a, dur, vol)), { pan, wet });
  s.start(t); s.stop(t + a + dur + 0.05);
}

/** Soft sine chord swell. */
function pad(dt, freqs, { vol = 0.04, a = 0.15, dur = 0.9, wet = 0.5 } = {}) {
  const t = ac.currentTime + dt;
  for (const f of freqs) {
    for (const det of [-6, 6]) {
      const o = ac.createOscillator(); o.type = 'triangle';
      o.frequency.value = f; o.detune.value = det;
      send(o.connect(env(t, a, dur, vol / 2)), { pan: det / 20, wet });
      o.start(t); o.stop(t + a + dur + 0.05);
    }
  }
}

const sparkle = (dt, n, from = 6) => {
  for (let i = 0; i < n; i++) bell(dt + i * 0.045 + rnd(0, 0.02), note(from + ((Math.random() * 5) | 0)), { vol: 0.035, dur: 0.5, idx: 0.6, pan: rnd(-0.7, 0.7) });
};

/** Quiet zone soundscape: one small event every second or two. */
let ambAt = 0;
const AMB = {
  lagoon() {
    const n = 1 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) { const f = rnd(420, 900); bloop(i * rnd(0.05, 0.14), f, f * 2.3, { vol: 0.022, dur: 0.07, pan: rnd(-0.8, 0.8), wet: 0.5 }); }
    return rnd(0.7, 2.2);
  },
  house() {
    const f = rnd(1100, 1700);
    bloop(0, f, f * 0.45, { vol: 0.03, dur: 0.05, pan: rnd(-0.6, 0.6), wet: 0.6 });
    if (Math.random() < 0.4) bell(0.02, note(8 + ((Math.random() * 3) | 0)), { vol: 0.01, dur: 0.4, idx: 0.3, wet: 0.7, ech: 0.3 });
    return rnd(0.9, 2.6);
  },
  hills() {
    if (Math.random() < 0.3) { wash(0, { dur: 2.6, a: 1, vol: 0.022, type: 'bandpass', f0: 380, f1: 760, q: 0.6, pan: rnd(-0.5, 0.5), wet: 0.2 }); return rnd(2, 4); }
    const n = 2 + ((Math.random() * 3) | 0), base = rnd(2300, 3200), pan = rnd(-0.8, 0.8);
    for (let i = 0; i < n; i++) bloop(i * 0.1, base, base * rnd(1.25, 1.5), { vol: 0.014, dur: 0.06, pan, wet: 0.35, type: 'triangle' });
    return rnd(1.6, 4.5);
  },
  aurora() {
    bell(0, note(7 + ((Math.random() * 5) | 0)), { vol: 0.014, dur: 1.4, idx: 0.4, pan: rnd(-0.8, 0.8), wet: 0.85, ech: 0.35 });
    return rnd(1.4, 3.6);
  },
  orbit() {
    const o = ac.createOscillator(); o.type = 'square'; const t = ac.currentTime;
    o.frequency.setValueAtTime(rnd(900, 1500), t);
    send(o.connect(env(t, 0.003, 0.05, 0.006)), { pan: rnd(-0.6, 0.6), wet: 0.6, ech: 0.4 });
    o.start(t); o.stop(t + 0.1);
    return rnd(2.5, 6);
  },
};
let rainAt = 0;
export function rainPatter(k = 1) {
  if (!ac || ac.state !== 'running' || ac.currentTime < rainAt) return;
  wash(0, { dur: 1.6, a: 0.5, vol: 0.02 * k, type: 'lowpass', f0: 1800, q: 0.4, pan: rnd(-0.3, 0.3), wet: 0.3 });
  const n = 3 + ((Math.random() * 4) | 0);
  for (let i = 0; i < n; i++) { const f = rnd(1800, 3400); bloop(rnd(0, 1.1), f, f * 0.6, { vol: 0.012 * k, dur: 0.03, pan: rnd(-0.9, 0.9), wet: 0.4 }); }
  rainAt = ac.currentTime + 1.1;
}
export function ambience(key) {
  if (!ac || ac.state !== 'running' || !AMB[key]) return;
  if (ac.currentTime < ambAt) return;
  ambAt = ac.currentTime + AMB[key]();
}

const ok = () => !!ac && ac.state === 'running';
const wrap = (fn) => (...a) => { if (ok()) fn(...a); };

export const sfx = {
  /** hit: -1..1 where the bubble landed on the thumb; pitch follows it. */
  /** combo: the glass ting climbs the scale while a combo is running. */
  paddle: wrap((hit = 0, combo = 0) => {
    bloop(0, 230, 520, { vol: 0.32, pan: hit * 0.4 });
    bell(0.01, note(3 + Math.round(hit * 2) + Math.min(8, combo)), { vol: 0.06 + Math.min(4, combo) * 0.008, dur: 0.35, idx: 0.5, pan: hit * 0.4 });
  }),
  wall: wrap(() => bloop(0, 520, 380, { vol: 0.13, dur: 0.06, wet: 0.35 })),
  /** n: how cracked the pillar is now; the crack gets louder and lower. */
  crack: wrap((n = 1) => {
    wash(0, { dur: 0.05 + n * 0.02, vol: 0.05 + n * 0.015, type: 'highpass', f0: 3800, q: 0.7, wet: 0.3 });
    bell(0, note(10 - n), { vol: 0.07 + n * 0.008, dur: 0.3 + n * 0.05, idx: 2.4, pan: rnd(-0.3, 0.3) });
    bloop(0, 620, 240, { vol: 0.09, dur: 0.05, wet: 0.2 });
  }),
  clink: wrap(() => bell(0, note(6), { vol: 0.13, dur: 0.4, idx: 1.6 })),
  /** level: combo multiplier, raises the chime. */
  shatter: wrap((level = 1) => {
    const base = 2 + Math.min(6, level - 1);
    [0, 1, 2].forEach((k) => bell(k * 0.035, note(base + k * 2), { vol: 0.065, dur: 0.55, idx: 1.4, pan: rnd(-0.5, 0.5) }));
    wash(0, { dur: 0.18, vol: 0.05, type: 'highpass', f0: 6500, wet: 0.4 });
  }),
  plastic: wrap(() => {
    bloop(0, 320, 170, { vol: 0.26, dur: 0.1, type: 'triangle', wet: 0.15 });
    wash(0, { dur: 0.05, vol: 0.06, type: 'bandpass', f0: 2200, q: 2, wet: 0.1 });
  }),
  aquaOrb: wrap(() => { pad(0, [mtof(62), mtof(66), mtof(69), mtof(73)], { vol: 0.05, a: 0.02, dur: 0.9 }); [7, 9, 11, 14].forEach((k, i) => bell(0.04 + i * 0.07, note(k), { vol: 0.06, dur: 0.8, ech: 0.35, pan: (i - 1.5) * 0.25 })); }),
  mail: wrap(() => { bell(0, note(7), { vol: 0.07, dur: 0.5, idx: 0.5, pan: -0.2 }); bell(0.14, note(11), { vol: 0.07, dur: 0.9, idx: 0.5, pan: 0.2, ech: 0.3 }); sparkle(0.2, 3, 8); }),
  prism: wrap(() => { for (let i = 0; i < 7; i++) bell(i * 0.055, note(5 + i), { vol: 0.05, dur: 0.6, idx: 0.7, pan: -0.6 + i * 0.2, wet: 0.5 }); }),
  /** Pearls picked up in quick succession climb the scale. */
  pearl: wrap(() => {
    const now = ac.currentTime;
    pearlRun = now - pearlAt < 0.7 ? Math.min(pearlRun + 1, 6) : 0;
    pearlAt = now;
    const k = 4 + pearlRun;
    bell(0, note(k), { vol: 0.07, dur: 0.5 }); bell(0.05, note(k + 2), { vol: 0.06, dur: 0.6 });
    if (pearlRun === 6) bell(0.1, note(11), { vol: 0.05, dur: 0.8, ech: 0.35 });
  }),
  butterfly: wrap(() => [5, 7, 8, 10, 11].forEach((k, i) => bell(i * 0.055, note(k), { vol: 0.06, dur: 0.8, ech: 0.35, pan: (i - 2) * 0.2 }))),
  gate: wrap(() => { pad(0, [mtof(62), mtof(66), mtof(69)], { vol: 0.045, a: 0.03, dur: 0.5 }); bell(0.02, note(8), { vol: 0.04, dur: 0.5 }); }),
  airIn: wrap(() => { bloop(0, 420, 880, { vol: 0.09, dur: 0.07, wet: 0.35 }); bell(0.03, note(7), { vol: 0.03, dur: 0.3 }); }),
  fall: wrap(() => {
    bloop(0, 700, 160, { vol: 0.16, dur: 0.5, wet: 0.5 });
    wash(0.05, { dur: 0.5, vol: 0.06, type: 'lowpass', f0: 900, f1: 200 });
  }),
  plop: wrap(() => {
    bloop(0, 900, 260, { vol: 0.17, dur: 0.18, wet: 0.45 });
    wash(0.02, { dur: 0.35, vol: 0.07, type: 'bandpass', f0: 2400, f1: 500, q: 1.5 });
    bloop(0.12, 500, 1100, { vol: 0.05, dur: 0.12, wet: 0.6 });
  }),
  launch: wrap(() => {
    wash(0, { dur: 0.3, vol: 0.08, type: 'bandpass', f0: 400, f1: 2600, q: 1.2 });
    bloop(0, 240, 700, { vol: 0.15, dur: 0.14 });
    bell(0.08, note(8), { vol: 0.05, dur: 0.6, ech: 0.3 });
  }),
  shutter: wrap(() => { wash(0, { dur: 0.04, vol: 0.16, type: 'highpass', f0: 2500, wet: 0.05 }); wash(0.07, { dur: 0.05, vol: 0.12, type: 'bandpass', f0: 1800, q: 1.5, wet: 0.08 }); bloop(0.07, 900, 600, { vol: 0.04, dur: 0.04, wet: 0.05 }); }),
  pop: wrap(() => { bloop(0, 1400, 2600, { vol: 0.16, dur: 0.05, wet: 0.3 }); wash(0, { dur: 0.08, vol: 0.1, type: 'highpass', f0: 3500, wet: 0.3 }); bell(0.04, note(9), { vol: 0.04, dur: 0.4 }); }),
  crumple: wrap(() => {
    for (let i = 0; i < 7; i++) wash(i * 0.045 + Math.random() * 0.02, { dur: 0.05 + Math.random() * 0.05, vol: 0.09, type: 'bandpass', f0: 1800 + Math.random() * 2600, q: 1.4, wet: 0.15 });
    wash(0.34, { dur: 0.25, vol: 0.06, type: 'lowpass', f0: 900, wet: 0.3 });
  }),
  click: wrap(() => { wash(0, { dur: 0.025, vol: 0.09, type: 'bandpass', f0: 3200, q: 2.5, wet: 0.05 }); bloop(0.004, 1900, 1400, { vol: 0.03, dur: 0.03, wet: 0.05 }); }),
  hover: wrap(() => bloop(0, 2600, 3100, { vol: 0.012, dur: 0.035, wet: 0.2 })),
  ding: wrap(() => { bell(0, mtof(83), { vol: 0.08, dur: 0.6, idx: 0.8 }); bell(0.09, mtof(88), { vol: 0.07, dur: 0.8, idx: 0.8 }); }),
  error: wrap(() => [81, 78, 74].forEach((m, i) => bell(i * 0.13, mtof(m), { vol: 0.08, dur: 0.9, idx: 0.7, ech: 0.2 }))),
  power: wrap(() => {
    [5, 6, 7, 8, 9, 10].forEach((k, i) => bell(i * 0.03, note(k), { vol: 0.045, dur: 0.6, idx: 0.9, pan: (i - 2.5) * 0.15 }));
    wash(0, { dur: 0.35, vol: 0.05, type: 'bandpass', f0: 800, f1: 5000, q: 1 });
  }),
  // A muffled "wah wah wah waaah" for the scam capsule.
  scam: wrap(() => [67, 66, 65, 62].forEach((m, i) => {
    const t = ac.currentTime + i * 0.26, last = i === 3;
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
    const vib = ac.createOscillator(); vib.frequency.value = last ? 6 : 0.01;
    const vg = ac.createGain(); vg.gain.value = mtof(m) * 0.02; vib.connect(vg).connect(o.frequency);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 3;
    send(o.connect(f).connect(env(t, 0.04, last ? 0.8 : 0.22, 0.08)), { wet: 0.3 });
    o.start(t); vib.start(t); o.stop(t + 1); vib.stop(t + 1);
  })),
  /** A soft logon swell the first time sound comes on. */
  startup: wrap(() => {
    pad(0, [mtof(62), mtof(66), mtof(69)], { vol: 0.05, a: 0.6, dur: 2.2, wet: 0.7 });
    pad(0.5, [mtof(57), mtof(64), mtof(71)], { vol: 0.035, a: 0.8, dur: 2.4, wet: 0.7 });
    [4, 6, 7, 9].forEach((n, i) => bell(0.25 + i * 0.22, note(n), { vol: 0.05, dur: 1.2, idx: 0.5, pan: -0.5 + i * 0.33, wet: 0.6, ech: 0.3 }));
    wash(0, { dur: 1.6, a: 0.8, vol: 0.02, type: 'highpass', f0: 5000, wet: 0.6 });
  }),
  /** Boss down: a bright rising arpeggio over a warm major pad. */
  solved: wrap(() => {
    [62, 66, 69, 74, 78, 81].forEach((m, i) => bell(i * 0.075, mtof(m + 12), { vol: 0.055, dur: 0.9, idx: 0.7, pan: (i - 2.5) * 0.15, ech: 0.3 }));
    pad(0.42, [mtof(62), mtof(66), mtof(69), mtof(74)], { vol: 0.05, a: 0.08, dur: 1.4 });
    bell(0.5, mtof(86), { vol: 0.05, dur: 1.4, idx: 0.5, ech: 0.4 });
  }),
  tick: wrap((n = 3) => bell(0, note(4 + (3 - n) * 2), { vol: 0.07, dur: 0.35, idx: 0.5, ech: 0.15 })),
  go: wrap(() => { bell(0, note(10), { vol: 0.08, dur: 0.7, idx: 0.6, ech: 0.3 }); sparkle(0.05, 4); }),
  scheme: wrap(() => [0, 2, 4, 7].forEach((k, i) => bell(i * 0.09, note(k), { vol: 0.08, dur: 0.6, pan: (i - 1.5) * 0.25, ech: 0.25 }))),
  plink: wrap((k = 0, pan = 0) => bell(0, note(3 + (k % 7)), { vol: 0.03, dur: 0.35, idx: 0.6, pan, ech: 0.1 })),
  sticky: wrap(() => { bell(0, mtof(81), { vol: 0.06, dur: 0.18, idx: 0.3, ech: 0 }); bell(0.09, mtof(88), { vol: 0.06, dur: 0.3, idx: 0.3, ech: 0 }); }),
  usbIn: wrap(() => { bell(0, mtof(76), { vol: 0.07, dur: 0.35, idx: 0.4, ech: 0 }); bell(0.12, mtof(83), { vol: 0.08, dur: 0.6, idx: 0.4, ech: 0.15 }); }),
  usbOut: wrap(() => { bell(0, mtof(83), { vol: 0.07, dur: 0.35, idx: 0.4, ech: 0 }); bell(0.12, mtof(76), { vol: 0.07, dur: 0.6, idx: 0.4, ech: 0.15 }); }),
  signin: wrap(() => { bell(0, note(4), { vol: 0.07, dur: 0.5, idx: 0.5 }); bell(0.11, note(7), { vol: 0.07, dur: 0.7, idx: 0.5, ech: 0.3 }); }),
  nudge: wrap(() => [0, 0.18].forEach((d) => {
    const t = ac.currentTime + d;
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = 82;
    // Buzz: amplitude wobbles 0..1 at 32 Hz inside the envelope.
    const am = ac.createOscillator(); am.frequency.value = 32;
    const depth = ac.createGain(); depth.gain.value = 0.5;
    const buzz = ac.createGain(); buzz.gain.value = 0.5;
    am.connect(depth).connect(buzz.gain);
    send(o.connect(buzz).connect(env(t, 0.01, 0.14, 0.2)), { wet: 0.1 });
    o.start(t); am.start(t); o.stop(t + 0.2); am.stop(t + 0.2);
  })),
  flush: wrap(() => {
    wash(0, { dur: 1.3, vol: 0.16, type: 'lowpass', f0: 1600, f1: 180, q: 1.5, a: 0.08, wet: 0.4 });
    for (let i = 0; i < 7; i++) bloop(0.12 + i * 0.13, rnd(260, 420), rnd(120, 180), { vol: 0.08, dur: 0.1, pan: rnd(-0.6, 0.6) });
  }),
  splash: wrap(() => {
    wash(0, { dur: 0.4, vol: 0.11, type: 'bandpass', f0: 1800, f1: 450, q: 0.7, pan: rnd(-0.4, 0.4) });
    for (let i = 0; i < 3; i++) bloop(0.05 + i * 0.06, rnd(300, 500), rnd(700, 1000), { vol: 0.05, dur: 0.06, pan: rnd(-0.6, 0.6) });
  }),
  dolphin: wrap(() => { bloop(0, 1500, 2600, { vol: 0.07, dur: 0.08, wet: 0.4 }); bloop(0.11, 1700, 2900, { vol: 0.06, dur: 0.08, wet: 0.4 }); }),
  achievement: wrap(() => {
    [5, 7, 8, 10].forEach((k, i) => bell(i * 0.08, note(k), { vol: 0.06, dur: i === 3 ? 1.2 : 0.6, ech: 0.3 }));
    pad(0.28, [mtof(62), mtof(69), mtof(78)], { vol: 0.04, a: 0.1, dur: 1 });
  }),
  shield: wrap(() => { bell(0, note(7), { vol: 0.06, dur: 0.5 }); bell(0, note(8), { vol: 0.05, dur: 0.5 }); wash(0, { dur: 0.15, vol: 0.04, type: 'highpass', f0: 4000 }); }),
  combo: wrap((n) => { bell(0, note(2 + n), { vol: 0.12, dur: 0.6, ech: 0.25 }); bell(0, note(2 + n) / 2, { vol: 0.03, dur: 0.5, idx: 0.4 }); }),
  zone: wrap(() => { pad(0, [mtof(50), mtof(57), mtof(64), mtof(66)], { vol: 0.06, a: 0.3, dur: 1.4 }); sparkle(0.25, 6); }),
  airLow: wrap(() => { bell(0, mtof(86), { vol: 0.07, dur: 0.25, idx: 0.6, wet: 0.2 }); bell(0.13, mtof(81), { vol: 0.07, dur: 0.35, idx: 0.6, wet: 0.2 }); }),
  gust: wrap(() => wash(0, { dur: 1.4, vol: 0.09, type: 'bandpass', f0: 500, f1: 1400, q: 0.6, a: 0.4, wet: 0.5 })),
  orb: wrap(() => bloop(0, 900, 300, { vol: 0.08, dur: 0.12, wet: 0.3, type: 'triangle' })),
  lunge: wrap(() => { wash(0, { dur: 0.16, vol: 0.13, type: 'bandpass', f0: 700, f1: 3200, q: 0.9, wet: 0.15 }); bloop(0, 500, 1300, { vol: 0.06, dur: 0.08, wet: 0.2 }); }),
  strike: wrap((n = 1) => {
    const k = Math.min(n, 8);
    bloop(0, 240, 70, { vol: 0.22, dur: 0.1, type: 'triangle', wet: 0.1 });
    wash(0, { dur: 0.07, vol: 0.14, type: 'bandpass', f0: 2000 + k * 250, q: 1.3, wet: 0.1 });
    bell(0.015, note(3 + k), { vol: 0.07 + k * 0.006, dur: 0.45, idx: 1.1, ech: 0.2 });
  }),
  zap: wrap(() => { bloop(0, 300, 120, { vol: 0.14, dur: 0.15, type: 'triangle' }); wash(0, { dur: 0.12, vol: 0.06, type: 'highpass', f0: 3000 }); }),
  close: wrap(() => { bloop(0, 480, 1150, { vol: 0.2, dur: 0.07 }); bell(0.03, note(10), { vol: 0.05, dur: 0.4 }); }),
  warp: wrap(() => {
    wash(0, { dur: 0.6, vol: 0.1, type: 'bandpass', f0: 300, f1: 4000, q: 1.4 });
    [3, 5, 7, 9, 11].forEach((k, i) => bell(0.2 + i * 0.05, note(k), { vol: 0.05, dur: 0.6 }));
  }),
  flood: wrap(() => {
    wash(0, { dur: 1.6, vol: 0.14, type: 'lowpass', f0: 700, f1: 220, q: 0.8, a: 0.3, wet: 0.5 });
    for (let i = 0; i < 8; i++) bloop(0.2 + Math.random() * 1.2, rnd(180, 300), rnd(400, 700), { vol: 0.05, dur: 0.08, pan: rnd(-0.8, 0.8) });
  }),
};
