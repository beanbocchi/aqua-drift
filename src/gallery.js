// Aqua Photo Gallery: snips and record moments kept in IndexedDB, with a Vista-style viewer and slideshow.
import { sfx } from './audio.js';
import { toast } from './toast.js';
import { settings, setSetting } from './settings.js';
import { setCustomScene, wallpaperFade } from './render/backdrop.js';

const $ = (id) => document.getElementById(id);
const MAX = 24;
let saving = Promise.resolve(), dbp = null, pics = [], urls = [], cur = -1, show = 0, gen = 0;

function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('aquaDrift', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('pics', mode);
    const out = fn(t.objectStore('pics'));
    t.oncomplete = () => res(out?.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}

/** Store a picture (scaled to at most 1280 px wide) and drop the oldest past MAX. */
export function savePic(canvas, caption) {
  saving = saving.then(() => store(canvas, caption));
  return saving;
}

async function store(canvas, caption) {
  try {
    const k = Math.min(1, 1280 / canvas.width);
    const c = document.createElement('canvas');
    c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) return;
    await tx('readwrite', (s) => s.add({ at: Date.now(), caption, blob }));
    const keys = await tx('readonly', (s) => s.getAllKeys());
    const old = keys.filter((id) => id !== settings.wallpaperPic);
    if (keys.length > MAX) await tx('readwrite', (s) => old.slice(0, keys.length - MAX).forEach((id) => s.delete(id)));
  } catch { /* storage unavailable */ }
}

function imageOf(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob), im = new Image();
    im.onload = () => { URL.revokeObjectURL(u); res(im); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')); };
    im.src = u;
  });
}

async function useAsWallpaper(p) {
  try { setCustomScene(await imageOf(p.blob)); } catch { return; }
  wallpaperFade();
  setSetting('wallpaperPic', p.id);
  setSetting('wallpaper', 'custom');
  sfx.ding();
  toast('Desktop background changed', 'Your picture is now the menu wallpaper. Change it back in Personalize.', 'balloon', 5, '🖥');
}

/** On boot: bring back a gallery picture used as the wallpaper, or fall back to the slideshow. */
export async function loadWallpaper() {
  if (!settings.wallpaperPic) return;
  try {
    const p = await tx('readonly', (s) => s.get(settings.wallpaperPic));
    if (!p) throw new Error('gone');
    setCustomScene(await imageOf(p.blob));
  } catch { dropWallpaper(); }
}

function dropWallpaper() {
  setSetting('wallpaperPic', 0);
  setCustomScene(null);
  if (settings.wallpaper === 'custom') { wallpaperFade(); setSetting('wallpaper', 'slideshow'); }
}

function freeUrls() { for (const u of urls) URL.revokeObjectURL(u); urls = []; }

function renderGrid() {
  const grid = $('picGrid');
  grid.innerHTML = '';
  $('picNone').classList.toggle('hidden', pics.length > 0);
  $('picCount').textContent = `${pics.length} item${pics.length === 1 ? '' : 's'}`;
  pics.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pic-tile';
    const im = document.createElement('img');
    im.src = urls[i]; im.alt = '';
    const cap = document.createElement('span');
    cap.textContent = p.caption;
    const when = document.createElement('small');
    when.textContent = new Date(p.at).toLocaleString();
    b.append(im, cap, when);
    b.addEventListener('click', () => view(i));
    grid.appendChild(b);
  });
}

function view(i, keepShow = false) {
  if (!keepShow) stopShow();
  const from = cur;
  cur = i;
  const on = i >= 0 && i < pics.length;
  const moved = on !== (from >= 0);
  $('picView').classList.toggle('hidden', !on);
  $('picGrid').classList.toggle('hidden', on);
  $('picBack').disabled = $('picDel').disabled = $('picWall').disabled = !on;
  $('picPrev').disabled = $('picNext').disabled = !on || pics.length < 2;
  $('picPlay').disabled = pics.length < 2;
  if (!on) {
    renderGrid();
    if (moved && galleryOpen()) ($('picGrid').children[from] || $('picClose')).focus();
    return;
  }
  if (moved || document.activeElement === document.body) ($('picPlay').disabled ? $('picClose') : $('picPlay')).focus();
  const im = $('picBig');
  im.classList.remove('fade'); void im.offsetWidth; im.classList.add('fade');
  im.src = urls[i];
  $('picCap').textContent = `${pics[i].caption} · ${new Date(pics[i].at).toLocaleString()}`;
}

const step = (d) => { if (pics.length) view((cur + d + pics.length) % pics.length, !!show); };
function startShow() { stopShow(); $('picPlay').classList.add('on'); show = setInterval(() => step(1), 3200); }
function stopShow() { clearInterval(show); show = 0; $('picPlay').classList.remove('on'); }

async function load() {
  const g = ++gen;
  let list;
  await saving;
  try { list = (await tx('readonly', (s) => s.getAll())).reverse(); } catch { list = []; }
  if (g !== gen || !galleryOpen()) return;
  freeUrls();
  pics = list;
  urls = pics.map((p) => URL.createObjectURL(p.blob));
  cur = -1;
  view(-1);
}

/** Escape: leave the viewer first, then the window. */
export function galleryBack() { if (cur >= 0) view(-1); else openGallery(false); }

export function openGallery(on) {
  if (!on && $('picWin').contains(document.activeElement)) document.activeElement.blur();
  $('picWin').classList.toggle('hidden', !on);
  if (!on) { gen++; stopShow(); freeUrls(); pics = []; cur = -1; return; }
  load();
  $('picClose').focus();
}
export const galleryOpen = () => !$('picWin').classList.contains('hidden');

export function bindGallery() {
  loadWallpaper();
  $('picClose').addEventListener('click', () => openGallery(false));
  $('picBack').addEventListener('click', () => view(-1));
  $('picPrev').addEventListener('click', () => step(-1));
  $('picNext').addEventListener('click', () => step(1));
  $('picPlay').addEventListener('click', () => {
    if (show) { stopShow(); return; }
    if (pics.length < 2) return;
    if (cur < 0) view(0);
    startShow();
  });
  $('picWall').addEventListener('click', () => { if (pics[cur]) useAsWallpaper(pics[cur]); });
  $('picDel').addEventListener('click', async () => {
    const p = pics[cur];
    if (!p) return;
    stopShow();
    $('picDel').disabled = true;
    try { await tx('readwrite', (s) => s.delete(p.id)); } catch { $('picDel').disabled = false; return; }
    const i = pics.indexOf(p);
    if (i < 0) return;
    sfx.crumple();
    if (p.id === settings.wallpaperPic) dropWallpaper();
    URL.revokeObjectURL(urls[i]);
    pics.splice(i, 1); urls.splice(i, 1);
    view(pics.length ? Math.min(i, pics.length - 1) : -1);
  });
  $('picWin').addEventListener('keydown', (e) => {
    e.stopPropagation();
    const viewing = cur >= 0;
    if (e.key === 'Escape') galleryBack();
    else if (viewing && e.key === 'ArrowLeft') step(-1);
    else if (viewing && e.key === 'ArrowRight') step(1);
  });
  $('picWin').addEventListener('click', (e) => { if (e.target.id === 'picWin') openGallery(false); });
}
