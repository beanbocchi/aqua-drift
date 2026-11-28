import { G } from '../state.js';
import { sfx } from '../audio.js';
import { nudgeScreen, addText } from '../effects.js';
import { toast } from '../toast.js';
import { V } from '../view.js';
import { declineFileInput, acceptFileInput } from '../game.js';

const $ = (id) => document.getElementById(id);
const wink = $('wink');
const fileDlg = $('fileDlg');
let winkTimer = 0;

const FILES = ['cute_fish.exe', 'free_smileys_5000.zip', 'bubble_screensaver.scr', 'aero_wallpapers.rar', 'msn_hack_2008.bat'];

export function fileOpen() { return !fileDlg.classList.contains('hidden'); }
export const declineFile = () => declineFileInput();

$('fileAccept').addEventListener('click', () => acceptFileInput());
$('fileDecline').addEventListener('click', () => declineFileInput());

/** The file dialog mirrors the world's pending "Send file" troll. */
export function syncFile() {
  const on = G.fileT > 0 && G.state === 'play' && !G.spectate;
  if (on === fileOpen()) return;
  fileDlg.classList.toggle('hidden', !on);
}

export function lobbyNudge(from) {
  nudgeScreen();
  sfx.nudge();
  toast('Nudge', `${from} just sent you a nudge!`, 'nudge');
}

export function trollUi(kind, from) {
  if (kind === 'nudge') { lobbyNudge(from); return; }
  if (G.state !== 'play') return;
  if (kind === 'wink') {
    clearTimeout(winkTimer);
    wink.classList.add('hidden');
    void wink.offsetWidth;
    wink.classList.remove('hidden');
    winkTimer = setTimeout(() => wink.classList.add('hidden'), 2600);
    sfx.ding();
  } else if (kind === 'file') {
    $('fileMsg').textContent = `${from} would like to send you "${FILES[(Math.random() * FILES.length) | 0]}" (6.7 MB). Accept?`;
    fileDlg.style.left = 30 + Math.random() * 40 + '%';
    sfx.ding();
  } else if (kind === 'busy') {
    toast('Busy', `${from} set your scrollbar to Busy`, 'bad');
  } else if (kind === 'scam') {
    addText(V.VW / 2, 260, `${from} sent you a FREE mp3 Player!!`, '#ffb0b0', 28, true);
    sfx.scam();
  }
}

export function virusUi(kind, from) {
  if (G.state === 'play' && !G.spectate) addText(V.VW / 2, 200, `${from} (virus) hit you!`, '#c6ff9a', 26, true);
}

export function clearTrolls() {
  clearTimeout(winkTimer);
  wink.classList.add('hidden');
  fileDlg.classList.add('hidden');
}
