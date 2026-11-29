// Fish class picker (menu and Messenger lobby) and the in-game ability button.
import { FISH, FISH_IDS, FISH_IMG } from './config.js';
import { G, breed } from './state.js';
import { myBreed } from './flow.js';
import { sendBreed } from './net/session.js';
import { store, clamp } from './util.js';
import { canAfford } from './ability.js';

const src = (id) => `assets/${FISH_IMG[id]}.png`;
const pickers = () => document.querySelectorAll('.fish-pick');

function stat(label, v, invert = false) {
  if (v === 1) return '';
  const good = invert ? v < 1 : v > 1;
  return `<span class="${good ? 'up' : 'down'}">${label} ${v > 1 ? '+' : ''}${Math.round((v - 1) * 100)}%</span>`;
}

const infoHtml = (F) => `<div class="fi-row"><span class="up">▲ ${F.pro}</span><span class="down">▼ ${F.con}</span></div>
  <div class="fi-pas"><b>◆ ${F.passive}</b> · ${F.passiveDesc}</div>
  <div class="fi-ab"><kbd>Space</kbd><b>${F.abName}</b> · ${F.abDesc} <i>−${Math.round(F.cost * 100)}% air · ${F.cd}s cooldown</i></div>`;

function renderInfo() {
  const html = infoHtml(FISH[myBreed()]);
  for (const box of document.querySelectorAll('.fish-info')) box.innerHTML = html;
}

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
  tip.innerHTML = `<div class="fi-head"><b>${F.name}</b><span>${F.role}</span></div>${infoHtml(F)}`;
  tip.hidden = false;
  const r = card.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = `${clamp(r.left + r.width / 2 - t.width / 2, 8, innerWidth - t.width - 8)}px`;
  tip.style.top = `${r.top - t.height - 8 >= 8 ? r.top - t.height - 8 : r.bottom + 8}px`;
  clearTimeout(tipHide);
  if (ms) tipHide = setTimeout(hideTip, ms);
}
function hideTip() { if (tip) tip.hidden = true; tipId = ''; }
const cardOf = (box, id) => box.children[FISH_IDS.indexOf(id)];

function render() {
  const cur = myBreed();
  for (const box of pickers()) {
    box.innerHTML = '';
    for (const id of FISH_IDS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fish-card';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(id === cur));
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
  }
  renderInfo();
}

export function cycleFish(d) {
  const i = FISH_IDS.indexOf(myBreed());
  choose(FISH_IDS[(i + d + FISH_IDS.length) % FISH_IDS.length]);
}

function choose(id) {
  store.set('aquaDrift.fish', id);
  sendBreed(id);
  render();
}

let abKey = '';
export function updateAbilityButton() {
  const btn = document.getElementById('abilityBtn');
  const on = G.state === 'play' && !G.spectate && !!G.level;
  btn.classList.toggle('hidden', !on);
  if (!on) return;
  const F = breed();
  const k = G.breed;
  if (k !== abKey) {
    abKey = k;
    btn.querySelector('.ab-fish').src = src(k);
    btn.querySelector('.ab-name').textContent = F.abName;
    btn.querySelector('.ab-cost').textContent = `−${Math.round(F.cost * 100)}%`;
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
