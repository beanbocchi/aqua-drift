// Deterministic endless course: pillar gates, glass bricks, pop-up windows,
// pickups and the occasional sponsored toilet.
import {
  VH, TOP_MARGIN, PILLAR_W, START_WALL_X, WALL_W, ZONE_LEN, ZONES, BOSS_ARENA,
  BRICK_COLORS, PLASTIC_COLORS, POPUPS, CAPSULE_POOL, POWER,
  AIR_DROP,
} from './config.js';
import { G, sr, sweighted, breed } from './state.js';
import { V } from './view.js';
import { rng32, pickWeighted, TAU } from './util.js';
import { addDownloadPage, addScanPopup, addMonkey } from './web2.js';

export function offY(o) { return o.mov ? Math.sin(G.wt * o.mov.spd + o.mov.ph) * o.mov.amp : 0; }

/** The red close button on a pop-up window's title bar. */
export const popupClose = (o, oy) => (o.scan || o.upd ? { x: o.x + o.w - 17, y: oy + 6, w: 12, h: 10 } : { x: o.x + o.w - 46, y: oy, w: 40, h: 17 });

export const zoneByIdx = (i) => ZONES[G.zoneOrder[((i % ZONES.length) + ZONES.length) % ZONES.length]];
export const zoneAt = (x) => zoneByIdx(Math.floor(Math.max(0, x) / ZONE_LEN));

/** `first` is the zone a multiplayer room voted for; the rest follow in a seeded order. */
export function shuffleZones(seed, first = 0) {
  const r = rng32(seed ^ 0x5eed);
  const rest = ZONES.map((_, i) => i).filter((i) => i !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [first, ...rest];
}

function addPickup(level, x, y, mov = null) {
  const base = { x, y, mov, taken: false, ph: level.rng() * TAU };
  // Every seventh pickup is a rare butterfly instead of a pearl.
  if (level.pickupIndex++ % 7 === 5) level.butterflies.push({ ...base, r: 30 });
  else level.pearls.push({ ...base, r: 13 });
}

/** Every shared course piece gets the same id in every world built from the seed. */
export function nextId(level) {
  const id = level.nid = (level.nid || 0) + 1;
  return { id, dead: !!level.gone?.includes(id) };
}

function addBrick(level, x, y, w, h, hp, mov) {
  const r = level.rng;
  const plastic = zoneAt(x).key === 'house';
  const colors = plastic ? PLASTIC_COLORS : BRICK_COLORS;
  level.obs.push({
    ...nextId(level), type: 'brick', x, y, w, h, hp, maxHp: hp, mov, flash: 0, seed: r() * 1000,
    color: colors[(r() * colors.length) | 0], plastic,
  });
}

/** Each zone's own glass shape for the open water: lagoon arch, household shelf, hills mound, aurora ribbon, orbit ring. */
function addFormation(level, key, midX, difficulty) {
  const r = level.rng;
  const hp = () => (r() < Math.min(0.15 + difficulty * 0.03, 0.45) ? 2 : 1);
  const bw = 46, bh = 24, g = 6;
  const top = TOP_MARGIN + 40 + r() * (VH - 600);
  if (key === 'lagoon') {
    const cy = top + 120;
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (1 + k / 6);
      addBrick(level, midX + Math.cos(a) * 110 - bw / 2, cy + Math.sin(a) * 95 - bh / 2, bw, bh, hp(), null);
    }
    addPickup(level, midX, cy - 30);
  } else if (key === 'house') {
    const steps = 4, x0 = midX - (steps * (bw + g)) / 2;
    for (let a = 0; a < steps; a++) for (let b = 0; b <= a; b++) addBrick(level, x0 + a * (bw + g), top + (steps - 1 - b) * (bh + g), bw, bh, hp(), null);
    addPickup(level, x0 + bw / 2, top + 20);
  } else if (key === 'hills') {
    const rows = 4;
    for (let b = 0; b < rows; b++) {
      const n = rows - b, x0 = midX - (n * (bw + g) - g) / 2;
      for (let a = 0; a < n; a++) addBrick(level, x0 + a * (bw + g), top + 150 - b * (bh + g), bw, bh, hp(), null);
    }
    addPickup(level, midX, top - 20);
  } else if (key === 'aurora') {
    const n = 5, x0 = midX - (n * (bw + g) - g) / 2, spd = 1 + r() * 0.6;
    for (let a = 0; a < n; a++) addBrick(level, x0 + a * (bw + g), top + 70, bw, bh, hp(), { amp: 46, spd, ph: a * 0.75 });
    addPickup(level, midX, top + 170);
  } else {
    const cy = top + 90;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU;
      addBrick(level, midX + Math.cos(a) * 125 - bw / 2, cy + Math.sin(a) * 42 - bh / 2, bw, bh, hp(), null);
    }
    addPickup(level, midX, cy);
  }
}

export function extendLevel(level, untilX) {
  const r = level.rng;
  const PW = PILLAR_W;
  while (level.nextX < untilX) {
    const zEnd = (Math.floor(level.nextX / ZONE_LEN) + 1) * ZONE_LEN;
    if (level.nextX > zEnd - BOSS_ARENA) {
      const zi = Math.floor((zEnd - 1) / ZONE_LEN);
      if (level.orbZone < zi) { level.orbZone = zi; level.orbs.push({ x: level.nextX - 200, y: VH * 0.42, mov: null, taken: false, ph: 0, r: 16 }); }
      level.nextX = zEnd + 240;
      continue;
    }
    const i = level.gateIndex++;
    const difficulty = 1 + Math.floor(i / 5);
    const spacing = Math.max(390, 610 - difficulty * 18);
    const gapH = Math.max(150, 230 - difficulty * 6);
    const movingChance = Math.min(0.12 + difficulty * 0.055, 0.62);
    const mov = difficulty >= 2 && r() < movingChance
      ? { amp: 24 + r() * Math.min(72, 32 + difficulty * 4), spd: 0.65 + r() * 0.9, ph: r() * TAU }
      : null;
    const amp = mov ? mov.amp : 0;
    const minY = TOP_MARGIN + 18 + amp;
    const maxY = VH - 250 - gapH - amp;
    const gapY = minY + r() * Math.max(0, maxY - minY);
    const x = level.nextX;

    level.obs.push({ ...nextId(level), type: 'pillar', x, y: -600, w: PW, h: gapY + 600, mov, cap: 'bottom' });
    level.obs.push({ ...nextId(level), type: 'pillar', x, y: gapY + gapH, w: PW, h: VH + 600 - (gapY + gapH), mov, cap: 'top' });
    level.gates.push({ x: x + PW, passed: false, gapY, gapH, mov });

    if (r() < Math.min(0.45 + difficulty * 0.045, 0.82)) {
      const rows = 3;
      const bh = gapH / rows;
      for (let k = 0; k < rows; k++) {
        const hp = r() < Math.min(0.15 + difficulty * 0.035, 0.55) ? 2 : 1;
        addBrick(level, x + 5, gapY + k * bh + 3, PW - 10, bh - 6, hp, mov);
      }
    } else {
      addPickup(level, x + PW / 2, gapY + gapH / 2, mov);
    }

    // The open water between two gates.
    const midX = x + PW + (spacing - PW) / 2;
    const roll = r();
    const special = r();
    if (difficulty >= 2 && special < 0.11) {
      if (roll < 0.4) addDownloadPage(level, midX, TOP_MARGIN + 40 + r() * (VH - 480), r);
      else if (roll < 0.75) addScanPopup(level, midX, TOP_MARGIN + 40 + r() * (VH - 460), r);
      else addMonkey(level, midX, TOP_MARGIN + 30 + r() * 120, r);
    } else if (difficulty >= 2 && roll < 0.2) {
      const w = 178, h = 104;
      const v = (r() * POPUPS.length) | 0;
      const py = TOP_MARGIN + 30 + r() * (VH - 420 - h);
      level.obs.push({ ...nextId(level), type: 'popup', x: midX - w / 2, y: py, w, h, hp: 3, maxHp: 3, v, mov: null, flash: 0, seed: r() * 1000 });
      if (r() < 0.5) addPickup(level, midX, py + h + 60 + r() * 60);
    } else if (difficulty >= 2 && roll < 0.26) {
      level.toilets.push({ x: midX, y: TOP_MARGIN + 130 + r() * (VH - 540), taken: false, ph: r() * TAU });
    } else if (roll < 0.86 && i >= 2 && r() < 0.5) {
      addFormation(level, zoneAt(midX).key, midX, difficulty);
    } else if (roll < 0.86) {
      const cols = 2 + ((r() * 2) | 0);
      const rows = 1 + ((r() * 2) | 0);
      const bw = 58, bh = 28, g = 6;
      const cx = midX - (cols * (bw + g)) / 2;
      const cy = TOP_MARGIN + 22 + r() * (VH - 520);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const hp = r() < Math.min(0.18 + difficulty * 0.03, 0.5) ? 2 : 1;
        addBrick(level, cx + a * (bw + g), cy + b * (bh + g), bw, bh, hp, null);
      }
      const zi = Math.floor(midX / ZONE_LEN);
      if (level.orbZone < zi && midX - zi * ZONE_LEN > ZONE_LEN * 0.35) {
        level.orbZone = zi;
        level.orbs.push({ x: cx + (cols * (bw + g) - g) / 2, y: cy + (rows * (bh + g) - g) / 2, mov: null, taken: false, ph: 0, r: 16 });
      }
      const last = level.obs[level.obs.length - 1];
      if (difficulty >= 2 && r() < 0.1 && !last.plastic) { last.prism = true; last.color = '#ffffff'; }
      addPickup(level, x + PW + 80 + r() * Math.max(80, spacing - 220), TOP_MARGIN + 25 + r() * (VH - 440));
      if (r() < 0.45) addPickup(level, x + PW + 110 + r() * Math.max(60, spacing - 260), TOP_MARGIN + 25 + r() * (VH - 440));
    }
    level.nextX += spacing;
  }
  level.len = level.nextX + Math.max(V.VW * 3, 2600);
}

export function buildLevel(seed = 7932) {
  const level = {
    obs: [], pearls: [], butterflies: [], gates: [], toilets: [], orbs: [], orbZone: -1,
    capsules: [], jumpers: [],
    rng: rng32(seed), nextX: 980, gateIndex: 0, pickupIndex: 0,
    len: 0,
  };
  level.obs.push({ type: 'pillar', x: START_WALL_X, y: -1200, w: WALL_W, h: VH + 2400, mov: null, cap: null, fixed: true });
  extendLevel(level, Math.max(6000, V.VW * 4));
  return level;
}

/** Maybe drop a falling power-up capsule from a broken obstacle. */
export function spawnAir(x, y) {
  if (!G.level) return;
  const gold = breed().gold && sr() < breed().gold;
  G.level.capsules.push({ x, y, kind: 'air', r: AIR_DROP.r, ph: sr() * TAU, dx: x, air: true, gold });
}

export function spawnCapsule(x, y, chance) {
  if (!G.level || sr() > chance * (G.mod.capsules || 1) * breed().caps) return;
  let kind = sweighted(CAPSULE_POOL);
  if (POWER[kind].troll && sr() < breed().luck) kind = sweighted(CAPSULE_POOL.filter(([k]) => !POWER[k].troll));
  G.level.capsules.push({ x, y, kind, r: 17, ph: sr() * TAU, dx: x });
}
