// Aqua Photo Gallery: snips and record moments kept in IndexedDB, with a Vista-style viewer and slideshow.
import { sfx } from './audio.js';
import { unlock } from './achievements.js';
import { toast } from './toast.js';
import { settings, setSetting } from './settings.js';
import { setCustomScene, wallpaperFade } from './render/backdrop.js';

const $ = (id) => document.getElementById(id);
const MAX = 24;
let ver = 0, saving = Promise.resolve(), dbp = null, pics = [], urls = [], cur = -1, show = 0, gen = 0, fixed = null, fixUrl = '', fixRun = 0;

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
    if (!blob) return false;
    await tx('readwrite', (s) => s.add({ at: Date.now(), caption, blob }));
    const keys = await tx('readonly', (s) => s.getAllKeys());
    const old = keys.filter((id) => id !== settings.wallpaperPic);
    if (keys.length > MAX) await tx('readwrite', (s) => old.slice(0, keys.length - MAX).forEach((id) => s.delete(id)));
    ver++;
    return true;
  } catch { return false; }
}

export const galleryVer = () => ver;
/** The newest pictures, newest first, for the Slide Show gadget. */
export async function recentPics(n = 8) {
  await saving;
  try { return (await tx('readonly', (s) => s.getAll())).slice(-n).reverse(); } catch { return []; }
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

// Photo Gallery "Fix": colour matrices (3 rows of r, g, b, offset) applied per pixel.
const FIX = {
  auto: (() => {
    const s = 1.25, c = 1.12, o = 128 * (1 - c);
    return [[0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]]
      .map((r) => [...r.map((v) => v * c), o]);
  })(),
  bw: [[0.2126, 0.7152, 0.0722, 0], [0.2126, 0.7152, 0.0722, 0], [0.2126, 0.7152, 0.0722, 0]],
  sepia: [[0.393, 0.769, 0.189, 0], [0.349, 0.686, 0.168, 0], [0.272, 0.534, 0.131, 0]],
  aqua: [[0.6, 0.1, 0.1, 0], [0.1, 0.8, 0.2, 10], [0.1, 0.2, 0.9, 30]],
};

async function applyFix(p, kind) {
  const im = await imageOf(p.blob);
  const c = document.createElement('canvas');
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data, [R, G, B] = FIX[kind];
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], gr = a[i + 1], b = a[i + 2];
    a[i] = R[0] * r + R[1] * gr + R[2] * b + R[3];
    a[i + 1] = G[0] * r + G[1] * gr + G[2] * b + G[3];
    a[i + 2] = B[0] * r + B[1] * gr + B[2] * b + B[3];
  }
  g.putImageData(d, 0, 0);
  return c;
}

function clearFix() {
  fixRun++;
  fixed = null;
  if (fixUrl) URL.revokeObjectURL(fixUrl);
  fixUrl = '';
  $('picFixSave').disabled = true;
  for (const b of $('picFix').querySelectorAll('[data-f]')) b.classList.toggle('sel', b.dataset.f === 'none');
}

async function fix(kind) {
  const p = pics[cur];
  if (!p) return;
  clearFix();
  for (const b of $('picFix').querySelectorAll('[data-f]')) b.classList.toggle('sel', b.dataset.f === kind);
  if (kind === 'none') { $('picBig').src = urls[cur]; return; }
  const run = fixRun;
  let c, blob;
  try { c = await applyFix(p, kind); blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)); } catch { return; }
  if (run !== fixRun || !blob) return;
  fixed = { canvas: c, caption: `${p.caption} · ${$('picFix').querySelector(`[data-f="${kind}"]`).textContent}` };
  fixUrl = URL.createObjectURL(blob);
  $('picBig').src = fixUrl;
  $('picFixSave').disabled = false;
  sfx.click();
}

function toggleFix(on = $('picFix').classList.contains('hidden')) {
  if (!on && $('picFix').contains(document.activeElement)) $('picMenu').querySelector('[data-m=fix]').focus();
  $('picFix').classList.toggle('hidden', !on);
  $('picMenu').querySelector('[data-m=fix]').classList.toggle('on', on);
  if (!on && urls[cur] && $('picBig').src !== urls[cur]) $('picBig').src = urls[cur];
  clearFix();
}

function download(p) {
  const a = document.createElement('a'), u = URL.createObjectURL(p.blob);
  a.href = u; a.download = `${p.caption.replace(/[^\w .·-]+/g, '').trim() || 'Aqua Drift'}.jpg`; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

async function menu(m) {
  const p = pics[cur];
  const pick = () => { toast('Select a picture first', 'Open a picture, then try that again.', 'balloon', 3, 'ℹ️'); };
  if (m === 'file') { if (p) download(p); else pick(); }
  else if (m === 'fix') { if (p) toggleFix(); else pick(); }
  else if (m === 'info') {
    if (!p) { pick(); return; }
    const im = $('picBig');
    toast(p.caption, `${new Date(p.at).toLocaleString()} · ${im.naturalWidth} × ${im.naturalHeight} · ${Math.max(1, Math.round(p.blob.size / 1024))} KB`, 'balloon', 5, 'ℹ️');
  }
  else if (m === 'print') { sfx.error(); toast('No printers are installed', 'Windows needs a printer before you can print. A snip is basically a photo anyway.', 'balloon', 5, '🖨️'); }
  else if (m === 'burn') { sfx.ding(); toast('Insert a blank disc', 'Please insert a writable disc into drive D:. Any CD-R from 2007 will do.', 'balloon', 5, '💿'); }
  else if (m === 'email') {
    if (!p) { pick(); return; }
    const file = new File([p.blob], `${p.caption}.jpg`, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: 'Aqua Drift' }).catch(() => {});
    else toast('No e-mail program', 'There is no e-mail program associated with this action. Use File to save it instead.', 'balloon', 5, '✉️');
  }
  else if (m === 'movie') {
    if (pics.length < 2) { toast('Not enough pictures', 'A movie needs at least two pictures. Go snip some more.', 'balloon', 4, '🎬'); return; }
    if (cur < 0) view(0);
    startShow();
  }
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
  toggleFix(false);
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
  if (!on) { gen++; stopShow(); toggleFix(false); freeUrls(); pics = []; cur = -1; return; }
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
  $('picMenu').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) menu(b.dataset.m); });
  $('picFix').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) fix(b.dataset.f); });
  $('picFixSave').addEventListener('click', async () => {
    if (!fixed) return;
    const f = fixed;
    $('picFixSave').disabled = true;
    if (!(await savePic(f.canvas, f.caption))) {
      $('picFixSave').disabled = false;
      toast('Could not save', 'Your browser is not letting the gallery store pictures right now.', 'balloon', 4, '⚠️');
      return;
    }
    unlock('darkroom');
    sfx.ding();
    toast('Saved a copy', 'Your fixed picture is in the gallery next to the original.', 'balloon', 4, '🖼️');
    await load();
    if (galleryOpen() && pics.length) view(0);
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
    ver++;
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
