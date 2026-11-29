// High Scores dialog in the style of the Windows 7 games statistics window.
import { G } from './state.js';
import { serverUrl } from './net/session.js';
import { FISH, ACHIEVEMENTS } from './config.js';
import { stats, unlockedCount } from './achievements.js';

const $ = (id) => document.getElementById(id);
let board = null, tab = 'today';
const fmt = (n) => Math.floor(n).toLocaleString('en-US');

function renderMine(tb) {
  const rows = [
    ['Games played', fmt(stats.runs)],
    ['Days swum', fmt(Array.isArray(stats.days) ? stats.days.length : 0)],
    ['Crashes', fmt(stats.crashes)],
    ['Bricks broken', fmt(stats.bricks)],
    ['Pop-ups closed', fmt(stats.popups)],
    ['Best score', fmt(G.best)],
    ['Longest swim', `${fmt((G.bestCam || 0) / 10)} m`],
    ['Achievements', `${unlockedCount()} of ${ACHIEVEMENTS.length}`],
    ['Aqua Orbs found', String(stats.orbs || 0)],
  ];
  for (const [k, v] of rows) {
    const tr = tb.insertRow();
    const a = tr.insertCell(); a.colSpan = 3; a.textContent = k;
    tr.insertCell().textContent = v;
  }
}

function render() {
  const list = board ? (tab === 'today' ? board.today : board.all) : null;
  const tb = $('hsRows');
  tb.innerHTML = '';
  for (const t of document.querySelectorAll('.hs-tab')) t.setAttribute('aria-selected', String(t.dataset.t === tab));
  $('hsHead').classList.toggle('hidden', tab === 'me');
  $('hsWin').querySelector('.hs-table').classList.toggle('mine', tab === 'me');
  if (tab === 'me') renderMine(tb);
  else if (!list || !list.length) {
    const tr = tb.insertRow(), td = tr.insertCell();
    td.colSpan = 4;
    td.className = 'hs-empty';
    td.textContent = !board ? 'Connecting to the open sea…' : board.error ? 'Can’t reach the leaderboard right now.' : 'No scores yet. Be the first fish!';
  } else {
    list.forEach((r, i) => {
      const tr = tb.insertRow();
      tr.insertCell().textContent = String(i + 1);
      tr.insertCell().textContent = r.name;
      tr.insertCell().textContent = fmt(r.score);
      tr.insertCell().textContent = `${fmt(r.dist || 0)} m`;
      tr.title = FISH[r.breed] ? FISH[r.breed].name : '';
    });
  }
  if (tab === 'today' && board && !board.error) {
    const td = tb.insertRow().insertCell();
    td.colSpan = 4;
    td.className = 'hs-empty hs-note';
    td.textContent = 'Everyone swims the same course today. A new one arrives at midnight (GMT+7).';
  }
  $('hsMine').textContent = `Your best: ${fmt(G.best)} pts · ${fmt((G.bestCam || 0) / 10)} m`;
}

async function load() {
  board = null;
  render();
  const url = serverUrl();
  try {
    if (!url) throw new Error('offline');
    board = await (await fetch(url + '/leaderboard', { cache: 'no-store' })).json();
  } catch { board = { today: [], all: [], error: true }; }
  if (tab === 'today' && !board.today.length && board.all.length) tab = 'all';
  render();
}

export function openScores(on) {
  if (!on && $('hsWin').contains(document.activeElement)) document.activeElement.blur();
  $('hsWin').classList.toggle('hidden', !on);
  if (!on) return;
  tab = 'today';
  load();
  $('hsOk').focus();
}
export const scoresOpen = () => !$('hsWin').classList.contains('hidden');

export function bindScores() {
  $('hsBtn').addEventListener('click', () => openScores(true));
  for (const id of ['hsClose', 'hsOk']) $(id).addEventListener('click', () => openScores(false));
  for (const t of document.querySelectorAll('.hs-tab')) t.addEventListener('click', () => { tab = t.dataset.t; render(); });
  $('hsWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openScores(false); });
  $('hsWin').addEventListener('click', (e) => { if (e.target.id === 'hsWin') openScores(false); });
}
