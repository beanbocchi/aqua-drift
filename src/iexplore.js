// The desktop Internet icon: Internet Explorer 7 and its famous error page.
import { pick } from './util.js';
import { sfx } from './audio.js';
import { store } from './util.js';
import { G } from './state.js';

const $ = (id) => document.getElementById(id);
const SITES = ['http://www.aquasearch.com/', 'http://www.myspace.com/fishlover2007', 'http://www.freesmileys.biz/', 'http://download-more-ram.net/'];
const FINDINGS = [
  'Your fish chewed through the network cable.',
  'The Internet is full. Please try again after someone deletes something.',
  'The AquaSearch Toolbar is using 100% of your bubbles.',
  'Your modem is still dialing. Please wait 3–5 business days.',
];

let diagT = 0;
export function openIE(on) {
  clearTimeout(diagT);
  if (!on && $('ieWin').contains(document.activeElement)) document.activeElement.blur();
  $('ieWin').classList.toggle('hidden', !on);
  if (!on) return;
  $('ieAddr').textContent = pick(SITES);
  $('ieTitle').textContent = 'Internet Explorer cannot display the webpage - Windows Internet Explorer';
  $('ieErr').classList.remove('hidden');
  $('ieSite').classList.add('hidden');
  $('ieRetry').classList.add('hidden');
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
    $('ieRetry').classList.add('hidden');
    clearTimeout(diagT);
    diagT = setTimeout(() => {
      if (!ieOpen()) return;
      $('ieDiagText').textContent = `Problem found: ${pick(FINDINGS)}`;
      $('ieRetry').classList.remove('hidden');
      $('ieRetry').focus();
      sfx.ding();
    }, 1600);
  });
  $('ieRetry').addEventListener('click', () => {
    const n = store.get('aquaDrift.visits', 0) + 1;
    store.set('aquaDrift.visits', n);
    $('ieCount').textContent = String(42870 + n).padStart(7, '0');
    $('ieBest').textContent = (G.best || 0).toLocaleString('en-US');
    $('ieAddr').textContent = 'http://fishlover2007.aquapages.net/';
    $('ieTitle').textContent = '~*~ Aqua Drift Fan Club ~*~ - Windows Internet Explorer';
    $('ieErr').classList.add('hidden');
    $('ieSite').classList.remove('hidden');
    sfx.click();
    $('ieClose').focus();
  });
  $('ieWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openIE(false); });
  $('ieWin').addEventListener('click', (e) => { if (e.target.id === 'ieWin') openIE(false); });
}
