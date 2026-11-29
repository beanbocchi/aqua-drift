// Fish class picker (menu and Messenger lobby) and the in-game ability button.
import { FISH, FISH_IDS, FISH_IMG } from './config.js';
import { G, breed } from './state.js';
import { myBreed } from './flow.js';
import { sendBreed } from './net/session.js';
import { store } from './util.js';
import { canAfford } from './ability.js';

const src = (id) => `assets/${FISH_IMG[id]}.png`;
const pickers = () => document.querySelectorAll('.fish-pick');

function stat(label, v, invert = false) {
  if (v === 1) return '';
  const good = invert ? v < 1 : v > 1;
  return `<span class="${good ? 'up' : 'down'}">${label} ${v > 1 ? '+' : ''}${Math.round((v - 1) * 100)}%</span>`;
}

function renderInfo() {
  const id = myBreed(), F = FISH[id];
  for (const box of document.querySelectorAll('.fish-info')) {
    box.innerHTML = `<div class="fi-row"><span class="up">▲ ${F.pro}</span><span class="down">▼ ${F.con}</span></div>
      <div class="fi-pas"><b>◆ ${F.passive}</b> · ${F.passiveDesc}</div>
      <div class="fi-ab"><kbd>E</kbd><b>${F.abName}</b> · ${F.abDesc} <i>−${Math.round(F.cost * 100)}% air</i></div>`;
  }
}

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
      b.title = `${FISH[id].name} · ${FISH[id].role}: ${FISH[id].abName}`;
      b.innerHTML = `<img src="${src(id)}" alt=""><b>${FISH[id].name}</b><span>${FISH[id].role}</span>`;
      b.addEventListener('click', () => choose(id));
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
  const btn = document.getElementById('abilityBtn');
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); h.ability(); });
}
