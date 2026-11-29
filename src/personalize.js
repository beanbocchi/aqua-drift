// Win7 desktop right-click menu and the Personalization window for the menu wallpaper.
import { G } from './state.js';
import { settings, setSetting } from './settings.js';
import { MENU_SCENES, sceneThumb, nextWallpaper, wallpaperFade } from './render/backdrop.js';
import { sfx } from './audio.js';
import { SCHEMES, setScheme } from './sfx.js';
import { ZONES, SKINS, ACHIEVEMENTS } from './config.js';
import { achieved } from './achievements.js';
import { sendSkin } from './net/session.js';

const $ = (id) => document.getElementById(id);
const NAMES = { custom: 'My Picture', dew: 'Morning Dew', ...Object.fromEntries(ZONES.map((z) => [z.key, z.name])) };
const thumbs = new Map();

function applyGadgets() { document.body.classList.toggle('nogadgets', !settings.gadgets); }

function closeCtx() {
  if ($('ctxMenu').contains(document.activeElement)) document.activeElement.blur();
  $('ctxMenu').classList.add('hidden');
}

function openCtx(x, y) {
  const m = $('ctxMenu');
  m.querySelector('[data-c=gadgets]').classList.toggle('on', settings.gadgets);
  m.classList.remove('hidden');
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.min(x, innerWidth - w - 4) + 'px';
  m.style.top = Math.min(y, innerHeight - h - 4) + 'px';
  m.querySelector('button').focus();
}

function refresh() {
  const d = $('desktop');
  d.classList.add('refreshing');
  setTimeout(() => d.classList.remove('refreshing'), 160);
}

let pickerRun = 0;
async function renderPicker() {
  const run = ++pickerRun;
  const grid = $('wallGrid');
  grid.innerHTML = '';
  for (const key of ['slideshow', ...MENU_SCENES]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wall' + (settings.wallpaper === key ? ' sel' : '');
    b.dataset.k = key;
    b.setAttribute('aria-pressed', String(settings.wallpaper === key));
    const pic = document.createElement('span');
    pic.className = 'wall-pic' + (key === 'slideshow' ? ' slideshow' : '');
    const label = document.createElement('span');
    label.textContent = key === 'slideshow' ? 'Slide show (all)' : NAMES[key];
    b.append(pic, label);
    grid.appendChild(b);
    if (key === 'slideshow') continue;
    const tk = key === 'custom' ? `custom:${settings.wallpaperPic}` : key;
    if (!thumbs.has(tk)) thumbs.set(tk, await sceneThumb(key).catch(() => ''));
    if (run !== pickerRun) return;
    pic.style.backgroundImage = thumbs.get(tk) ? `url(${thumbs.get(tk)})` : '';
  }
  const shots = [...thumbs.values()].filter(Boolean).slice(0, 4);
  grid.querySelector('.slideshow').style.backgroundImage = shots.map((u) => `url(${u})`).join(',');
}

const GLASS = [
  ['sky', 'Sky', [120, 185, 230]], ['twilight', 'Twilight', [45, 85, 170]], ['sea', 'Sea', [40, 165, 170]],
  ['leaf', 'Leaf', [95, 170, 65]], ['sun', 'Sun', [230, 190, 45]], ['pumpkin', 'Pumpkin', [235, 135, 45]],
  ['ruby', 'Ruby', [200, 55, 65]], ['blush', 'Blush', [230, 125, 170]], ['violet', 'Violet', [140, 95, 200]],
  ['slate', 'Slate', [110, 120, 135]], ['frost', 'Frost', [228, 232, 238]],
];
const mix = (c, k, a) => `rgba(${c.map((v) => Math.round(v + (255 - v) * k)).join(',')},${a})`;
function applyGlass() {
  const g = GLASS.find((x) => x[0] === settings.glass);
  const root = document.documentElement.style;
  if (!g || g[0] === 'sky') { for (const v of ['--wc1', '--wc2', '--wc3']) root.removeProperty(v); return; }
  root.setProperty('--wc1', mix(g[2], 0.5, 0.9));
  root.setProperty('--wc2', mix(g[2], 0, 0.78));
  root.setProperty('--wc3', mix(g[2], 0.22, 0.82));
}
/** A radio row is one Tab stop: the chosen swatch takes Tab, arrows move the choice. */
function roving(row) {
  const items = [...row.querySelectorAll('[role=radio]')];
  const cur = items.find((b) => b.getAttribute('aria-checked') === 'true') || items.find((b) => !b.disabled);
  for (const b of items) b.tabIndex = b === cur ? 0 : -1;
}
const ARROWS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
function arrowKeys(row) {
  row.addEventListener('keydown', (e) => {
    const d = ARROWS[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const items = [...row.querySelectorAll('[role=radio]:not(:disabled)')];
    const i = items.indexOf(document.activeElement);
    if (i < 0 || items.length < 2) return;
    items[(i + d + items.length) % items.length].click();
  });
}

function renderGlass() {
  const row = $('glassRow');
  row.innerHTML = '';
  for (const [id, name, c] of GLASS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'glass-sw' + (settings.glass === id ? ' sel' : '');
    b.dataset.k = id;
    b.title = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(settings.glass === id));
    b.setAttribute('aria-label', name);
    b.style.setProperty('--sw', `rgb(${c.join(',')})`);
    row.appendChild(b);
  }
  $('glassName').textContent = '· ' + (GLASS.find((x) => x[0] === settings.glass) || GLASS[0])[1];
  roving(row);
}

function renderSounds() {
  const row = $('soundRow');
  row.innerHTML = '';
  for (const [id, sc] of Object.entries(SCHEMES)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sound-sw' + (settings.sound === id ? ' sel' : '');
    b.dataset.k = id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(settings.sound === id));
    b.textContent = `♪ ${sc.name}`;
    row.appendChild(b);
  }
  roving(row);
}

const skinOk = (s) => !s.ach || achieved[s.ach];
function renderSkins() {
  const row = $('skinRow');
  row.innerHTML = '';
  if (!skinOk(SKINS.find((s) => s.id === settings.skin) || SKINS[0])) setSetting('skin', 'classic');
  for (const s of SKINS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'skin-sw' + (settings.skin === s.id ? ' sel' : '');
    b.dataset.k = s.id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(settings.skin === s.id));
    b.style.setProperty('--sw', s.css);
    const ok = skinOk(s);
    b.disabled = !ok;
    const ach = s.ach && ACHIEVEMENTS.find((a) => a.id === s.ach);
    b.title = ok ? s.name : `${s.name} · unlock with “${ach.name}”: ${ach.desc}`;
    b.setAttribute('aria-label', b.title);
    if (!ok) b.textContent = '🔒';
    row.appendChild(b);
  }
  $('skinName').textContent = '· ' + (SKINS.find((s) => s.id === settings.skin) || SKINS[0]).name;
  roving(row);
}

function openPersonalize(on) {
  if (!on && $('wallWin').contains(document.activeElement)) document.activeElement.blur();
  $('wallWin').classList.toggle('hidden', !on);
  if (!on) return;
  $('optGadgets').checked = settings.gadgets;
  renderSkins();
  renderGlass();
  renderSounds();
  renderPicker();
  $('wallOk').focus();
}
export const personalizeOpen = () => !$('wallWin').classList.contains('hidden') || !$('ctxMenu').classList.contains('hidden');
export function closePersonalize() { closeCtx(); openPersonalize(false); }

export function bindPersonalize() {
  applyGadgets();
  applyGlass();
  setScheme(settings.sound);
  const menu = $('menu');
  menu.addEventListener('contextmenu', (e) => {
    if (G.state !== 'menu' || e.target.closest('.menu-card, input, textarea')) return;
    e.preventDefault();
    openCtx(e.clientX, e.clientY);
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#ctxMenu')) closeCtx(); }, true);
  $('ctxMenu').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeCtx();
    const items = [...$('ctxMenu').querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
  });
  $('ctxMenu').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    closeCtx();
    ({
      refresh,
      next: () => { nextWallpaper(); if (settings.wallpaper !== 'slideshow') { const i = MENU_SCENES.indexOf(settings.wallpaper); setSetting('wallpaper', MENU_SCENES[(i + 1) % MENU_SCENES.length]); } },
      gadgets: () => { setSetting('gadgets', !settings.gadgets); applyGadgets(); },
      personalize: () => openPersonalize(true),
    })[b.dataset.c]();
  });
  $('wallGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.wall');
    if (!b || b.dataset.k === settings.wallpaper) return;
    wallpaperFade();
    setSetting('wallpaper', b.dataset.k);
    for (const w of $('wallGrid').children) { w.classList.toggle('sel', w === b); w.setAttribute('aria-pressed', String(w === b)); }
    sfx.ding();
  });
  for (const id of ['skinRow', 'glassRow', 'soundRow']) arrowKeys($(id));
  $('skinRow').addEventListener('click', (e) => {
    const b = e.target.closest('.skin-sw');
    if (!b || b.disabled || b.dataset.k === settings.skin) return;
    setSetting('skin', b.dataset.k);
    sendSkin(b.dataset.k);
    renderSkins();
    $('skinRow').querySelector(`[data-k="${b.dataset.k}"]`)?.focus();
    sfx.pearl();
  });
  $('glassRow').addEventListener('click', (e) => {
    const b = e.target.closest('.glass-sw');
    if (!b || b.dataset.k === settings.glass) return;
    setSetting('glass', b.dataset.k);
    applyGlass();
    renderGlass();
    $('glassRow').querySelector(`[data-k="${b.dataset.k}"]`)?.focus();
    sfx.click();
  });
  $('soundRow').addEventListener('click', (e) => {
    const b = e.target.closest('.sound-sw');
    if (!b) return;
    setSetting('sound', b.dataset.k);
    setScheme(b.dataset.k);
    renderSounds();
    $('soundRow').querySelector(`[data-k="${b.dataset.k}"]`)?.focus();
    sfx.scheme();
  });
  $('setPersonalize').addEventListener('click', () => { $('setWin').classList.add('hidden'); openPersonalize(true); });
  $('optGadgets').addEventListener('change', (e) => { setSetting('gadgets', e.target.checked); applyGadgets(); });
  for (const id of ['wallClose', 'wallOk']) $(id).addEventListener('click', () => openPersonalize(false));
  $('wallWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openPersonalize(false); });
  $('wallWin').addEventListener('click', (e) => { if (e.target.id === 'wallWin') openPersonalize(false); });
}
