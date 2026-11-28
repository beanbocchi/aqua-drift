// A Vista sidebar beside the menu: clock, weather, CPU meter and a headline feed.
import { G } from './state.js';
import { pick } from './util.js';

const HEADLINES = [
  'Scientists confirm bubbles are now 200% glossier',
  'Local fish refuses to download more RAM',
  'Scrollbar union demands longer thumbs',
  'Area man still clicking "Remind me later"',
  'Study: 9 out of 10 fish prefer Aero over Basic',
  'Pop-up ads reach record transparency',
  'Goldie wins lottery for the fourth time this week',
  'Dial-up tones declared a protected species',
  'Pufferfish elected Minister of Defence',
  'New update installs itself, apologises',
];
const WEATHER = [
  ['☀️', 'Sunny', 'Aqua Lagoon'], ['⛅', 'Glossy clouds', 'Blissful Hills'], ['🌧️', 'Indoor rain', 'Household'],
  ['🌌', 'Aurora likely', 'Aurora Desktop'], ['🛰️', 'Zero gravity', 'Glossy Orbit'],
];

export function bindGadgets() {
  const bar = document.getElementById('sidebar');
  const $ = (s) => bar.querySelector(s);
  const [ico, cond, place] = pick(WEATHER);
  $('.w-ico').textContent = ico;
  $('.w-temp').textContent = `${22 + ((Math.random() * 9) | 0)}°`;
  $('.w-place').textContent = place;
  $('.w-cond').textContent = cond;
  let line = -1, cpu = 20, ram = 55, last = 0;
  const tick = () => {
    if (G.state !== 'menu' || getComputedStyle(bar).display === 'none') return;
    const d = new Date();
    const s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    $('.clock .h').style.transform = `rotate(${h * 30}deg)`;
    $('.clock .m').style.transform = `rotate(${m * 6}deg)`;
    $('.clock .s').style.transform = `rotate(${s * 6}deg)`;
    $('.clock b').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    cpu = Math.max(3, Math.min(99, cpu + (Math.random() - 0.5) * 18));
    ram = Math.max(30, Math.min(97, ram + (Math.random() - 0.45) * 4));
    $('.cpu-v').textContent = Math.round(cpu) + '%';
    $('.ram-v').textContent = Math.round(ram) + '%';
    $('.dial i').style.transform = `rotate(${-120 + cpu * 2.4}deg)`;
    $('.dial.ram i').style.transform = `rotate(${-120 + ram * 2.4}deg)`;
    if (performance.now() - last > 6000) {
      last = performance.now();
      line = (line + 1 + ((Math.random() * 3) | 0)) % HEADLINES.length;
      const p = $('.gnews-line');
      p.textContent = HEADLINES[line];
      p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
    }
  };
  setInterval(tick, 1000);
  tick();
}
