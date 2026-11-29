import * as web2 from './web2.js';
import { G, hooks, shared, slotOf } from './state.js';
import { V, canvas, resizeView, reportFrame, onViewChange } from './view.js';
import { loadAssets } from './assets.js';
import { initAudio, prepareAudio, updateAudio, isMuted, useOwnMusic, musicReady } from './audio.js';
import { update, stroke, sampleInput, useAbility } from './game.js';
import { bindFishPicker, updateAbilityButton, cycleFish } from './fishpick.js';
import { SIM_DT } from '../shared/run.js';
import { initRenderer, resizeRenderer, draw } from './render/index.js';
import { app, layers } from './render/stage.js';
import { bindInput } from './input.js';
import { bindUi, showOverlay, syncCssVars, updateHud, refreshMenu, runBoot, setSoundButtons, openSettings } from './ui.js';
import { say } from './narrator.js';
import { triggerEvent, WINUPD } from './events.js';
import { applyPower } from './powers.js';
import {
  startGame, restartRun, restoreRun, crash, slotDown, toMenu, togglePause, toggleMute, closeDialogs, modalOpen, watchNext,
} from './flow.js';
import { clamp, store } from './util.js';
import { UPDATE } from './config.js';
import { zoneByIdx } from './level.js';
import { bindSession, updateSession, openMessenger, pendingRoomCode, netBeforeTick, netAfterTick, netWant, debugRoom, leaveSession } from './net/session.js';
import { toast, dropMenuToasts } from './toast.js';
import { glassBurst, takeHitStop } from './effects.js';
import { bindScreensaver } from './screensaver.js';
import { bindGadgets, bindDesktop } from './gadgets.js';
import { bindDeadBar } from './deadbar.js';
import { bindAirFly } from './airfly.js';
import { updateTips } from './tips.js';
import { bindSnip, snip } from './snip.js';
import { bindPersonalize } from './personalize.js';
import { bindScores } from './scores.js';
import { bindBin } from './recycle.js';
import { bindMail } from './mail.js';
import { bindWinFx } from './winfx.js';
import { bindIE } from './iexplore.js';
import { bindSystem } from './system.js';
import { bindTaskMgr } from './taskmgr.js';
import { bindGallery } from './gallery.js';
import { bindSticky } from './sticky.js';
import { bindFeed } from './feedback.js';
import { bindHelp } from './help.js';
import { bindNote, openNote } from './notepad.js';
import { bindCal } from './calendar.js';
import { bindBubbleWrap } from './bubblewrap.js';
import { bindGamepad, pollPad } from './gamepad.js';

hooks.crash = crash;
hooks.slotDown = slotDown;

let rendererReady = false;
function resize() {
  resizeView();
  syncCssVars();
  if (rendererReady) resizeRenderer();
  G.paddle.x = clamp(G.paddle.x, 36, V.VW - 36 - G.paddle.w);
}
window.addEventListener('resize', resize);
onViewChange(() => rendererReady && resizeRenderer());
resize();
G.paddle.x = V.VW / 2 - G.paddle.w / 2;

let skipBoot = () => {};
const handlers = {
  start: startGame, restart: restartRun, restore: restoreRun, watch: watchNext, toggleMute, togglePause,
  toMenu: () => (G.mode === 'sea' ? leaveSession() : toMenu()),
  stroke, ability: useAbility, initAudio, useOwnMusic, closeDialogs, modalOpen, skipBoot: () => skipBoot(), snip, cycleFish,
};
bindInput(handlers);
bindUi(handlers);
bindSession();
bindFishPicker(handlers);
bindDeadBar(handlers);
bindAirFly();
bindScreensaver();
bindGadgets();
bindSnip();
bindPersonalize();
bindScores();
bindBin();
bindMail();
bindWinFx();
bindIE();
bindSystem(openSettings);
bindTaskMgr(togglePause);
bindGallery();
bindSticky(modalOpen);
bindFeed();
bindHelp(modalOpen);
bindNote();
bindCal();
bindBubbleWrap();
bindGamepad();
bindDesktop(handlers);
{
  const howto = document.getElementById('howto'), btn = document.getElementById('howtoBtn');
  const setHowto = (open) => { howto.classList.toggle('hidden', !open); btn.setAttribute('aria-expanded', String(open)); };
  setHowto(!G.best);
  btn.addEventListener('click', () => setHowto(howto.classList.contains('hidden')));
}
{
  const goFull = () => {
    const el = document.documentElement;
    if (document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
  };
  document.getElementById('fullBtn').addEventListener('click', goFull);
  for (const id of ['playBtn', 'duelBtn']) document.getElementById(id).addEventListener('click', () => { if (document.body.classList.contains('touch')) goFull(); });
  const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
  portrait.addEventListener('change', () => { if (portrait.matches && G.state === 'play' && G.mode === 'solo') togglePause(); });
}
setSoundButtons(isMuted());
refreshMenu();

const ready = Promise.all([loadAssets().then(() => { if (rendererReady) resizeRenderer(true); }), musicReady(), initRenderer(canvas).then(() => { rendererReady = true; }, (err) => {
  document.getElementById('bootLine').textContent = 'Could not start WebGL: ' + err.message;
  throw err;
})]);
showOverlay('boot');
setTimeout(prepareAudio, 300);
skipBoot = runBoot(ready, () => {
  G.state = 'menu';
  const code = pendingRoomCode();
  if (code) { openMessenger(code); return; }
  showOverlay('menu');
  say('menu');
  const seen = store.get('aquaDrift.seenVer', null);
  if (seen === UPDATE.v) return;
  store.set('aquaDrift.seenVer', UPDATE.v);
  if (seen !== null || G.best > 0) {
    setTimeout(() => {
      const el = toast('Updates were installed', UPDATE.notes, 'balloon', 11, '🛡️');
      if (!el) return;
      el.dataset.menu = '1';
      el.classList.add('clicky');
      el.addEventListener('click', () => { el.remove(); if (G.state === 'menu' && !modalOpen()) openNote(true); });
    }, 1800);
  }
});

const musicTrack = () => (!G.level || G.state === 'menu' || G.state === 'boot' ? 'menu' : zoneByIdx(G.zoneIdx).key);

// ---------- Loop ----------
let last = performance.now(), acc = 0;
const prev = { cam: 0, px: 0, fx: 0, fy: 0, f: null };
const matePrev = new Map();

function tick() {
  G.in = sampleInput();
  netBeforeTick();
  const f = G.fishes[0];
  Object.assign(prev, { cam: G.camX, px: G.paddle.x, f, fx: f ? f.x : 0, fy: f ? f.y : 0 });
  matePrev.clear();
  if (shared()) for (const s of G.slots) { const L = slotOf(s); matePrev.set(L.paddle, [L.paddle.x, 0]); for (const g of L.fishes) matePrev.set(g, [g.x, g.y]); }
  update(SIM_DT);
  netAfterTick();
}

/** Draw between the last two ticks so 120/144 Hz screens stay smooth. */
function drawSmooth(a, dt) {
  const f = G.fishes[0];
  const real = { cam: G.camX, px: G.paddle.x, fx: f ? f.x : 0, fy: f ? f.y : 0 };
  const near = f && f === prev.f && Math.abs(f.x - prev.fx) < 60 && Math.abs(f.y - prev.fy) < 60;
  const moved = [];
  if (G.state === 'play' && Math.abs(G.camX - prev.cam) < 40) {
    G.camX = prev.cam + (real.cam - prev.cam) * a;
    G.paddle.x = prev.px + (real.px - prev.px) * a;
    if (near) { f.x = prev.fx + (real.fx - prev.fx) * a; f.y = prev.fy + (real.fy - prev.fy) * a; }
    // Teammates' fish and thumbs too, or they step at 60 Hz on faster screens.
    if (shared()) for (const s of G.slots) {
      const L = slotOf(s);
      for (const o of [L.paddle, ...L.fishes]) {
        const p = matePrev.get(o);
        if (!p || o === f || o === G.paddle || Math.abs(o.x - p[0]) > 60 || (o.y !== undefined && Math.abs(o.y - p[1]) > 60)) continue;
        moved.push([o, o.x, o.y]);
        o.x = p[0] + (o.x - p[0]) * a;
        if (o.y !== undefined) o.y = p[1] + (o.y - p[1]) * a;
      }
    }
  }
  const n = G.net;
  if (f && (n.dx || n.dy)) {
    const k = Math.exp(-dt * 12);
    n.dx = Math.abs(n.dx) > 300 ? 0 : (n.dx || 0) * k;
    n.dy = Math.abs(n.dy) > 300 ? 0 : (n.dy || 0) * k;
    f.x += n.dx; f.y += n.dy;
  }
  draw();
  for (const [o, x, y] of moved) { o.x = x; if (y !== undefined) o.y = y; }
  G.camX = real.cam; G.paddle.x = real.px;
  if (f) { f.x = real.fx; f.y = real.fy; }
}

let titleAt = 0;
/** The browser tab plays along: frozen, updating, gasping, or a boss that stopped working. */
function tabTitle(now, pct) {
  if (now - titleAt < 500) return;
  titleAt = now;
  const playing = G.state === 'play' && !G.spectate && !G.watching;
  const t = !playing ? 'Aqua Drift'
      : G.nr && G.nr.phase === 'frozen' ? 'fish.exe (Not Responding)'
        : pct >= 0 ? `Configuring updates ${pct}% · Aqua Drift`
          : G.boss && G.boss.B ? `${G.boss.B.title} has stopped working`
            : G.air < 0.2 ? `${Math.round(G.air * 100)} O₂ · Aqua Drift` : 'Aqua Drift';
  if (document.title !== t) document.title = t;
}

document.addEventListener('visibilitychange', () => {
  titleAt = 0;
  if (document.hidden && (G.state === 'play' || G.state === 'paused') && !G.spectate && !G.watching) document.title = 'Your fish is holding its breath…';
});

let wasBasic = false, wasFlip = false, wasOc = false, updPct = -1, wasPlay = false;
const winUpd = document.getElementById('winUpd');
function frame(now) {
  const raw = (now - last) / 1000;
  last = now;
  pollPad();
  reportFrame(raw);
  const want = netWant(now);
  let alpha;
  if (want >= 0) {
    const gap = want - G.tick;
    if (gap > 90) G.replay = true;
    for (let n = 0; n < 12 && G.tick + 1 <= want && G.state === 'play'; n++) tick();
    G.replay = false;
    acc = 0;
    alpha = Math.max(0, Math.min(1, want - G.tick));
  } else if (G.state !== 'paused' && takeHitStop(raw)) alpha = acc / SIM_DT;
  else if (G.state !== 'paused') {
    acc = Math.min(acc + raw, 0.25);
    while (acc >= SIM_DT) { acc -= SIM_DT; tick(); }
    alpha = acc / SIM_DT;
  } else { acc = 0; alpha = 1; }
  updateAudio(G.state === 'paused' || G.state === 'crashed', musicTrack(), G.state === 'play' && G.level ? zoneByIdx(G.zoneIdx).key : null,
    G.state === 'play' && !G.spectate && !G.watching && G.air < 0.25 ? 1 - G.air / 0.25 : 0);
  if (G.state === 'play') updateHud();
  if (G.state === 'play' && !wasPlay) dropMenuToasts();
  wasPlay = G.state === 'play';
  const basic = (G.state === 'play' || G.state === 'paused') && !G.spectate && G.basic > 0;
  if (basic !== wasBasic) document.body.classList.toggle('basic', (wasBasic = basic));
  const flip = G.state === 'play' && !G.spectate && G.fx.flip > 0;
  if (flip !== wasFlip) document.body.classList.toggle('fxflip', (wasFlip = flip));
  const oc = G.state === 'play' && !G.spectate && G.fx.overclock > 0;
  if (oc !== wasOc) document.body.classList.toggle('fxoc', (wasOc = oc));
  const pct = (G.state === 'play' || G.state === 'paused') && !G.spectate && G.winupd > 0 ? Math.min(100, Math.round((1 - G.winupd / WINUPD) * 100)) : -1;
  if (pct !== updPct) {
    winUpd.classList.toggle('hidden', pct < 0);
    if (pct >= 0) winUpd.querySelector('p').innerText = `Configuring updates: stage ${pct < 34 ? 1 : pct < 67 ? 2 : 3} of 3\n${pct}% complete\nDo not turn off your fish.`;
    updPct = pct;
  }
  tabTitle(now, pct);
  updateAbilityButton();
  updateTips();
  updateSession(raw);
  if (rendererReady) drawSmooth(alpha, raw);
  requestAnimationFrame(frame);
}
requestAnimationFrame((n) => { last = n; frame(n); });

// Test hook (only with ?debug in the URL).
if (/[?&]debug\b/.test(location.search)) {
  window.__aqua = { G, V, app, layers, room: debugRoom, menu: toMenu, trigger: triggerEvent, power: (k) => applyPower(k, G.camX + V.VW / 2, 300), web2, toast, glassBurst };
}
