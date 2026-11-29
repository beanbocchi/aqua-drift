// Fish class picker (menu and Messenger lobby) and the in-game ability button.
import { FISH, FISH_IDS, CORE_IDS, FISH_IMG } from './config.js';
import { G, breed } from './state.js';
import { myBreed } from './flow.js';
import { sendBreed } from './net/session.js';
import { store, clamp, o2 } from './util.js';
import { canAfford } from './ability.js';
import { startDemo, stopDemo } from './fishdemo.js';

const src = (id) => `assets/${FISH_IMG[id]}.png`;
const pickers = () => document.querySelectorAll('.fish-pick');
/** The menu picker is for solo runs: only the core fish. The Messenger lobby (compact) shows the co-op support fish too. */
const rosterOf = (box) => (box.classList.contains('compact') ? FISH_IDS : CORE_IDS);
const lobbyOpen = () => !document.getElementById('msn').classList.contains('hidden');

const infoHtml = (F) => `<div class="fi-ab"><kbd>Space</kbd><b>${F.abName}</b> ${F.abDesc} <i>${o2(F.cost)}</i></div>
  <p class="fi-blurb">${F.blurb}</p>`;

/** Hover (or keyboard focus) on a fish card shows what that fish does, in a Win7 tooltip. */
let tip = null, tipId = '', tipHide = 0;
function showTip(card, id, ms = 0) {
  if (!card) return;
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'fishTip';
    tip.className = 'fish-tip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
  }
  const F = FISH[id];
  tipId = id;
  tip.innerHTML = `<div class="fi-head"><b>${F.name}</b><span>${F.role}</span>${F.team ? '<em>Co-op</em>' : ''}</div>${infoHtml(F)}`;
  const demo = startDemo(id);
  if (demo) tip.querySelector('.fi-head').after(demo);
  tip.hidden = false;
  const r = card.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = `${clamp(r.left + r.width / 2 - t.width / 2, 8, innerWidth - t.width - 8)}px`;
  tip.style.top = `${r.top - t.height - 8 >= 8 ? r.top - t.height - 8 : r.bottom + 8}px`;
  clearTimeout(tipHide);
  if (ms) tipHide = setTimeout(hideTip, ms);
}
function hideTip() { if (tip) tip.hidden = true; tipId = ''; stopDemo(); }
const cardOf = (box, id) => box.children[rosterOf(box).indexOf(id)];

function build(box) {
  box.innerHTML = '';
  const roster = rosterOf(box);
  for (const id of roster) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = FISH[id].team ? 'fish-card team' : 'fish-card';
    b.dataset.id = id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-describedby', 'fishTip');
    b.innerHTML = `<img src="${src(id)}" alt=""><b>${FISH[id].name}</b><span>${FISH[id].role}</span>`;
    b.addEventListener('click', (e) => {
      const shown = tipId === id || e.pointerType === 'touch';
      choose(id);
      if (shown) showTip(cardOf(box, id), id, e.pointerType === 'touch' ? 2500 : 0);
    });
    b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') showTip(b, id); });
    b.addEventListener('pointerleave', hideTip);
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) showTip(b, id); });
    b.addEventListener('blur', hideTip);
    box.appendChild(b);
  }
  box.onkeydown = (e) => {
    const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!d || !e.target.closest('.fish-card')) return;
    e.preventDefault();
    e.stopPropagation();
    const i = roster.indexOf(e.target.dataset.id);
    const id = roster[(i + d + roster.length) % roster.length];
    choose(id);
    cardOf(box, id).focus();
  };
}

function render() {
  const cur = myBreed();
  for (const box of pickers()) {
    if (box.childElementCount !== rosterOf(box).length) build(box);
    const has = rosterOf(box).includes(cur);
    [...box.children].forEach((b, i) => {
      const on = b.dataset.id === cur;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on || (!has && i === 0) ? 0 : -1;
    });
  }
}

export function cycleFish(d) {
  const ids = lobbyOpen() ? FISH_IDS : CORE_IDS;
  const i = ids.indexOf(myBreed());
  choose(ids[(Math.max(i, d > 0 ? -1 : 0) + d + ids.length) % ids.length]);
}

function choose(id) {
  store.set('aquaDrift.fish', id);
  sendBreed(id);
  render();
}

let abKey = '';
export function updateAbilityButton() {
  const btn = document.getElementById('abilityBtn');
  const on = G.state === 'play' && !G.spectate && !G.watching && !!G.level;
  btn.classList.toggle('hidden', !on);
  if (!on) return;
  const F = breed();
  const k = G.breed;
  if (k !== abKey) {
    abKey = k;
    btn.querySelector('.ab-fish').src = src(k);
    btn.querySelector('.ab-name').textContent = F.abName;
    btn.title = `${F.abName} (Space)`;
    btn.querySelector('.ab-cost').textContent = o2(F.cost);
  }
  const poor = !canAfford(F);
  btn.classList.toggle('poor', poor);
  const cd = (G.abT / F.cd).toFixed(2);
  if (cd !== btn.cd) { btn.cd = cd; btn.style.setProperty('--cd', cd); }
  btn.classList.toggle('ready', G.abT <= 0 && !poor);
  btn.classList.toggle('active', G.abOn > 0);
}

export function bindFishPicker(h) {
  render();
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
  const btn = document.getElementById('abilityBtn');
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); h.ability(); });
}
