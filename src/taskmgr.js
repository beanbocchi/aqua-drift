// Secret: Ctrl+Shift+Esc (or typing "taskmgr") opens a Windows 7 Task Manager. Ending processes only touches presentation.
import { G } from './state.js';
import { sfx } from './audio.js';
import { toast } from './toast.js';
import { unlock } from './achievements.js';
import { silence, say } from './narrator.js';
import { settings } from './settings.js';

const $ = (id) => document.getElementById(id);
let box = null, pick = '', timer = 0, typed = '', pauseFn = () => {};

const fmtK = (n) => `${Math.round(n).toLocaleString('en-US')} K`;

function processes() {
  const run = G.state === 'play' || G.state === 'paused';
  const list = [
    { id: 'explorer', name: 'explorer.exe', user: 'Fish', cpu: 1, mem: 18240 },
    { id: 'dwm', name: 'dwm.exe', user: 'Fish', cpu: 2, mem: 30512, desc: 'Desktop Window Manager' },
  ];
  if (run) list.push({ id: 'fish', name: 'fish.exe', user: 'Fish', cpu: Math.min(99, 20 + Math.round(Math.hypot(G.fishes[0]?.vx || 0, G.fishes[0]?.vy || 0) / 12)), mem: 4096 + G.score });
  if (run) list.push({ id: 'scroll', name: 'scrollbar.exe', user: 'SYSTEM', cpu: G.nr && G.nr.phase === 'frozen' ? 0 : 3, mem: 2048, nr: G.nr && G.nr.phase === 'frozen' });
  if (settings.narrator) list.push({ id: 'narrator', name: 'narrator.exe', user: 'Fish', cpu: 4, mem: 9001 });
  if (run && G.boss && G.boss.B) list.push({ id: 'boss', name: G.boss.B.title, user: 'SYSTEM', cpu: 0, mem: 666666, nr: true });
  return list;
}

function render() {
  const rows = processes();
  if (!rows.some((p) => p.id === pick)) pick = '';
  const tb = box.querySelector('tbody');
  tb.innerHTML = '';
  for (const p of rows) {
    const tr = document.createElement('tr');
    tr.tabIndex = 0;
    tr.className = p.id === pick ? 'on' : '';
    tr.innerHTML = '<td></td><td></td><td></td><td></td>';
    tr.children[0].textContent = p.name + (p.nr ? ' (Not Responding)' : '');
    tr.children[1].textContent = p.user;
    tr.children[2].textContent = String(p.cpu).padStart(2, '0');
    tr.children[3].textContent = fmtK(p.mem);
    if (p.desc) tr.title = p.desc;
    tr.addEventListener('click', () => { pick = p.id; render(); });
    tr.addEventListener('keydown', (e) => { if (e.key === 'Delete') { pick = p.id; end(); } });
    tb.appendChild(tr);
  }
  const cpu = rows.reduce((t, p) => t + p.cpu, 0);
  $('tmStatus').textContent = `Processes: ${rows.length}    CPU Usage: ${Math.min(100, cpu)}%    Physical Memory: ${Math.round((G.air || 0) * 100)}% air`;
  $('tmEnd').disabled = !pick;
}

function msg(text) { $('tmMsg').textContent = text; sfx.ding(); }

function end() {
  if (!pick) return;
  if (pick === 'fish') msg('Ending fish.exe would end your run. Nice try.');
  else if (pick === 'scroll' || pick === 'boss') { msg('Access is denied.'); sfx.error(); }
  else if (pick === 'narrator') {
    say('Fine. I\'ll just be quiet then.', { force: true });
    setTimeout(() => silence(true), 1600);
    msg('narrator.exe will stay quiet until your next run.');
  } else if (pick === 'explorer') {
    document.body.classList.add('noexplorer');
    msg('explorer.exe ended. Restarting…');
    setTimeout(() => { document.body.classList.remove('noexplorer'); toast('Windows Explorer', 'Windows Explorer has restarted.', 'ach', 3); }, 2200);
  } else if (pick === 'dwm') {
    document.body.classList.add('basic');
    msg('The color scheme has been changed to Windows 7 Basic.');
    setTimeout(() => { if (!(G.basic > 0)) document.body.classList.remove('basic'); }, 6000);
  }
  pick = '';
  render();
}

export function openTaskMgr(on) {
  if (on && (G.mode !== 'solo' || !['menu', 'play', 'paused'].includes(G.state))) return;
  box.classList.toggle('hidden', !on);
  clearInterval(timer);
  if (!on) return;
  if (G.state === 'play') pauseFn();
  $('tmMsg').textContent = '';
  render();
  timer = setInterval(render, 1000);
  unlock('taskmgr');
  sfx.ding();
  box.querySelector('tbody tr')?.focus();
}
export const taskMgrOpen = () => !!box && !box.classList.contains('hidden');

export function bindTaskMgr(togglePause) {
  pauseFn = togglePause;
  box = $('tmWin');
  $('tmClose').addEventListener('click', () => openTaskMgr(false));
  $('tmEnd').addEventListener('click', end);
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openTaskMgr(false); });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'Escape') { e.preventDefault(); openTaskMgr(true); return; }
    if (e.target instanceof HTMLInputElement || e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-7);
    if (typed === 'taskmgr') { typed = ''; openTaskMgr(true); }
  });
}
