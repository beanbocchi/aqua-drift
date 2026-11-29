// The desktop Internet icon: Internet Explorer 7 and its famous error page.
import { pick } from './util.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const SITES = ['http://www.aquasearch.com/', 'http://www.myspace.com/fishlover2007', 'http://www.freesmileys.biz/', 'http://download-more-ram.net/'];
const FINDINGS = [
  'Your fish chewed through the network cable.',
  'The Internet is full. Please try again after someone deletes something.',
  'The AquaSearch Toolbar is using 100% of your bubbles.',
  'Your modem is still dialing. Please wait 3–5 business days.',
];

export function openIE(on) {
  if (!on && $('ieWin').contains(document.activeElement)) document.activeElement.blur();
  $('ieWin').classList.toggle('hidden', !on);
  if (!on) return;
  $('ieAddr').textContent = pick(SITES);
  $('ieDiag').classList.add('hidden');
  $('ieDiagBtn').disabled = false;
  sfx.error();
  $('ieDiagBtn').focus();
}
export const ieOpen = () => !$('ieWin').classList.contains('hidden');

export function bindIE() {
  $('ieClose').addEventListener('click', () => openIE(false));
  $('ieDiagBtn').addEventListener('click', () => {
    const b = $('ieDiagBtn');
    b.disabled = true;
    $('ieDiag').classList.remove('hidden');
    $('ieDiagText').textContent = 'Detecting problems…';
    setTimeout(() => { $('ieDiagText').textContent = `Problem found: ${pick(FINDINGS)}`; sfx.ding(); }, 1600);
  });
  $('ieWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openIE(false); });
  $('ieWin').addEventListener('click', (e) => { if (e.target.id === 'ieWin') openIE(false); });
}
