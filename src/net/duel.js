import { Client } from '@colyseus/sdk';
import {
  TROLLS, trollById, MAX_CHARGES, NAME_MAX, CODE_LEN, CODE_CHARS, AVATARS, DEFAULT_PORT, PUBLIC_SERVER,
} from '../../shared/duel.js';
import { FISH_R } from '../config.js';
import { G, hooks } from '../state.js';
import { startDuelRun, stopDuelRun, toMenu } from '../flow.js';
import { showOverlay } from '../ui.js';
import { applyTroll, clearTrolls, fileOpen, declineFile } from './trolls.js';
import { initAudio, sfx } from '../audio.js';
import { store } from '../util.js';

const $ = (id) => document.getElementById(id);
const win = document.querySelector('.msn');
const hud = $('duelHud');
const countdown = $('countdown');
const log = $('msnLog');

const profile = {
  name: store.get('aquaDrift.name', ''),
  avatar: store.get('aquaDrift.avatar', (Math.random() * AVATARS) | 0),
};
let client = null, room = null, leaving = false, busy = false;
let lastPhase = '', sendT = 0, goT = 0, shownCount = -1;

export function serverUrl() {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  const { protocol, hostname, port } = location;
  if (protocol === 'file:') return `http://localhost:${DEFAULT_PORT}`;
  if (port === String(DEFAULT_PORT)) return location.origin;
  if (hostname === 'localhost' || hostname === '127.0.0.1') return `${protocol}//${hostname}:${DEFAULT_PORT}`;
  if (protocol === 'https:' && PUBLIC_SERVER.startsWith('http:')) return null;
  return PUBLIC_SERVER;
}

const fishUrl = `url('${new URL('assets/fish.png', document.baseURI).href}')`;
function setDp(node, a) {
  node.dataset.a = a;
  node.style.setProperty('--fish', fishUrl);
}

function status(text, ok = false) {
  const s = $('msnStatus');
  s.textContent = text;
  s.classList.toggle('ok', ok);
}

function setView(v) { win.dataset.view = v; }

function newCode() {
  let c = '';
  for (let i = 0; i < CODE_LEN; i++) c += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
  return c;
}

function saveProfile() {
  profile.name = $('msnName').value.trim().slice(0, NAME_MAX);
  store.set('aquaDrift.name', profile.name);
  store.set('aquaDrift.avatar', profile.avatar);
}

function renderDps() {
  const box = $('msnDps');
  box.innerHTML = '';
  for (let a = 0; a < AVATARS; a++) {
    const d = document.createElement('button');
    d.className = 'dp';
    d.type = 'button';
    d.setAttribute('role', 'radio');
    d.setAttribute('aria-label', `Display picture ${a + 1}`);
    d.setAttribute('aria-checked', String(a === profile.avatar));
    setDp(d, a);
    d.addEventListener('click', () => { profile.avatar = a; store.set('aquaDrift.avatar', a); renderDps(); });
    box.appendChild(d);
  }
  setDp($('msnMyDp'), profile.avatar);
}

export function openMessenger(code = '') {
  initAudio();
  if (room) { showOverlay('msn'); renderRoom(room.state); return; }
  setView('signin');
  $('msnName').value = profile.name;
  $('msnCode').value = code;
  renderDps();
  showOverlay('msn');
  if (!serverUrl()) {
    $('msnStatus').innerHTML = `Multiplayer runs on the Aqua Messenger server: <a href="${PUBLIC_SERVER}/" target="_blank" rel="noopener">open it here</a>.`;
    return;
  }
  status('');
  if (code) connect('join', code);
  else $('msnName').focus();
}

async function connect(kind, code) {
  const url = serverUrl();
  if (busy || room || !url) return;
  saveProfile();
  busy = true;
  status('Signing in…', true);
  try {
    client = client || new Client(url);
    const opts = joinOpts();
    if (kind === 'quick') room = await client.joinOrCreate('duel', { ...opts, code: '' });
    else if (kind === 'create') room = await client.create('duel', { ...opts, code: newCode() });
    else room = await client.join('duel', { ...opts, code: code.toUpperCase() });
    bindRoom();
    setView('room');
    status('');
  } catch (e) {
    room = null;
    status(kind === 'join' ? 'No room with that code, or it is already full.' : `Could not reach the server (${e.message || e}).`);
  }
  busy = false;
}

const joinOpts = () => ({ name: profile.name || 'Guest', avatar: profile.avatar });

async function moveTo({ roomId }) {
  if (!room || busy) return;
  busy = true;
  leaving = true;
  const old = room;
  room = null;
  try { await old.leave(true); } catch { /* gone */ }
  try {
    room = await client.joinById(roomId, joinOpts());
  } catch {
    room = await client.joinOrCreate('duel', { ...joinOpts(), code: '' }).catch(() => null);
  }
  busy = false;
  if (room) { bindRoom(); renderRoom(room.state); } else endSession('Lost the match. Try Quick match again.');
}

function bindRoom() {
  lastPhase = '';
  leaving = false;
  log.innerHTML = '';
  room.onStateChange(onState);
  room.onMessage('chat', logLine);
  room.onMessage('countdown', startCountdown);
  room.onMessage('trolled', (m) => applyTroll(m.kind, m.from));
  room.onMessage('trollSent', (m) => fired(m.kind));
  room.onMessage('trollDenied', () => sfx.wall());
  room.onMessage('moveTo', moveTo);
  room.onDrop(() => status('Connection lost. Reconnecting…'));
  room.onReconnect(() => status('Reconnected.', true));
  room.onLeave(() => {
    const was = leaving;
    room = null;
    if (!was) endSession('You were disconnected from the server.');
  });
}

function logLine(m) {
  const line = document.createElement('div');
  if (m.system) {
    line.className = 'line sys' + (/nudge/.test(m.text) ? ' nudge' : '');
    line.textContent = m.text;
  } else {
    line.className = 'line' + (room && m.from === room.sessionId ? ' me' : '');
    const b = document.createElement('b');
    b.textContent = `${m.name} says: `;
    line.append(b, m.text);
    if (room && m.from !== room.sessionId) sfx.pearl();
  }
  log.appendChild(line);
  while (log.children.length > 80) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

const opponentOf = (s) => {
  for (const [id, p] of s.players) if (!room || id !== room.sessionId) return [id, p];
  return [null, null];
};

function onState(s) {
  if (s.phase !== lastPhase) {
    const prev = lastPhase;
    lastPhase = s.phase;
    if (s.phase === 'over' && G.mode === 'duel') {
      stopDuelRun();
      clearTrolls();
      setTimeout(() => { if (room && room.state.phase === 'over') showOverlay('msn'); }, 900);
      sfx[s.winner === room.sessionId ? 'combo' : 'error'](8);
    }
    if (s.phase === 'lobby' && prev && G.mode === 'duel' && G.state !== 'menu') showOverlay('msn');
  }
  const [, opp] = opponentOf(s);
  syncGhost(opp);
  renderRoom(s);
}

function syncGhost(opp) {
  if (!opp || G.mode !== 'duel' || lastPhase !== 'play') { if (lastPhase !== 'over') G.ghost = null; return; }
  let g = G.ghost;
  if (!g || Math.abs(g.x - opp.x) > 1500) {
    g = G.ghost = { x: opp.x, y: opp.y, vx: 0, vy: 0, r: FISH_R, scale: 1, sq: 0, launched: true, face: 1, tilt: 0 };
  }
  Object.assign(g, { tx: opp.x, ty: opp.y, face: opp.face, tilt: opp.tilt, name: opp.name, alive: opp.alive, avatar: opp.avatar });
}

const REASONS = {
  air: (n) => `${n} ran out of air.`,
  crash: (n) => `${n} fell through the scrollbar.`,
  forfeit: (n) => `${n} signed out.`,
  afk: (n) => `${n} went AFK (tab in the background?).`,
};

function renderRoom(s) {
  if (!room) return;
  $('msnCodeLabel').textContent = s.code || 'Quick match';
  $('msnCopy').hidden = !s.code;
  const box = $('msnContacts');
  box.innerHTML = '';
  const mine = room.sessionId;
  const ids = [...s.players.keys()].sort((a, b) => (a === mine ? -1 : b === mine ? 1 : 0));
  for (const id of ids) box.appendChild(contact(s.players.get(id), id === room.sessionId, s.phase));
  if (ids.length < 2) {
    const w = document.createElement('div');
    w.className = 'contact waiting';
    w.innerHTML = '<div class="dp"></div><div class="who"><b>Waiting for someone…</b><span class="st">Share the room code or link</span></div>';
    box.appendChild(w);
  }
  const me = s.players.get(room.sessionId);
  const ready = $('msnReady');
  ready.disabled = ids.length < 2 || s.phase === 'countdown' || s.phase === 'play';
  ready.textContent = s.phase === 'over' ? 'Rematch' : me && me.ready ? 'Not ready' : 'Ready';

  const res = $('msnResult');
  res.className = 'msn-result';
  if (s.phase === 'over') {
    const won = s.winner === room.sessionId;
    const [, opp] = opponentOf(s);
    const loser = won ? opp : me;
    res.classList.add('show', won ? 'win' : 'lose');
    res.innerHTML = '';
    const h = document.createElement('h3');
    h.textContent = won ? 'You win!' : 'You lose';
    const why = document.createElement('div');
    why.textContent = (REASONS[s.reason] || REASONS.crash)(loser === me ? 'You' : loser ? loser.name : 'Your opponent');
    const sc = document.createElement('div');
    sc.textContent = [me, opp].filter(Boolean)
      .map((p) => `${p === me ? 'You' : p.name}: ${p.score.toLocaleString('en-US')} pts, ${Math.floor(p.dist / 10)} m`).join(' · ');
    res.append(h, why, sc);
  }
}

function contact(p, mine, phase) {
  const c = document.createElement('div');
  c.className = 'contact' + (p.ready ? ' ready' : '') + (p.connected ? '' : ' away');
  const dp = document.createElement('div');
  dp.className = 'dp';
  setDp(dp, p.avatar);
  const who = document.createElement('div');
  who.className = 'who';
  const b = document.createElement('b');
  b.textContent = p.name + (mine ? ' (you)' : '');
  const st = document.createElement('span');
  st.className = 'st';
  st.textContent = !p.connected ? 'Away' : p.ready ? 'Ready!' : phase === 'play' ? 'Playing' : 'Online';
  who.append(b, st);
  const w = document.createElement('span');
  w.className = 'wins';
  w.textContent = `${p.wins} win${p.wins === 1 ? '' : 's'}`;
  c.append(dp, who, w);
  return c;
}

function startCountdown({ ms, seed }) {
  clearTrolls();
  startDuelRun(seed, ms);
  showOverlay(null);
  shownCount = -1;
  goT = 0;
  sendT = 0;
  G.ghost = null;
}

function fired(kind) {
  const b = document.querySelector(`.troll[data-k="${kind}"]`);
  if (b) { b.classList.remove('fired'); void b.offsetWidth; b.classList.add('fired'); }
  sfx.close();
}

export function sendTroll(kind) {
  if (!room || room.state.phase !== 'play' || G.state !== 'play') return;
  const me = room.state.players.get(room.sessionId);
  const T = trollById(kind);
  if (!me || !T || me.charges < T.cost) { sfx.wall(); return; }
  room.send('troll', { kind });
}

function buildTrollBar() {
  const bar = $('trollBar');
  bar.innerHTML = '<div class="charges" aria-label="Troll charges"></div>';
  const pips = bar.firstChild;
  for (let i = 0; i < MAX_CHARGES; i++) pips.appendChild(document.createElement('i'));
  TROLLS.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'troll';
    b.dataset.k = t.id;
    b.title = `${t.desc} (costs ${t.cost})`;
    b.innerHTML = `<kbd>${i + 1}</kbd><span></span><span class="cost">${'●'.repeat(t.cost)}</span>`;
    b.querySelector('span').textContent = t.label;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); sendTroll(t.id); });
    bar.appendChild(b);
  });
}

let hudKey = '';
function updateHudDom() {
  const s = room && room.state;
  const on = G.mode === 'duel' && !!s && (G.state === 'play' || G.state === 'crashed');
  hud.classList.toggle('hidden', !on);
  document.body.classList.toggle('duel', G.mode === 'duel');
  if (!on) return;
  const me = s.players.get(room.sessionId);
  const [, opp] = opponentOf(s);
  if (!me) return;
  const gap = opp ? Math.round((opp.dist - G.runDistance) / 10) : 0;
  const key = [me.charges, opp && opp.name, opp && opp.avatar, gap, opp && opp.score, opp && opp.air, opp && opp.alive, opp && opp.connected].join('|');
  if (key === hudKey) return;
  hudKey = key;
  document.querySelectorAll('#trollBar .charges i').forEach((i, k) => i.classList.toggle('on', k < me.charges));
  document.querySelectorAll('#trollBar .troll').forEach((b) => { b.disabled = me.charges < trollById(b.dataset.k).cost; });
  if (!opp) return;
  setDp($('oppDp'), opp.avatar);
  $('oppName').textContent = opp.name;
  $('oppGap').textContent = gap > 0 ? `${gap} m ahead` : gap < 0 ? `${-gap} m behind` : 'side by side';
  $('oppScore').textContent = `${opp.score.toLocaleString('en-US')} pts`;
  $('oppStatus').textContent = !opp.connected ? 'Away' : opp.alive ? '' : 'Crashed';
  $('oppAir').style.width = opp.air + '%';
  document.querySelector('.opp').classList.toggle('dead', !opp.alive);
}

function updateCountdown(dt) {
  let txt = '';
  if (G.duelHold > 0) txt = String(Math.ceil(G.duelHold));
  else if (goT < 0.7 && lastPhase !== 'over' && G.state === 'play') { goT += dt; txt = 'Go!'; }
  if (txt !== countdown.dataset.t) {
    countdown.dataset.t = txt;
    countdown.innerHTML = txt ? `<span>${txt}</span>` : '';
    if (txt) sfx[txt === 'Go!' ? 'launch' : 'ding']();
  }
  countdown.classList.toggle('hidden', !txt);
}

export function updateDuel(dt) {
  if (G.mode !== 'duel') { if (!hud.classList.contains('hidden')) { hud.classList.add('hidden'); document.body.classList.remove('duel'); } return; }
  updateCountdown(dt);
  const g = G.ghost;
  if (g && g.tx !== undefined) {
    const k = 1 - Math.exp(-dt * 12);
    const nx = g.x + (g.tx - g.x) * k, ny = g.y + (g.ty - g.y) * k;
    g.vx = (nx - g.x) / Math.max(dt, 1e-3); g.vy = (ny - g.y) / Math.max(dt, 1e-3);
    g.x = nx; g.y = ny;
  }
  if (room && G.state === 'play' && G.duelHold <= 0 && (sendT -= dt) <= 0) {
    sendT = 1 / 12;
    const f = G.fishes[0];
    if (f) {
      room.send('pos', {
        x: Math.round(f.x), y: Math.round(f.y), face: f.face, tilt: +f.tilt.toFixed(2), cam: Math.round(G.camX),
        score: G.score, dist: Math.round(G.runDistance), air: Math.round(G.air * 100), zone: G.zoneIdx,
      });
    }
  }
  updateHudDom();
}

function endSession(msg) {
  const inRun = G.mode === 'duel';
  room = null;
  G.ghost = null;
  clearTrolls();
  countdown.classList.add('hidden');
  if (inRun) { G.state = 'crashed'; toMenu(); }
  openMessenger();
  if (msg) status(msg);
}

export async function leaveDuel() {
  if (room) {
    leaving = true;
    const r = room;
    room = null;
    try { await r.leave(true); } catch { /* already gone */ }
  }
  G.ghost = null;
  clearTrolls();
  countdown.classList.add('hidden');
  if (G.mode === 'duel') { G.state = 'crashed'; toMenu(); }
  else showOverlay('menu');
}

export function bindDuel() {
  hooks.duelCrash = (reason) => {
    if (room) room.send('dead', { score: G.score, dist: Math.round(G.runDistance), reason });
  };
  buildTrollBar();
  $('duelBtn').addEventListener('click', () => openMessenger());
  $('msnQuick').addEventListener('click', () => connect('quick'));
  $('msnCreate').addEventListener('click', () => connect('create'));
  $('msnJoinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = $('msnCode').value.trim();
    if (code.length === CODE_LEN) connect('join', code);
    else status(`Room codes have ${CODE_LEN} letters.`);
  });
  $('msnForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('msnInput');
    if (room && inp.value.trim()) room.send('chat', { text: inp.value });
    inp.value = '';
  });
  $('msnReady').addEventListener('click', () => {
    if (!room) return;
    const me = room.state.players.get(room.sessionId);
    room.send('ready', { ready: room.state.phase === 'over' || !(me && me.ready) });
  });
  $('msnNudge').addEventListener('click', () => { if (room) room.send('nudge'); });
  $('msnLeave').addEventListener('click', leaveDuel);
  $('msnClose').addEventListener('click', leaveDuel);
  $('msnCopy').addEventListener('click', async () => {
    const link = `${location.origin}${location.pathname}?room=${room ? room.state.code : ''}`;
    try { await navigator.clipboard.writeText(link); status('Invite link copied.', true); } catch { status(link, true); }
  });
  window.addEventListener('keydown', (e) => {
    if (G.mode !== 'duel' || e.target instanceof HTMLInputElement) return;
    if (e.key === 'Escape' && fileOpen()) { declineFile(); e.stopImmediatePropagation(); return; }
    const i = '12345'.indexOf(e.key);
    if (i >= 0 && TROLLS[i] && !e.repeat) { sendTroll(TROLLS[i].id); e.preventDefault(); }
  }, { capture: true });
}

export function pendingRoomCode() {
  const c = new URLSearchParams(location.search).get('room');
  return c && c.length === CODE_LEN ? c.toUpperCase() : '';
}
