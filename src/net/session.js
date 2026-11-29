import { Client } from '@colyseus/sdk';
import {
  TROLLS, TARGETS, trollById, MAX_CHARGES, NAME_MAX, CODE_LEN, CODE_CHARS, AVATARS, DEFAULT_PORT, PUBLIC_SERVER,
  MODES, VOTE_MODES, MATCH_MAX, KO_CHARGES, VIRUS, virusById, VIRUS_MAX, FVW_RAM_MAX, EMOTES, NUDGE_EMOTE, EMOTE_MS, NUDGE_MS,
} from '../../shared/duel.js';
import { ZONE_COUNT, SIM_DT } from '../../shared/run.js';
import { TICK_MS, SEND_EVERY, IDLE_EVERY, packBatch, unpackBatch, packInput, idleInput } from '../../shared/netcode.js';
import { FISH_R, ZONES } from '../config.js';
import { G, hooks, shared } from '../state.js';
import { V } from '../view.js';
import { startNetRun, stopNetRun, toMenu, myBreed } from '../flow.js';
import { applyGone } from '../scoring.js';
import { simStep, initSlots, setInputs } from '../game.js';
import { rb, rbStart, rbStop, rbInputs, rbFrames, rbEvent, rbCheck, rbReset, rbSettle } from './rollback.js';
import { queueEvent, applyNetEvent, summary, restoreWorld } from '../netsim.js';
import { showOverlay } from '../ui.js';
import { addText, nudgeScreen } from '../effects.js';
import { showDeadBar } from '../deadbar.js';
import { toast } from '../toast.js';
import { trollUi, virusUi, lobbyNudge, syncFile, clearTrolls, fileOpen, declineFile } from './trolls.js';
import { initAudio, sfx } from '../audio.js';
import { store } from '../util.js';
import { settings } from '../settings.js';
import { clockFix } from './clock.js';
import { joinChat, leaveChat, bindChat } from './chat.js';

const $ = (id) => document.getElementById(id);
const win = document.querySelector('.msn');
const hud = $('duelHud');
const countdown = $('countdown');
const log = $('msnLog');
const feed = $('feed');

const MODE_INFO = {
  royale: 'Last fish swimming wins.',
  fvw: 'Some of you are Windows. Fish survive 2½ min.',
  coop: 'Clear all 5 zones together.',
  any: 'Whatever wins.',
};
const VOTES = [...VOTE_MODES, 'any'];
const VOTE_LABEL = { ...Object.fromEntries(VOTE_MODES.map((k) => [k, MODES[k].label])), any: 'Any mode' };
const MAP_LABEL = ZONES.map((z) => z.short);

const profile = {
  name: store.get('aquaDrift.name', ''),
  avatar: store.get('aquaDrift.avatar', (Math.random() * AVATARS) | 0),
};
let client = null, room = null, leaving = false, busy = false;
let myT0 = 0;
let lastPhase = '', goT = 0, rosterT = 0, wasAlive = true, koBy = '', watchId = null, introT = 0;
const ghostMap = new Map();

/** The game server serves this page too (directly or behind a proxy), so talk to wherever the page came from. */
export function serverUrl() {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  const { protocol, hostname, port } = location;
  if (protocol === 'file:') return `http://localhost:${DEFAULT_PORT}`;
  if ((hostname === 'localhost' || hostname === '127.0.0.1') && port !== String(DEFAULT_PORT)) return `${protocol}//${hostname}:${DEFAULT_PORT}`;
  if (hostname.endsWith('.github.io')) return PUBLIC_SERVER;
  return location.origin;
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

const setView = (v) => {
  win.dataset.view = v;
  // In a room the ✕ leaves it, so say so instead of a bare "Close".
  const x = $('msnClose'), label = v === 'room' ? 'Leave room' : 'Close';
  x.title = label; x.setAttribute('aria-label', label);
};
const online = () => G.mode !== 'solo';
const rules = () => MODES[G.mode] || {};
const myP = () => room && room.state.players.get(room.sessionId);
const canInfect = () => {
  const me = myP(), v = rules().virus;
  return !!me && (G.spectate || G.watching) && (v === 'out' ? !me.alive : v === 'win' && me.role === 'win');
};
const fmt = (n) => n.toLocaleString('en-US');
const metres = (d) => `${Math.floor(d / 10)} m`;

function newCode() {
  let c = '';
  while (c.length < CODE_LEN) c += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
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

let counts = null, onlineRetry = 0, unreachable = false;
async function pollOnline() {
  const url = serverUrl();
  if (!url || Date.now() < onlineRetry) return;
  try { counts = await (await fetch(url + '/online', { cache: 'no-store' })).json(); unreachable = false; } catch { counts = null; unreachable = true; onlineRetry = Date.now() + 60000; }
  showCounts();
}

function showCounts() {
  const line = $('onlineLine');
  const mp = counts ? counts.match | 0 : 0;
  line.classList.toggle('hidden', !counts);
  if (counts) line.textContent = counts.sea || mp ? `${counts.sea | 0} in the open sea · ${mp} in multiplayer` : 'Nobody online right now. Dive in first!';
  const n = $('msnOnline');
  if (n) { n.textContent = counts ? (mp ? `${mp} online now` : 'Nobody here yet. Be the first!') : unreachable ? 'Can’t reach the server right now.' : ''; n.classList.toggle('on', mp > 0); }
}

export function openMessenger(code = '') {
  initAudio();
  if (room) { showRoom(); return; }
  setView('signin');
  onlineRetry = 0;
  pollOnline();
  $('msnName').value = profile.name;
  $('msnCode').value = code;
  renderDps();
  showCounts();
  showOverlay('msn');
  status('');
  if (code) connect('join', code);
  else if (!profile.name) $('msnName').focus();
}

/** This tab, across reloads: lets the server drop the seat a reloaded tab left behind. */
const tabId = (() => {
  try { return sessionStorage.getItem('aquaDrift.tab') || (sessionStorage.setItem('aquaDrift.tab', Math.random().toString(36).slice(2, 12)), sessionStorage.getItem('aquaDrift.tab')); } catch { return ''; }
})();
const joinOpts = () => ({ name: profile.name || seaName(), avatar: profile.avatar, breed: myBreed(), skin: settings.skin, tab: tabId || '' });
// Closing or reloading the tab leaves the room for good, so the fish disappears at once.
addEventListener('pagehide', () => { if (room) { leaving = true; room.leave(true).catch(() => {}); } });
export function sendSkin(skin) { if (room) room.send('skin', { skin }); }
export function sendBreed(b) { if (room) room.send('fish', { breed: b }); }

/** kind: 'quick' (the public room), 'create' (a new private room) or 'join' (a private room by code). */
async function connect(kind, code = '') {
  const url = serverUrl();
  if (busy || room || !url) return;
  code = code.toUpperCase();
  if ($('msnName').value.trim()) saveProfile();
  busy = true;
  status(kind === 'quick' ? 'Joining the public room…' : 'Signing in…', true);
  try {
    client = client || new Client(url);
    if (kind === 'quick') room = await client.joinOrCreate('match', { ...joinOpts(), code: '' });
    else if (kind === 'create') room = await client.create('match', { ...joinOpts(), code: newCode() });
    else room = await client.join('match', { ...joinOpts(), code });
    bindRoom();
    setView('room');
    status('');
  } catch (e) {
    room = null;
    // The server answers with a numeric code; a failed request has none.
    const reached = typeof e?.code === 'number';
    status(!reached ? 'Could not reach the server. Check your connection and try again.'
      : kind === 'join' ? 'No room with that code, or it is full.' : 'The server could not open a room. Try again in a moment.');
  }
  busy = false;
}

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
    room = await client.joinOrCreate('match', { ...joinOpts(), code: '' }).catch(() => null);
  }
  busy = false;
  if (room) { bindRoom(); renderRoom(room.state); } else endSession('Lost the match. Try Quick match again.');
}

function bindRoom() {
  lastPhase = '';
  leaving = false;
  log.innerHTML = '';
  feed.innerHTML = '';
  room.onStateChange(onState);
  room.onMessage('chat', logLine);
  room.onMessage('run', beginRun);
  room.onMessage('nudged', (m) => lobbyNudge(m.from));
  room.onMessage('ev', onEvent);
  room.onMessage('vin', onViewInputs);
  room.onMessage('emote', onEmote);
  room.onMessage('nudgedBy', (m) => {
    if (!m || (G.state !== 'play' && G.state !== 'crashed')) return;
    nudgeScreen();
    sfx.nudge();
    addText(V.VW / 2, 200, `${m.from} nudged you!`, '#fff2a0', 24, true);
  });
  room.onMessage('snap', onSnap);
  room.onMessage('clk', onClock);
  room.onMessage('fin', (m) => { if (m) rbFrames(m.t, m.f); });
  room.onMessage('tev', rbEvent);
  room.onMessage('tsnap', (sum) => { if (!rbCheck(sum)) askResync(0); });
  room.onMessage('tworld', teamWorld);
  room.onMessage('world', (m) => (m.view ? watchWorld(m) : restore(m.s)));
  room.onMessage('trollSent', (m) => { fired(m.kind); if (G.mode === 'royale') feedLine(`You → ${m.to}: ${trollById(m.kind).label}`, 'me'); });
  room.onMessage('virusSent', (m) => { fired(m.kind); feedLine(`☣ You → ${m.to}: ${virusById(m.kind).label}`, 'me'); });
  room.onMessage('virusDenied', (m) => {
    sfx.wall();
    if (m.why === 'guard') toast('Antivirus', `${m.to}'s antivirus is still scanning. Try again in a moment.`, 'bad', 2.2);
  });
  room.onMessage('trollDenied', (m) => {
    sfx.wall();
    if (m.why === 'repeat') toast('Blocked', `${m.to} already has ${trollById(m.kind).label} open. Mix it up!`, 'bad', 2.5);
  });
  room.onMessage('moveTo', moveTo);
  room.onMessage('ko', onKo);
  room.onDrop(() => status('Connection lost. Reconnecting…'));
  room.onReconnect(() => { status('Reconnected.', true); askResync(0); });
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

function feedLine(text, kind = '') {
  const d = document.createElement('div');
  d.className = 'feed-line ' + kind;
  d.textContent = text;
  feed.prepend(d);
  while (feed.children.length > 4) feed.lastChild.remove();
  setTimeout(() => d.classList.add('out'), 4200);
  setTimeout(() => d.remove(), 4700);
}

const SHORT = { air: 'ran out of air', crash: 'fell through', forfeit: 'signed out', afk: 'went AFK', gone: 'signed out' };
function onKo(m) {
  const mine = !!room && m.id === room.sessionId, byMe = !!room && !!m.by && m.by === room.sessionId;
  if (G.mode === 'coop') {
    const left = room ? room.state.restores : 0;
    feedLine(`${m.victim} ${SHORT[m.reason] || 'crashed'}${m.reason === 'afk' || m.reason === 'forfeit' ? '' : left ? ` · ♻ ${left} left` : ' · waiting for a restore point'}`, mine ? 'bad' : '');
    return;
  }
  if (G.mode === 'sea') {
    if (!mine) feedLine(`${m.victim} ${SHORT[m.reason] || 'crashed'} · ${metres(m.dist || 0)}${m.rank ? ` · #${m.rank} today!` : ''}`, m.rank === 1 ? 'me' : '');
    else if (m.rank) {
      toast(`#${m.rank} on today's leaderboard!`, `${fmt(m.score)} points. The whole open sea can see it.`, 'balloon', 5);
      if (G.dead) { G.dead.rank = m.rank; showDeadBar(); }
    }
    return;
  }
  if (G.mode === 'fvw') {
    const left = room ? [...room.state.players.values()].filter((p) => p.role === 'fish' && p.alive).length : 0;
    feedLine(m.killer ? `🪟 ${m.killer} crashed ${m.victim} · ${left} fish left` : `${m.victim} ${SHORT[m.reason] || 'crashed'} · ${left} fish left`, mine ? 'bad' : byMe ? 'me' : '');
    if (byMe) { sfx.combo(6); addText(V.VW / 2, 220, `You crashed ${m.victim}!`, '#c6ff9a', 32, true); }
    return;
  }
  if (m.killer) {
    feedLine(`${m.virus ? '☣ ' : ''}${m.killer} KO'd ${m.victim} · #${m.place}`, byMe ? 'me' : mine ? 'bad' : '');
    if (mine) koBy = m.killer;
    else if (byMe) { sfx.combo(6); addText(V.VW / 2, 220, `KO! +${KO_CHARGES} charges`, '#fff2a0', 32, true); }
  } else feedLine(`${m.victim} ${SHORT[m.reason] || 'crashed'} · #${m.place}`, mine ? 'bad' : '');
}

const others = (s) => [...s.players].filter(([id]) => !room || id !== room.sessionId);

let seaSeen = null, msnAt = 0;
/** MSN-style "has just signed in" when someone dives into the open sea. */
function seaArrivals(s) {
  const ids = new Set(s.players.keys());
  if (seaSeen) {
    for (const id of ids) {
      if (seaSeen.has(id) || id === room.sessionId) continue;
      const p = s.players.get(id);
      if (!p || !p.name || performance.now() - msnAt < 4000) continue;
      msnAt = performance.now();
      const el = toast(p.name, 'has just signed in.', 'msn', 4.5);
      if (el) setDp(el.querySelector('.dp'), p.avatar);
      sfx.signin();
    }
  }
  seaSeen = ids;
}

function onState(s) {
  if (!room) return;
  const me = s.players.get(room.sessionId);
  if (s.mode === 'sea') seaArrivals(s);
  else seaSeen = null;
  if (s.phase !== lastPhase) {
    const prev = lastPhase;
    lastPhase = s.phase;
    if (s.phase === 'over' && online()) {
      stopWorlds();
      stopNetRun();
      clearTrolls();
      setTimeout(() => { if (room && room.state.phase === 'over') showRoom(); }, 900);
      const good = s.mode === 'coop' ? s.reason === 'clear' : s.winner === room.sessionId;
      sfx[good ? 'combo' : 'error'](8);
    }
    if (s.phase === 'lobby' && prev && online() && G.state !== 'menu') showRoom();
    if (s.phase === 'countdown') koBy = '';
  }
  if (MODES[s.mode]?.spectate && !MODES[s.mode].respawn && s.phase === 'play' && me && !viewer()) {
    if (wasAlive && !me.alive && online()) { introT = 4.5; outAt = performance.now(); watchId = null; sfx.error(); }
    wasAlive = me.alive;
  } else wasAlive = true;
  // The server's world is the truth: if it says this life is over, end it here too.
  if (me && !me.alive && !MODES[s.mode]?.respawn && me.t0 === myT0 && netOn && G.state === 'play' && !G.spectate) hooks.crash('crash');
  follow(s, me);
  syncGhosts(s);
  if (s.mode !== 'sea') renderRoom(s);
}

// ---------- Watching: a player without a live world of their own shows someone else's ----------
let outAt = 0, viewAskAt = 0;
const viewer = () => myRole === 'win' || myRole === 'watch';

/** Windows, late joiners, and fish knocked out of a round without respawns (after a beat to see the crash). */
function needsView(s, me) {
  if (!me || !room || (s.phase !== 'play' && s.phase !== 'countdown') || !MODES[s.mode]?.spectate) return false;
  if (viewer()) return true;
  return !MODES[s.mode].respawn && !me.alive && performance.now() - outAt > 1200;
}

function watchList(s) {
  return others(s).filter(([, p]) => p.alive && p.connected).sort((a, b) => b[1].dist - a[1].dist);
}

function follow(s, me) {
  if (!needsView(s, me)) return;
  const list = watchList(s);
  if (!list.some(([id]) => id === watchId)) watchId = list[0] ? list[0][0] : null;
  askView();
}

function askView() {
  const now = performance.now();
  if (!room || !watchId || rb.on || (view && view.id === watchId) || now - viewAskAt < 500) return;
  viewAskAt = now;
  room.send('view', { id: watchId });
}

function cycleWatch() {
  if (!room || !needsView(room.state, myP())) return;
  const list = watchList(room.state);
  if (!list.length) return;
  const i = list.findIndex(([id]) => id === watchId);
  watchId = list[(i + 1) % list.length][0];
  viewAskAt = 0;
  askView();
  sfx.ding();
  renderVirus(myP());
}

let armed = '';
/** Positional viruses land where the pointer is; from a button they arm and wait for a click on the screen. */
function sendVirus(kind, fromButton = false) {
  if (!room || room.state.phase !== 'play' || !canInfect()) return;
  const me = myP();
  const V = virusById(kind);
  if (!me || !V || me.energy < V.cost || !watchId) { sfx.wall(); return; }
  if (V.pos && (fromButton || !G.pointer.seen)) { armed = armed === kind ? '' : kind; renderArmed(); return; }
  const msg = { kind, to: watchId };
  if (V.pos) { msg.x = G.camX + G.pointer.x; msg.y = G.pointer.y; }
  room.send('virus', msg);
  if (V.pos) addText(G.pointer.x, G.pointer.y, V.id === 'update' ? '⟳ Update dropped' : '☣ Pop-up dropped', '#c6ff9a', 20, true);
  armed = '';
  renderArmed();
}

function renderArmed() {
  document.querySelectorAll('#virusBar .troll[data-v]').forEach((b) => b.classList.toggle('armed', b.dataset.v === armed));
  document.body.classList.toggle('placing', !!armed);
}

function buildVirusBar() {
  const bar = $('virusBar');
  bar.innerHTML = '<div class="vlabel"><b id="virusTitle">☣ Virus</b><span id="virusWatch"></span></div><div class="charges energy" aria-label="Virus energy"></div>';
  VIRUS.forEach((v, i) => {
    const b = document.createElement('button');
    b.className = 'troll';
    b.dataset.v = v.id;
    b.title = `${v.desc} (costs ${v.cost})`;
    b.innerHTML = `<kbd>${i + 1}</kbd><span></span><span class="cost">${'●'.repeat(v.cost)}</span>`;
    b.querySelector('span').textContent = v.label;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sendVirus(v.id, true); });
    bar.appendChild(b);
  });
  const tb = document.createElement('button');
  tb.className = 'troll';
  tb.innerHTML = '<kbd>T</kbd><span>Switch</span><span class="cost">target</span>';
  tb.addEventListener('pointerdown', (e) => { e.preventDefault(); cycleWatch(); });
  bar.appendChild(tb);
}

let virusKey = '';
function renderVirus(me) {
  const w = watchId && room.state.players.get(watchId);
  const max = G.mode === 'fvw' ? FVW_RAM_MAX : VIRUS_MAX;
  const key = [me.energy, w && w.name, max].join('|');
  if (key === virusKey) return;
  virusKey = key;
  const pips = document.querySelector('#virusBar .energy');
  if (pips.children.length !== max) { pips.innerHTML = ''; for (let i = 0; i < max; i++) pips.appendChild(document.createElement('i')); }
  $('virusTitle').textContent = G.mode === 'fvw' ? `🪟 RAM ${me.energy}/${max}` : '☣ Virus';
  $('virusWatch').textContent = w ? `${G.mode === 'fvw' ? 'watching' : 'infecting'} ${w.name}` : 'nobody left';
  document.querySelectorAll('#virusBar .energy i').forEach((i, k) => i.classList.toggle('on', k < me.energy));
  document.querySelectorAll('#virusBar .troll[data-v]').forEach((b) => { b.disabled = me.energy < virusById(b.dataset.v).cost; });
}

// ---------- Server worlds: send inputs, apply scheduled events, correct on divergence ----------
let pausedMs = 0, pausedAt = 0;
const clkOffs = [];
let netOn = false, netT0 = 0, pending = [], pendingN = 0, resyncAt = 0, sentKey = '', dirty = false;
const inputs = new Map(), sums = new Map();
/** Watching someone: their world, stepped with the inputs the server stepped it with, played back a little behind. */
let view = null;
const VIEW_LAG = 12;

/** The tick this client's world should be at now, or -1 outside an online run. */
export function netWant(now) {
  flushResync();
  if (view) {
    const c = viewClock(now);
    if (c - G.tick > 120) askResync(0);
    return c;
  }
  if (!netOn || G.state !== 'play') return -1;
  const w = (now - netT0 - pausedMs) / TICK_MS;
  // A correction (rollback or the server's world) left us past our clock: we started late, so the clock moves up instead of the game freezing.
  if (G.tick > w + 1) { netT0 -= (G.tick - w) * TICK_MS; return G.tick; }
  // Back from a hidden tab with our own world far behind: the server's copy is quicker than replaying it all.
  if (w - G.tick > 120 && !rb.on) askResync(0);
  return w;
}

/** Keep about VIEW_LAG ticks of the watched player's inputs in hand, speeding up or slowing down a little to stay there. */
function viewClock(now) {
  const dt = Math.min(0.1, (now - (view.at || now)) / 1000);
  view.at = now;
  const lag = view.top - view.clock;
  if (!view.go) { if (lag < VIEW_LAG) return view.clock; view.go = true; }
  if (lag > 90) view.clock = view.top - VIEW_LAG;
  else view.clock = Math.min(view.top, view.clock + dt * 60 * (lag > VIEW_LAG * 1.5 ? 1.1 : lag < VIEW_LAG / 2 ? 0.9 : 1));
  return view.clock;
}

function watchWorld({ s, view: id, t0 }) {
  if (!room || !needsView(room.state, myP()) || id !== watchId || typeof s !== 'string') return;
  stopWorlds();
  restoreWorld(s);
  G.state = 'play';
  G.watching = true;
  myT0 = t0 | 0;
  netT0 = performance.now() - G.tick * TICK_MS; pausedMs = 0;
  view = { id, buf: new Map(), top: G.tick, clock: G.tick, at: 0, last: null };
  ghostMap.delete(id);
}

function onViewInputs({ t, d }) {
  if (!view || !Number.isInteger(t)) return;
  if (t > view.top) { askResync(0); return; }
  const list = unpackBatch(d, 240);
  for (let j = 0; j < list.length; j++) if (t + j >= G.tick) view.buf.set(t + j, list[j]);
  view.top = Math.max(view.top, t + list.length);
}

/** Shared co-op: the team world from the server, after a drift, a reconnect, or when we only watch. */
function teamWorld({ s, t0, view: watch }) {
  if (!room || typeof s !== 'string') return;
  if (watch) {
    if (!viewer() || rb.on) return;
    G.me = -1;
    restoreWorld(s);
    G.state = 'play';
    G.watching = true;
    myT0 = t0 | 0;
    netT0 = performance.now() - G.tick * TICK_MS; pausedMs = 0;
    netOn = true;
    rbStart();
    return;
  }
  if (rb.on) rbReset(s);
}

export function netBeforeTick() {
  if (rb.on) {
    if (!rbSettle()) askResync(0);
    G.net.fixes = rb.fixes;
    if (G.me >= 0 && netOn && room && G.state === 'play') {
      if (!pending.length) pendingN = G.tick;
      pending.push(G.in);
      if (pending.length >= SEND_EVERY) flushInputs();
    }
    setInputs(rbInputs(G.me >= 0 ? G.in : null));
    return;
  }
  if (view) {
    const i = view.buf.get(G.tick);
    if (i) { view.last = i; view.buf.delete(G.tick); }
    G.in = i || idleInput(view.last);
    return;
  }
  if (!netOn || !room || G.state !== 'play') return;
  if (!pending.length) pendingN = G.tick;
  inputs.set(G.tick, G.in);
  pending.push(G.in);
  if (!dirty && packInput(G.in).join() !== sentKey) dirty = true;
  if (pending.length >= (dirty ? SEND_EVERY : IDLE_EVERY)) flushInputs();
}

/** Inputs go up every 3 ticks while they change, and as a cheap "still the same" every 9 ticks otherwise. */
function flushInputs() {
  if (room && pending.length) room.send('in', { n: pendingN, d: packBatch(pending) });
  if (pending.length) sentKey = packInput(pending[pending.length - 1]).join();
  pending = [];
  dirty = false;
}

export function netAfterTick() {
  if (rb.on) return;
  if (view) {
    const c = view.check;
    if (c && c[0] <= G.tick) { if (c[0] === G.tick && c.join() !== summary().join()) askResync(0); view.check = null; }
    return;
  }
  if (!netOn) return;
  sums.set(G.tick, summary().join());
  sums.delete(G.tick - 400);
  inputs.delete(G.tick - 700);
}

let resyncLate = -1;
/** Ask the server for its copy of our world; a request inside the throttle window waits for it instead of being lost. */
function askResync(late) {
  resyncLate = Math.max(resyncLate, late | 0);
  flushResync();
}
function flushResync() {
  const now = performance.now();
  if (resyncLate < 0 || !room || now - resyncAt < 450) return;
  resyncAt = now;
  room.send('resync', resyncLate ? { late: resyncLate } : {});
  resyncLate = -1;
}

const netLog = (...a) => { const l = G.net.log || (G.net.log = []); if (l.length < 50) l.push(a.join(' ')); };

function onEvent(ev) {
  // Watching someone (a knocked-out fish, or the Windows team in Fish vs Windows): their world's events go into our copy of it.
  if (view && G.watching) { if (ev.t > G.tick) queueEvent(ev); else applyNetEvent(ev.k, ev.d || {}); return; }
  if (!netOn) return;
  if (ev.t > G.tick) { queueEvent(ev); return; }
  applyNetEvent(ev.k, ev.d || {});
  netLog('late', ev.k, ev.t, G.tick);
  askResync(G.tick - ev.t + 1);
}

function onSnap(s) {
  if (view && Array.isArray(s)) { view.check = s; return; }
  if (!netOn || !Array.isArray(s)) return;
  const t = s[0];
  if (t > G.tick) { askResync(0); netLog('ahead', t, G.tick); return; }
  const mine = sums.get(t);
  if (mine !== undefined && mine !== s.join()) { askResync(0); netLog('diff', s.join(), mine); }
}

/** Take the server's world and fast-forward it through our own inputs since then. */
function restore(json) {
  if (!netOn || typeof json !== 'string') return;
  const target = G.tick;
  const f = G.fishes[0];
  const before = f ? [f.x, f.y] : null;
  restoreWorld(json);
  G.net.fixes = (G.net.fixes || 0) + 1;
  G.replay = true;
  let last = null;
  try {
    while (G.tick < target) {
      last = inputs.get(G.tick) || idleInput(last);
      G.in = last;
      simStep(SIM_DT);
      sums.set(G.tick, summary().join());
    }
  } finally { G.replay = false; }
  if (pending.length && pendingN < G.tick) {
    const drop = G.tick - pendingN;
    pending = pending.slice(drop);
    pendingN = G.tick;
  }
  const g = G.fishes[0];
  if (before && g) { G.net.dx = before[0] - g.x; G.net.dy = before[1] - g.y; }
}

function startWorlds() {
  netOn = true;
  netT0 = clockNow(); pausedMs = 0; clkOffs.length = 0;
  pending = [];
  sentKey = '';
  dirty = false;
  inputs.clear();
  sums.clear();
}

function stopWorlds() {
  netOn = false;
  rbStop();
  pending = [];
  view = null;
  G.watching = false;
}

function netUi(k, d) {
  if (G.watching && (k === 'troll' || k === 'virus')) return;
  if (k === 'troll') {
    trollUi(d.kind, d.from);
    if (G.mode === 'royale') feedLine(`${d.from} → you: ${trollById(d.kind).label}`, 'bad');
  } else if (k === 'virus') {
    virusUi(d.kind, d.from);
    feedLine(`☣ ${d.from} → you: ${virusById(d.kind).label}`, 'bad');
  } else if (k === 'storm') {
    toast('Bandwidth upgrade', 'Everyone scrolls faster', 'bad');
  } else if (k === 'bossDown') {
    if (d.by && d.by !== profile.name) addText(V.VW / 2, 280, `${d.by} closed it!`, '#ffffff', 24, true);
  }
}

function syncGhosts(s) {
  if (!online() || lastPhase !== 'play' || shared()) {
    if (lastPhase !== 'over') { ghostMap.clear(); G.ghosts = []; }
    return;
  }
  const seen = new Set();
  for (const [id, p] of others(s)) {
    if (!p.connected || (view && view.id === id)) continue;
    let g = ghostMap.get(id);
    if (!g) {
      g = { x: p.x, y: p.y, vx: 0, vy: 0, r: FISH_R, scale: 1, sq: 0, launched: true, face: 1, tilt: 0, buf: [], delay: 8, cam: p.cam, show: false };
      ghostMap.set(id, g);
    }
    seen.add(id);
    Object.assign(g, { name: p.name, avatar: p.avatar, breed: p.breed, skin: p.skin, alive: p.alive });
    const last = g.buf[g.buf.length - 1];
    const t = p.tick + p.t0;
    if (!last || t > last.t) {
      g.buf.push({ t, x: p.x, y: p.y, face: p.face, tilt: p.tilt, cam: p.cam, alive: p.alive, bz: rules().ownBoss ? p.bz : -1, bx: p.bx, by: p.by });
      if (g.buf.length > 90) g.buf.shift();
    }
  }
  for (const id of ghostMap.keys()) if (!seen.has(id)) ghostMap.delete(id);
}

/**
 * Snapshot interpolation: every world shares the tick clock, so a ghost is drawn
 * where it was at (our tick - its delay), between the two snapshots around that tick.
 * The delay follows how far behind its newest snapshot is, so a player whose tab is
 * hidden (and whose world the server walks on alone) still moves smoothly.
 */
const absNow = () => myT0 + (performance.now() - netT0) / TICK_MS;

function interpolateGhosts(dt) {
  const now = absNow();
  const shown = [];
  for (const g of ghostMap.values()) {
    const b = g.buf;
    if (b.length < 2) continue;
    const newest = b[b.length - 1];
    const want = now - newest.t + 5;
    g.delay += (want - g.delay) * (want > g.delay ? 1 - Math.exp(-dt * 8) : 1 - Math.exp(-dt * 0.8));
    const rt = now - g.delay;
    let i = b.length - 2;
    while (i > 0 && b[i].t > rt) i--;
    const a = b[i], c = b[i + 1];
    const span = c.t - a.t || 1;
    const k = Math.max(0, Math.min(1.15, (rt - a.t) / span));
    const jump = Math.abs(c.x - a.x) > 1200;
    const nx = jump ? c.x : a.x + (c.x - a.x) * k, ny = jump ? c.y : a.y + (c.y - a.y) * k;
    g.vx = (c.x - a.x) / span * 60; g.vy = (c.y - a.y) / span * 60;
    g.x = nx; g.y = ny;
    g.cam = a.cam + (c.cam - a.cam) * Math.min(1, k);
    g.camV = (c.cam - a.cam) / span * 60;
    g.face = c.face; g.tilt = a.tilt + (c.tilt - a.tilt) * Math.min(1, k);
    const kb = a.bz === c.bz ? Math.min(1, k) : 1;
    g.boss = c.bz >= 0 ? Object.assign(g.boss || {}, { lvl: c.bz, x: a.bx + (c.bx - a.bx) * kb, y: a.by + (c.by - a.by) * kb }) : null;
    while (b.length > 3 && b[1].t < rt - 30) b.shift();
    if ((k < 1 ? a.alive : c.alive) && lastPhase === 'play') shown.push(g);
  }
  G.ghosts = shown;
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

function standings(s) {
  return [...s.players.values()].sort((a, b) => (a.place || 99) - (b.place || 99) || b.dist - a.dist);
}

function renderResult(s, me) {
  const res = $('msnResult');
  res.className = 'msn-result';
  res.innerHTML = '';
  const outAlive = s.mode === 'royale' && s.phase === 'play' && me && !me.alive;
  if (s.phase !== 'over' && !outAlive) return;
  res.classList.add('show');
  const h = el('h3'), why = el('div'), extra = el('div');
  if (s.mode === 'fvw') {
    const team = me && me.role;
    const won = !!team && s.winner === team;
    res.classList.add(won ? 'win' : 'lose');
    h.textContent = s.winner === 'fish' ? '🐟 The fish survived!' : '🪟 Windows wins';
    why.textContent = s.winner === 'fish'
      ? (s.reason === 'forfeit' ? 'Every Windows player signed out.' : `${[...s.players.values()].filter((p) => p.role === 'fish' && p.alive).length} fish still swimming when the clock ran out.`)
      : 'Every fish fell through or ran out of air.';
    const ol = el('ul', 'ranks team');
    for (const p of [...s.players.values()].sort((x, y) => (x.role > y.role) - (x.role < y.role) || y.dist - x.dist)) {
      const li = el('li', p === me ? 'me' : '');
      li.textContent = p.role === 'win' ? `🪟 ${p.name} · ${p.kos} crash${p.kos === 1 ? '' : 'es'}` : `🐟 ${p.name} · ${metres(p.dist)}${p.alive ? ' · survived' : ''}`;
      ol.appendChild(li);
    }
    res.append(h, why, ol);
  } else if (s.mode === 'royale') {
    const won = s.winner === room.sessionId;
    const n = s.players.size, left = [...s.players.values()].filter((p) => p.alive).length;
    res.classList.add(won ? 'win' : 'lose');
    h.textContent = won ? '#1 · Last fish swimming!' : `#${me ? me.place : '?'} of ${n}`;
    const w = s.players.get(s.winner);
    why.textContent = won ? `${me.kos} KO${me.kos === 1 ? '' : 's'}. Nobody could out-troll you.`
      : outAlive ? `${koBy ? `KO'd by ${koBy}. ` : ''}${left} still swimming. Watch the chat or sign out.`
        : `${koBy ? `KO'd by ${koBy}. ` : ''}${w ? `${w.name} wins.` : ''}`;
    if (s.bo && s.phase === 'over') {
      const set = [...s.players.values()].filter((p) => p.role !== 'watch').map((p) => `${p.name} ${p.sw}`).join(' – ');
      const champ = [...s.players.values()].find((p) => p.sw >= 2);
      extra.className = 'bo';
      extra.textContent = champ ? `Best of 3: ${champ.name} takes the set (${set})` : `Best of 3 · ${set} · next round in a moment`;
    }
    const ol = el('ol', 'ranks');
    for (const p of standings(s).filter((q) => q.role !== 'watch').slice(0, 8)) {
      const li = el('li', p === me ? 'me' : '');
      li.textContent = `${p.name} · ${p.kos} KO · ${metres(p.dist)}${p.alive && s.phase === 'play' ? ' · alive' : ''}`;
      ol.appendChild(li);
    }
    res.append(h, why, extra, ol);
  } else {
    const clear = s.reason === 'clear';
    res.classList.add(clear ? 'win' : 'lose');
    const total = [...s.players.values()].reduce((t, p) => t + p.score, 0);
    h.textContent = clear ? 'The internet is clean!' : 'Team wiped';
    why.textContent = clear ? `Your team closed all ${ZONE_COUNT} error dialogs.`
      : `Everyone crashed in zone ${s.zone + 1} of ${ZONE_COUNT}.`;
    extra.textContent = `Team score ${fmt(total)} · ` + [...s.players.values()].filter((p) => p.role !== 'watch').map((p) => `${p.name} ${fmt(p.score)}`).join(' · ');
    res.append(h, why, extra);
  }
}

const voteText = (p) => p.vote ? `Voted ${VOTE_LABEL[p.vote]}${p.map >= 0 ? ` · ${MAP_LABEL[p.map]}` : ''}` : '';

function contactStatus(p, s) {
  if (!p.connected) return 'Away';
  if (s.phase === 'play' || s.phase === 'countdown') {
    if (p.role === 'watch') return 'Watching this round';
    if (p.alive) return `Swimming · ${metres(p.dist)}`;
    if (s.mode === 'coop') return p.respawn > 0 ? `Restoring in ${Math.ceil(p.respawn)} s` : 'Waiting for a restore';
    if (s.mode === 'fvw' && p.role === 'win') return '🪟 Playing Windows';
    return p.place ? `Out · #${p.place}` : 'Out';
  }
  if (s.phase === 'lobby' && p.sit) return 'Sitting out (press Ready to play)';
  const v = voteText(p);
  return p.ready ? `Ready${v ? ` · ${v}` : ''}` : v ? `Not ready · ${v}` : 'Choosing…';
}

function contact(p, mine, s) {
  const c = el('div', 'contact' + (p.ready && s.phase === 'lobby' ? ' ready' : '') + (p.connected ? '' : ' away') + ((s.phase === 'play' && !p.alive) || p.sit ? ' out' : ''));
  const dp = el('div', 'dp');
  setDp(dp, p.avatar);
  const who = el('div', 'who');
  who.append(el('b', '', p.name + (mine ? ' (you)' : '')), el('span', 'st', contactStatus(p, s)));
  // During a best of 3 every row counts round wins (watchers have none), so the column never mixes units.
  const right = s.bo && s.phase !== 'lobby' ? (p.role === 'watch' ? '' : `${p.sw}/2 round wins`)
    : s.mode === 'coop' && s.phase !== 'lobby' ? `${fmt(p.score)} pts`
      : `${p.wins} win${p.wins === 1 ? '' : 's'}`;
  c.append(dp, who, el('span', 'wins', right));
  return c;
}

/** Players who count for the next round: here, and not sitting it out. */
const voters = (s) => [...s.players.values()].filter((p) => p.connected && !p.sit);

function voteCard(k, s, me, n) {
  const min = k === 'any' ? 1 : MODES[k].min;
  const b = el('button', 'msn-mode');
  b.type = 'button';
  b.dataset.mode = k;
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(!!me && me.vote === k));
  b.title = MODE_INFO[k];
  const off = n < min;
  if (off) b.setAttribute('aria-disabled', 'true');
  const who = el('span', 'voters');
  for (const p of s.players.values()) {
    if (p.vote !== k || !p.connected) continue;
    const d = el('i', 'dp');
    setDp(d, p.avatar);
    d.title = p.name;
    who.appendChild(d);
  }
  b.append(el('b', '', VOTE_LABEL[k]), off ? el('em', 'msn-count', `${min}+ players`) : who);
  b.addEventListener('click', () => {
    if (!room || off) { sfx.wall(); return; }
    const cur = myP();
    room.send('vote', { mode: cur && cur.vote === k ? '' : k });
    sfx.ding();
  });
  return b;
}

function mapChip(i, s, me) {
  const b = el('button', 'msn-map');
  b.type = 'button';
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String((me ? me.map : -1) === i));
  if (i >= 0) b.dataset.zone = ZONES[i].key;
  const n = [...s.players.values()].filter((p) => p.connected && p.vote && p.map === i).length;
  b.append(el('span', '', i < 0 ? 'Random map' : MAP_LABEL[i]));
  if (i >= 0 && n) b.append(el('i', 'n', String(n)));
  b.title = i < 0 ? 'Let the room pick a map' : ZONES[i].name;
  b.addEventListener('click', () => { if (room) { room.send('vote', { map: i }); sfx.ding(); } });
  return b;
}

function lobbyLine(s, me) {
  if (s.phase === 'over') return s.bo ? 'Next round soon…' : 'Back to the lobby soon…';
  if (s.phase !== 'lobby') {
    const set = s.bo ? ` · best of 3, round ${[...s.players.values()].reduce((t, p) => t + p.sw, 0) + 1}` : '';
    return `${MODES[s.mode]?.label || ''}${s.map >= 0 ? ` · ${MAP_LABEL[s.map]}` : ''}${set}${s.mode === 'coop' && s.phase === 'play' ? ` · ♻ ${s.restores} restores` : ''}`;
  }
  const vs = voters(s);
  const slow = vs.filter((p) => !p.ready).map((p) => p.name);
  if (s.startIn) return `Starting in ${s.startIn} s`;
  if (!me || !me.ready) return '';
  return `Waiting for ${slow.join(', ')}…`;
}

function showRoom() {
  showOverlay('msn');
  if (room) renderRoom(room.state);
}

function renderRoom(s) {
  if (!room || $('msn').classList.contains('hidden')) return;
  const pub = !s.code;
  $('msnCodeLabel').textContent = pub ? 'Public room' : s.code;
  $('msnCodeLabel').classList.toggle('code', !pub);
  $('msnRoomKind').textContent = pub ? '' : 'Private room ';
  $('msnCopy').hidden = pub;
  const me = myP();
  const lobby = s.phase === 'lobby' || s.phase === 'over';
  $('msnVote').hidden = !lobby;
  $('msnReady').hidden = !lobby;
  if (lobby) {
    const n = voters(s).length || 1;
    const modes = $('msnModes');
    modes.replaceChildren(...VOTES.map((k) => voteCard(k, s, me, Math.max(n, s.players.size))));
    $('msnMaps').replaceChildren(...[-1, ...ZONES.keys()].map((i) => mapChip(i, s, me)));
    $('msnModeInfo').textContent = me && me.vote ? MODE_INFO[me.vote] : '';
    const rb = $('msnReady'), on = !!me && me.ready;
    rb.textContent = on ? '✓ Ready' : 'Ready';
    rb.title = on ? 'Click to cancel' : 'Start as soon as everyone is ready';
    rb.setAttribute('aria-pressed', String(on));
    rb.classList.toggle('nag', !on && !!s.startIn);
  }
  const box = $('msnContacts');
  box.innerHTML = '';
  const mine = room.sessionId;
  const ids = [...s.players.keys()].sort((a, b) => (a === mine ? -1 : b === mine ? 1 : 0));
  for (const id of ids) box.appendChild(contact(s.players.get(id), id === mine, s));
  if (ids.length < 2) {
    const w = el('div', 'contact waiting');
    w.innerHTML = '<div class="dp"></div><div class="who"><b></b><span class="st"></span></div>';
    w.querySelector('b').textContent = 'Waiting for someone…';
    w.querySelector('.st').textContent = pub ? '' : 'Share the code';
    box.appendChild(w);
  }
  const info = $('msnInfo');
  info.textContent = lobbyLine(s, me);
  info.classList.toggle('go', s.phase === 'lobby' && !!s.startIn);
  $('msnCount').textContent = `${s.players.size}/${MATCH_MAX}`;
  renderResult(s, me);
}

// ---------- Open sea (the Play button) ----------
const FISH_NAMES = ['Bubbles', 'Glossy', 'Coral', 'Splash', 'Pixel', 'Aero', 'Drift', 'Sunny', 'Wave', 'Pearl'];
function seaName() {
  if (profile.name) return profile.name;
  let n = store.get('aquaDrift.seaName', '');
  if (!n) { n = FISH_NAMES[(Math.random() * FISH_NAMES.length) | 0] + ((Math.random() * 90 + 10) | 0); store.set('aquaDrift.seaName', n); }
  return n;
}

async function playSea() {
  const url = serverUrl();
  if (!url || room || busy) return false;
  busy = true;
  toast('Open sea', 'Diving in…', 'ach', 1.5);
  try {
    client = client || new Client(url);
    const join = client.joinOrCreate('sea', { ...joinOpts(), name: seaName() });
    room = await Promise.race([join, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 5000))]);
    bindRoom();
    lastPhase = room.state.phase || 'play';
    room.send('swim', {});
    joinChat(client, { name: seaName(), avatar: profile.avatar }, onSay);
    return true;
  } catch {
    room = null;
    return false;
  } finally { busy = false; }
}

function onSay(m) {
  const until = performance.now() + 5000;
  if (m.name === seaName()) Object.assign(G.talk, { say: m.text, sayUntil: until });
  for (const g of ghostMap.values()) if (g.name === m.name) { g.say = m.text; g.sayUntil = until; }
}

let emoteAt = 0, nudgeAt = 0;
const canEmote = () => !!room && rules().emotes && (G.state === 'play' || G.state === 'crashed');

function sendEmote(k) {
  const now = performance.now();
  if (!canEmote() || !EMOTES[k] || now - emoteAt < EMOTE_MS + 50 || (k === NUDGE_EMOTE && now - nudgeAt < NUDGE_MS)) { sfx.wall(); return; }
  emoteAt = now;
  if (k === NUDGE_EMOTE) { nudgeAt = now; sfx.nudge(); }
  Object.assign(G.talk, { emo: EMOTES[k], emoAt: now });
  room.send('emote', { k });
}

function onEmote(m) {
  const g = m && ghostMap.get(m.id);
  if (!g || !EMOTES[m.k]) return;
  g.emo = EMOTES[m.k];
  g.emoAt = performance.now();
}

function seaWatchList() {
  return [...ghostMap].filter(([, g]) => g.alive && G.ghosts.includes(g)).sort((a, b) => b[1].cam - a[1].cam).map(([id]) => id);
}

function bindSea() {
  hooks.playSea = playSea;
  hooks.seaSwim = (resume) => { if (room) room.send('swim', { resume }); };
  hooks.seaDied = () => { stopWorlds(); if (room) room.send('die'); };
  hooks.netPause = (on) => {
    if (!room || G.mode !== 'sea') return;
    const now = performance.now();
    if (on) pausedAt = now; else if (pausedAt) { pausedMs += now - pausedAt; pausedAt = 0; }
    room.send('pause', { on });
  };
  hooks.watchCam = (id) => { const g = ghostMap.get(id); return g && g.alive && G.ghosts.includes(g) ? g.cam : null; };
  hooks.watchName = (id) => { const g = ghostMap.get(id); return g ? g.name : ''; };
  hooks.watchNext = (cur) => {
    const list = seaWatchList();
    if (!list.length) { toast('Open sea', 'Nobody else is swimming right now.', 'bad', 2); return null; }
    return list[(list.indexOf(cur) + 1) % list.length];
  };
}

const marks = $('edgeMarks');
const markEls = new Map();
/** Chips at the screen edge for swimmers who are ahead of or behind your view. */
let rosterBottom = 0, rosterAt = 0, chatTop = '';
const setStyle = (m, k, v) => { if (m.style[k] !== v) m.style[k] = v; };
function updateEdgeMarks() {
  const show = G.mode === 'sea' && (G.state === 'play' || G.state === 'crashed');
  const seen = new Set();
  if (show) {
    const now = performance.now();
    if (now - rosterAt > 250) {
      rosterAt = now;
      const r = $('roster');
      rosterBottom = r && r.offsetParent ? r.getBoundingClientRect().bottom : 0;
      const top = rosterBottom && innerWidth > 600 ? (rosterBottom + 10) + 'px' : '';
      if (top && top !== chatTop) { chatTop = top; $('chat').style.top = top; }
    }
    for (const [id, g] of ghostMap) {
      if (!g.alive || !G.ghosts.includes(g)) continue;
      const sx = g.x - G.camX;
      const side = sx < -g.r ? 'l' : sx > V.VW + g.r ? 'r' : '';
      if (!side) continue;
      seen.add(id);
      let m = markEls.get(id);
      if (!m) { m = el('div', 'edge-mark'); m.append(el('span'), el('i')); marks.appendChild(m); markEls.set(id, m); }
      const cls = 'edge-mark ' + side;
      if (m.className !== cls) m.className = cls;
      const gap = Math.round(Math.abs(side === 'l' ? sx : sx - V.VW) / 10);
      const name = side === 'l' ? `← ${g.name}` : g.name, dist = side === 'l' ? `${gap} m` : `${gap} m →`;
      if (m.firstChild.textContent !== name) m.firstChild.textContent = name;
      if (m.lastChild.textContent !== dist) m.lastChild.textContent = dist;
      setStyle(m, 'left', (side === 'l' ? V.OX + 8 : V.OX + V.VW * V.S - 8) + 'px');
      let top = V.OY + Math.max(90, Math.min(560, g.y)) * V.S;
      if (side === 'l') top = Math.max(top, rosterBottom + 18);
      setStyle(m, 'top', Math.round(top) + 'px');
    }
  }
  for (const [id, m] of markEls) if (!seen.has(id)) { m.remove(); markEls.delete(id); }
}

let myRole = '';
/** The vote result rolls like a slot machine for a moment before it lands. */
let revealTimer = 0;
function reveal(mode, map, tie, bo, late) {
  const box = $('reveal');
  clearInterval(revealTimer);
  const set = (a, b) => { box.querySelector('b').textContent = a; box.querySelector('span').textContent = b; };
  const sub = [map >= 0 ? MAP_LABEL[map] : '', tie & 1 ? 'tie, coin flip' : '', bo ? 'best of 3' : ''].filter(Boolean).join(' · ');
  box.classList.remove('hidden');
  if (late) { set(VOTE_LABEL[mode], 'watching this round'); setTimeout(() => box.classList.add('hidden'), 2500); return; }
  let k = 0;
  const roll = !matchMedia('(prefers-reduced-motion: reduce)').matches && !bo;
  if (roll) {
    revealTimer = setInterval(() => {
      set(VOTE_LABEL[VOTE_MODES[k++ % VOTE_MODES.length]], '');
      if (k > 8) { clearInterval(revealTimer); set(VOTE_LABEL[mode], sub); sfx.combo(3); }
    }, 70);
  } else set(VOTE_LABEL[mode], sub);
  setTimeout(() => box.classList.add('hidden'), 3300);
}

/** Every run starts here: your own world (a round, a co-op drop-in, a dive into the open sea) or one you watch. */
function beginRun({ ms = 0, seed, zone = 0, mode, map = 0, tie = 0, bo = 0, late = false, t0 = 0, breed, role = '', score = 0, gone, slots, me = -1 }) {
  mode = mode || room.state.mode || 'royale';
  myRole = role;
  myT0 = t0 | 0;
  watchId = null;
  stopWorlds();
  netT0 = clockNow(); pausedMs = 0; clkOffs.length = 0;
  if (mode !== 'sea') {
    sentCursor = '';
    clearTrolls();
    ghostMap.clear();
    G.ghosts = [];
    feed.innerHTML = '';
    reveal(mode, map, tie, bo, late);
  }
  startNetRun(mode, seed, ms, zone, breed || myBreed(), map);
  G.me = -1;
  if (Array.isArray(slots) && slots.length) {
    G.me = me;
    initSlots(slots, ms / 1000);
  }
  if (gone) applyGone(gone);
  if (score) G.score = score;
  if (viewer()) {
    if (!shared()) Object.assign(G, { spectate: true, fishes: [], duelHold: 0 });
    introT = 6;
  } else startWorlds();
  if (shared() && !viewer()) rbStart();
  if (mode === 'sea') lastPhase = 'play';
  armed = '';
  renderArmed();
  showOverlay(null);
  goT = mode === 'sea' ? 1 : 0;
  wasAlive = true;
}

function fired(kind) {
  const b = document.querySelector(`.troll[data-k="${kind}"], .troll[data-v="${kind}"]`);
  if (b) { b.classList.remove('fired'); void b.offsetWidth; b.classList.add('fired'); }
  sfx.close();
}

function sendTroll(kind) {
  if (!room || room.state.phase !== 'play' || G.state !== 'play' || !rules().trolls || G.watching) return;
  const me = myP();
  const T = trollById(kind);
  if (!me || !T || me.charges < T.cost) { sfx.wall(); return; }
  room.send('troll', { kind });
}

function cycleTarget() {
  if (!room || G.mode !== 'royale') return;
  const me = room.state.players.get(room.sessionId);
  const i = TARGETS.findIndex((t) => t.id === (me ? me.targeting : 'random'));
  room.send('target', { mode: TARGETS[(i + 1) % TARGETS.length].id });
  sfx.ding();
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
  const tb = document.createElement('button');
  tb.className = 'troll target';
  tb.id = 'targetBtn';
  tb.title = 'Who your trolls go to';
  tb.innerHTML = '<kbd>T</kbd><span></span><span class="cost">target</span>';
  tb.addEventListener('pointerdown', (e) => { e.preventDefault(); cycleTarget(); });
  bar.appendChild(tb);
}

function rosterRow(p, mine, lead, watched) {
  const r = el('div', 'r' + (mine ? ' me' : '') + (p.alive ? '' : ' out') + (watched ? ' watched' : ''));
  const dp = el('i', 'dp');
  setDp(dp, p.avatar);
  const gap = Math.round((p.dist - lead) / 10);
  const right = G.mode === 'fvw' && p.role === 'win' ? `🪟 ${p.energy} RAM` : !p.alive && G.mode === 'sea' ? 'resting' : !p.alive ? (p.respawn > 0 ? `${Math.ceil(p.respawn)} s` : p.place && G.mode === 'royale' ? `☣ #${p.place}` : 'out')
    : G.mode === 'coop' ? `${p.air} O₂` : mine ? metres(p.dist) : gap >= 0 ? `+${gap} m` : `${gap} m`;
  const name = el('span', 'n', p.name);
  const bar = el('span', 'a');
  bar.style.setProperty('--w', (p.alive ? p.air : 0) + '%');
  r.append(dp, name, el('span', 'd', right), bar);
  return r;
}

let rosterKey = '';
function renderRoster(s, me) {
  const box = $('roster');
  const list = [...s.players].filter(([, p]) => p.role !== 'watch').sort(([, a], [, b]) => ((a.role === 'win') - (b.role === 'win')) || (b.alive - a.alive) || b.dist - a.dist);
  const alive = list.filter(([, p]) => p.alive).length;
  const clock = `${Math.floor(s.left / 60)}:${String(s.left % 60).padStart(2, '0')}`;
  const headText = s.mode === 'sea' ? `Open sea · ${alive} swimming`
    : s.mode === 'fvw' ? `⏱ ${clock} · 🐟 ${alive} swimming`
    : s.mode === 'royale'
    ? `Alive ${alive}/${list.length}${s.storm > 1.001 ? ' · faster' : ''}`
    : `Team · ♻ ${s.restores} restore${s.restores === 1 ? '' : 's'}`;
  const away = G.spectate || G.watching;
  let rows = list.slice(0, 7);
  if (!rows.some(([id]) => id === room.sessionId)) rows = [...rows.slice(0, 6), list.find(([id]) => id === room.sessionId)];
  rows = rows.filter(Boolean);
  const lead = away ? null : G.runDistance;
  const ref = (p) => lead ?? (s.players.get(watchId) || p).dist;
  const key = [headText, pingMs, ...rows.map(([id, p]) => [id, p.name, p.avatar, p.alive, p.air, p.role, p.energy, Math.ceil(p.respawn), p.place, Math.round((p.dist - ref(p)) / 10), id === watchId && away])].join('|');
  if (key === rosterKey) return;
  rosterKey = key;
  box.innerHTML = '';
  const head = el('div', 'rh', headText);
  head.appendChild(pingTag());
  box.appendChild(head);
  for (const [id, p] of rows) box.appendChild(rosterRow(p, id === room.sessionId, ref(p), id === watchId && away));
  const tb = $('targetBtn');
  if (tb && me) tb.querySelector('span').textContent = (TARGETS.find((t) => t.id === me.targeting) || TARGETS[0]).label;
}

let hudKey = '';
function updateHudDom(dt) {
  const s = room && room.state;
  const on = online() && !!s && (G.state === 'play' || G.state === 'crashed');
  hud.classList.toggle('hidden', !on);
  document.body.classList.toggle('online', online());
  document.body.classList.toggle('sea', online() && G.mode === 'sea');
  if (!on) { if (document.body.dataset.role) document.body.dataset.role = ''; return; }
  if (hud.dataset.mode !== G.mode) hud.dataset.mode = G.mode;
  const me = s.players.get(room.sessionId);
  if (!me) return;
  const role = G.mode === 'fvw' && me.role === 'win' ? 'win' : '';
  if (document.body.dataset.role !== role) document.body.dataset.role = role;
  const virus = canInfect();
  if (hud.dataset.virus !== (virus ? '1' : '')) hud.dataset.virus = virus ? '1' : '';
  if (virus) renderVirus(me);
  if (introT > 0) introT -= dt;
  const spec = $('spectate');
  const watching = myRole === 'watch';
  const showSpec = (G.spectate || G.watching) && (G.mode === 'coop' || introT > 0 || watching);
  spec.classList.toggle('hidden', !showSpec);
  if (showSpec) {
    const touch = document.body.classList.contains('touch');
    const txt = watching && G.mode === 'coop' ? 'Watching this round · you play the next one'
      : watching && G.mode === 'fvw' ? 'Watching this round · you play the next one'
      : watching ? (touch ? 'Joined mid-round · you are a virus ☣ · tap a virus to infect' : 'Joined mid-round · you are a virus ☣ · press 1–5 to infect, T to switch')
      : virus && G.mode === 'fvw' ? (touch ? 'You are Windows 🪟 · pick a pop-up, then tap where it lands' : 'You are Windows 🪟 · click to drop pop-ups and updates on the fish · T switches fish')
      : G.mode === 'fvw' ? 'Crashed · Windows got you. Cheer for the other fish!'
      : virus ? (touch ? `You're out (#${me.place}) · now you're a virus ☣ · tap a virus to infect` : `You're out (#${me.place}) · now you're a virus ☣ · press 1–5 to infect, T to switch`)
      : me.respawn > 0 ? `You crashed · restoring in ${Math.ceil(me.respawn)} s`
        : 'Out of restores · your team brings you back by beating the error dialog or catching a Restore Point';
    if (spec.textContent !== txt) spec.textContent = txt;
  }
  if ((rosterT -= dt) <= 0) { rosterT = 0.2; renderRoster(s, me); }
  const key = String(me.charges);
  if (key === hudKey) return;
  hudKey = key;
  document.querySelectorAll('#trollBar .charges i').forEach((i, k) => i.classList.toggle('on', k < me.charges));
  document.querySelectorAll('#trollBar .troll[data-k]').forEach((b) => { b.disabled = me.charges < trollById(b.dataset.k).cost; });
}

function resetCountdown() {
  countdown.classList.add('hidden');
  countdown.innerHTML = '';
  delete countdown.dataset.t;
}

function updateCountdown(dt) {
  let txt = '';
  if (G.duelHold > 0) txt = String(Math.ceil(G.duelHold));
  else if (goT < 0.7 && lastPhase !== 'over' && G.state === 'play' && !G.spectate && !G.watching) { goT += dt; txt = 'Go!'; }
  if (txt !== countdown.dataset.t) {
    countdown.dataset.t = txt;
    countdown.innerHTML = txt ? `<span>${txt}</span>` : '';
    if (txt) sfx[txt === 'Go!' ? 'launch' : 'ding']();
  }
  countdown.classList.toggle('hidden', !txt);
}

/** Fish vs Windows: Windows report who they watch and where their cursor is; fish see the cursors aimed at them. */
let cursorAt = 0, sentCursor = '';
const cursors = new Map();
function syncWindows() {
  const s = room && room.state;
  if (!s || G.mode !== 'fvw' || s.phase !== 'play') { if (G.cursors.length) G.cursors = []; cursors.clear(); return; }
  const now = performance.now();
  if (myRole === 'win') {
    const key = `${Math.round(G.camX + G.pointer.x)},${Math.round(G.pointer.y)}`;
    if (G.pointer.seen && key !== sentCursor && now - cursorAt > 80) {
      cursorAt = now; sentCursor = key;
      room.send('cursor', { x: Math.round(G.camX + G.pointer.x), y: Math.round(G.pointer.y) });
    }
    if (G.cursors.length) G.cursors = [];
    return;
  }
  const list = [];
  for (const [id, p] of s.players) {
    if (p.role !== 'win' || p.watch !== room.sessionId || !p.connected) { cursors.delete(id); continue; }
    let c = cursors.get(id);
    if (!c) { c = { x: p.cx, y: p.cy, name: p.name }; cursors.set(id, c); }
    const k = 1 - Math.exp(-(now - (c.at || now)) / 70);
    c.at = now;
    c.x += (p.cx - c.x) * k; c.y += (p.cy - c.y) * k;
    list.push(c);
  }
  G.cursors = list;
}

/** Open sea: a few seconds after you crash, the camera drifts over to someone still swimming. A/D or a drag takes over. */
function autoWatch(dt) {
  const d = G.dead;
  if (G.mode !== 'sea' || G.state !== 'crashed' || !d || d.touched || d.watch) return;
  if ((d.autoT = (d.autoT ?? 1.6) - dt) > 0) return;
  d.autoT = 1.2;
  const list = seaWatchList();
  if (!list.length) return;
  d.watch = list[(Math.random() * list.length) | 0];
  showDeadBar();
}

let pingMs = 0, pingAt = 0;
const rtts = [];
function pollPing() {
  const now = performance.now();
  if (!room || now - pingAt < (rtts.length < 4 ? 400 : 2000)) return;
  pingAt = now;
  const r = room;
  r.ping((ms) => {
    if (room !== r || !(ms >= 0)) return;
    pingMs = pingMs ? Math.round(pingMs * 0.6 + ms * 0.4) : ms;
    rtts.push(ms);
    if (rtts.length > 8) rtts.shift();
  });
}
/** Now, moved back by the trip the server's messages take to reach us (half the best recent round trip), so tick clocks match the server's. */
const oneWay = () => Math.min(200, rtts.length ? Math.min(...rtts) / 2 : 0);
const clockNow = () => performance.now() - oneWay();

/** The server's tick for our world, once a second: step our clock onto it if we fell behind (a late start, a pause) or ran well ahead. */
function onClock(m) {
  if (!m || !Number.isFinite(m.t) || view || !netOn || G.state !== 'play') return;
  netT0 -= clockFix(clkOffs, m.t + oneWay() / TICK_MS - (performance.now() - netT0 - pausedMs) / TICK_MS) * TICK_MS;
}

function pingTag() {
  const lvl = !pingMs ? 0 : pingMs < 80 ? 3 : pingMs < 160 ? 2 : 1;
  const t = el('span', `ping p${lvl}`);
  t.title = 'Round trip to the game server';
  t.append(el('i'), el('i'), el('i'), el('b', '', pingMs ? `${pingMs} ms` : '…'));
  return t;
}

const pauseBtn = $('pauseBtn');
export function updateSession(dt) {
  pollPing();
  const shared = online() && G.mode !== 'sea';
  if (pauseBtn.title !== (shared ? 'Leave round (Esc)' : 'Pause (P)')) {
    pauseBtn.title = shared ? 'Leave round (Esc)' : 'Pause (P)';
    pauseBtn.setAttribute('aria-label', shared ? 'Leave round' : 'Pause game');
  }
  if (!online()) {
    askLeave(null);
    if (markEls.size) updateEdgeMarks();
    if (!hud.classList.contains('hidden')) { hud.classList.add('hidden'); document.body.classList.remove('online'); }
    return;
  }
  if (G.mode !== 'sea') updateCountdown(dt);
  interpolateGhosts(dt);
  updateEdgeMarks();
  syncWindows();
  syncFile();
  autoWatch(dt);
  updateHudDom(dt);
}

/** Opens or closes the leave-round box; returns whether it was open. */
function askLeave(on = true) {
  const box = $('leaveAsk'), open = !box.classList.contains('hidden');
  if (!on && !open) return false;
  if (!on && box.contains(document.activeElement)) document.activeElement.blur();
  box.classList.toggle('hidden', !on);
  if (on) $('leaveNo').focus({ preventScroll: true });
  return open;
}

function endSession(msg) {
  const inRun = online();
  if (G.mode === 'sea') {
    room = null;
    leaveChat();
    stopWorlds();
    ghostMap.clear();
    G.ghosts = [];
    toMenu();
    toast('Open sea', 'Lost the connection to the open sea.', 'bad', 4);
    return;
  }
  room = null;
  stopWorlds();
  ghostMap.clear();
  G.ghosts = [];
  clearTrolls();
  resetCountdown();
  if (inRun) { G.state = 'crashed'; toMenu(); }
  openMessenger();
  if (msg) status(msg);
}

/** Leave the room but stay in Messenger, back at the quick match / private room choice. */
async function leaveRoom() {
  await leaveSession();
  openMessenger();
}

export async function leaveSession() {
  stopWorlds();
  leaveChat();
  if (room) {
    leaving = true;
    const r = room;
    room = null;
    try { await r.leave(true); } catch { /* already gone */ }
  }
  ghostMap.clear();
  G.ghosts = [];
  clearTrolls();
  resetCountdown();
  if (online()) { G.state = 'crashed'; toMenu(); }
  else showOverlay('menu');
}

export function bindSession() {
  hooks.netUi = netUi;
  hooks.askLeave = askLeave;
  $('leaveNo').addEventListener('click', () => askLeave(false));
  $('leaveYes').addEventListener('click', () => { askLeave(false); leaveRoom(); });
  pollOnline();
  setInterval(() => { if (!document.hidden && (G.state === 'menu' || !$('msn').classList.contains('hidden'))) pollOnline(); }, 8000);
  bindSea();
  bindChat();
  buildTrollBar();
  buildVirusBar();
  $('duelBtn').addEventListener('click', () => openMessenger());
  $('game').addEventListener('pointerup', () => { if (armed) sendVirus(armed); });
  $('msnQuick').addEventListener('click', () => connect('quick'));
  $('msnCreate').addEventListener('click', () => connect('create'));
  const joinCode = (input) => (e) => {
    e.preventDefault();
    const code = input.value.trim();
    if (code.length !== CODE_LEN) { status(`Room codes have ${CODE_LEN} letters.`); return; }
    connect('join', code);
  };
  $('msnJoinForm').addEventListener('submit', joinCode($('msnCode')));
  $('msnForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('msnInput');
    if (room && inp.value.trim()) room.send('chat', { text: inp.value });
    inp.value = '';
  });
  $('msnNudge').addEventListener('click', () => { if (room) room.send('nudge'); });
  $('msnReady').addEventListener('click', () => { const me = myP(); if (room && me) { room.send('ready', { on: !me.ready }); sfx.ding(); } });
  $('msnLeave').addEventListener('click', leaveRoom);
  $('msnClose').addEventListener('click', () => {
    if (room && rules().spectate && room.state.phase === 'play') showOverlay(null);
    else leaveSession();
  });
  $('msnCopy').addEventListener('click', async () => {
    const link = `${location.origin}${location.pathname}?room=${room ? room.state.code : ''}`;
    try { await navigator.clipboard.writeText(link); status('Invite link copied.', true); } catch { status(link, true); }
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.target instanceof HTMLInputElement || !canEmote()) return;
    const k = '123456'.indexOf(e.key);
    if (k >= 0) { sendEmote(k); e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true });
  for (const [k, emo] of EMOTES.entries()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'emote';
    b.textContent = emo;
    b.title = (k === NUDGE_EMOTE ? 'Nudge swimmers near you' : 'Emote') + ` (${k + 1})`;
    b.tabIndex = -1;
    b.addEventListener('pointerdown', (e) => e.preventDefault());
    b.addEventListener('click', () => sendEmote(k));
    $('emoteBar').appendChild(b);
  }
  window.addEventListener('keydown', (e) => {
    if (!online() || G.mode === 'sea' || e.target instanceof HTMLInputElement) return;
    if (e.key === 'Escape' && fileOpen()) { declineFile(); e.stopImmediatePropagation(); return; }
    if (e.repeat) return;
    const i = '12345'.indexOf(e.key);
    if (e.key === 'Escape' && armed) { armed = ''; renderArmed(); e.stopImmediatePropagation(); return; }
    const virus = canInfect();
    if (i >= 0 && virus && VIRUS[i]) { sendVirus(VIRUS[i].id); e.preventDefault(); }
    else if (i >= 0 && !virus && TROLLS[i]) { sendTroll(TROLLS[i].id); e.preventDefault(); }
    if (e.key === 't' || e.key === 'T') { if (virus) cycleWatch(); else cycleTarget(); e.preventDefault(); }
  }, { capture: true });
}

export const debugRoom = () => room;

export function pendingRoomCode() {
  const c = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  return c.length === CODE_LEN && [...c].every((ch) => CODE_CHARS.includes(ch)) ? c : '';
}
