// Screen flow: menu → run → crash dialog → restart / menu, plus pause and sound toggles.
import { CRASH_TITLES, CRASH_MSGS } from './config.js';
import { G, hooks } from './state.js';
import { V } from './view.js';
import { resetRun } from './game.js';
import { newFish } from './fish.js';
import { zoneByIdx } from './level.js';
import { addText } from './effects.js';
import { sfx, initAudio, isMuted, setMuted } from './audio.js';
import { stats, saveStats, unlock } from './achievements.js';
import { say, hush } from './narrator.js';
import {
  showOverlay, resetHud, refreshMenu, fillCrash, freshPauseLine, setSoundButtons,
  achievementsOpen, openAchievements,
} from './ui.js';
import { pick, store } from './util.js';
import { toast } from './toast.js';

function begin(text, seed, zone = 0) {
  initAudio();
  resetRun(seed, zone);
  G.restores = 0;
  resetHud();
  G.state = 'play';
  showOverlay(null);
  stats.runs++;
  addText(V.VW / 2, 250, text, '#ffffff', 44, true);
  if (G.mod.id !== 'vanilla') toast('Patch notes: ' + G.mod.name, G.mod.desc, 'ach', 5);
}

export function startGame() { if (G.state === 'menu') { hush(); G.mode = 'solo'; G.duelHold = 0; begin('Endless Run'); sfx.launch(); } }
export function restartRun() { if (G.state === 'crashed') begin('fish.exe restarted'); }

export function restoreRun() {
  const cp = G.checkpoint;
  if (G.state !== 'crashed' || !cp) return;
  G.checkpoint = null;
  begin('Restored to ' + cp.name, cp.seed, cp.zone);
  G.score = cp.score;
  G.restores = cp.restores + 1;
  sfx.power();
}

const NET_TITLES = { duel: 'Duel!', royale: 'Battle Royale!', coop: 'Co-op!' };

export function startNetRun(mode, seed, ms, zone = 0) {
  hush();
  G.mode = mode;
  G.storm = 1;
  G.spectate = false;
  G.ghosts = [];
  begin(zone > 0 ? `Restored to zone ${zone + 1}` : NET_TITLES[mode], seed, zone);
  G.duelHold = ms / 1000;
}

export function respawnNet() {
  if (G.mode !== 'coop' || !G.spectate || G.state !== 'play') return;
  G.spectate = false;
  G.fishes = [newFish()];
  G.air = 1;
  G.nr = { phase: '', t: 0 };
  G.duelHold = 1.5;
  addText(V.VW / 2, 260, 'System restored!', '#d9ffb0', 36, true);
  sfx.power();
}

export function stopNetRun() {
  if (G.state === 'play' || G.state === 'paused') G.state = 'crashed';
  G.spectate = false;
}

export function crash(reason) {
  if (G.mode !== 'solo') {
    if (G.mode === 'coop' || G.mode === 'royale') {
      G.spectate = true;
      G.fishes = [];
      if (G.mode === 'royale' && G.boss) { G.boss.dead = true; G.boss = null; G.bossOrbs = []; }
      Object.assign(G.net, { cam: G.camX, v: G.scrollV, at: performance.now() });
    } else G.state = 'crashed';
    sfx.fall();
    G.shake = 14;
    hooks.duelCrash(reason || 'crash');
    return;
  }
  G.state = 'crashed';
  G.checkpoint = G.bossCleared >= 0 ? {
    seed: G.seed, zone: G.bossCleared + 1, name: zoneByIdx(G.bossCleared + 1).name,
    score: Math.floor(G.score * 0.7), restores: G.restores || 0,
  } : null;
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
    title: reason === 'air' ? 'Bubble.exe ran out of air' : pick(CRASH_TITLES),
    msg: reason === 'air' ? 'Your bubble needs pearls to breathe. Have you tried collecting them?' : pick(CRASH_MSGS),
    metres: Math.floor(G.runDistance / 10),
    score: G.score,
    best: G.best,
    isBest,
    checkpoint: G.checkpoint,
  });
  showOverlay('crash');
  say(isBest ? 'best' : 'crash', { force: true });
  document.getElementById('restartBtn').focus();
}

export function toMenu() {
  if (G.state === 'menu' || G.state === 'boot') return;
  G.state = 'menu';
  G.mode = 'solo';
  G.ghosts = [];
  G.spectate = false;
  G.storm = 1;
  G.level = null;
  G.fishes = [];
  G.fx.toolbar = 0;
  refreshMenu();
  showOverlay('menu');
}

export function togglePause() {
  if (G.mode !== 'solo') return;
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
  setSoundButtons(isMuted());
}

/** Escape closes the achievements window first. Returns true if it handled the key. */
export function closeDialogs() {
  if (achievementsOpen()) { openAchievements(false); return true; }
  return false;
}
