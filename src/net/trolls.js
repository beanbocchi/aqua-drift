import { G } from '../state.js';
import { sfx } from '../audio.js';
import { nudgeScreen, addText } from '../effects.js';
import { toast } from '../toast.js';
import { V } from '../view.js';

const $ = (id) => document.getElementById(id);
const wink = $('wink');
const fileDlg = $('fileDlg');
let winkTimer = 0, fileTimer = 0;

const FILES = ['cute_fish.exe', 'free_smileys_5000.zip', 'bubble_screensaver.scr', 'aero_wallpapers.rar', 'msn_hack_2008.bat'];
const playing = () => G.state === 'play';

function closeFile(accepted) {
  if (fileDlg.classList.contains('hidden')) return;
  clearTimeout(fileTimer);
  fileDlg.classList.add('hidden');
  if (accepted && playing()) {
    G.fx.reverse = 4;
    addText(V.VW / 2, 260, 'Controls reversed lol', '#ffd0a0', 30, true);
    sfx.scam();
  }
}

export function fileOpen() { return !fileDlg.classList.contains('hidden'); }
export const declineFile = () => closeFile(false);

$('fileAccept').addEventListener('click', () => closeFile(true));
$('fileDecline').addEventListener('click', () => closeFile(false));

export function applyTroll(kind, from) {
  if (kind === 'nudge') {
    nudgeScreen();
    sfx.nudge();
    if (playing()) {
      G.paddle.v += (Math.random() < 0.5 ? -1 : 1) * 1700;
      G.shake = Math.max(G.shake, 10);
    }
    toast('Nudge', `${from} just sent you a nudge!`, 'nudge');
    return;
  }
  if (!playing()) return;
  if (kind === 'wink') {
    clearTimeout(winkTimer);
    wink.classList.add('hidden');
    void wink.offsetWidth;
    wink.classList.remove('hidden');
    winkTimer = setTimeout(() => wink.classList.add('hidden'), 2600);
    sfx.ding();
  } else if (kind === 'file') {
    const name = FILES[(Math.random() * FILES.length) | 0];
    $('fileMsg').textContent = `${from} would like to send you "${name}" (6.7 MB). Accept?`;
    fileDlg.style.left = 30 + Math.random() * 40 + '%';
    fileDlg.classList.add('hidden');
    void fileDlg.offsetWidth;
    fileDlg.classList.remove('hidden');
    clearTimeout(fileTimer);
    fileTimer = setTimeout(() => closeFile(true), 5000);
    sfx.ding();
  } else if (kind === 'busy') {
    if (!G.nr.phase) G.nr = { phase: 'warn', t: 0.5 };
    toast('Busy', `${from} set your scrollbar to Busy`, 'bad');
  } else if (kind === 'scam') {
    G.fx.tiny = Math.max(G.fx.tiny, 7);
    addText(V.VW / 2, 260, `${from} sent you a FREE mp3 Player!!`, '#ffb0b0', 28, true);
    sfx.scam();
  }
}

export function clearTrolls() {
  clearTimeout(winkTimer);
  clearTimeout(fileTimer);
  wink.classList.add('hidden');
  fileDlg.classList.add('hidden');
}
