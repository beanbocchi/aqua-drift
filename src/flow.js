// Screen flow: menu → run → crash dialog → restart / menu, plus pause and sound toggles.
import { CRASH_TITLES, CRASH_MSGS, FISH, FISH_IMG } from './config.js';
import { G, hooks, shared } from './state.js';
import { V, setFixedWidth } from './view.js';
import { SIM_W, checkpointOf, breedFor } from '../shared/run.js';
import { resetRun, dropsIn } from './game.js';
import { showDeadBar, hideDeadBar } from './deadbar.js';
import { netCrash } from './netsim.js';
import { zoneByIdx } from './level.js';
import { addText, buzz, popBubble } from './effects.js';
import { hush as seenFx } from './echo.js';
import { sfx, initAudio, isMuted, setMuted } from './audio.js';
import { setMusicPaused } from './music.js';
import { resetAirFly } from './airfly.js';
import { deathNote } from './tips.js';
import { drawBsod } from './bsod.js';
import { stats, saveStats, unlock } from './achievements.js';
import { say, hush, tipSay, silence } from './narrator.js';
import {
  showOverlay, resetHud, refreshMenu, fillCrash, freshPauseLine, setSoundButtons,
  achievementsOpen, openAchievements, settingsOpen, openSettings,
} from './ui.js';
import { pick, store } from './util.js';
import { toast } from './toast.js';
import { snipOpen, closeSnip, capture } from './snip.js';
import { galleryOpen, galleryBack, savePic } from './gallery.js';
import { personalizeOpen, closePersonalize } from './personalize.js';
import { scoresOpen, openScores } from './scores.js';
import { binOpen, openBin } from './recycle.js';
import { mailOpen, openMail } from './mail.js';
import { ieOpen, openIE } from './iexplore.js';
import { systemOpen, openSystem } from './system.js';
import { taskMgrOpen, openTaskMgr } from './taskmgr.js';
import { stickyOpen, openSticky } from './sticky.js';
import { feedOpen, openFeed } from './feedback.js';
import { helpOpen, openHelp } from './help.js';
import { noteOpen, openNote } from './notepad.js';
import { calOpen, openCal, markPlayed } from './calendar.js';
import { cascade } from './cascade.js';

function begin(text, seed, zone = 0, map = 0) {
  if (calOpen()) openCal(false);
  if (noteOpen()) openNote(false);
  if (stickyOpen()) openSticky(false);
  initAudio();
  setMusicPaused(false);
  resetRun(seed, zone, map);
  silence(false);
  G.dead = null;
  hideDeadBar();
  G.restores = 0;
  resetHud();
  resetAirFly();
  G.state = 'play';
  showOverlay(null);
  stats.runs++;
  const streak = markPlayed();
  if (streak > 1) toast(`${streak} days in a row`, 'Welcome back! Your swimming streak keeps going.', 'balloon', 4, '📅');
  addText(V.VW / 2, 250, text, '#ffffff', 44, true);
  if (G.mod.id !== 'vanilla') toast('Patch notes: ' + G.mod.name, G.mod.desc, 'ach', 5);
}

export const myBreed = () => (FISH[store.get('aquaDrift.fish', 'electra')] ? store.get('aquaDrift.fish', 'electra') : 'electra');

let diving = false;
/** Play: dive into the shared open sea, or swim alone when the server is out of reach. */
export async function startGame() {
  if (G.state !== 'menu' || diving) return;
  initAudio();
  hush();
  G.breed = breedFor('solo', myBreed());
  if (hooks.playSea) {
    diving = true;
    document.body.classList.add('busy');
    const ok = await hooks.playSea().catch(() => false);
    document.body.classList.remove('busy');
    diving = false;
    if (ok || G.state !== 'menu') return;
    toast('Working offline', 'The open sea is out of reach, so you are swimming alone.', 'bad', 4);
  }
  G.mode = 'solo'; G.duelHold = 0; setFixedWidth(SIM_W); begin('Endless Run'); sfx.launch();
}

export function restartRun() {
  if (G.state !== 'crashed') return;
  if (G.mode === 'sea') hooks.seaSwim(false);
  else begin('fish.exe restarted');
}

export function watchNext() {
  if (G.state !== 'crashed' || !G.dead || !hooks.watchNext) return;
  G.dead.watch = hooks.watchNext(G.dead.watch);
  if (G.dead.watch) sfx.ding();
  showDeadBar();
}

export function restoreRun() {
  const cp = G.checkpoint;
  if (G.state !== 'crashed' || !cp) return;
  if (G.mode === 'sea') { hooks.seaSwim(true); return; }
  G.checkpoint = null;
  begin('Restored to ' + cp.name, cp.seed, cp.zone);
  G.score = cp.score;
  G.restores = cp.restores + 1;
  sfx.power();
}

const NET_TITLES = { royale: 'Battle Royale!', fvw: 'Fish vs Windows!', coop: 'Co-op!', sea: 'Open sea' };

export function startNetRun(mode, seed, ms, zone = 0, breed = 'electra', map = 0) {
  hush();
  G.mode = mode;
  G.breed = FISH[breed] ? breed : 'electra';
  G.spectate = false;
  setFixedWidth(SIM_W);
  begin(zone > 0 ? `Restored to zone ${zone + 1}` : NET_TITLES[mode], seed, zone, map);
  G.duelHold = ms / 1000;
}

export function stopNetRun() {
  if (G.state === 'play' || G.state === 'paused') G.state = 'crashed';
  G.spectate = false;
}

/** Shared co-op: one teammate is out. Only our own fish gets the full crash treatment. */
export function slotDown(s, reason, f) {
  if (G.slots[G.me] !== s || seenFx('down')) return;
  if (reason === 'air' && f) { popBubble(f.x, f.y, f.r * (f.scale || 1)); sfx.pop(); }
  sfx.fall(); G.shake = 14; buzz([40, 50, 90]);
}

export function crash(reason) {
  if (shared()) return;
  const f = G.fishes[0];
  if (reason === 'air' && f && !G.replay) { popBubble(f.x, f.y, f.r * (f.scale || 1)); sfx.pop(); }
  if (dropsIn()) { rest(reason); return; }
  if (G.mode !== 'solo') {
    netCrash();
    if (!G.replay) { sfx.fall(); G.shake = 14; buzz([40, 50, 90]); }
    return;
  }
  G.state = 'crashed';
  const isBest = endRun();
  if (dropsIn() && G.runDistance > G.bestCam) store.set('aquaDrift.bestCam', (G.bestCam = G.runDistance));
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
  const done = () => {
    if (G.state !== 'crashed') return;
    showOverlay('crash');
    say(isBest ? 'best' : 'crash', { force: true });
    document.getElementById('restartBtn').focus();
  };
  if (reason !== 'air' && Math.random() < 1 / 8) bsod(done);
  else done();
}

/** Book the run: checkpoint, crash stats and the best score. Returns whether it beat the best. */
function endRun() {
  const cp = checkpointOf(G.bossCleared, G.score);
  G.checkpoint = cp && { ...cp, seed: G.seed, name: zoneByIdx(cp.zone).name, restores: G.restores || 0 };
  stats.crashes++;
  saveStats();
  if (stats.crashes >= 10) unlock('crash10');
  const isBest = G.score > G.runBest0 && G.score > 0;
  if (G.score > G.best) G.best = G.score;
  store.set('aquaDrift.best', G.best);
  return isBest;
}

/** A Play crash leaves you in the world: no dialog, just a bar with what you can do next. */
function rest(reason) {
  G.state = 'crashed';
  G.fishes = [];
  G.fileT = 0;
  const isBest = endRun();
  if (dropsIn() && G.runDistance > G.bestCam) store.set('aquaDrift.bestCam', (G.bestCam = G.runDistance));
  G.dead = { watch: null, v: 0, px: null, reason, metres: Math.floor(G.runDistance / 10), score: G.score, isBest, record: G.recordBeat };
  const note = G.replay ? null : deathNote(reason);
  if (G.recordBeat && !G.replay) { try { savePic(capture(), `New record · ${G.dead.metres.toLocaleString('en-US')} m`); } catch { /* no frame */ } }
  if (G.mode === 'sea') hooks.seaDied();
  if (!G.replay) { sfx.fall(); sfx.error(); G.shake = 14; buzz([40, 50, 90]); }
  const done = () => {
    if (G.state !== 'crashed') return;
    showDeadBar();
    if (note && !isBest && (note.why || Math.random() < 0.5)) tipSay(note.text, note.pic, true);
    else say(isBest ? 'best' : 'crash', { force: true });
    if (G.recordBeat && !G.replay) cascade(FISH_IMG[G.breed] || 'fish', () => G.state === 'crashed');
  };
  if (reason !== 'air' && !G.replay && Math.random() < 1 / 8) bsod(done);
  else done();
}

const BSOD_CODES = ['FISH_OUT_OF_WATER', 'IRQL_NOT_LESS_OR_EQUAL_TO_PEARL', 'BUBBLE_POPPED_IN_NONPAGED_AREA', 'SCROLLBAR_WATCHDOG_TIMEOUT', 'KMODE_EXCEPTION_NOT_HANDLED_BY_FISH'];

function bsod(then) {
  const el = document.getElementById('bsod'), cv = document.getElementById('bsodCanvas');
  const code = pick(BSOD_CODES);
  drawBsod(cv, code, 0);
  el.classList.remove('hidden');
  const t0 = performance.now();
  const tick = setInterval(() => drawBsod(cv, code, Math.min(100, Math.floor((performance.now() - t0) / 22))), 60);
  const end = (e) => {
    if (e) { e.preventDefault(); e.stopImmediatePropagation(); }
    clearInterval(tick); clearTimeout(timer);
    window.removeEventListener('keydown', end, true);
    el.removeEventListener('pointerdown', end);
    el.classList.add('hidden');
    then();
  };
  const timer = setTimeout(end, 2400);
  window.addEventListener('keydown', end, true);
  el.addEventListener('pointerdown', end);
}

export function toMenu() {
  if (G.state === 'menu' || G.state === 'boot') return;
  if (countdown) stopCountdown();
  G.state = 'menu';
  G.mode = 'solo';
  G.dead = null;
  hideDeadBar();
  setFixedWidth(0);
  G.ghosts = [];
  G.spectate = false;
  G.storm = 1;
  G.level = null;
  G.fishes = [];
  G.fx.toolbar = 0;
  refreshMenu();
  showOverlay('menu');
}

let countdown = 0;
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
const cdEl = document.getElementById('countdown');
function stopCountdown() {
  clearTimeout(countdown);
  countdown = 0;
  cdEl.classList.add('hidden');
  cdEl.innerHTML = '';
  delete cdEl.dataset.t;
}
function tickResume(n) {
  if (G.state !== 'paused') { stopCountdown(); return; }
  if (document.hidden || !document.hasFocus() || modalOpen() || portrait.matches) { stopCountdown(); showOverlay('pause'); return; }
  if (n === 0) { stopCountdown(); G.state = 'play'; hooks.netPause(false); sfx.go(); return; }
  cdEl.innerHTML = `<span>${n}</span>`;
  cdEl.classList.remove('hidden');
  sfx.tick(n);
  countdown = setTimeout(() => tickResume(n - 1), 520);
}

export function togglePause() {
  // A shared round can't stop for one player: P, Esc and the button offer to leave instead. Losing focus does nothing.
  if (G.mode !== 'solo' && G.mode !== 'sea') { if (G.state === 'play' && document.hasFocus() && !document.hidden) hooks.askLeave(); return; }
  if (G.state === 'play') {
    G.state = 'paused';
    hooks.netPause(true);
    freshPauseLine();
    showOverlay('pause');
  } else if (G.state === 'paused' && countdown) {
    stopCountdown();
    showOverlay('pause');
  } else if (G.state === 'paused') {
    showOverlay(null);
    tickResume(3);
  }
}

export function toggleMute() {
  setMuted(!isMuted());
  if (isMuted()) hush();
  setSoundButtons(isMuted());
}

/** Escape closes the achievements window first. Returns true if it handled the key. */
export const modalOpen = () => feedOpen() || taskMgrOpen() || calOpen() || noteOpen() || helpOpen() || stickyOpen() || galleryOpen() || systemOpen() || ieOpen() || binOpen() || mailOpen() || snipOpen() || personalizeOpen() || scoresOpen() || settingsOpen() || achievementsOpen();

export function closeDialogs() {
  if (hooks.askLeave(null)) return true;
  if (taskMgrOpen()) { openTaskMgr(false); return true; }
  if (calOpen()) { openCal(false); return true; }
  if (noteOpen()) { openNote(false); return true; }
  if (helpOpen()) { openHelp(false); return true; }
  if (stickyOpen()) { openSticky(false); return true; }
  if (feedOpen()) { openFeed(false); return true; }
  if (galleryOpen()) { galleryBack(); return true; }
  if (systemOpen()) { openSystem(false); return true; }
  if (ieOpen()) { openIE(false); return true; }
  if (binOpen()) { openBin(false); return true; }
  if (mailOpen()) { openMail(false); return true; }
  if (snipOpen()) { closeSnip(); return true; }
  if (personalizeOpen()) { closePersonalize(); return true; }
  if (scoresOpen()) { openScores(false); return true; }
  if (settingsOpen()) { openSettings(false); return true; }
  if (achievementsOpen()) { openAchievements(false); return true; }
  return false;
}
