// The narrator teaches the game now and then: only when a tip is useful right now, never once
// you have shown you know it, at most twice per tip, two per run, with a long gap between them.
import { G, breed } from './state.js';
import { V } from './view.js';
import { PADDLE_Y } from './config.js';
import { store } from './util.js';
import { canAfford } from './ability.js';
import { airFx } from './airfly.js';
import { tipSay, talking } from './narrator.js';
import { settings } from './settings.js';

const KEY = 'aquaDrift.tips';
const GAP = 50000, PER_RUN = 2, MAX_SHOWS = 2;
const S = store.get(KEY, { shown: {}, learned: {}, lastRunFell: false });
const save = () => store.set(KEY, S);
const touch = () => document.body.classList.contains('touch');
const E = () => (touch() ? 'tap the fish button' : 'press E');
const SPACE = () => (touch() ? 'tap' : 'press space');

/** Each tip: a few takes in the buddy's voice; a player sees at most two of them, never the same one twice. */
const TIPS = {
  o2: [
    'see that O₂ bubble? catch it with the scrollbar. fish breathe air, not vibes.',
    'fun fact: your fish needs oxygen. the O₂ bubble goes in the scrollbar. the scrollbar is the long glossy thing.',
    'catch the O₂ bubble or your fish becomes a very wet screensaver.',
  ],
  lowair: [
    'the screen is turning red. that is not a theme. that is your air.',
    'hear that heartbeat? that is your fish. it would like some O₂ please.',
    'the water in the scrollbar is your air. it is almost empty. just saying.',
  ],
  ability: [
    () => `your fish has a special move, you know. ${E()}. it costs a bit of air, so does living.`,
    () => `${E()}. that is the whole tip. i have been waiting so long to say it.`,
    () => `the white line in the scrollbar is what your move costs. you can afford it. ${E()}, live a little.`,
  ],
  cost: [
    'the red line in the scrollbar is how much air your move needs. you are under it. so, no.',
    'your fish cannot afford its own ability. fill the water past the red line first. welcome to 2008.',
  ],
  cut: [
    'slide the scrollbar as the bubble lands and it curves. physics, but glossy.',
    'still hitting it dead flat? swipe on impact. it spins. people will think you meant it.',
    'pro move: move the scrollbar while you hit. the bubble curves the way you swiped.',
  ],
  parry: [
    () => `when an error orb lands on the scrollbar, ${SPACE()} right then. you send it back. with interest.`,
    () => `${SPACE()} just as an orb hits the scrollbar. it is called a parry. it is called being good at this.`,
  ],
  nr: [
    'hit the dialog a few times in a row and it stops responding. frozen windows take extra damage. just like real life.',
    'keep hitting it. windows 7 froze under pressure, and so does this boss.',
  ],
  close: [
    'hit the red X on that pop-up and it closes in one hit. the red one. yes, that one.',
    'you can break the ad the slow way, or hit its close button like a civilised person.',
  ],
  capsule: [
    'catch the glowing capsules with the scrollbar. most of them help. some are scams. like the 2000s.',
    'free stuff is falling. catch it with the scrollbar. what could possibly go wrong.',
  ],
  pearl: [
    'pearls give you air too. shiny and useful, unlike my seven toolbars.',
    'swim through the pearls. they are air. do not ask how.',
  ],
  fall: [
    'quick reminder: the scrollbar goes under the fish. that is the whole game, honestly.',
    'last time the fish fell through. you catch it with the scrollbar. i believe in you. a little.',
    'fish.exe fell off the screen. move the scrollbar under it this time. you got this. probably.',
  ],
};

let runStart = 0, lastTip = -GAP, perRun = 0, runKey = null;
let bounces = 0, prevVy = 0, lowSince = 0, poorSince = 0;

const learn = (k) => { if (!S.learned[k]) { S.learned[k] = true; save(); } };
const onScreen = (x) => x > G.camX - 20 && x < G.camX + V.VW + 20;

function want(k) {
  if (S.learned[k] || (S.shown[k] || 0) >= MAX_SHOWS) return false;
  const f = G.fishes[0], now = performance.now();
  switch (k) {
    case 'fall': return S.lastRunFell && now - runStart < 16000;
    case 'lowair': return lowSince && now - lowSince > 1500;
    case 'o2': return G.air < 0.55 && G.level.capsules.some((c) => c.air && !c.dead && onScreen(c.dx ?? c.x) && c.y < PADDLE_Y - 200);
    case 'ability': return breed().cost && now - runStart > 25000 && G.abT <= 0 && canAfford() && G.air > 0.5;
    case 'cost': return breed().cost && G.abT <= 0 && poorSince && now - poorSince > 15000;
    case 'cut': return bounces >= 10;
    case 'parry': return !!G.boss && G.bossOrbs.some((b) => !b.ref && b.y > PADDLE_Y - 220 && b.y < PADDLE_Y - 80);
    case 'nr': return !!G.boss && G.boss.t > 12 && !(G.boss.nrT > 0);
    case 'close': return G.level.obs.some((o) => o.type === 'popup' && !o.kid && !o.scan && !o.upd && !o.dead && onScreen(o.x + o.w / 2)) && f && f.vy < 0;
    case 'capsule': return G.level.capsules.some((c) => !c.air && !c.dead && onScreen(c.dx ?? c.x) && c.y < PADDLE_Y - 220);
    case 'pearl': return G.air < 0.45 && G.level.pearls.some((p) => !p.taken && onScreen(p.x));
    default: return false;
  }
}

/** What the player just did teaches the tip for good. */
function watch() {
  const f = G.fishes[0], now = performance.now();
  if (G.abOn > 0) learn('ability');
  if (G.boss?.nrT > 0) learn('nr');
  if (G.bossOrbs.some((b) => b.ref)) learn('parry');
  if (airFx.caught >= 3) learn('o2');
  if (G.runDistance > 6000) learn('fall');
  if (f) {
    if (prevVy > 0 && f.vy < 0 && f.y > PADDLE_Y - 80) {
      if (Math.abs(f.spin || 0) > 0.1) { S.cuts = (S.cuts || 0) + 1; bounces = 0; if (S.cuts >= 3) learn('cut'); } else bounces++;
    }
    prevVy = f.vy;
  }
  lowSince = G.air < 0.2 ? lowSince || now : 0;
  poorSince = breed().cost && G.abT <= 0 && !canAfford() ? poorSince || now : 0;
}

const ORDER = ['fall', 'lowair', 'o2', 'parry', 'nr', 'close', 'ability', 'cost', 'capsule', 'cut', 'pearl'];

export function updateTips() {
  if (G.state === 'crashed' && G.dead && runKey !== 'dead') {
    runKey = 'dead';
    S.lastRunFell = G.dead.reason !== 'air' && G.dead.metres < 250;
    save();
  }
  if (G.state !== 'play' || G.spectate || G.replay || !G.level || !settings.narrator) return;
  const now = performance.now();
  if (runKey !== G.level) { runKey = G.level; runStart = now; perRun = 0; bounces = 0; prevVy = 0; }
  watch();
  if (perRun >= PER_RUN || talking() || now - runStart < 8000) return;
  const k = ORDER.find((t) => (t === 'fall' || t === 'lowair' || now - lastTip > GAP) && want(t));
  if (!k) return;
  const n = S.shown[k] || 0;
  const takes = TIPS[k];
  const start = S.first?.[k] ?? Math.floor(Math.random() * takes.length);
  S.first = { ...S.first, [k]: start };
  const line = takes[(start + n) % takes.length];
  S.shown[k] = n + 1;
  if (k === 'fall') S.lastRunFell = false;
  save();
  lastTip = now; perRun++;
  tipSay(typeof line === 'function' ? line() : line, k);
}
