/**
 * One server clock sample (off: server tick minus ours, in ticks) → how many ticks to move our clock forward (negative: back).
 * A late message only makes us look ahead, never behind: behind is trusted at once, but stepping back waits for the
 * least-delayed of recent samples, so one lag spike can't knock the clock back and forth.
 */
export function clockFix(offs, off) {
  offs.push(off);
  if (offs.length > 4) offs.shift();
  if (off > 2) { offs.length = 0; return off; }
  const best = Math.max(...offs);
  if (offs.length >= 3 && best < -8) { offs.length = 0; return best / 2; }
  return 0;
}
