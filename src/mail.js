// Windows Mail on the desktop: chain letters and spam that quietly point at hidden features.
import { sfx } from './audio.js';
import { store } from './util.js';
import { unlock, achieved, onUnlock } from './achievements.js';
import { toast } from './toast.js';
import { G } from './state.js';

const $ = (id) => document.getElementById(id);
const KEY = 'aquaDrift.mailRead';
const LATER = [
  { id: 'boss', need: 'boss', from: 'IT Department', subj: 'RE: Error dialog incident report',
    body: 'Hi,\n\nOur logs show an error dialog was End Tasked by a fish. Again.\n\nEvery zone ends with one. Click its buttons until it gives up.\n\nRegards,\nIT' },
  { id: 'flush', need: 'flush', from: 'Plumber Joe', subj: 'Invoice #0042 (toilet warp)', body: 'Labour: 1 fish, flushed.\nParts: none.\nTotal: 0 pearls.\n\nThanks for using the express route.' },
  { id: 'defrag', need: 'm1000', from: 'Disk Defragmenter', subj: 'Your swim is 100% defragmented', body: 'A thousand metres in one go.\n\nYour Golden Hour bubble color is waiting in Personalize.' },
  { id: 'orbs', need: 'orbs', from: 'Aqua Orb Society', subj: 'Welcome, collector', body: 'All five orbs in one run. Very few fish see that.\n\nThe Aqua Orb bubble color is now yours in Personalize. Wear it with pride.' },
  { id: 'konami', need: 'konami', from: 'xX_d0lphin_Xx', subj: 'RE: RE: how did u do that', body: 'up up down down left right left right B A\n\nall the bubbles popped at once?? ur a hacker. teach me\n\n>> sent from my aqua phone' },
  { id: 'rainy', need: 'rain', from: 'Aqua Weather', subj: 'Shower has passed', body: 'Thank you for swimming through the whole shower.\n\nYour Raindrop bubble color is ready in Personalize. Expect more showers past 100 m.' },
  { id: 'crash10', need: 'crash10', from: 'Aqua Support', subj: 'Have you tried turning it off and on again?', body: 'We see you have restarted your fish ten times.\n\nThat is the correct fix. Keep going.' },
];
const BASE = [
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
  { id: 'it', from: 'IT Department', subj: 'Please stop deleting Computer', date: '11/26/2007',
    body: 'Hi,\n\nSomeone keeps selecting every icon on the desktop and pressing Delete.\n\nThe icons are load-bearing. They will not be deleted. Please stop.\n\nRegards,\nIT' },
  { id: 'prince', from: 'Prince Bubbleton III', subj: 'URGENT BUSINESS PROPOSAL', date: '11/25/2007',
    body: 'DEAR FISH,\n\nI AM A PRINCE OF THE DEEP SEA. I HAVE 4,000,000 PEARLS STUCK IN A CLAM.\n\nKINDLY SEND YOUR BUBBLE PASSWORD SO I MAY TRANSFER THEM.\n\n(Do not reply. Real pearls come from swimming.)' },
  { id: 'gallery', from: 'Aqua Photo Gallery', subj: 'Your pictures are ready', date: '11/24/2007',
    body: 'Snips and distance records land in the Photo Gallery.\n\nPick one and choose "Set as desktop background" to make the menu yours.' },
  { id: 'daily', from: 'sk8erboi2007', subj: 'same course???', date: '11/23/2007',
    body: 'dude the open sea is the SAME course for everyone all day. new one at midnight (GMT+7)\n\nbet u cant beat my score today. high scores window, today tab. go.' },
];

const day = (t) => { const d = new Date(t); return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/2007`; };
const inbox = () => [
  ...LATER.filter((m) => achieved[m.need]).sort((a, b) => achieved[b.need] - achieved[a.need]).map((m) => ({ ...m, date: day(achieved[m.need]) })),
  ...BASE,
];
let MAIL = inbox();
let pending = [];
let read = new Set();
let cur = '';

function save() { store.set(KEY, [...read]); }

function badge() {
  MAIL = inbox();
  const n = MAIL.filter((m) => !read.has(m.id)).length;
  const b = document.querySelector('.dicon[data-d=mail] .dbadge');
  b.textContent = n;
  b.classList.toggle('hidden', !n);
  $('mailCount').textContent = n ? `${n} unread` : 'No unread messages';
}

function render() {
  MAIL = inbox();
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
    if (MAIL.every((m) => read.has(m.id))) unlock('inbox');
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
  read = new Set(Array.isArray(saved) ? saved.filter((id) => [...LATER, ...BASE].some((m) => m.id === id)) : []);
  badge();
  onUnlock((a) => { const m = LATER.find((x) => x.need === a.id); if (m) { pending.push(m); badge(); } });
  setInterval(() => {
    if (!pending.length || G.state !== 'menu') return;
    toast('Windows Mail', pending.length > 1 ? `${pending.length} new messages` : `1 new message from ${pending[0].from}`, 'info', 4.5, '📬');
    sfx.mail();
    pending = [];
  }, 1000);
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
    render();
  });
  $('mailWin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') openMail(false); });
  $('mailWin').addEventListener('click', (e) => { if (e.target.id === 'mailWin') openMail(false); });
}
