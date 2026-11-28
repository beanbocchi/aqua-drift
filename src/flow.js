// Screen flow: menu → run → crash dialog → restart / menu, plus pause and sound toggles.
import { CRASH_TITLES, CRASH_MSGS } from './config.js';
import { G } from './state.js';
import { V } from './view.js';
import { resetRun } from './game.js';
import { addText } from './effects.js';
import { sfx, initAudio, isMuted, setMuted } from './audio.js';
import { stats, saveStats, unlock } from './achievements.js';
import { say, hush, toggleVoice as flipVoice, voiceEnabled } from './narrator.js';
import {
  showOverlay, resetHud, refreshMenu, fillCrash, freshPauseLine, setSoundButtons,
  achievementsOpen, openAchievements,
} from './ui.js';
import { pick, store } from './util.js';

function begin(text) {
  initAudio();
  resetRun();
  resetHud();
  G.state = 'play';
  showOverlay(null);
  stats.runs++;
  addText(V.VW / 2, 250, text, '#ffffff', 44, true);
}

export function startGame() { if (G.state === 'menu') { hush(); begin('Endless Run'); sfx.launch(); } }
export function restartRun() { if (G.state === 'crashed') begin('fish.exe restarted'); }

export function crash() {
  G.state = 'crashed';
  stats.crashes++;
  saveStats();
  if (stats.crashes >= 10) unlock('crash10');
  const isBest = G.score > G.runBest0 && G.score > 0;
  if (G.score > G.best) G.best = G.score;
  store.set('aquaDrift.best', G.best);
  sfx.fall();
  sfx.error();
  G.shake = 14;
  fillCrash({
    title: pick(CRASH_TITLES),
    msg: pick(CRASH_MSGS),
    metres: Math.floor(G.runDistance / 10),
    score: G.score,
    best: G.best,
    isBest,
  });
  showOverlay('crash');
  say(isBest ? 'best' : 'crash', { force: true });
  document.getElementById('restartBtn').focus();
}

export function toMenu() {
  if (G.state === 'menu' || G.state === 'boot') return;
  G.state = 'menu';
  G.level = null;
  G.fishes = [];
  G.fx.toolbar = 0;
  refreshMenu();
  showOverlay('menu');
}

export function togglePause() {
  if (G.state === 'play') {
    G.state = 'paused';
    freshPauseLine();
    showOverlay('pause');
  } else if (G.state === 'paused') {
    G.state = 'play';
    showOverlay(null);
  }
}

export function toggleMute() {
  setMuted(!isMuted());
  if (isMuted()) hush();
  setSoundButtons(isMuted(), voiceEnabled());
}

export function toggleVoice() {
  flipVoice();
  setSoundButtons(isMuted(), voiceEnabled());
}

/** Escape closes the achievements window first. Returns true if it handled the key. */
export function closeDialogs() {
  if (achievementsOpen()) { openAchievements(false); return true; }
  return false;
}
