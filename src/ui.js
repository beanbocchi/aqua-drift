// DOM layer: HUD, overlays, menu trolls, crash dialog, achievements, boot splash.
import {
  ACHIEVEMENTS, POWER, ZONES, ZONE_LEN, TAGLINES, PAUSE_LINES, SOLUTIONS, BOOT_LINES,
  TRACK_Y, VH, TOOLBAR_H,
} from './config.js';
import { G } from './state.js';
import { V } from './view.js';
import { comboMult } from './scoring.js';
import { zoneAt } from './level.js';
import { achieved, unlock, unlockedCount, onUnlock } from './achievements.js';
import { pick } from './util.js';
import { toast } from './toast.js';

const $ = (id) => document.getElementById(id);
export const ui = {
  hud: $('hud'), menu: $('menu'), msn: $('msn'), pause: $('pause'), crash: $('crash'), ach: $('achWin'), boot: $('boot'),
  score: $('score'), combo: $('combo'), zoneLabel: $('zoneLabel'), stageLabel: $('stageLabel'), progress: $('progress'),
  air: $('air'), airBar: $('airBar'), airLabel: $('airLabel'),
  chips: $('chips'), bestMenu: $('bestMenu'), achCount: $('achCount'), tagline: $('tagline'), pauseLine: $('pauseLine'),
  mute: $('muteBtn'), pauseBtn: $('pauseBtn'),
  playBtn: $('playBtn'), solutionBtn: $('solutionBtn'), restartBtn: $('restartBtn'),
};
const OVERLAYS = ['menu', 'pause', 'crash', 'boot', 'msn'];

export function show(el, on) { el.classList.toggle('hidden', !on); }

/** Show one overlay (or none) and the HUD when a run is on screen. */
export function showOverlay(name) {
  for (const k of OVERLAYS) show(ui[k], k === name);
  show(ui.hud, G.state === 'play' || G.state === 'paused' || G.state === 'crashed');
}

/** CSS sizes that track the canvas scale. */
export function syncCssVars() {
  const r = document.documentElement.style;
  r.setProperty('--sb', ((VH - TRACK_Y) * V.S + 12) + 'px');
  r.setProperty('--tbh', (TOOLBAR_H * V.S) + 'px');
}

// ---------- HUD ----------
let lastHud = '';
let lastMult = 1;
let lastAir = -1;
export function resetHud() { lastHud = ''; chipsKey = null; lastMult = 1; lastAir = -1; }

export function updateHud() {
  if (!G.level) return;
  if (G.score > G.best) {
    G.best = G.score;
    try { localStorage.setItem('aquaDrift.best', JSON.stringify(G.best)); } catch { /* ignore */ }
  }
  const metres = Math.max(0, Math.floor(G.runDistance / 10));
  const prog = (Math.max(0, G.camX) % ZONE_LEN) / ZONE_LEN;
  const mult = comboMult();
  const zone = zoneAt(G.camX).name;
  const key = `${G.score}|${metres}|${Math.round(prog * 200)}|${mult}|${zone}`;
  ui.hud.classList.toggle('tb', G.fx.toolbar > 0);
  ui.hud.classList.toggle('launched', !!(G.fishes[0] && G.fishes[0].launched));
  updateChips();
  const air = Math.round(G.air * 100);
  if (air !== lastAir) {
    lastAir = air;
    ui.air.style.width = air + '%';
    ui.airLabel.textContent = air + '%';
    ui.airBar.classList.toggle('low', air < 25);
  }
  if (key === lastHud) return;
  lastHud = key;
  ui.score.textContent = G.score.toLocaleString('en-US');
  ui.stageLabel.textContent = metres + ' m';
  ui.zoneLabel.textContent = zone;
  ui.progress.style.width = (prog * 100).toFixed(1) + '%';
  show(ui.combo, mult > 1);
  if (mult !== lastMult) {
    ui.combo.textContent = '×' + mult;
    ui.combo.classList.remove('pop'); void ui.combo.offsetWidth; ui.combo.classList.add('pop');
    lastMult = mult;
  }
}

let chipsKey = null;
let chipBars = {};
function updateChips() {
  const active = Object.keys(G.fx).filter((k) => G.fx[k] > 0);
  const key = active.join(',');
  if (key !== chipsKey) {
    chipsKey = key;
    ui.chips.innerHTML = '';
    chipBars = {};
    for (const k of active) {
      const P = POWER[k];
      const el = document.createElement('div');
      el.className = 'chip glass' + (P.troll ? ' bad' : '');
      el.style.setProperty('--c', P.color);
      el.innerHTML = '<span class="chip-dot"></span><span class="chip-label"></span><div class="cbar"><i></i></div>';
      el.querySelector('.chip-label').textContent = P.label;
      ui.chips.appendChild(el);
      chipBars[k] = el.querySelector('i');
    }
  }
  for (const k of active) chipBars[k].style.width = Math.min(100, (G.fx[k] / POWER[k].dur) * 100).toFixed(1) + '%';
}

export function setSoundButtons(muted) {
  ui.mute.classList.toggle('muted', muted);
}

// ---------- Menu ----------
export function refreshMenu() {
  ui.bestMenu.textContent = G.best.toLocaleString('en-US');
  ui.achCount.textContent = `${unlockedCount()}/${ACHIEVEMENTS.length}`;
}

let tagI = 0;
function rotateTagline() {
  if (G.state !== 'menu') return;
  tagI = (tagI + 1) % TAGLINES.length;
  ui.tagline.classList.remove('swap'); void ui.tagline.offsetWidth; ui.tagline.classList.add('swap');
  ui.tagline.textContent = TAGLINES[tagI];
}

// The Play button runs away from the mouse twice, then gives up.
let dodges = 0;
function dodge(e) {
  if (e.pointerType !== 'mouse' || dodges >= 3 || G.state !== 'menu') return;
  dodges++;
  const label = ui.playBtn.querySelector('span');
  if (dodges < 3) {
    const card = ui.playBtn.closest('.card').getBoundingClientRect();
    const room = Math.max(40, card.width / 2 - ui.playBtn.offsetWidth / 2 - 10);
    const dx = (dodges % 2 ? 1 : -1) * room * (0.7 + Math.random() * 0.3);
    ui.playBtn.style.transform = `translate(${dx}px, ${(Math.random() - 0.5) * 30}px) rotate(${dx > 0 ? 6 : -6}deg)`;
    label.textContent = dodges === 1 ? 'nope' : 'too slow';
  } else {
    ui.playBtn.style.transform = '';
    label.textContent = 'ok fine, Play';
    unlock('dodge');
  }
}

// ---------- Pause ----------
export function freshPauseLine() { ui.pauseLine.textContent = pick(PAUSE_LINES); }

// ---------- Crash dialog ----------
let solutionI = 0;
export function fillCrash({ title, msg, metres, score, best, isBest, checkpoint }) {
  $('crashTitle').textContent = title;
  $('crashMsg').textContent = msg;
  $('crashDist').textContent = metres.toLocaleString('en-US') + ' m';
  $('crashScore').textContent = score.toLocaleString('en-US');
  $('crashBest').textContent = best.toLocaleString('en-US');
  show($('crashNewBest'), isBest);
  const rb = $('restoreBtn');
  rb.hidden = !checkpoint;
  if (checkpoint) rb.textContent = `System Restore to ${checkpoint.name} (keep ${checkpoint.score.toLocaleString('en-US')} pts)`;
  $('crashTip').textContent = '';
  ui.solutionBtn.textContent = 'Check online for a solution';
  solutionI = 0;
}
function checkSolution() {
  $('crashTip').textContent = SOLUTIONS[solutionI % SOLUTIONS.length];
  solutionI++;
  ui.solutionBtn.textContent = 'Check again';
  unlock('solution');
}

// ---------- Achievements window ----------
export function renderAchievements() {
  const list = $('achList');
  list.innerHTML = '';
  for (const a of ACHIEVEMENTS) {
    const row = document.createElement('div');
    row.className = 'ach-row' + (achieved[a.id] ? ' got' : '');
    row.innerHTML = '<div class="ach-orb"></div><div><div class="ach-name"></div><div class="ach-desc"></div></div>';
    row.querySelector('.ach-name').textContent = achieved[a.id] ? a.name : '???';
    row.querySelector('.ach-desc').textContent = a.desc;
    list.appendChild(row);
  }
  $('achSummary').textContent = `${unlockedCount()} of ${ACHIEVEMENTS.length} unlocked`;
}
export function openAchievements(on) {
  if (on) renderAchievements();
  show(ui.ach, on);
}
export const achievementsOpen = () => !ui.ach.classList.contains('hidden');

// ---------- Boot splash: hangs at 99% for comedic effect ----------
export function runBoot(ready, done) {
  const bar = $('bootBar'), pct = $('bootPct'), line = $('bootLine');
  let p = 0, li = 0, isReady = false, finished = false;
  const t0 = performance.now();
  ready.then(() => { isReady = true; });
  const finish = () => {
    if (finished) return;
    finished = true;
    clearInterval(iv);
    pct.textContent = '100%'; bar.style.width = '100%';
    line.textContent = 'jk lol';
    setTimeout(done, 380);
  };
  const iv = setInterval(() => {
    const el = performance.now() - t0;
    p = Math.min(99, p + (p < 70 ? 6 : 1.4));
    bar.style.width = p + '%';
    pct.textContent = Math.floor(p) + '%';
    const want = Math.min(BOOT_LINES.length - 1, Math.floor(el / 300));
    if (want !== li) { li = want; line.textContent = BOOT_LINES[li]; }
    if (isReady && el > 2000) finish();
  }, 40);
  line.textContent = BOOT_LINES[0];
  const skip = () => { if (isReady) finish(); };
  ui.boot.addEventListener('pointerdown', skip);
  return skip;
}

// ---------- Wiring ----------
export function bindUi(h) {
  ui.playBtn.addEventListener('pointerenter', dodge);
  ui.playBtn.addEventListener('click', h.start);
  $('achBtn').addEventListener('click', () => openAchievements(true));
  $('achClose').addEventListener('click', () => openAchievements(false));
  $('achOk').addEventListener('click', () => openAchievements(false));
  $('resumeBtn').addEventListener('click', h.togglePause);
  $('pauseMenuBtn').addEventListener('click', h.toMenu);
  ui.restartBtn.addEventListener('click', h.restart);
  $('restoreBtn').addEventListener('click', h.restore);
  $('crashX').addEventListener('click', h.toMenu);
  ui.solutionBtn.addEventListener('click', checkSolution);
  ui.mute.addEventListener('click', h.toggleMute);
  ui.pauseBtn.addEventListener('click', h.togglePause);

  const swimBtn = $('swimBtn');
  swimBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); h.initAudio(); h.stroke(); swimBtn.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) swimBtn.addEventListener(ev, () => swimBtn.classList.remove('on'));

  $('musicFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    h.useOwnMusic(file)
      .then(() => toast('Now playing', file.name.replace(/\.[^.]+$/, ''), 'info', 5))
      .catch(() => toast('Could not play that file', 'Try an mp3, m4a, ogg or mp4.', 'bad'));
  });

  setInterval(rotateTagline, 3200);
  onUnlock(() => { refreshMenu(); if (achievementsOpen()) renderAchievements(); });
}
