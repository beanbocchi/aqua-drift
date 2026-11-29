// Aqua Drift Help and Support: F1 (or the How to play link) opens a Windows-style help window.
import { POWER, ZONES } from './config.js';
import { G } from './state.js';

const $ = (id) => document.getElementById(id);
const DESC = {
  multi: 'Two more fish bubbles join in.',
  wide: 'A longer scrollbar for a while.',
  slow: 'Slows the world down for a few seconds.',
  shield: 'A floor catches your bubble for a while.',
  magnet: 'Pulls nearby pearls to you.',
  pierce: 'The bubble cuts straight through glass.',
  shake: 'Every brick and pop-up on screen breaks.',
  overclock: 'Doubles your points for a few seconds, but the screen scrolls faster.',
  buddy: 'A friend bubble circles your fish and breaks what it touches.',
  air: 'Refills some bubble air.',
  tiny: 'Shrinks your scrollbar. Never trust FREE.',
  reverse: 'Swaps left and right for a few seconds.',
  toolbar: 'Covers the top of the screen with a toolbar.',
  flip: 'Tilts the whole game in 3D for a few seconds.',
  p2p: 'Starts a very legit music download.',
};

function fill() {
  const caps = $('helpCaps');
  if (caps.childElementCount) return;
  for (const [k, p] of Object.entries(POWER)) {
    if (!DESC[k]) continue;
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = p.label;
    b.style.color = p.color;
    if (p.troll) b.className = 'bad';
    li.append(b, ` ${DESC[k]}`);
    caps.appendChild(li);
  }
  for (const z of ZONES) {
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = z.name;
    li.append(b, ` ${z.hint}. Its boss: ${z.boss.twist}.`);
    $('helpZones').appendChild(li);
  }
}

export function openHelp(on) {
  if (!on && $('helpWin').contains(document.activeElement)) document.activeElement.blur();
  $('helpWin').classList.toggle('hidden', !on);
  if (!on) return;
  fill();
  $('helpBody').scrollTop = 0;
  $('helpOk').focus();
}
export const helpOpen = () => !$('helpWin').classList.contains('hidden');

export function bindHelp(modalOpen) {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F1') return;
    e.preventDefault();
    if (!helpOpen() && !modalOpen() && G.state !== 'play') openHelp(true);
  });
  $('helpMore').addEventListener('click', () => openHelp(true));
  for (const id of ['helpClose', 'helpOk']) $(id).addEventListener('click', () => openHelp(false));
  $('helpToc').addEventListener('click', (e) => {
    const a = e.target.closest('button[data-to]');
    if (a) $(a.dataset.to).scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  $('helpWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' || e.key === 'F1') { e.preventDefault(); openHelp(false); } });
  $('helpWin').addEventListener('click', (e) => { if (e.target.id === 'helpWin') openHelp(false); });
}
