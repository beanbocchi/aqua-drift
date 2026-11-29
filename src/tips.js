// The narrator teaches the game after a death: a tip noticed during the run, never once
// you have shown you know it, at most twice per tip.
import { G, breed } from './state.js';
import { V } from './view.js';
import { PADDLE_Y } from './config.js';
import { store } from './util.js';
import { canAfford } from './ability.js';
import { airFx } from './airfly.js';
import { settings } from './settings.js';

const KEY = 'aquaDrift.tips';
const GAP = 50000, PER_RUN = 2, MAX_SHOWS = 2;
const S = store.get(KEY, { shown: {}, learned: {}, lastRunFell: false });
const save = () => store.set(KEY, S);
const touch = () => document.body.classList.contains('touch');
const E = () => (touch() ? 'tap the fish button' : 'press Space');
const PARRY = () => (touch() ? 'tap' : 'click');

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
    () => `when an error orb lands on the scrollbar, ${PARRY()} right then. you send it back. with interest.`,
    () => `${PARRY()} just as an orb hits the scrollbar. it is called a parry. it is called being good at this.`,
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
/** A tip noticed during the run, said after the next death: the buddy only shitposts while you play. */
let pending = '';
let bounces = 0, prevVy = 0, lowSince = 0, poorSince = 0, wasOn = 0, fall = null;
const spent = [], missed = [], gone = new WeakSet();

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
  if (G.abOn > 0 && !(wasOn > 0)) spent.push([now, breed().cost || 0]);
  wasOn = G.abOn;
  for (const c of G.level.capsules) if (c.air && !c.dead && c.y > PADDLE_Y + 30 && !gone.has(c)) { gone.add(c); missed.push(now); }
  if (f && f.vy > 0 && f.y > PADDLE_Y - 150 && f.y < PADDLE_Y + 24) {
    const P = G.paddle, x = f.x - G.camX;
    fall = { px: Math.round(Math.max(0, P.x - x - f.r, x - f.r - (P.x + P.w))), nr: G.nr.phase === 'frozen', tiny: G.fx.tiny > 0 };
  } else if (f && f.vy < 0) fall = null;
  lowSince = G.air < 0.2 ? lowSince || now : 0;
  poorSince = breed().cost && G.abT <= 0 && !canAfford() ? poorSince || now : 0;
}

const ORDER = ['fall', 'lowair', 'o2', 'parry', 'nr', 'close', 'ability', 'cost', 'capsule', 'cut', 'pearl'];

export function updateTips() {
  if (G.state !== 'play' || G.spectate || G.replay || !G.level || !settings.narrator) return;
  const now = performance.now();
  if (runKey !== G.level) { runKey = G.level; runStart = now; perRun = 0; bounces = 0; prevVy = 0; spent.length = 0; missed.length = 0; fall = null; }
  watch();
  if (perRun >= PER_RUN || now - runStart < 8000) return;
  const k = ORDER.find((t) => (t === 'fall' || t === 'lowair' || now - lastTip > GAP) && want(t));
  if (!k) return;
  lastTip = now; perRun++;
  pending = k;
}

function pendingNote() {
  const k = pending;
  pending = '';
  if (!k) return null;
  const n = S.shown[k] || 0;
  const takes = TIPS[k];
  const start = S.first?.[k] ?? Math.floor(Math.random() * takes.length);
  S.first = { ...S.first, [k]: start };
  const line = takes[(start + n) % takes.length];
  S.shown[k] = n + 1;
  if (k === 'fall') S.lastRunFell = false;
  return { why: true, text: typeof line === 'function' ? line() : line, pic: k };
}

// ---------- Why did I die ----------
// Each cause: a picture and a few takes. Lines rotate so the same one never shows twice in a row.
const WHY = {
  airAbility: { pic: 'cost', takes: [
    'You spent {n} O₂ on abilities in the last 25 seconds. Your fish breathes that, you know.',
    'Cause of death: ability spam. {n} O₂ went into special moves. Worth it? Probably.',
    'Abilities cost air. You spent {n} O₂ on them. The fish would like a word.',
  ] },
  airMissed: { pic: 'o2', takes: [
    '{n} O₂ bubbles fell right past your scrollbar. They were free.',
    'You let {n} O₂ bubbles go. Somewhere, they are still falling.',
    '{n} O₂ bubbles reached the bottom of the screen. Your fish did not.',
  ] },
  airIdle: { pic: 'pearl', takes: [
    'Air also comes from breaking glass, pop-ups and pearls. Your fish did none of that for a while.',
    'Your fish ran out of air while sightseeing. Break more glass, it gives air.',
    'Air drains faster in later zones. Keep breaking things, it is good for you here.',
  ] },
  fallNr: { pic: 'frozen', takes: [
    'The scrollbar was Not Responding when the fish landed. That one was not your fault. Mostly.',
    'Cause of death: Windows. The scrollbar froze at the worst moment, as tradition demands.',
  ] },
  fallTiny: { pic: 'tiny', takes: [
    'You were using a tiny scrollbar. Some capsules are scams. That was one of them.',
    'The shrink capsule got you. Not every glowing thing is a gift.',
  ] },
  fallClose: { pic: 'fall', takes: [
    'Missed by {n} pixels. So close. That is the whole game, unfortunately.',
    '{n} pixels. The fish missed the scrollbar by {n} pixels. Frame this one.',
    'Off by {n} pixels. Next time lead the bubble a little, it keeps moving sideways.',
  ] },
  fallFar: { pic: 'fall', takes: [
    'The scrollbar was {n} pixels away. Pro tip: it does not come to you.',
    'You were on the other side of the screen. Bold. Watch where the fish is going, not where it is.',
    '{n} pixels away. Move the scrollbar early, while the bubble is still high up.',
  ] },
};

const PRO = [
  { pic: 'cut', text: () => 'Pro tip: slide the scrollbar as the bubble lands and it curves that way. Aim with it.' },
  { pic: 'close', text: () => 'Pro tip: hit the red X on a pop-up and it closes in one hit.' },
  { pic: 'ability', text: () => `Pro tip: ${E()} uses your fish's ability. The white line in the scrollbar shows what it costs.` },
  { pic: 'parry', text: () => `Pro tip: in a boss fight, ${PARRY()} as an orb lands to send it back.` },
  { pic: 'nr', text: () => 'Pro tip: hit a boss dialog a few times in a row. Frozen dialogs take extra damage.' },
  { pic: 'capsule', text: () => 'Pro tip: catch capsules with the scrollbar. Most help. Read the label first.' },
  { pic: 'pearl', text: () => 'Pro tip: pearls and broken glass both refill your air.' },
  { pic: null, text: () => 'Pro tip: while it rains, your air lasts twice as long.' },
  { pic: null, text: () => 'Pro tip: different fish, different lungs. Try another fish from the menu.' },
  { pic: null, text: () => 'Pro tip: every zone hides an Aqua Orb inside the glass.' },
  { pic: null, text: () => 'Pro tip: do not die. You are welcome.' },
];

function diagnose(reason) {
  const now = performance.now();
  if (reason === 'air') {
    const used = spent.filter(([t]) => now - t < 25000).reduce((a, [, c]) => a + c, 0);
    if (used >= 0.3) return ['airAbility', Math.round(used * 100)];
    const n = missed.filter((t) => now - t < 40000).length;
    if (n >= 2) return ['airMissed', n];
    return ['airIdle', 0];
  }
  if (!fall) return null;
  if (fall.nr) return ['fallNr', 0];
  if (fall.tiny) return ['fallTiny', 0];
  if (fall.px > 0 && fall.px < 50) return ['fallClose', fall.px];
  if (fall.px > 260) return ['fallFar', fall.px];
  return null;
}

/** On death: why it happened, or a pro tip. { why, text, pic } */
export function deathNote(reason) {
  const d = diagnose(reason);
  let note = d ? null : pendingNote();
  pending = '';
  S.lastRunFell = reason !== 'air' && !d && G.runDistance < 2500;
  S.deaths = (S.deaths || 0) + 1;
  if (d) {
    const [k, n] = d, W = WHY[k];
    const i = (S.why?.[k] || 0) % W.takes.length;
    S.why = { ...S.why, [k]: i + 1 };
    note = { why: true, text: W.takes[i].replaceAll('{n}', n), pic: W.pic };
  } else if (!note) {
    const i = (S.pro || 0) % PRO.length;
    S.pro = i + 1;
    note = { why: false, text: PRO[i].text(), pic: PRO[i].pic };
  }
  save();
  return note;
}
