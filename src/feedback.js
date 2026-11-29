// The desktop's Feedback window: a note to the developer, saved on the game server.
import { G } from './state.js';
import { sfx } from './audio.js';
import { toast } from './toast.js';
import { serverUrl } from './net/session.js';

const $ = (id) => document.getElementById(id);

export const feedOpen = () => !$('feedWin').classList.contains('hidden');

export function openFeed(on) {
  if (!on && $('feedWin').contains(document.activeElement)) document.activeElement.blur();
  $('feedWin').classList.toggle('hidden', !on);
  if (on) { $('feedStatus').textContent = ''; $('feedText').focus(); }
}

async function send() {
  const text = $('feedText').value.trim();
  if (!text) { $('feedText').focus(); return; }
  const btn = $('feedSend');
  btn.disabled = true;
  $('feedStatus').textContent = 'Sending…';
  try {
    const r = await fetch(`${serverUrl()}/feedback`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ text, mode: G.mode, best: G.best }) });
    if (r.status === 429) throw new Error('slow');
    if (!r.ok) throw new Error('fail');
    $('feedText').value = '';
    openFeed(false);
    sfx.ding();
    toast('Feedback sent', 'Thanks! It went straight to the developer.', 'balloon', 4);
  } catch (e) {
    $('feedStatus').textContent = e.message === 'slow' ? 'That is a lot of feedback. Try again in a while.' : 'Could not reach the server. Try again later.';
  } finally {
    btn.disabled = false;
  }
}

export function bindFeed() {
  $('feedSend').addEventListener('click', send);
  $('feedCancel').addEventListener('click', () => openFeed(false));
  $('feedClose').addEventListener('click', () => openFeed(false));
  $('feedWin').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') openFeed(false);
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send();
  });
  $('feedWin').addEventListener('click', (e) => { if (e.target.id === 'feedWin') openFeed(false); });
}
