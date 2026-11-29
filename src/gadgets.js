// A Vista sidebar beside the menu: clock, weather, CPU meter and a headline feed.
import { G } from './state.js';
import { pick } from './util.js';
import { serverUrl } from './net/session.js';
import { sfx } from './audio.js';
import { nowPlaying, musicLevels, setMusicPaused, stopCustom, nextMenuTrack, TITLES } from './music.js';
import { openBin } from './recycle.js';
import { openIE } from './iexplore.js';
import { openMail } from './mail.js';
import { openSystem } from './system.js';
import { openGallery, recentPics, galleryVer } from './gallery.js';
import { say } from './narrator.js';
import { toast } from './toast.js';
import { openFeed } from './feedback.js';
import { unlock, stats } from './achievements.js';

const HEADLINES = [
  'Scientists confirm bubbles are now 200% glossier',
  'Local fish refuses to download more RAM',
  'Scrollbar union demands longer thumbs',
  'Area man still clicking "Remind me later"',
  'Study: 9 out of 10 fish prefer Aero over Basic',
  'Pop-up ads reach record transparency',
  'Goldie wins lottery for the fourth time this week',
  'Dial-up tones declared a protected species',
  'Pufferfish elected Minister of Defence',
  'New update installs itself, apologises',
];
const fmt = (n) => (n || 0).toLocaleString('en-US');
const LOCAL = [
  () => stats.bricks > 20 && `Local fish breaks ${fmt(stats.bricks)} glass bricks; insurance furious`,
  () => stats.runs > 3 && `Area fish has gone swimming ${fmt(stats.runs)} times, refuses to rest`,
  () => stats.orbs > 0 && `Fish finds ${fmt(stats.orbs)} Aqua Orb${stats.orbs === 1 ? '' : 's'}; experts baffled`,
  () => stats.popups > 2 && `Pop-up ads report ${fmt(stats.popups)} closures by a single fish`,
  () => stats.crashes > 5 && `fish.exe has stopped working ${fmt(stats.crashes)} times. Fish: "it's fine"`,
  () => (stats.days || []).length > 1 && `Fish swims on ${(stats.days || []).length} different days, calendar impressed`,
];
const headline = (i) => {
  if (Math.random() < 0.35) { const l = LOCAL.map((f) => f()).filter(Boolean); if (l.length) return pick(l); }
  return HEADLINES[i];
};
const WEATHER = [
  ['☀️', 'Sunny', 'Aqua Lagoon'], ['⛅', 'Glossy clouds', 'Blissful Hills'], ['🌧️', 'Indoor rain', 'Household'],
  ['🌌', 'Aurora likely', 'Aurora Desktop'], ['🛰️', 'Zero gravity', 'Glossy Orbit'],
];

export function bindGadgets() {
  const bar = document.getElementById('sidebar');
  const $ = (s) => bar.querySelector(s);
  const [ico, cond, place] = pick(WEATHER);
  $('.w-ico').textContent = ico;
  const deg = 22 + ((Math.random() * 9) | 0);
  let fahr = false;
  const showTemp = () => { $('.w-temp').textContent = fahr ? `${Math.round(deg * 1.8 + 32)}°F` : `${deg}°`; };
  showTemp();
  const w = $('.weather');
  w.title = 'Click to switch between Celsius and Fahrenheit';
  w.addEventListener('click', () => { fahr = !fahr; showTemp(); sfx.click(); });
  $('.w-place').textContent = place;
  $('.w-cond').textContent = cond;
  document.body.classList.toggle('wrain', ico === '🌧️');
  let line = (Math.random() * HEADLINES.length) | 0, cpu = 20, ram = 55, last = performance.now();
  $('.gnews-line').textContent = headline(line);
  const tick = () => {
    if (G.state !== 'menu') document.body.classList.remove('peek', 'peeklock');
    if (G.state !== 'menu' || !bar.offsetWidth) return;
    const d = new Date();
    const s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    $('.clock .h').style.transform = `rotate(${h * 30}deg)`;
    $('.clock .m').style.transform = `rotate(${m * 6}deg)`;
    $('.clock .s').style.transform = `rotate(${s * 6}deg)`;
    $('.clock b').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    cpu = Math.max(3, Math.min(99, cpu + (Math.random() - 0.5) * 18));
    ram = Math.max(30, Math.min(97, ram + (Math.random() - 0.45) * 4));
    $('.cpu-v').textContent = Math.round(cpu) + '%';
    $('.ram-v').textContent = Math.round(ram) + '%';
    $('.dial i').style.transform = `rotate(${-120 + cpu * 2.4}deg)`;
    $('.dial.ram i').style.transform = `rotate(${-120 + ram * 2.4}deg)`;
    if (performance.now() - last > 6000) {
      last = performance.now();
      line = (line + 1 + ((Math.random() * 3) | 0)) % HEADLINES.length;
      const p = $('.gnews-line');
      p.textContent = headline(line);
      p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
    }
  };
  setInterval(tick, 1000);
  tick();
  bindPlayer(bar);
  bindSlideShow(bar);
  let topAt = -1e9;
  setInterval(() => {
    if (G.state !== 'menu' || performance.now() - topAt < 60000 || getComputedStyle(bar).display === 'none') return;
    topAt = performance.now();
    loadTop($('.gtop'));
  }, 1000);
}

// Vista Slide Show gadget: cycles through your newest gallery pictures.
function bindSlideShow(bar) {
  const box = bar.querySelector('.gshow'), [a, b] = box.querySelectorAll('img');
  let urls = [], seen = -1, i = 0, at = 0, front = a, loading = false;
  box.addEventListener('click', () => openGallery(true));
  const show = (k) => {
    const back = front === a ? b : a;
    back.src = urls[k];
    back.classList.add('on'); front.classList.remove('on');
    front = back;
  };
  setInterval(async () => {
    if (G.state !== 'menu' || !bar.offsetWidth || innerHeight < 960) return;
    if (seen !== galleryVer() && !loading) {
      loading = true;
      const v = galleryVer(), pics = await recentPics();
      loading = false;
      seen = v;
      for (const u of urls) URL.revokeObjectURL(u);
      urls = pics.map((p) => URL.createObjectURL(p.blob));
      box.classList.toggle('hidden', !urls.length);
      i = 0; at = performance.now();
      if (urls.length) show(0);
      return;
    }
    if (urls.length > 1 && performance.now() - at > 7000) { at = performance.now(); i = (i + 1) % urls.length; show(i); }
  }, 1000);
}

function bindPlayer(bar) {
  const box = bar.querySelector('.gwmp'), cv = box.querySelector('canvas'), g = cv.getContext('2d');
  const title = box.querySelector('.wmp-title'), playBtn = box.querySelector('[data-w=play]'), themeBtn = box.querySelector('[data-w=theme]'), nextBtn = box.querySelector('[data-w=next]');
  const bins = new Uint8Array(32), peaks = new Float32Array(16);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-w]');
    if (!b) return;
    const np = nowPlaying();
    if (b.dataset.w === 'play') setMusicPaused(!np.paused);
    else if (b.dataset.w === 'next') { nextMenuTrack(); setMusicPaused(false); }
    else if (b.dataset.w === 'open') document.getElementById('musicFile').click();
    else { stopCustom(); setMusicPaused(false); }
  });
  const grad = g.createLinearGradient(0, cv.height, 0, 0);
  grad.addColorStop(0, '#1f9be0'); grad.addColorStop(0.6, '#7fe6ff'); grad.addColorStop(1, '#eaffff');
  const frame = () => {
    requestAnimationFrame(frame);
    if (G.state !== 'menu' || !bar.offsetWidth) return;
    const np = nowPlaying();
    const name = np.paused ? 'Paused' : (np.custom ? np.name : TITLES[np.name] || 'Aqua Drift theme');
    if (title.textContent !== name) { title.textContent = name; title.title = name; }
    const tip = np.paused ? 'Play music' : 'Pause music';
    if (playBtn.title !== tip) { playBtn.textContent = np.paused ? '▶' : '❚❚'; playBtn.title = tip; playBtn.setAttribute('aria-label', tip); }
    if (themeBtn.disabled !== !np.custom) themeBtn.disabled = !np.custom;
    if (nextBtn.disabled !== np.custom) nextBtn.disabled = np.custom;
    musicLevels(bins);
    g.clearRect(0, 0, cv.width, cv.height);
    const n = 16, w = cv.width / n;
    for (let i = 0; i < n; i++) {
      const v = np.paused ? 0 : bins[i + 1] / 255, h = Math.max(2, v * cv.height);
      peaks[i] = Math.max(h, peaks[i] - 0.6);
      g.fillStyle = grad;
      g.fillRect(i * w + 1, cv.height - h, w - 2, h);
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(i * w + 1, cv.height - peaks[i] - 2, w - 2, 1.5);
      g.fillStyle = 'rgba(127,230,255,0.18)';
      g.fillRect(i * w + 1, cv.height - h, (w - 2) / 2, h);
    }
  };
  requestAnimationFrame(frame);
}

async function loadTop(box) {
  const url = serverUrl();
  if (!url) return;
  try {
    const r = await fetch(url + '/leaderboard', { cache: 'no-store' });
    const { today = [], all = [] } = await r.json();
    const list = today.length ? today : all;
    box.querySelector('small').textContent = today.length ? 'Top fish today' : 'Top fish ever';
    const ol = box.querySelector('ol');
    ol.innerHTML = '';
    for (const row of list.slice(0, 5)) {
      const li = document.createElement('li');
      const n = document.createElement('span'); n.textContent = row.name;
      const s = document.createElement('b'); s.textContent = row.score.toLocaleString('en-US');
      li.append(n, s);
      ol.appendChild(li);
    }
    box.classList.toggle('hidden', !list.length);
  } catch { /* offline */ }
}


/** Desktop icons: click selects, double-click (or tap on a selected icon) opens, like a real desktop. */
export function bindDesktop(h) {
  const box = document.getElementById('desktop');
  const open = {
    pc: () => openSystem(true),
    bin: () => openBin(true),
    music: () => document.getElementById('musicFile').click(),
    ie: () => openIE(true),
    mail: () => openMail(true),
    feedback: () => openFeed(true),
    pics: () => openGallery(true),
    fish: () => h.start(),
  };
  let sel = null;
  const select = (b) => { box.querySelectorAll('.dicon.sel').forEach((x) => x.classList.remove('sel')); sel = b; if (b) b.classList.add('sel'); };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.dicon');
    if (!b) return;
    if (sel === b && e.pointerType && e.pointerType !== 'mouse') { open[b.dataset.d](); return; }
    select(b);
  });
  box.addEventListener('dblclick', (e) => { const b = e.target.closest('.dicon'); if (b) { select(b); open[b.dataset.d](); } });
  const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  box.addEventListener('keydown', (e) => {
    const b = e.target.closest('.dicon');
    if (!b) return;
    if (e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); open[b.dataset.d](); return; }
    const d = DIRS[e.key];
    if (!d) return;
    e.stopPropagation();
    e.preventDefault();
    const r = b.getBoundingClientRect();
    let best = null, bd = Infinity;
    for (const o of box.querySelectorAll('.dicon')) {
      const q = o.getBoundingClientRect(), dx = q.left - r.left, dy = q.top - r.top;
      const along = dx * d[0] + dy * d[1], off = Math.abs(dx * d[1]) + Math.abs(dy * d[0]);
      if (along <= 0) continue;
      const score = along + off * 3;
      if (score < bd) { bd = score; best = o; }
    }
    if (best) { select(best); best.focus(); }
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#desktop')) select(null); });
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.overlay:not(.hidden):not(#menu)')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && G.state === 'menu' && box.offsetParent && !e.target.closest('input, textarea, select, .win')) {
      e.preventDefault();
      box.querySelectorAll('.dicon').forEach((b) => b.classList.add('sel'));
      return;
    }
    const sel = [...box.querySelectorAll('.dicon.sel')];
    if (e.key !== 'Delete' || G.state !== 'menu' || !sel.length || e.target.closest('input, textarea, select, .win')) return;
    const names = sel.map((b) => b.querySelector('span').textContent);
    const what = names.length > 1 ? `these ${names.length} items` : names[0];
    sfx.error();
    toast('Access Denied', names.includes('Recycle Bin') && names.length === 1 ? 'The Recycle Bin cannot be recycled. Nice try.' : `You need permission from TrustedFish to delete ${what}.`, 'bad', 4.5, '🛡️');
  });
  bindAeroShake();
  bindPeek();
  bindMarquee(box, select);
}

function bindMarquee(box, select) {
  const rect = document.createElement('div');
  rect.id = 'marquee';
  rect.className = 'hidden';
  document.body.appendChild(rect);
  let start = null;
  document.getElementById('menu').addEventListener('pointerdown', (e) => {
    if (e.button || e.pointerType !== 'mouse' || !box.offsetParent || document.body.matches('.shaken, .peeklock') || e.target.closest('button, a, input, select, .menu-card, .win, .gadget, #ctxMenu, #peekBtn')) return;
    e.preventDefault();
    if (box.contains(document.activeElement)) document.activeElement.blur();
    start = { x: e.clientX, y: e.clientY, on: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!start) return;
    const x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY), w = Math.abs(e.clientX - start.x), h = Math.abs(e.clientY - start.y);
    if (!start.on && w + h < 6) return;
    start.on = true;
    Object.assign(rect.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    rect.classList.remove('hidden');
    select(null);
    for (const b of box.querySelectorAll('.dicon')) {
      const r = b.getBoundingClientRect();
      b.classList.toggle('sel', r.right > x && r.left < x + w && r.bottom > y && r.top < y + h);
    }
  });
  const end = () => {
    if (start?.on && box.querySelectorAll('.dicon.sel').length >= 3) say('marquee', { cooldown: 120000 });
    start = null;
    rect.classList.add('hidden');
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('blur', end);
}

// Win7 Aero Peek: hover the corner to see through every window, click to keep the desktop shown.
function bindPeek() {
  const btn = document.getElementById('peekBtn'), body = document.body;
  let t = 0;
  btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') t = setTimeout(() => body.classList.add('peek'), 350); });
  btn.addEventListener('pointerleave', () => { clearTimeout(t); body.classList.remove('peek'); });
  btn.addEventListener('click', () => { clearTimeout(t); body.classList.remove('peek'); body.classList.toggle('peeklock'); });
  let swallow = false;
  document.addEventListener('pointerdown', (e) => {
    if (!body.classList.contains('peeklock') || e.target === btn) return;
    body.classList.remove('peeklock');
    swallow = true;
    e.stopPropagation();
  }, true);
  document.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('pointerup', () => setTimeout(() => { swallow = false; }, 0));
  document.addEventListener('keydown', () => body.classList.remove('peeklock'), true);
}

// Win7 Aero Shake: grab the menu by its title and shake it to tidy the desktop away.
function bindAeroShake() {
  const card = document.querySelector('.menu-card'), grip = card.querySelector('.menu-title');
  let drag = null;
  grip.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    drag = { id: e.pointerId, x0: e.clientX, lastX: e.clientX, dir: 0, flips: [] };
    grip.setPointerCapture(e.pointerId);
    card.classList.add('dragging');
  });
  grip.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    card.style.translate = `${e.clientX - drag.x0}px 0`;
    const step = e.clientX - drag.lastX;
    if (Math.abs(step) < 18) return;
    const dir = Math.sign(step);
    drag.lastX = e.clientX;
    if (dir === drag.dir) return;
    drag.dir = dir;
    const now = performance.now();
    drag.flips = drag.flips.filter((t) => now - t < 900);
    drag.flips.push(now);
    if (drag.flips.length >= 5) {
      drag.flips = [];
      const tidy = document.body.classList.toggle('shaken');
      sfx.gust();
      if (tidy) { say('shake', { force: true }); unlock('aeroshake'); }
    }
  });
  const end = () => { drag = null; card.classList.remove('dragging'); card.style.translate = ''; };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
}
