// Vista Snipping Tool: grab the current frame with a score watermark, then save, copy or share it.
import { Rectangle } from 'pixi.js';
import { app } from './render/stage.js';
import { G } from './state.js';
import { sfx } from './audio.js';
import { toast } from './toast.js';
import { unlock } from './achievements.js';
import { savePic, openGallery } from './gallery.js';

const $ = (id) => document.getElementById(id);
let blob = null, url = '';

function stamp(g, w, h) {
  const s = Math.max(1, h / 720);
  const text = `Aqua Drift · ${G.score.toLocaleString('en-US')} pts · ${Math.floor(G.runDistance / 10).toLocaleString('en-US')} m`;
  g.font = `600 ${Math.round(16 * s)}px "Segoe UI", Ubuntu, Arial, sans-serif`;
  const tw = g.measureText(text).width, pw = tw + 32 * s, ph = 34 * s, x = w - pw - 16 * s, y = h - ph - 16 * s;
  const grad = g.createLinearGradient(0, y, 0, y + ph);
  grad.addColorStop(0, 'rgba(120,210,255,0.92)'); grad.addColorStop(0.5, 'rgba(40,150,225,0.92)'); grad.addColorStop(0.5, 'rgba(20,120,200,0.92)'); grad.addColorStop(1, 'rgba(60,180,240,0.92)');
  g.fillStyle = grad;
  g.beginPath(); g.roundRect(x, y, pw, ph, ph / 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5 * s; g.stroke();
  g.fillStyle = '#fff'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,50,100,0.6)'; g.shadowBlur = 4 * s;
  g.fillText(text, x + 16 * s, y + ph / 2 + s);
}

/** The current frame with the score pill stamped on. */
export function capture() {
  const src = app.renderer.extract.canvas({ target: app.stage, frame: new Rectangle(0, 0, app.screen.width, app.screen.height) });
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  stamp(g, c.width, c.height);
  return c;
}

export async function snip() {
  const c = capture();
  savePic(c, `Snip · ${Math.floor(G.runDistance / 10).toLocaleString('en-US')} m`);
  document.body.classList.remove('snapping'); void document.body.offsetWidth; document.body.classList.add('snapping');
  sfx.shutter();
  blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (!blob) return;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(blob);
  $('snipImg').src = url;
  $('snipShare').classList.toggle('hidden', !navigator.canShare?.({ files: [file()] }));
  $('snipCopy').classList.toggle('hidden', !window.ClipboardItem || !navigator.clipboard?.write);
  $('snipWin').classList.remove('hidden');
  $('snipSave').focus();
  unlock('snip');
}

const stampName = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`; };
const file = () => new File([blob], `Aqua Drift ${stampName()}.png`, { type: 'image/png' });
export const snipOpen = () => !$('snipWin').classList.contains('hidden');
export function closeSnip() {
  const w = $('snipWin');
  if (w.contains(document.activeElement)) document.activeElement.blur();
  w.classList.add('hidden');
}

export function bindSnip() {
  for (const id of ['snipBtn', 'pauseSnipBtn']) $(id)?.addEventListener('click', snip);
  $('snipClose').addEventListener('click', closeSnip);
  $('snipGallery').addEventListener('click', () => { closeSnip(); openGallery(true); });
  $('snipSave').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = url; a.download = file().name; a.click();
  });
  $('snipCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Copied to clipboard', 'Paste it into a chat to show off.', 'balloon', 4, '📋'); } catch { toast('Copy blocked', 'Your browser said no. Try Save instead.', 'balloon', 4, '⚠️'); }
  });
  $('snipShare').addEventListener('click', () => navigator.share({ files: [file()], title: 'Aqua Drift' }).catch(() => {}));
  $('snipWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') closeSnip(); });
  $('snipWin').addEventListener('click', (e) => { if (e.target.id === 'snipWin') closeSnip(); });
}
