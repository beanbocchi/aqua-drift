// The open sea's global chat: one channel for every sea room.
import { G } from '../state.js';
import { CHAT_MAX } from '../../shared/duel.js';
import { sfx } from '../audio.js';
import { unlock } from '../achievements.js';

const $ = (id) => document.getElementById(id);
const box = $('chat'), log = $('chatLog'), form = $('chatForm'), input = $('chatInput');
let room = null, me = '', onLine = () => {};

export async function joinChat(client, opts, onSay) {
  leaveChat();
  me = opts.name;
  onLine = onSay || (() => {});
  try {
    room = await client.joinOrCreate('chat', opts);
  } catch { room = null; return; }
  log.innerHTML = '';
  room.onMessage('history', (list) => { for (const m of list || []) line(m, true); });
  room.onMessage('say', (m) => line(m, false));
  room.onLeave(() => { room = null; });
  box.classList.remove('hidden');
}

export function leaveChat() {
  box.classList.add('hidden');
  input.blur();
  if (room) { const r = room; room = null; r.leave(true).catch(() => {}); }
}

function line(m, old) {
  const d = document.createElement('div');
  d.className = 'chat-line' + (m.name === me ? ' me' : '') + (old ? ' old' : '');
  const b = document.createElement('b');
  b.textContent = m.name + ': ';
  d.append(b, m.text);
  log.appendChild(d);
  while (log.children.length > 40) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  if (!old) {
    setTimeout(() => d.classList.add('old'), 12000);
    if (m.name !== me) { sfx.pearl(); onLine(m); }
  }
}

const typing = () => document.activeElement === input;

export function bindChat() {
  input.maxLength = CHAT_MAX;
  const ph = () => { input.placeholder = document.body.classList.contains('touch') ? 'Tap to chat with the open sea' : 'Press Enter to chat with the open sea'; };
  ph();
  window.addEventListener('pointerdown', ph);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text && room) { room.send('say', { text }); unlock('chat'); }
    input.value = '';
    input.blur();
  });
  input.addEventListener('focus', () => box.classList.add('open'));
  input.addEventListener('blur', () => box.classList.remove('open'));
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { input.value = ''; input.blur(); e.stopPropagation(); } });
  window.addEventListener('keydown', (e) => {
    if (!room || G.mode !== 'sea' || typing() || e.repeat) return;
    if (e.key === 'Enter' || e.key === '/') {
      e.preventDefault();
      e.stopImmediatePropagation();
      G.keys.clear();
      input.focus();
    }
  }, { capture: true });
}
