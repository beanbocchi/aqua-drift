export const DEFAULT_PORT = 6767;
export const PUBLIC_SERVER = 'https://aquadrift.hopto.org';
export const MAX_CHARGES = 5;
export const START_CHARGES = 1;
export const CHARGE_EVERY = 400;
export const TROLL_COOLDOWN = 1500;
export const REPEAT_MS = 8000;
export const BEHIND_DIST = 400;
export const BEHIND_EVERY = 8;
export const COUNTDOWN_MS = 3500;
export const RECONNECT_S = 20;
export const AFK_MS = 10000;
export const NAME_MAX = 16;
export const CHAT_MAX = 160;
export const CODE_LEN = 5;
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const TROLLS = [
  { id: 'nudge', cost: 1, label: 'Nudge', desc: 'Shake their screen and scrollbar' },
  { id: 'wink', cost: 1, label: 'Wink', desc: 'A giant wink covers their screen' },
  { id: 'file', cost: 3, label: 'Send file', desc: 'A file transfer pops up in their way' },
  { id: 'busy', cost: 2, label: 'Busy', desc: 'Their scrollbar stops responding' },
  { id: 'scam', cost: 3, label: 'mp3 Player', desc: 'Their scrollbar shrinks' },
];
export const trollById = (id) => TROLLS.find((t) => t.id === id);

export const VIRUS = [
  { id: 'popup', cost: 1, label: 'Pop-up ad', desc: 'Drops a pop-up window where you click', pos: true },
  { id: 'capsule', cost: 2, label: 'Fake capsule', desc: 'Drops a FREE mp3 Player capsule they must dodge' },
  { id: 'notresp', cost: 3, label: 'Not Responding', desc: 'Their scrollbar freezes for a moment' },
  { id: 'update', cost: 4, label: 'Windows Update', desc: 'A huge update window lands where you click', pos: true },
  { id: 'flood', cost: 4, label: 'Flood', desc: 'Water rises over their screen' },
];
export const virusById = (id) => VIRUS.find((v) => v.id === id);
export const VIRUS_MAX = 6;
export const VIRUS_EVERY = 2.5;
export const VIRUS_GUARD = 4000;
export const VIRUS_COOLDOWN = 1000;

export const AVATARS = 6;
export const EMOTES = ['😊', '😂', '😮', '❤️', '👋', '📳'];
export const NUDGE_EMOTE = 5;
export const EMOTE_MS = 600;
export const NUDGE_MS = 5000;

export const TARGETS = [
  { id: 'random', label: 'Random' },
  { id: 'leader', label: 'Leader' },
  { id: 'revenge', label: 'Revenge' },
  { id: 'weakest', label: 'Low air' },
];

export const FVW_ROUND_S = 150;
export const FVW_RAM_MAX = 10;
export const FVW_RAM_START = 3;
export const FVW_RAM_EVERY = 1.3;
export const FVW_GUARD = 1500;

/**
 * What each mode allows, read by the server rules and the client UI alike.
 * virus: who may infect ('out' = knocked-out fish, 'win' = the Windows team). respawn: a crashed fish comes back.
 * shared: the whole team plays in one world (thumbs on one rail), stepped once every slot's input for a tick is in.
 * spectate: knocked-out fish and late joiners watch someone else's world.
 */
export const MODES = {
  royale: { label: 'Battle Royale', min: 2, max: 8, trolls: true, virus: 'out', guard: VIRUS_GUARD, spectate: true, ownBoss: true },
  fvw: { label: 'Fish vs Windows', min: 2, max: 8, virus: 'win', guard: FVW_GUARD, spectate: true, ownBoss: true },
  coop: { label: 'Co-op', min: 1, max: 4, respawn: true, shared: true, emotes: true, spectate: true },
  sea: { label: 'Open sea', min: 1, max: 12, emotes: true },
};
export const fvwWindows = (n) => Math.max(1, Math.ceil(n / 3));
export const VOTE_MODES = ['royale', 'fvw', 'coop'];

// One room for every mode: vote in the lobby, play, results, then the next round starts on the same votes.
export const MATCH_MAX = 8;
export const OVER_S = 6;
/** Once someone is ready, the rest get this long; whoever is still not ready sits the round out. */
export const READY_S = 20;
/** A newcomer always gets at least this long to ready up. */
export const JOIN_S = 10;
export const BO_GAP_S = 4;
export const BO_PLAYERS = 3;
export const DROP_MS = 2000;

export const KO_WINDOW = 15000;
export const KO_CHARGES = 2;
export const STORM_EVERY = 45;
export const STORM_STEP = 0.12;
export const RESPAWN_S = 6;
export const START_RESTORES = 2;

