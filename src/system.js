// The desktop Computer icon: a Windows 7 style System window with an "Aqua Experience Index".
import { store } from './util.js';
import { sfx } from './audio.js';
import { unlock } from './achievements.js';

const $ = (id) => document.getElementById(id);
const KEY = 'aquaDrift.wei';
const clampScore = (v) => Math.round(Math.max(1, Math.min(7.9, v)) * 10) / 10;
let runId = 0, running = 0, openSettings = () => {};

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'Software rendering';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return String(name).replace(/^ANGLE \((.*)\)$/, '$1').split(',').slice(0, 2).join(',').trim();
  } catch { return 'Unknown display adapter'; }
}

function render() {
  const r = store.get(KEY, null);
  const cores = navigator.hardwareConcurrency || 2;
  const mem = navigator.deviceMemory;
  $('sysCpu').textContent = `Bubble Core ×${cores} @ ${r ? r.hz : 60} Hz`;
  $('sysRam').textContent = mem ? `${mem.toFixed(2)} GB${mem >= 8 ? ' (or more)' : ''}` : 'Enough for one fish';
  const touch = navigator.maxTouchPoints || 0;
  $('sysTouch').textContent = touch ? `Touch input available with ${touch} touch point${touch === 1 ? '' : 's'}` : 'No Pen or Touch Input is available for this Display';
  $('sysGpu').textContent = gpuName();
  $('sysBadge').textContent = r ? r.base.toFixed(1) : '?';
  $('sysBadge').classList.toggle('none', !r);
  $('sysRate').textContent = r ? 'Aqua Experience Index' : 'System rating is not available';
  $('sysRun').textContent = r ? 'Re-run the assessment' : 'Rate this computer';
  const tb = $('sysSubs');
  tb.innerHTML = '';
  $('sysTable').classList.toggle('hidden', !r);
  if (!r) return;
  const low = Math.min(...r.subs.map((s) => s[2]));
  for (const [what, how, score] of r.subs) {
    const tr = tb.insertRow();
    tr.insertCell().textContent = what;
    tr.insertCell().textContent = how;
    const td = tr.insertCell();
    td.textContent = score.toFixed(1);
    if (score === low) td.className = 'low';
  }
  $('sysWhen').textContent = `Determined by lowest subscore · Last update: ${new Date(r.at).toLocaleString()}`;
}

function assess() {
  if (running) return;
  const id = running = ++runId;
  $('sysRun').disabled = true;
  $('sysProg').classList.remove('hidden');
  const bar = $('sysProgBar');
  const gaps = [], t0 = performance.now(), DUR = 2600;
  let last = t0;
  const step = (now) => {
    gaps.push(now - last);
    last = now;
    bar.style.width = `${Math.min(100, ((now - t0) / DUR) * 100)}%`;
    if (id !== running) return;
    if (now - t0 < DUR) { requestAnimationFrame(step); return; }
    running = 0;
    $('sysRun').disabled = false;
    $('sysProg').classList.add('hidden');
    if (!systemOpen()) return;
    gaps.shift();
    gaps.sort((a, b) => a - b);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length || 16.7;
    const p90 = gaps[Math.floor(gaps.length * 0.9)] || avg;
    const hz = Math.round(1000 / avg / 5) * 5 || 60;
    const cores = navigator.hardwareConcurrency || 2;
    const mem = navigator.deviceMemory || 4;
    const subs = [
      ['Processor', 'Calculations per bubble', clampScore(1 + cores * 0.75)],
      ['Memory (RAM)', 'Fish remembered per second', clampScore(3 + mem * 0.6)],
      ['Graphics', 'Desktop performance for Aero', clampScore(1 + (1000 / avg / 60) * 6.4)],
      ['Gaming graphics', 'Glass shattered per frame', clampScore(1 + (16.7 / p90) * 6)],
      ['Primary hard disk', 'Disk data transfer rate', 5.9],
    ];
    store.set(KEY, { base: Math.min(...subs.map((s) => s[2])), subs, hz, at: Date.now() });
    sfx.ding();
    render();
    unlock('rated');
  };
  requestAnimationFrame(step);
}

export function openSystem(on) {
  if (!on && $('sysWin').contains(document.activeElement)) document.activeElement.blur();
  $('sysWin').classList.toggle('hidden', !on);
  if (!on) { running = 0; $('sysRun').disabled = false; $('sysProg').classList.add('hidden'); return; }
  render();
  $('sysOk').focus();
}
export const systemOpen = () => !$('sysWin').classList.contains('hidden');

export function bindSystem(settings) {
  openSettings = settings;
  for (const id of ['sysClose', 'sysOk']) $(id).addEventListener('click', () => openSystem(false));
  $('sysRun').addEventListener('click', assess);
  $('sysChange').addEventListener('click', () => { openSystem(false); openSettings(true); });
  $('sysWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openSystem(false); });
  $('sysWin').addEventListener('click', (e) => { if (e.target.id === 'sysWin') openSystem(false); });
}
