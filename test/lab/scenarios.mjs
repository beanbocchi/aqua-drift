// Lab scenarios, as data. Add one by appending to the list; `run.mjs <filter>` runs those whose name contains it.
// net: per-player link, both directions (one-way ms). stalls: [[atSec, forSec]] the tab is hidden.
// expect: limits on the result row (see run.mjs `checks`): a number is a maximum, { min } a minimum; a missing key is not checked.
// slow: runs only when the filter starts its name (e.g. `run.mjs soak`), not in the default pass.
const clean = {};
const home = { lag: 25, jitter: 15 };
const mobile = { lag: 70, jitter: 60, spike: 250, spikeEvery: 3000 };
const far = { lag: 140, jitter: 40 };

const coopOk = { desync: 0, resets: 0, rbP95: 6, ownJumpP95: 1, ownThumbP95: 2, mateThumbP95: 40 };

export const scenarios = [
  { name: 'coop2-clean', kind: 'coop', secs: 25, players: [clean, clean], expect: { ...coopOk, confirmP95: 150 } },
  { name: 'coop2-home', kind: 'coop', secs: 25, players: [home, home], expect: { ...coopOk, confirmP95: 250 } },
  { name: 'coop3-mobile', kind: 'coop', secs: 30, players: [home, mobile, home], expect: { ...coopOk, rbP95: 8, mateThumbP95: 80 } },
  // Four clients share one node process here, so their GC lands in each other's rollbacks: a looser rbP95.
  { name: 'coop4-mixed', kind: 'coop', secs: 30, players: [clean, home, far, mobile], expect: { ...coopOk, rbP95: 10, mateThumbP95: 90 } },
  // drops: [sec | [sec, downSecs], …] after the round starts (approx.), the player's connection is cut (and refused for downSecs); the SDK reconnects.
  { name: 'coop2-drop', kind: 'coop', secs: 25, players: [home, { ...home, drops: [8] }], expect: { desync: 0, rbP95: 6, ownJumpP95: 1, drops: { min: 1 }, backMs: 5000, behind: 30 } },
  { name: 'coop2-outage', kind: 'coop', secs: 25, players: [home, { ...home, drops: [[8, 4]] }], expect: { desync: 0, rbP95: 8, drops: { min: 1 }, backMs: 9000, behind: 30 } },
  { name: 'coop2-stall', kind: 'coop', secs: 25, players: [home, { ...home, stalls: [[8, 3]] }], expect: { desync: 0, resets: 0, rbP95: 6, ownJumpP95: 1 } },
  // drones: a late joiner watches player 0 over `watcher`'s link; vinGap is how evenly the watched inputs arrive.
  { name: 'royale4', kind: 'drones', mode: 'royale', secs: 20, players: [home, home, mobile, far], watcher: mobile, expect: { loopP99: 30, vinN: { min: 200 }, vinGapP95: 250 } },
  { name: 'sea6', kind: 'drones', mode: 'sea', secs: 20, players: [home, home, home, mobile, mobile, far], expect: { loopP99: 30, vinN: { min: 200 }, vinGapP95: 250 } },
  { name: 'load-royale', kind: 'load', mode: 'royale', rooms: 12, per: 4, secs: 25, expect: { loopP99: 40, cpuPct: 90 } },
  { name: 'load-coop', kind: 'load', mode: 'coop', rooms: 12, per: 4, secs: 25, expect: { loopP99: 40, cpuPct: 90 } },
  // Abuse: one client floods a message at ~4000/s. The guards keep the server cool and pass almost nothing on.
  { name: 'spam-view', kind: 'spam', spam: 'view', mode: 'royale', secs: 6, expect: { cpuPct: 60, spamOut: 30 } },
  { name: 'spam-swim', kind: 'spam', spam: 'swim', secs: 6, expect: { cpuPct: 60, spamOut: 30 } },
  // Minutes-long rounds: clock drift, growing rollback depth, leaks. memGrowth is server MB gained over the run.
  { name: 'soak-coop', slow: true, kind: 'coop', secs: 300, players: [home, mobile, far], expect: { ...coopOk, rbP95: 10, mateThumbP95: 90, memGrowth: 40 } },
  { name: 'soak-load', slow: true, kind: 'load', mode: 'coop', rooms: 12, per: 4, secs: 300, expect: { loopP99: 40, cpuPct: 90, memGrowth: 60 } },
];
