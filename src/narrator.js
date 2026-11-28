// The glossy buddy narrator: meme captions, optionally read by the browser's TTS.
import { LINES } from './config.js';
import { isMuted } from './audio.js';
import { pick, store } from './util.js';

const el = document.getElementById('narrator');
const cap = el.querySelector('.caption');
const queue = [];
const lastSaid = {};
let busy = false;
let timer = 0;
let voiceOn = store.get('aquaDrift.voice', true);
let voice = null;

export const voiceEnabled = () => voiceOn;
export function toggleVoice() {
  voiceOn = !voiceOn;
  store.set('aquaDrift.voice', voiceOn);
  if (!voiceOn) stopSpeech();
  return voiceOn;
}

/**
 * Say one random line of `key` (or every line in order with `all`).
 * Chatter is dropped while the buddy is already talking unless `force`.
 */
export function say(key, { force = false, all = false, cooldown = 12000 } = {}) {
  const now = performance.now();
  if (!force && lastSaid[key] && now - lastSaid[key] < cooldown) return;
  if (!force && busy) return;
  lastSaid[key] = now;
  const lines = LINES[key] || [key];
  if (force) { queue.length = 0; clearTimeout(timer); }
  if (all) queue.push(...lines); else queue.push(pick(lines));
  if (force || !busy) next();
}

export function hush() {
  queue.length = 0;
  clearTimeout(timer);
  busy = false;
  el.classList.remove('on');
  stopSpeech();
}

function next() {
  const line = queue.shift();
  if (!line) { busy = false; el.classList.remove('on'); return; }
  busy = true;
  cap.textContent = line;
  el.classList.remove('talk');
  void el.offsetWidth;
  el.classList.add('on', 'talk');
  speak(line);
  const dur = Math.max(2400, line.split(' ').length * 360 + 1000);
  timer = setTimeout(next, dur);
}

function stopSpeech() {
  try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch { /* ignore */ }
}

function pickVoice() {
  if (voice) return voice;
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => /en-US/i.test(v.lang) && /female|samantha|zira|jenny|aria|google us/i.test(v.name))
    || vs.find((v) => /^en/i.test(v.lang)) || null;
  return voice;
}

function speak(text) {
  if (!voiceOn || isMuted() || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) u.voice = v;
    u.lang = 'en-US'; u.rate = 1.05; u.pitch = 1.1; u.volume = 0.9;
    speechSynthesis.speak(u);
  } catch { /* speech is optional */ }
}
