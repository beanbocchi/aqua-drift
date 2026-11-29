// DOM layer: HUD, overlays, menu trolls, crash dialog, achievements, boot splash.
import { shownAir } from './airfly.js';
import {
  ACHIEVEMENTS, SKINS, POWER, ZONES, ZONE_LEN, TAGLINES, PAUSE_LINES, SOLUTIONS, BOOT_LINES,
  TRACK_Y, VH, TOOLBAR_H,
} from './config.js';
import { G, hooks } from './state.js';
import { settings, setSetting } from './settings.js';
import { previewSaver } from './screensaver.js';
import { setLite, onStruggling } from './view.js';
import { sfx } from './audio.js';
import { V } from './view.js';
import { comboMult } from './scoring.js';
import { zoneAt } from './level.js';
import { achieved, unlock, unlockedCount, onUnlock } from './achievements.js';
import { pick, store } from './util.js';
import { toast } from './toast.js';

const $ = (id) => document.getElementById(id);
export const ui = {
  hud: $('hud'), menu: $('menu'), msn: $('msn'), pause: $('pause'), crash: $('crash'), ach: $('achWin'), boot: $('boot'),
  score: $('score'), combo: $('combo'), zoneLabel: $('zoneLabel'), stageLabel: $('stageLabel'), progress: $('progress'),
  airBar: $('airBar'),
  chips: $('chips'), bestMenu: $('bestMenu'), achCount: $('achCount'), tagline: $('tagline'), pauseLine: $('pauseLine'),
  mute: $('muteBtn'), pauseBtn: $('pauseBtn'),
  playBtn: $('playBtn'), solutionBtn: $('solutionBtn'), restartBtn: $('restartBtn'),
};
const OVERLAYS = ['menu', 'pause', 'crash', 'boot', 'msn'];

export function show(el, on) {
  if (!on && el.contains(document.activeElement)) document.activeElement.blur();
  el.classList.toggle('hidden', !on);
}

/** Show one overlay (or none) and the HUD when a run is on screen. */
export function showOverlay(name) {
  for (const k of OVERLAYS) show(ui[k], k === name);
  document.body.classList.toggle('flip3d', name === 'pause');
  show(ui.hud, G.state === 'play' || G.state === 'paused' || G.state === 'crashed');
}

/** CSS sizes that track the canvas scale. */
export function syncCssVars() {
  const r = document.documentElement.style;
  r.setProperty('--sb', ((VH - TRACK_Y) * V.S + 12) + 'px');
  r.setProperty('--tbh', (TOOLBAR_H * V.S) + 'px');
  r.setProperty('--lb', V.LB + 'px');
}

// ---------- HUD ----------
let lastHud = '';
let lastMult = 1;
let lastAir = -1, shownScore = -1;
export function resetHud() { lastHud = ''; chipsKey = null; lastMult = 1; lastAir = -1; shownScore = -1; }

export function updateHud() {
  if (!G.level) return;
  if (G.score > G.best) {
    G.best = G.score;
    try { localStorage.setItem('aquaDrift.best', JSON.stringify(G.best)); } catch { /* ignore */ }
  }
  const metres = Math.max(0, Math.floor(G.runDistance / 10));
  const prog = (Math.max(0, G.camX) % ZONE_LEN) / ZONE_LEN;
  const mult = comboMult();
  const zk = zoneAt(G.camX);
  const zone = zk.name;
  if (document.body.dataset.zone !== zk.key) document.body.dataset.zone = zk.key;
  const key = `${G.score}|${metres}|${Math.round(prog * 200)}|${mult}|${zone}|${G.runOrbs}`;
  ui.hud.classList.toggle('tb', G.fx.toolbar > 0);
  ui.hud.classList.toggle('launched', !!(G.fishes[0] && G.fishes[0].launched));
  updateChips();
  const air = Math.round(shownAir() * 100);
  if (air !== lastAir) {
    lastAir = air;
    ui.airBar.setAttribute('aria-valuenow', air);
    ui.airBar.textContent = air + ' O₂';
  }
  if (shownScore !== G.score) {
    const d = G.score - shownScore;
    shownScore = d < 3 || shownScore < 0 ? G.score : shownScore + Math.ceil(d * 0.2);
    ui.score.textContent = shownScore.toLocaleString('en-US');
  }
  if (key === lastHud) return;
  lastHud = key;
  ui.stageLabel.textContent = metres + ' m';
  ui.zoneLabel.textContent = zone;
  [...orbDots.children].forEach((d, i) => d.classList.toggle('on', i < G.runOrbs));
  orbDots.setAttribute('aria-label', `Aqua Orbs found this run: ${Math.min(5, G.runOrbs)} of 5`);
  ui.progress.style.width = (prog * 100).toFixed(1) + '%';
  show(ui.combo, mult > 1);
  if (mult !== lastMult) {
    ui.combo.textContent = '×' + mult;
    ui.combo.classList.remove('pop'); void ui.combo.offsetWidth; ui.combo.classList.add('pop');
    lastMult = mult;
  }
}

const orbDots = document.getElementById('orbDots');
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
  for (const k of active) {
    const v = `scaleX(${Math.min(1, G.fx[k] / POWER[k].dur).toFixed(3)})`;
    if (chipBars[k].v !== v) { chipBars[k].v = v; chipBars[k].style.transform = v; }
  }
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
  $('crashOrbs').textContent = `${Math.min(5, G.runOrbs || 0)}/5`;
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
    if (typeof achieved[a.id] === 'number' && achieved[a.id] > 1e12) {
      const d = document.createElement('div');
      d.className = 'ach-date';
      d.textContent = 'Unlocked ' + new Date(achieved[a.id]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      row.lastChild.appendChild(d);
    }
    const skin = SKINS.find((k) => k.ach === a.id);
    if (skin) {
      const r = document.createElement('div');
      r.className = 'ach-reward';
      r.style.setProperty('--sw', skin.css);
      r.textContent = `Reward: ${skin.name} bubble`;
      row.lastChild.appendChild(r);
    }
    list.appendChild(row);
  }
  $('achSummary').textContent = `${unlockedCount()} of ${ACHIEVEMENTS.length} unlocked`;
}
export function openAchievements(on) {
  if (on) renderAchievements();
  show(ui.ach, on);
}
export const achievementsOpen = () => !ui.ach.classList.contains('hidden');

// ---------- Options ----------
const OPT_CHECKS = { optNarrator: 'narrator', optHaptics: 'haptics', optLite: 'lite' };
export function openSettings(on) {
  if (on) {
    $('optMusic').value = Math.round(settings.music * 100);
    $('optSfx').value = Math.round(settings.sfx * 100);
    for (const [id, k] of Object.entries(OPT_CHECKS)) $(id).checked = !!settings[k];
    $('optSaverKind').value = settings.saver ? settings.saverKind : 'none';
  }
  show($('setWin'), on);
  if (on) $('setOk').focus();
}
export const settingsOpen = () => !$('setWin').classList.contains('hidden');
function applyLite() { document.body.classList.toggle('lite', settings.lite); setLite(settings.lite); }
function bindSettings() {
  for (const [id, k] of [['optMusic', 'music'], ['optSfx', 'sfx']]) $(id).addEventListener('input', (e) => setSetting(k, e.target.value / 100));
  $('optSfx').addEventListener('change', () => sfx.ding());
  for (const [id, k] of Object.entries(OPT_CHECKS)) $(id).addEventListener('change', (e) => { setSetting(k, e.target.checked); if (k === 'lite') applyLite(); });
  $('optSaverKind').addEventListener('change', (e) => { const v = e.target.value; setSetting('saver', v !== 'none'); if (v !== 'none') setSetting('saverKind', v); });
  $('optSaverPreview').addEventListener('click', () => previewSaver());
  for (const id of ['setBtn', 'pauseSetBtn']) $(id).addEventListener('click', () => openSettings(true));
  for (const id of ['setClose', 'setOk']) $(id).addEventListener('click', () => openSettings(false));
  $('setWin').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); openSettings(false); } });
  if (settings.lite) applyLite();
  onStruggling(() => {
    if (settings.lite || settings.autoLite) return;
    setSetting('autoLite', true);
    setSetting('lite', true);
    applyLite();
    toast('Battery saver turned on', 'Your device was working hard, so we dimmed some effects. Change it in Options.', 'balloon', 7, '🔋');
  });
}

// ---------- Boot splash: hangs at 99% for comedic effect ----------
export function runBoot(ready, done) {
  const bar = $('bootBar'), pct = $('bootPct'), line = $('bootLine');
  let p = 0, li = 0, isReady = false, finished = false;
  const t0 = performance.now();
  // The joke plays in full once; a returning player only waits for the real loading.
  const minMs = store.get('aquaDrift.booted', false) ? 600 : 2000;
  ready.then(() => { isReady = true; });
  const finish = () => {
    if (finished) return;
    finished = true;
    store.set('aquaDrift.booted', true);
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
    if (isReady && el > minMs) finish();
  }, 40);
  line.textContent = BOOT_LINES[0];
  const skip = () => { if (isReady) finish(); };
  ui.boot.addEventListener('pointerdown', skip);
  return skip;
}

// ---------- Wiring ----------
function zoneBanner(zone) {
  const el = $('zoneBanner');
  el.querySelector('b').textContent = zone.name;
  el.querySelector('span').textContent = zone.hint;
  el.classList.add('hidden');
  void el.offsetWidth;
  el.classList.remove('hidden');
  clearTimeout(zoneBanner.t);
  zoneBanner.t = setTimeout(() => el.classList.add('hidden'), 3700);
}

const CLICKABLE = 'button:not(:disabled):not(#swimBtn):not(#abilityBtn), a[href], .dicon, input[type=checkbox], select';
// Every dialog can be dragged by its title bar, and stays on screen.
let ownShaken = false;
function bindWindowDrag() {
  let d = null;
  // Only top-level dialogs inside an overlay can move or snap.
  const winOf = (e) => {
    const bar = e.target.closest('.win-title');
    if (!bar || e.target.closest('button')) return null;
    const win = bar.closest('.win');
    if (!win || !win.closest('.overlay') || win.parentElement.closest('.win') || win.closest('.flip-win, #flipStack')) return null;
    return { bar, win };
  };
  const grab = (win, x, y) => {
    const [tx = 0, ty = 0] = (win.style.translate || '0px 0px').split(' ').map(parseFloat);
    return { win, x0: x - tx, y0: y - ty, r: win.getBoundingClientRect(), tx, ty, lx: x, dir: 0, flips: [] };
  };
  document.addEventListener('pointerdown', (e) => {
    const w = e.button ? null : winOf(e);
    if (!w) return;
    d = w.win.classList.contains('max') ? { win: w.win, pending: true, sx: e.clientX, sy: e.clientY } : grab(w.win, e.clientX, e.clientY);
    w.bar.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  document.addEventListener('pointermove', (e) => {
    if (!d) return;
    if (d.pending) {
      // Dragging a maximized window restores it under the pointer, like Windows.
      if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) < 8) return;
      const win = d.win;
      win.classList.remove('max');
      win.style.translate = '';
      const r = win.getBoundingClientRect();
      win.style.translate = `${e.clientX - (r.left + r.width / 2)}px ${e.clientY - r.top - 14}px`;
      d = grab(win, e.clientX, e.clientY);
    }
    const { r } = d;
    const tx = Math.max(d.tx - r.left - r.width + 80, Math.min(d.tx + innerWidth - r.right + r.width - 80, e.clientX - d.x0));
    const ty = Math.max(d.ty - r.top, Math.min(d.ty + innerHeight - r.top - 40, e.clientY - d.y0));
    d.win.style.translate = `${tx}px ${ty}px`;
    document.body.classList.toggle('snaphint', e.clientY <= 6);
    // Aero Shake: wiggle a window to clear everything else off the desktop.
    const dx = e.clientX - d.lx;
    if (Math.abs(dx) < 6) return;
    const dir = Math.sign(dx), now = performance.now();
    d.lx = e.clientX;
    if (d.dir && dir !== d.dir) d.flips = [...d.flips.filter((t) => now - t < 700), now];
    d.dir = dir;
    if (d.flips.length < 4 || G.state !== 'menu') return;
    d.flips = [];
    const on = !document.body.classList.contains('cardaway');
    document.body.classList.toggle('cardaway', on);
    if (on) ownShaken = !document.body.classList.contains('shaken');
    if (ownShaken) document.body.classList.toggle('shaken', on);
    sfx.gust();
    if (on) unlock('aeroshake');
  });
  const maximize = (win, on) => {
    win.classList.toggle('max', on);
    if (on) win.style.translate = '';
    sfx.gust();
  };
  const end = (e) => {
    if (d && !d.pending && e.type === 'pointerup' && e.clientY <= 6) { maximize(d.win, true); unlock('snap'); }
    document.body.classList.remove('snaphint');
    d = null;
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('dblclick', (e) => {
    const w = winOf(e);
    if (w) maximize(w.win, !w.win.classList.contains('max'));
  });
  // A dialog that closes forgets it was maximized.
  new MutationObserver((list) => {
    for (const m of list) {
      const o = m.target;
      if (!o.classList.contains('overlay') || !o.classList.contains('hidden')) continue;
      for (const w of o.querySelectorAll('.win.max')) { w.classList.remove('max'); w.style.translate = ''; }
      if (document.body.classList.contains('cardaway') && !document.querySelector('.overlay:not(.hidden):not(#menu) .win')) {
        document.body.classList.remove('cardaway');
        if (ownShaken) document.body.classList.remove('shaken');
      }
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
}

// ---------- Modal focus: every dialog overlay makes the rest inert, holds Tab, and hands focus back on close ----------
const NOT_MODAL = new Set(['menu', 'pause', 'crash', 'boot', 'msn']);
const KEEP_LIVE = new Set(['toasts', 'narrator', 'rotate', 'fishTip']);
const FOCUSABLE = 'button, [href], input:not([type=hidden]), select, textarea, [tabindex]';
const modals = [];
let inerted = [], lastIn = { to: null, from: null };
const visible = (n) => n.isConnected && (n.checkVisibility ? n.checkVisibility({ visibilityProperty: true }) : n.getClientRects().length > 0);
const tabbables = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((n) => n.tabIndex >= 0 && !n.disabled && !n.closest('[inert]') && visible(n));
const usable = (n) => n && n !== document.body && !n.closest('[inert]') && visible(n);

function syncModals() {
  const open = [...document.querySelectorAll('body > .overlay:not(.hidden)')].filter((o) => !NOT_MODAL.has(o.id) && o.querySelector('.win'));
  const closed = [];
  for (let i = modals.length - 1; i >= 0; i--) if (!open.includes(modals[i].el)) closed.push(...modals.splice(i, 1));
  let opened = null;
  for (const el of open) {
    if (modals.some((m) => m.el === el)) continue;
    const ae = document.activeElement;
    let opener = el.contains(ae) ? (lastIn.to === ae ? lastIn.from : null) : ae;
    const via = closed.find((m) => !opener || opener === document.body || m.el.contains(opener));
    if (via) opener = via.opener;
    modals.push({ el, opener });
    opened = el;
  }
  for (const m of modals) { const c = closed.find((x) => x.el.contains(m.opener)); if (c) m.opener = c.opener; }
  for (const n of inerted) n.inert = false;
  inerted = [];
  const top = modals[modals.length - 1];
  if (top) for (const n of document.body.children) if (n !== top.el && !n.inert && !KEEP_LIVE.has(n.id) && n.getAttribute('role') !== 'alertdialog') { n.inert = true; inerted.push(n); }
  if (opened && opened === top.el) {
    if (!top.el.contains(document.activeElement)) {
      const t = tabbables(top.el);
      (t.find((n) => !n.classList.contains('win-x')) || t[0])?.focus();
    }
  } else if (closed.length) {
    const ae = document.activeElement;
    if (ae && ae !== document.body && !closed.some((m) => m.el.contains(ae))) return;
    const back = closed.map((m) => m.opener).find(usable);
    if (back) back.focus();
    else if (top) tabbables(top.el)[0]?.focus();
  }
}

function bindModals() {
  document.addEventListener('focusin', (e) => { lastIn = { to: e.target, from: e.relatedTarget }; }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !modals.length) return;
    const root = modals[modals.length - 1].el, t = tabbables(root), ae = document.activeElement;
    if (!t.length) { e.preventDefault(); return; }
    const ahead = root.contains(ae) && t.some((n) => n !== ae && ae.compareDocumentPosition(n) & (e.shiftKey ? 2 : 4));
    if (!ahead) { e.preventDefault(); t[e.shiftKey ? t.length - 1 : 0].focus(); }
  }, true);
  new MutationObserver((list) => {
    if (list.some((m) => m.target.parentElement === document.body && m.target.classList.contains('overlay'))) syncModals();
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
}

// "Skip to game": the first stop in the menu, visible only while focused.
function bindSkipLink() {
  const a = document.createElement('a');
  a.href = '#playBtn';
  a.className = 'sr-only glass pill-btn';
  a.textContent = 'Skip to game';
  a.style.cssText = 'position:fixed;top:12px;left:50%;translate:-50% 0;z-index:50;text-decoration:none';
  a.addEventListener('focus', () => a.classList.remove('sr-only'));
  a.addEventListener('blur', () => a.classList.add('sr-only'));
  a.addEventListener('click', (e) => { e.preventDefault(); ui.playBtn.focus(); });
  ui.menu.prepend(a);
}

function bindUiSounds() {
  let over = null, at = 0;
  document.addEventListener('pointerdown', (e) => { if (e.target.closest?.(CLICKABLE)) sfx.click(); }, true);
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest?.(CLICKABLE);
    if (el === over) return;
    over = el;
    if (el && performance.now() - at > 70) { at = performance.now(); sfx.hover(); }
  }, true);
}

export function bindUi(h) {
  hooks.zone = zoneBanner;
  bindSettings();
  bindUiSounds();
  bindWindowDrag();
  bindModals();
  bindSkipLink();
  ui.playBtn.addEventListener('click', h.start);
  $('achBtn').addEventListener('click', () => openAchievements(true));
  $('achClose').addEventListener('click', () => openAchievements(false));
  $('achOk').addEventListener('click', () => openAchievements(false));
  $('resumeBtn').addEventListener('click', h.togglePause);
  ui.pause.addEventListener('click', (e) => { if (e.target === ui.pause) h.togglePause(); });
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
    e.target.value = '';
    if (!file) return;
    h.useOwnMusic(file)
      .then(() => toast('Now playing', file.name.replace(/\.[^.]+$/, ''), 'info', 5))
      .catch(() => toast('Could not play that file', 'Try an mp3, m4a, ogg or mp4.', 'bad'));
  });

  setInterval(rotateTagline, 3200);
  onUnlock(() => { refreshMenu(); if (achievementsOpen()) renderAchievements(); });
}
