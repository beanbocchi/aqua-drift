export const ZONE_LEN = 4000;
export const ZONE_COUNT = 5;
export const SCROLL_START = 80;
export const SCROLL_MAX = 300;
export const ZONE_SCROLL = 30;
export const BOSS_GATE = 1400;

export function rng32(seed) {
  const f = () => {
    const s = f.s = (f.s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.s = seed | 0;
  return f;
}

export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;
export const SIM_W = 1424;
export const VH = 800;
export const CORE_BREEDS = ['electra', 'puffer', 'sword', 'wrasse', 'trunk'];
export const TEAM_BREEDS = ['cherub', 'goldie', 'tang', 'foureye', 'parrot'];
export const BREEDS = [...CORE_BREEDS, ...TEAM_BREEDS];
/** Support fish only swim in co-op; anywhere else they fall back to Electra. */
export const breedFor = (mode, b) => (CORE_BREEDS.includes(b) || (mode === 'coop' && TEAM_BREEDS.includes(b)) ? b : 'electra');
export const SKINS = ['classic', 'mint', 'rose', 'gold', 'violet', 'film', 'rain', 'prism', 'orb'];

export const MODS = [
  { id: 'vanilla', name: 'No updates today', desc: 'Everything is fine. For now.' },
  { id: 'broadband', name: 'Broadband Update', desc: 'Scroll 20% faster, score 25% more', scroll: 1.2, score: 1.25 },
  { id: 'battery', name: 'Low Battery Mode', desc: 'Air drains faster, pickups give double air', drain: 1.3, airGain: 2 },
  { id: 'ultimate', name: 'Vista Ultimate Edition', desc: 'Twice the capsules (and twice the scams)', capsules: 2 },
  { id: 'thinglass', name: 'Budget Glass', desc: 'Pillars shatter in 3 hits', pillarHp: 3 },
  { id: 'dialup', name: 'Dial-up Mode', desc: 'Slower scroll, way more random events', scroll: 0.85, events: 0.55 },
];
export const modFor = (seed) => MODS[(rng32(seed ^ 0x40d)() * MODS.length) | 0];

export const scrollSpeed = (zoneIdx, camX, mul = 1) =>
  Math.min(SCROLL_MAX, SCROLL_START + zoneIdx * ZONE_SCROLL + ((camX % ZONE_LEN) / ZONE_LEN) * 20) * mul;

export const bossGate = (zoneIdx) => (zoneIdx + 1) * ZONE_LEN - BOSS_GATE;
export const bossHp = (zoneIdx, players = 1) => Math.min(60, Math.round(Math.min(18, 8 + zoneIdx * 2) * (1 + 0.6 * (players - 1))));

/** Where a run resumes after a crash: the zone after the last boss beaten, with 70% of the score. */
export const checkpointOf = (cleared, score) => (cleared >= 0 ? { zone: cleared + 1, score: Math.floor(score * 0.7) } : null);
