// The desktop Recycle Bin: an Explorer window full of deleted nostalgia, and the classic "are you sure?".
import { sfx } from './audio.js';
import { toast } from './toast.js';
import { store } from './util.js';

const $ = (id) => document.getElementById(id);
const FILES = [
  ['📄', 'homework_FINAL_final2.doc', 'C:\\Documents', '1.2 MB'],
  ['🖼️', 'vista_wallpaper_hd.jpg', 'C:\\Pictures', '3.4 MB'],
  ['💿', 'free_ringtones_installer.exe', 'C:\\Downloads', '640 KB'],
  ['🎵', 'crazy_frog (2).mp3', 'C:\\Music', '2.9 MB'],
  ['🌐', 'AquaSearch Toolbar.msi', 'C:\\Program Files', '12 MB'],
  ['📁', 'New Folder (37)', 'C:\\Desktop', '—'],
  ['🐟', 'goldfish_memories.zip', 'C:\\Aquarium', '3 sec'],
  ['📝', 'MSN passwords (do not open).txt', 'C:\\Secret', '1 KB'],
];
const today = () => new Date().toISOString().slice(0, 10);
let items = [];

function render() {
  const tb = $('binRows');
  tb.innerHTML = '';
  for (const [i, f] of items.entries()) {
    const tr = tb.insertRow();
    tr.tabIndex = 0;
    tr.dataset.i = i;
    const name = tr.insertCell();
    const ico = document.createElement('i');
    ico.textContent = f[0];
    name.append(ico, f[1]);
    tr.insertCell().textContent = f[2];
    tr.insertCell().textContent = f[3];
  }
  $('binEmpty').disabled = !items.length;
  $('binNone').classList.toggle('hidden', items.length > 0);
  $('binCount').textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;
  document.querySelector('.dicon[data-d=bin]').classList.toggle('full', items.length > 0);
}

function confirmEmpty(on) { $('binAsk').classList.toggle('hidden', !on); if (on) $('binYes').focus(); }

export function openBin(on) {
  if (!on && $('binWin').contains(document.activeElement)) document.activeElement.blur();
  $('binWin').classList.toggle('hidden', !on);
  if (!on) return;
  confirmEmpty(false);
  render();
  $('binClose').focus();
}
export const binOpen = () => !$('binWin').classList.contains('hidden');

export function bindBin() {
  items = store.get('aquaDrift.binDay', '') === today() ? [] : FILES.slice();
  render();
  for (const id of ['binClose', 'binOk']) $(id).addEventListener('click', () => openBin(false));
  $('binEmpty').addEventListener('click', () => { $('binAskText').textContent = `Are you sure you want to permanently delete these ${items.length} items?`; confirmEmpty(true); });
  $('binNo').addEventListener('click', () => confirmEmpty(false));
  $('binYes').addEventListener('click', () => {
    confirmEmpty(false);
    items = [];
    store.set('aquaDrift.binDay', today());
    sfx.crumple();
    render();
  });
  $('binRows').addEventListener('dblclick', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    const [, name] = items[tr.dataset.i];
    items.splice(Number(tr.dataset.i), 1);
    render();
    toast('File restored', `${name} is back. Nobody asked for this.`, 'info', 4);
  });
  $('binWin').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { if (!$('binAsk').classList.contains('hidden')) confirmEmpty(false); else openBin(false); }
  });
  $('binWin').addEventListener('click', (e) => { if (e.target.id === 'binWin') openBin(false); });
}
