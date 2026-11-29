import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.env.DATA_DIR || '';
const FILE = DIR ? join(DIR, 'leaderboard.json') : '';
const KEEP = 10;
export const dayOf = (t) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);

let board = { day: dayOf(Date.now()), today: [], all: [] };
try {
  const saved = FILE ? JSON.parse(readFileSync(FILE, 'utf8')) : null;
  if (saved && Array.isArray(saved.today) && Array.isArray(saved.all)) board = { day: String(saved.day || board.day), today: saved.today, all: saved.all };
} catch { /* first run */ }

let saveT = null;
function write() {
  clearTimeout(saveT);
  saveT = null;
  try { mkdirSync(DIR, { recursive: true }); writeFileSync(FILE + '.tmp', JSON.stringify(board)); renameSync(FILE + '.tmp', FILE); } catch (e) { console.warn('leaderboard save failed', e.message); }
}
function save() {
  if (!FILE || saveT) return;
  saveT = setTimeout(write, 2000);
}
/** Write any pending change now (call before the process exits). */
export function flushBoard() { if (saveT) write(); }

function insert(list, row) {
  const i = list.findIndex((r) => r.name === row.name);
  if (i >= 0) { if (list[i].score >= row.score) return false; list.splice(i, 1); }
  list.push(row);
  list.sort((a, b) => b.score - a.score);
  list.length = Math.min(list.length, KEEP);
  return list.includes(row);
}

/** Record a finished open-sea run. Returns the rank today (1-based) or 0. */
export function submit({ name, score, dist, breed, today = true }) {
  if (!name || !(score > 0)) return 0;
  const now = Date.now(), day = dayOf(now);
  if (board.day !== day) { board.day = day; board.today = []; }
  const row = { name: String(name).slice(0, 16), score: Math.floor(score), dist: Math.floor(dist / 10), breed, at: now };
  const a = today && insert(board.today, row), b = insert(board.all, { ...row });
  if (a || b) save();
  return a ? board.today.indexOf(row) + 1 : 0;
}

export function topBoard() {
  const day = dayOf(Date.now());
  return { day, today: board.day === day ? board.today : [], all: board.all };
}
