// Tunables and static content tables. No runtime state lives here.

import { VH } from '../shared/run.js';
export { VH };                          // virtual world height
export const PADDLE_W = 168;
export const PADDLE_H = 26;
export const PADDLE_Y = VH - 54;       // top surface of the thumb
export const TRACK_Y = VH - 58;
export const SPAWN_FLOOR = 440;        // windows that pop up mid-play end above this, so a bounce off them leaves time to react
export const OPEN_S = 0.3;             // a popped-up window fades in and lets the bubble through until then
export const TRACK_H = 34;
export const ARROW_W = 36;
export const FISH_R = 33;
export const BASE_SPEED = 430;
export const MAX_SPEED_BONUS = 170;
export const MAX_FISH = 5;
export { SCROLL_START, SCROLL_MAX, ZONE_SCROLL, ZONE_LEN } from '../shared/run.js';
export const AIR_DRAIN = 1 / 32;       // bubble air lost per second in the first zone
export const AIR_DRAIN_STEP = 0.16;    // drain grows this much per zone
export const AIR_GAIN = { orb: 0.2, pearl: 0.05, butterfly: 0.15, gate: 0.02, brick: 0.012, popup: 0.03, pillar: 0.04, bossHit: 0.02 };
export const AIR_DROP = { value: 0.22, fall: 90, r: 20, low: 0.6, lowEvery: 5.5, every: 11, boss: 3.2, bossLow: 2.2, bossDrain: 0.6, brick: 0.16 };
export const BOSS_ARENA = 1500;        // empty water before each zone's end, for the boss
export const COMBO_TIME = 3;           // seconds a combo survives without breaking something
export const AIM_LIMIT = 0.3;          // radians the launch aim must stay above horizontal
export const PADDLE_KEY_SPEED = 950;   // A/D or arrow keys move the thumb this fast (px/s)
export const START_WALL_X = 72;
export const WALL_W = 58;
export const PILLAR_W = 62;
export const PILLAR_HP = 5;            // bounces before a pillar segment shatters
export const TOP_MARGIN = 72;
export const TOOLBAR_H = 46;
export const FLOOD_H = 240;            // how far the flood rises above the floor
export const FLOOD_LIFT = 420;         // buoyancy on a bubble under the flood (px/s²)

export { MODS } from '../shared/run.js';

export const BRICK_COLORS = ['#25c4f5', '#8fe04a', '#3f8cff', '#22d6b4', '#ffb43d', '#6fe0ff'];
export const PLASTIC_COLORS = ['#ff3355', '#2f7bff', '#ff5fae', '#1fbf5a', '#ff3355'];

export const ZONES = [
  { key: 'lagoon', short: 'Lagoon', name: 'Aqua Lagoon', hint: 'Catch falling air bubbles with the scrollbar',
    boss: { title: 'aqua_lagoon.exe', twist: 'its error orbs fly straight at your scrollbar', lines: ['Aqua Lagoon has stopped working.', 'Windows is checking for a solution…'], buttons: ['Close', 'Wait', 'Debug'] } },
  { key: 'house', short: 'Household', name: 'Frutiger Aero Household', hint: 'The drain pulls your bubble down',
    boss: { title: 'Critical Bubble Update', twist: 'fires orbs three at a time, but less often', lines: ['Your fish must restart to finish', 'installing 247 important updates.'], buttons: ['Restart', 'Later', 'Never'] } },
  { key: 'hills', short: 'Hills', name: 'Blissful Hills', hint: 'Gusts blow your bubble and your scrollbar',
    boss: { title: 'Bliss.jpg', twist: 'the wind blows its orbs from side to side', lines: ['This wallpaper is corrupted', 'or too beautiful to display.'], buttons: ['OK', 'Cancel', 'Retry'] } },
  { key: 'aurora', short: 'Aurora', name: 'Aurora Desktop', hint: 'The aurora swirls your bubble around',
    boss: { title: 'Display Driver', twist: 'its orbs drift toward your scrollbar', lines: ['Display driver stopped responding', 'and has successfully recovered.'], buttons: ['OK', 'Report', 'Ignore'] } },
  { key: 'orbit', short: 'Orbit', name: 'Glossy Orbit', hint: 'Low friction up here: the scrollbar glides',
    boss: { title: 'Fatal Exception 0E', twist: 'its orbs bounce off the screen edges', lines: ['A fatal exception has occurred', 'at 0028:C0FFEE in VXD FISH(01).'], buttons: ['Any key', 'OK', 'Panic'] } },
];

// Capsules drop from broken glass. Troll capsules look like pop-up ads.
export const POWER = {
  multi:   { label: 'Fish.exe ×3', msg: 'Fish.exe ×3', color: '#2fc6ff', dur: 0 },
  wide:    { label: 'Downloaded RAM', msg: 'Downloading more RAM… 100%', color: '#5fd12e', dur: 12 },
  slow:    { label: 'Aero Peek', msg: 'Aero Peek', color: '#8f7cff', dur: 8 },
  net:     { label: 'Safety Net', msg: 'Safety net: catches one fall', color: '#14c9a6', dur: 20 },
  magnet:  { label: 'Pearl Magnet', msg: 'Pearl Magnet', color: '#ffae1f', dur: 12 },
  pierce:  { label: 'Hyper Gloss', msg: 'HYPER GLOSS', color: '#ff5fc8', dur: 7 },
  buddy:   { label: 'Buddy Bubble', msg: 'Buddy Bubble signed in', color: '#56d97a', dur: 9 },
  overclock: { label: 'Overclock', msg: 'CPU overclocked!', color: '#ff9a1f', dur: 8 },
  shake:   { label: 'Aero Shake', msg: 'AERO SHAKE!', color: '#3d8cff', dur: 0 },
  tiny:    { label: 'FREE mp3 Player!!', msg: 'lol scammed', color: '#ff3b3b', dur: 9, troll: true },
  reverse: { label: 'cute_fish.exe', msg: 'Controls reversed lol', color: '#ff7a1a', dur: 4, troll: true },
  air:     { label: 'Air bubble', msg: '+Air', color: '#5fd8ff', dur: 0 },
  flip:    { label: 'Flip 3D', msg: 'Windows Flip 3D!', color: '#4a7cff', dur: 6, troll: true },
  toolbar: { label: 'Fish Toolbar', msg: 'Fish Toolbar installed', color: '#ff7a1a', dur: 12, troll: true },
  p2p:     { label: 'free_song.mp3', msg: 'Downloading free_song.mp3…', color: '#3aa83a', dur: 0 },
};
export const CAPSULE_POOL = [
  ['multi', 3], ['wide', 3], ['slow', 2], ['net', 2], ['magnet', 2], ['pierce', 2],
  ['shake', 1.4], ['buddy', 1.6], ['overclock', 1.2], ['tiny', 2.2], ['toolbar', 2], ['flip', 1.0], ['p2p', 1.6],
];

export const POPUPS = [
  { title: 'CONGRATULATIONS!!!', lines: ['You are the 1,000,000th', 'visitor! Claim prize >>'], icon: 'star' },
  { title: 'Security Warning', lines: ['Your fish has (3) viruses.', 'Scan now? (recommended)'], icon: 'warn' },
  { title: 'Free Smileys!!', lines: ['Download 5000 FREE', 'smileys & cursors :D'], icon: 'smile' },
  { title: 'fish.exe', lines: ['Task failed', 'successfully.'], icon: 'error' },
  { title: 'Updates Ready', lines: ['Installing update 1 of 247.', 'Do not turn off your fish.'], icon: 'info' },
  { title: 'Low Bubble Space', lines: ['You are running very low', 'on bubbles. Free some up?'], icon: 'warn' },
  { title: 'Hot Single Fish', lines: ['3 single fish in your', 'area want to bubble :)'], icon: 'heart' },
  { title: 'Are you sure?', lines: ['Are you sure you are sure', 'you want to be sure?'], icon: 'info' },
  { title: 'Flood Warning', lines: ['Your living room is now', 'a Frutiger Aero aquarium.'], icon: 'warn' },
];

/** Shown once to returning players after an update. */
export const RAINBOW = ['#ff6b6b', '#ffb347', '#fff36b', '#7dff8a', '#6bd5ff', '#8d7bff', '#e07bff'];

export const UPDATE = {
  v: '2026-11-30a',
  notes: 'Five core fish for every mode, plus support fish that help the whole team in Co-op. Click here for the full list.',
};

/** Bubble colors, unlocked by achievements. film: how strong the soap-film shimmer is. */
export const SKINS = [
  { id: 'classic', name: 'Classic', tint: 0xffffff, film: 1, css: '#e8fbff' },
  { id: 'mint', name: 'Mint Glass', tint: 0xa8ffd8, film: 1, css: '#a8ffd8', ach: 'record' },
  { id: 'rose', name: 'Rose Quartz', tint: 0xffb3dd, film: 1, css: '#ffb3dd', ach: 'combo8' },
  { id: 'gold', name: 'Golden Hour', tint: 0xffe28a, film: 0.8, css: '#ffe28a', ach: 'm1000' },
  { id: 'violet', name: 'Aurora', tint: 0xc9b0ff, film: 1.2, css: '#c9b0ff', ach: 'orbit' },
  { id: 'film', name: 'Soap Film', tint: 0xffffff, film: 2.2, css: 'conic-gradient(#ff9ad5, #fff59a, #9affd0, #9ac8ff, #e0a8ff, #ff9ad5)', ach: 'boss' },
  { id: 'rain', name: 'Raindrop', tint: 0xbfe4ff, film: 0.6, css: 'radial-gradient(circle at 35% 30%, #fff, #bfe4ff 45%, #6fb8e8)', ach: 'rain' },
  { id: 'prism', name: 'Prism', tint: 0xe6f6ff, film: 1.7, css: 'linear-gradient(135deg, #ff9a9a, #ffd59a, #fff59a, #a8ffb0, #9ad8ff, #c3a8ff)', ach: 'prism' },
  { id: 'orb', name: 'Aqua Orb', tint: 0x8fc8ff, film: 1.4, css: 'radial-gradient(circle at 35% 30%, #e6f7ff, #3fa9ff 45%, #0b4fb8)', ach: 'orbs' },
];

export const ACHIEVEMENTS = [
  { id: 'boss', name: 'End Task', desc: 'Defeat an error dialog boss' },
  { id: 'first', name: 'Hello, World', desc: 'Launch your first fish' },
  { id: 'chat', name: 'Is Anyone There?', desc: 'Say something in the open sea chat' },
  { id: 'saver', name: 'Are You Still There?', desc: 'Leave the menu alone until the bubbles come out' },
  { id: 'snip', name: 'Say Cheese', desc: 'Snip a picture of your run' },
  { id: 'record', name: 'Further Than Ever', desc: 'Swim past your own best distance' },
  { id: 'glass100', name: 'Glass Ceiling', desc: 'Break 100 bricks in total' },
  { id: 'popup5', name: 'Pop-up Blocker', desc: 'Close 5 pop-ups with their X button' },
  { id: 'ram', name: 'Downloaded More RAM', desc: 'Catch a RAM capsule' },
  { id: 'scam', name: 'Scammed', desc: 'Catch a "FREE mp3 Player" capsule' },
  { id: 'notresp', name: '(Not Responding)', desc: 'Survive a frozen scrollbar' },
  { id: 'dolphin', name: 'Dolphin Friend', desc: 'Bounce off a jumping dolphin or fish' },
  { id: 'house', name: 'Dream Home', desc: 'Reach the Frutiger Aero Household' },
  { id: 'flush', name: 'Plumbing Expert', desc: 'Take the toilet warp' },
  { id: 'flood', name: 'Wonderful Water', desc: 'Survive a flood' },
  { id: 'combo8', name: 'Combo Breaker', desc: 'Reach a ×8 combo' },
  { id: 'trick', name: 'Trick Shot', desc: 'Break 4 bricks before the bubble touches the scrollbar' },
  { id: 'pillar', name: 'Pressure Washer', desc: 'Let the current shatter a pillar' },
  { id: 'wall', name: 'People in Glass Houses', desc: 'Crack a pillar until it shatters' },
  { id: 'taskmgr', name: 'End Process', desc: 'Find the Task Manager (Ctrl+Shift+Esc is taken, try typing it)' },
  { id: 'clean', name: 'No Errors Reported', desc: 'Beat a boss without your scrollbar freezing once' },
  { id: 'butterfly', name: 'Butterfly Effect', desc: 'Catch 5 butterflies in one run' },
  { id: 'm1000', name: 'Defragmented', desc: 'Travel 1,000 m in one run' },
  { id: 'orbit', name: 'Glossy Orbit', desc: 'Reach the last zone' },
  { id: 'solution', name: 'Checked Online', desc: 'Look for a solution online' },
  { id: 'crash10', name: 'Turn It Off and On Again', desc: 'Crash 10 times' },
  { id: 'basic', name: 'Back to Aero', desc: 'Survive the Basic color scheme' },
  { id: 'konami', name: 'Up Up Down Down', desc: 'Enter a famous cheat code on the menu' },
  { id: 'orbs', name: 'Orb Collector', desc: 'Find all five hidden Aqua Orbs in one run' },
  { id: 'inbox', name: 'Inbox Zero', desc: 'Read every message in Windows Mail' },
  { id: 'prism', name: 'Full Spectrum', desc: 'Break a rainbow prism brick' },
  { id: 'rain', name: 'Spring Shower', desc: 'Swim through a whole rain shower' },
  { id: 'pnp', name: 'Plug and Play', desc: 'Connect a game controller' },
  { id: 'rated', name: 'Experience Index', desc: 'Rate your computer from the Computer icon' },
  { id: 'snap', name: 'Aero Snap', desc: 'Snap a window to the top of the screen' },
  { id: 'sticky', name: 'Sticky Situation', desc: 'Press Shift five times' },
  { id: 'aeroshake', name: 'Aero Shake', desc: 'Shake a window to clear the desktop' },
  { id: 'bubblewrap', name: 'Bubble Wrap', desc: 'Pop 50 bubbles drifting up the menu' },
  { id: 'cleanup', name: 'Freed Up Space', desc: 'Let Disk Cleanup delete 5 things in one sweep' },
  { id: 'darkroom', name: 'Darkroom', desc: 'Save a fixed copy of a picture in the Photo Gallery' },
];

// The narrator buddy speaks in the "beautiful frutiger aero household" meme voice.
export const LINES = {
  menu: ['wow, look at this beautiful frutiger aero menu.', 'man, this menu takes me so back to windows 7,'],
  intro: ['wow, look at this beautiful frutiger aero ocean.', 'the wonderful bubbles covering the screen,'],
  house: [
    'wow, look at this beautiful frutiger aero household.',
    'the wonderful water covering the ground,',
    'and not to mention the gorgeous fishes jumping around and splashing,',
    'oh my god its just like the good old days.',
    'man, this house takes me so back to when i played purble place on windows 7,',
    'man my childhood.',
    'this is my dream home, frutiger aero is so awesome man',
  ],
  lagoon: ['wow, the beautiful frutiger aero ocean again.'],
  hills: ['wow, look at this beautiful frutiger aero grass.', 'the wonderful hills covering the ground,'],
  aurora: ['oh my god its just like the default wallpaper.', 'man my childhood.'],
  orbit: ['wow, a beautiful frutiger aero planet.', 'this is my dream galaxy, frutiger aero is so awesome man'],
  crash: [
    'man my childhood.',
    'oh my god its just like the good old days.',
    'wow, look at this beautiful frutiger aero error message.',
    'fish.exe stopped working. just like the good old days.',
  ],
  popup: ['wow, look at this beautiful frutiger aero pop-up ad.', 'man, pop-ups. my childhood.'],
  scam: ['man, this takes me so back to when i downloaded free smileys on windows 7,'],
  toolbar: ['the wonderful toolbar covering the screen,'],
  dolphin: ['and not to mention the gorgeous dolphins jumping around and splashing,'],
  jumper: ['and not to mention the gorgeous fishes jumping around and splashing,'],
  notresp: ['oh my god, the scrollbar is not responding. just like the good old days.'],
  flush: ['wow, look at this beautiful frutiger aero toilet.'],
  dlreal: ['you found the real download button. legends say it was never found again.'],
  dlfake: ['that was not the download button. it never is.', 'man, fake download buttons. my childhood.'],
  scan: ['your pc has (1,337) issues. who could have seen this coming.'],
  monkey: ['you punched the monkey. claim your $20 prize never.'],
  adware: ['congratulations, your browser now has three more toolbars.'],
  flood: ['the wonderful water covering the ground,'],
  combo: ['frutiger aero is so awesome man'],
  nudge: ['man, nudges. my childhood.'],
  best: ['this is my dream score, frutiger aero is so awesome man'],
  shower: ['wow, look at all these beautiful frutiger aero pearls', 'it is raining pearls in my glossy ocean'],
  basic: ['no no no, not the basic theme! where did my glass go', 'the color scheme has been changed. i am not okay'],
  orb: ['an aqua orb! it was hiding in the glass the whole time', 'shiny. so shiny. that one goes on my desktop'],
  orbs: ['all five orbs. i feel like a windows sidebar gadget'],
  overclock: ['overclocked! my fans are spinning and i do not even have fans', 'four gigahertz of pure fish'],
  prism: ['a rainbow brick! taste the spectrum'],
  marquee: ['ah yes, the drag-select. very productive', 'selecting icons for no reason, the true 2007 experience'],
  rain: ['oh, rain on the glass. this is my favourite wallpaper', 'spring shower! the air smells like a screensaver'],
  winupd: ['configuring updates, do not turn off your fish. i would never', 'not the update screen, not now'],
  cleanup: ['disk cleanup is deleting the temporary internet files, and the bricks, apparently', 'ah yes, the sweet sound of a freshly cleaned hard drive'],
  shake: ['aero shake! the windows 7 classic, my desktop is so clean now'],
  record: ['wait, my fish has never swum this far before', 'new record, we are officially past the edge of the vista wallpaper'],
  multi: ['and not to mention the gorgeous fishes,'],
  aim: ['wow, look at this beautiful frutiger aero aim line.'],
  trick: ['wow, a beautiful frutiger aero trick shot.'],
  boss: ['wow, look at this beautiful frutiger aero error message.', 'man, error dialogs. my childhood.'],
  bossdown: ['task failed successfully. frutiger aero is so awesome man'],
  air: ['oh no, the beautiful frutiger aero bubble is running out of air. catch an air bubble with the scrollbar!'],
  pillar: ['wow, look at this beautiful frutiger aero glass. it broke.', 'the wonderful glass covering the ground,'],
};

export const TAGLINES = [
  'Now with 200% more gloss',
  'Best viewed in 1024×768',
  'Your PC is now 47% more aesthetic',
  'Remember to defragment your fish',
  'Bubbles: rendered. Nostalgia: maximum.',
  'Do not turn off your fish',
  'The wonderful water covering the ground',
  'Certified Frutiger Aero Household™',
  'Runs great on 512 MB of RAM',
];

export const PAUSE_LINES = [
  'Your fish is thinking about life',
  'Have you tried turning it off and on again?',
  'Taking a screenshot for your MySpace?',
  'Defragmenting bubbles… 3%',
  'The water is still covering the ground',
];

export const CRASH_TITLES = [
  'fish.exe has stopped working',
  'fish.exe is not responding',
  'Aqua Drift has encountered a problem',
  'Your fish ran into a problem',
];
export const CRASH_MSGS = [
  'A problem caused the fish to stop swimming correctly. Aqua OS will close the fish and notify you if a solution is available.',
  'The fish fell through the scrollbar. This is fine.',
  'An unexpected splash occurred at address 0x000F15H.',
  'The wonderful water is no longer covering the fish.',
];
export const SOLUTIONS = [
  'Searching for a solution… No solution found.',
  'Solution: do not fall.',
  'Have you tried turning your fish off and on again?',
  'Solution: download more RAM.',
  'Error 404: skill not found.',
  'Contacting Đăng Khoa\'s toilet for support…',
  'Solution found: every zone hides an Aqua Orb inside the glass.',
  'Solution found: rainbow bricks hold seven pearls.',
  'Solution found: while it rains, your air lasts twice as long.',
  'Solution found: you have unread mail on the desktop.',
];

export const NUDGERS = ['xX_d0lphin_Xx', '~*aero_gurl*~', 'sk8erboi2007', 'Đăng Khoa 🚽', '♥ bubble princess ♥', 'n00bslayer99'];

export const BOOT_LINES = [
  'Polishing bubbles…',
  'Installing nostalgia (2007)…',
  'Hiding Aqua Orbs in the glass…',
  'Calibrating dolphins…',
  'Applying gloss…',
  '99%… almost…',
];

// Fish classes: a passive trade-off plus one active ability (Space). Numbers tuned with test/balance.mjs.
export const FISH = {
  electra: {
    name: 'Electra', role: 'Trickster', r: 33, speed: 1, drain: 1, air: 0.9, score: 1, caps: 1, luck: 0, spin: 1.5, cutAir: 0.025,
    blurb: 'Spin shots curve hard. Less air per bubble.',
    passive: 'Static Spin',
    ab: 'hover', cost: 0.1, cd: 2.5, dur: 1.0, abName: 'Bubble Brake', abDesc: 'freezes in midair',
  },
  puffer: {
    name: 'Puffer', role: 'Tank', r: 33, speed: 0.88, drain: 1.03, air: 1, score: 1, caps: 1, luck: 0, spiky: 8,
    blurb: 'Spikes take a hit for the scrollbar. Slow.',
    passive: 'Spiky Hide',
    ab: 'puff', cost: 0.2, cd: 4, dur: 0, abName: 'Puff', abDesc: 'blasts the glass around it',
  },
  sword: {
    name: 'Swordfish', role: 'Striker', r: 32, speed: 1.03, drain: 1, air: 1, score: 1, caps: 1, luck: 0, dmg: 2, nr: 1.6,
    blurb: 'Hits twice as hard. Swims a bit fast.',
    passive: 'Pressure Point',
    ab: 'dash', cost: 0.07, cd: 1.5, dur: 0.75, windup: 0.15, force: 5, abName: 'Dash', abDesc: 'rams straight through glass',
  },
  wrasse: {
    name: 'Wrasse', role: 'Zapper', r: 31, speed: 1, drain: 1, air: 0.9, score: 1, caps: 1, luck: 0, wire: 125,
    blurb: 'Broken glass sparks to the next brick. Less air per bubble.',
    passive: 'Live Wire',
    ab: 'zap', cost: 0.1, cd: 3, dur: 0, zapLen: 760, abName: 'Zap', abDesc: 'shoots lightning ahead',
  },
  cuda: {
    name: 'Barracuda', role: 'Hunter', r: 29, speed: 1.03, drain: 1, air: 1, score: 0.8, caps: 1, luck: 0, keen: 1.1,
    blurb: 'Leans toward glass. Fast, but each pane pays less.',
    passive: 'Keen Eye',
    ab: 'strike', cost: 0.08, cd: 2, dur: 0.7, abName: 'Strike', abDesc: 'lunges and smashes the marked glass, then chains',
  },
  cherub: {
    name: 'Cherub', role: 'Healer', r: 33, speed: 1, drain: 1, air: 1.2, score: 0.85, caps: 1, luck: 0, angel: 0.3, team: 1,
    blurb: 'Breathes for the whole team. Fewer points.',
    passive: 'Guardian Angel',
    ab: 'bless', cost: 0.2, cd: 8, dur: 0, abName: 'Bless', abDesc: 'gives every teammate +15 O₂',
  },
  goldie: {
    name: 'Goldie', role: 'Lucky', r: 33, speed: 1, drain: 1.06, air: 1, score: 1, caps: 1.4, luck: 0.5, gold: 0.15, team: 1,
    blurb: 'Golden bubbles, fewer scams. Gets hungry.',
    passive: 'Midas Touch',
    ab: 'wish', cost: 0.14, cd: 5, dur: 0, abName: 'Wish', abDesc: 'drops a good capsule for everyone',
  },
  tang: {
    name: 'Tang', role: 'Buddy', r: 33, speed: 1, drain: 1, air: 1, score: 1, caps: 1.15, luck: 0.4, team: 1,
    blurb: 'Never swims alone.',
    passive: 'School',
    ab: 'twin', cost: 0.15, cd: 8, dur: 6, abName: 'School', abDesc: 'sends buddy bubbles to the team',
  },
  foureye: {
    name: 'Foureye', role: 'Seer', r: 33, speed: 1, drain: 1.04, air: 1, score: 1, caps: 1, luck: 0, wise: 1, team: 1,
    blurb: 'Never falls for junk. Gets hungry.',
    passive: 'False Eye',
    ab: 'peek', cost: 0.12, cd: 7, dur: 3.5, abName: 'Peek', abDesc: 'slows everything down',
  },
  parrot: {
    name: 'Parrotfish', role: 'Crusher', r: 33, speed: 1, drain: 1.04, air: 1, score: 1.12, caps: 1, luck: 0, team: 1,
    blurb: 'More points. Gets hungry.',
    passive: 'Coral Crunch',
    ab: 'crunch', cost: 0.18, cd: 9, dur: 3, abName: 'Crunch', abDesc: 'lets the team bite through glass',
  },
};
/** Shared co-op: each player's color, for their thumb and their fish's bubble. */
export const SLOT_COLORS = [0x2f9dff, 0xff8a2a, 0x4fcf3a, 0xc46bff];
export const FISH_IDS = Object.keys(FISH);
export const CORE_IDS = FISH_IDS.filter((k) => !FISH[k].team);
/** Abilities are paid for in air, but never below this much. */
export const AB_FLOOR = 0.08;
export const FISH_IMG = { electra: 'fish', puffer: 'fish-puffer', sword: 'fish-sword', cherub: 'fish-cherub', goldie: 'fish-goldie', parrot: 'fish-parrot', wrasse: 'fish-wrasse', tang: 'fish-tang', cuda: 'fish-cuda', foureye: 'fish-foureye' };
export const GOOD_CAPSULES = ['multi', 'wide', 'slow', 'net', 'magnet', 'pierce', 'shake', 'buddy'];
