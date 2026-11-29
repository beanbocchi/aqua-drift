// Windows Mail on the desktop: chain letters and spam that quietly point at hidden features.
import { sfx } from './audio.js';
import { store } from './util.js';
import { unlock } from './achievements.js';

const $ = (id) => document.getElementById(id);
const KEY = 'aquaDrift.mailRead';
const MAIL = [
  { id: 'shake', from: 'xX_d0lphin_Xx', subj: 'FW: FW: FW: RE: shake ur window!!!', date: '11/28/2007',
    body: 'omg did u know if u grab a window by the title bar and SHAKE it everything else goes away??\n\nworks on the menu too. send this to 10 fish or ur bubble pops at midnight\n\n>> sent from my aqua phone' },
  { id: 'clock', from: 'Windows Calendar', subj: 'Reminder: swim today', date: '11/28/2007',
    body: 'Click the clock gadget to open your calendar.\n\nEvery day you swim gets a little bubble. Keep the streak going!' },
  { id: 'sticky', from: '~*aero_gurl*~', subj: 're: my shift key is stuck??', date: '11/27/2007',
    body: 'ok so i pressed shift like five times on the menu and a WINDOW came up asking about sticky keys?? lmao\n\nthere was an achievement for it tho so whatever\n\n~*xoxo*~' },
  { id: 'prism', from: 'Goldie', subj: 'rainbows!!', date: '11/27/2007',
    body: 'Some glass bricks shimmer like a rainbow. Break one and seven colored pearls fan out above it.\n\nGrab them in a row and they play a little scale. I may have cried.\n\n- Goldie' },
  { id: 'rain', from: 'Aqua Weather', subj: 'Spring shower warning for your area', date: '11/26/2007',
    body: 'Rain may fall on the glass during your swim.\n\nWhile it rains your bubble air lasts twice as long. Stay out there.' },
  { id: 'prince', from: 'Prince Bubbleton III', subj: 'URGENT BUSINESS PROPOSAL', date: '11/25/2007',
    body: 'DEAR FISH,\n\nI AM A PRINCE OF THE DEEP SEA. I HAVE 4,000,000 PEARLS STUCK IN A CLAM.\n\nKINDLY SEND YOUR BUBBLE PASSWORD SO I MAY TRANSFER THEM.\n\n(Do not reply. Real pearls come from swimming.)' },
  { id: 'gallery', from: 'Aqua Photo Gallery', subj: 'Your pictures are ready', date: '11/24/2007',
    body: 'Snips and distance records land in the Photo Gallery.\n\nPick one and choose "Set as desktop background" to make the menu yours.' },
  { id: 'daily', from: 'sk8erboi2007', subj: 'same course???', date: '11/23/2007',
    body: 'dude the open sea is the SAME course for everyone all day. new one at midnight (GMT+7)\n\nbet u cant beat my score today. high scores window, today tab. go.' },
];

let read = new Set();
let cur = '';

function save() { store.set(KEY, [...read]); }

function badge() {
  const n = MAIL.filter((m) => !read.has(m.id)).length;
  const b = document.querySelector('.dicon[data-d=mail] .dbadge');
  b.textContent = n;
  b.classList.toggle('hidden', !n);
  $('mailCount').textContent = n ? `${n} unread` : 'No unread messages';
}

function render() {
  const list = $('mailList');
  list.innerHTML = '';
  for (const m of MAIL) {
    const li = document.createElement('li');
    li.tabIndex = 0;
    li.dataset.id = m.id;
    li.className = (read.has(m.id) ? '' : 'unread ') + (m.id === cur ? 'sel' : '');
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(m.id === cur));
    const from = document.createElement('b'); from.textContent = m.from;
    const date = document.createElement('small'); date.textContent = m.date;
    const subj = document.createElement('span'); subj.textContent = m.subj;
    li.append(from, date, subj);
    list.appendChild(li);
  }
  const m = MAIL.find((x) => x.id === cur);
  $('mailHead').classList.toggle('hidden', !m);
  if (m) {
    $('mailSubj').textContent = m.subj;
    $('mailFrom').textContent = `From: ${m.from}`;
    $('mailDate').textContent = m.date;
  }
  $('mailBody').textContent = m ? m.body : 'Select a message to read it.';
  badge();
}

function show(id) {
  cur = id;
  if (!read.has(id)) {
    read.add(id);
    save();
    if (read.size >= MAIL.length) unlock('inbox');
  }
  sfx.click();
  render();
  $('mailList').querySelector(`[data-id="${id}"]`).focus();
}

export function openMail(on) {
  if (!on && $('mailWin').contains(document.activeElement)) document.activeElement.blur();
  $('mailWin').classList.toggle('hidden', !on);
  if (!on) return;
  render();
  ($('mailList').querySelector('.unread') || $('mailClose')).focus();
}
export const mailOpen = () => !$('mailWin').classList.contains('hidden');

export function bindMail() {
  const saved = store.get(KEY, []);
  read = new Set(Array.isArray(saved) ? saved.filter((id) => MAIL.some((m) => m.id === id)) : []);
  badge();
  $('mailClose').addEventListener('click', () => openMail(false));
  $('mailList').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) show(li.dataset.id); });
  $('mailList').addEventListener('keydown', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(li.dataset.id); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling;
      if (next) show(next.dataset.id);
    }
  });
  $('mailAll').addEventListener('click', () => {
    for (const m of MAIL) read.add(m.id);
    save();
    unlock('inbox');
    render();
  });
  $('mailWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openMail(false); });
  $('mailWin').addEventListener('click', (e) => { if (e.target.id === 'mailWin') openMail(false); });
}
