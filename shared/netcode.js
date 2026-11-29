export const TICK_MS = 1000 / 60;
export const SEND_EVERY = 3;
export const IDLE_EVERY = 9;
export const LEAD = 30;
export const LAG = 60;
export const EV_DELAY = 18;
export const SNAP_EVERY = 30;

const FLAGS = ['moved', 'launch', 'dec', 'acc', 'ab'];

export function packInput(i) {
  let f = 0;
  FLAGS.forEach((k, b) => { if (i[k]) f |= 1 << b; });
  const usePtr = i.drag || i.moved;
  return [i.dir | 0, i.drag ? 1 : 0, usePtr ? i.px | 0 : 0, usePtr ? i.py | 0 : 0, f];
}

export function unpackInput(a) {
  const n = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v | 0 : 0);
  const f = n(a[4], 0, 31);
  return {
    dir: n(a[0], -1, 1), drag: n(a[1], 0, 1), px: n(a[2], -4000, 4000), py: n(a[3], -4000, 4000),
    moved: f & 1, launch: (f >> 1) & 1, dec: (f >> 2) & 1, acc: (f >> 3) & 1, ab: (f >> 4) & 1,
  };
}

/** Pack consecutive tick inputs; a 0 entry repeats the previous one. */
export function packBatch(list) {
  let prev = '';
  return list.map((i) => {
    const p = packInput(i), k = p.join(',');
    if (k === prev) return 0;
    prev = k;
    return p;
  });
}

export function unpackBatch(d, max = 120) {
  const out = [];
  let prev = null;
  if (!Array.isArray(d)) return out;
  for (const e of d.slice(0, max)) {
    if (e === 0 && prev) out.push({ ...prev });
    else if (Array.isArray(e)) { prev = unpackInput(e); out.push(prev); }
    else break;
  }
  return out;
}

export const idleInput = (last) => ({ dir: last ? last.dir : 0, drag: last ? last.drag : 0, px: last ? last.px : 0, py: last ? last.py : 0, moved: 0, launch: 0, dec: 0, acc: 0, ab: 0 });
