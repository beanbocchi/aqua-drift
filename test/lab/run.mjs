// node test/lab/run.mjs [filter] — runs the lab scenarios against a fresh local server (PORT, default 6890), or LAB_URL, and prints one row each.
// Exit code 1 when any row breaks its scenario's `expect`. JSON=1 prints the rows as JSON too.
import { scenarios } from './scenarios.mjs';
import { startServer, join, link, roomCode, startRound, coopClient, drone, wait, stat, cutter } from './lab.mjs';

const filter = process.argv[2] || '';
const port = Number(process.env.PORT || 6890);
const r1 = (x) => Math.round(x * 10) / 10;

const cutters = [];
async function seat(srv, n, nets, prefix) {
  const code = roomCode(prefix), rooms = [];
  for (let i = 0; i < n; i++) {
    const net = nets[i % nets.length] || {};
    // A player with drops connects through a cutter, which run() fires at each drop time.
    const cut = net.drops ? await cutter(srv.url) : null;
    if (cut) { cutters.push(cut); for (const d of net.drops) { const [at, len = 0] = [].concat(d); setTimeout(() => cut.cut(len * 1000), at * 1000 + 3000); } }
    rooms.push(await join(cut ? cut.url : srv.url, code, { name: 'P' + i, create: i === 0, up: link(net), down: link(net), tab: code + i }));
  }
  return rooms;
}

/** Waits out the round; with LAB_WINDOW=<secs>, prints rollback cost, depth and forced inputs per window, to see trends. */
async function watch(srv, cs, secs) {
  const win = Number(process.env.LAB_WINDOW) || 0;
  if (!win) return wait(secs * 1000);
  const from = {}, slice = (k) => { const s = stat(); for (const c of cs) for (const v of c.met[k].raw().slice(from[c.G.me + k] || 0)) s.add(v); for (const c of cs) from[c.G.me + k] = c.met[k].n; return s.sum(); };
  let forced = (await srv.stats()).counts?.teamForced || 0;
  for (let t = win; t <= secs; t += win) {
    await wait(win * 1000);
    const st = await srv.stats(), f = st.counts?.teamForced || 0, rb = slice('rbMs'), dp = slice('depth'), cf = slice('confirmMs');
    console.log(`     ${String(t).padStart(4)}s rbP95=${r1(rb.p95)} depthP95=${dp.p95} confirmP95=${Math.round(cf.p95)} forced=${f - forced} heapMB=${Math.round(process.memoryUsage().heapUsed / 1048576)}`);
    forced = f;
  }
}

async function coop(srv, sc) {
  const rooms = await seat(srv, sc.players.length, sc.players, 'C');
  const cs = await Promise.all(rooms.map((r, i) => coopClient(r, `${sc.name}-${i}-${Date.now()}`, { stalls: sc.players[i].stalls || [], oneWay: sc.sync === false ? 0 : sc.players[i].lag || 0 })));
  await startRound(rooms, 'coop');
  await watch(srv, cs, sc.secs);
  cs.forEach((c) => c.stop());
  rooms.forEach((r) => r.leave());
  const all = (k) => { const s = stat(); for (const c of cs) for (const v of c.met[k].raw()) s.add(v); return s.sum(); };
  const rb = all('rbMs'), own = all('ownFish'), ot = all('ownThumb'), mf = all('mateFish'), mt = all('mateThumb'), cf = all('confirmMs'), gap = all('finGap'), dep = all('depth');
  return {
    desync: cs.reduce((a, c) => a + c.met.desync, 0), resets: cs.reduce((a, c) => a + c.met.resets, 0),
    rbP95: r1(rb.p95), rbMax: r1(rb.max), depthP95: dep.p95, ownJumpP95: r1(own.p95), ownThumbP95: r1(ot.p95), mateFishP95: r1(mf.p95), mateThumbP95: r1(mt.p95),
    confirmP95: Math.round(cf.p95), finGapP95: Math.round(gap.p95), ticks: cs[0].G.tick,
    ...(sc.players.some((p) => p.drops) && { drops: cs.reduce((a, c) => a + c.met.drops, 0), holes: cs.reduce((a, c) => a + c.met.holes, 0), backMs: Math.max(...cs.map((c) => c.met.backMs)), behind: Math.max(...cs.map((c) => cs[0].G.tick - c.G.tick)) }),
  };
}

async function drones(srv, sc) {
  const rooms = await seat(srv, sc.players.length, sc.players, 'D');
  const ds = rooms.map((r, i) => drone(r, { stalls: sc.players[i].stalls || [] }));
  await startRound(rooms, sc.mode);
  // A late joiner watches player 0: vin is the input stream a spectator replays, so its gaps are what watching looks like.
  const net = sc.watcher || {};
  const w = await join(srv.url, rooms[0].state.code, { name: 'Watcher', up: link(net), down: link(net) });
  const wd = drone(w);
  await wait(1000);
  w.send('view', { id: rooms[0].sessionId });
  await wait(sc.secs * 1000);
  [...ds, wd].forEach((d) => d.stop());
  [...rooms, w].forEach((r) => r.leave());
  const g = wd.gaps.sum();
  return { vinN: g.n, vinGapP95: Math.round(g.p95), vinGapMax: Math.round(g.max) };
}

async function load(srv, sc) {
  const all = [], ds = [];
  for (let k = 0; k < sc.rooms; k++) {
    const rooms = await seat(srv, sc.per, [{}], 'L');
    all.push(rooms);
    ds.push(...rooms.map((r) => drone(r)));
  }
  await Promise.all(all.map((rooms) => startRound(rooms, sc.mode)));
  await srv.stats(true);
  const c0 = srv.cpu(), t0 = Date.now();
  await wait(sc.secs * 1000);
  const cpuPct = Math.round((srv.cpu() - c0) / (Date.now() - t0) * 100);
  ds.forEach((d) => d.stop());
  all.flat().forEach((r) => r.leave());
  return { players: sc.rooms * sc.per, cpuPct };
}

/** One abusive client floods a message; spamOut is how much of it the server passed on to someone else. */
async function spam(srv, sc) {
  let out = 0, flood, all;
  if (sc.spam === 'view') {
    const rooms = await seat(srv, 2, [{}], 'S');
    const ds = rooms.map((r) => drone(r));
    await startRound(rooms, sc.mode);
    const w = await join(srv.url, rooms[0].state.code, { name: 'W' });
    for (const k of ['world', 'tworld']) w.onMessage(k, () => out++);
    flood = () => w.send('view', { id: rooms[0].sessionId });
    all = { stop: () => ds.forEach((d) => d.stop()), rooms: [...rooms, w] };
  } else {
    const peer = await join(srv.url, '', { name: 'Peer', kind: 'sea' }), bad = await join(srv.url, '', { name: 'Spam', kind: 'sea' });
    peer.onMessage('ko', () => out++);
    flood = () => { bad.send('die'); bad.send('swim', {}); };
    all = { stop: () => {}, rooms: [peer, bad] };
  }
  await wait(500);
  out = 0;
  const c0 = srv.cpu(), t0 = Date.now();
  const iv = setInterval(() => { for (let i = 0; i < 20; i++) flood(); }, 5);
  await wait(sc.secs * 1000);
  clearInterval(iv);
  const cpuPct = Math.round((srv.cpu() - c0) / (Date.now() - t0) * 100);
  all.stop();
  all.rooms.forEach((r) => r.leave());
  return { cpuPct, spamOut: out };
}

const RUN = { coop, drones, load, spam };
// Each expect key: the row field it limits; a number is a maximum, { min } a minimum.
const checks = (row, exp) => Object.entries(exp).filter(([k, v]) => (v.min !== undefined ? !(row[k] >= v.min) : !(row[k] <= v)))
  .map(([k, v]) => (v.min !== undefined ? `${k} ${row[k]} < ${v.min}` : `${k} ${row[k]} > ${v}`));

// LAB_URL: run against a server that is already up (e.g. production); its /stats and CPU are not read.
const remote = process.env.LAB_URL;
const srv = remote
  ? { url: remote, stats: async () => ({ loop: {}, counts: {}, mem: 0 }), cpu: () => 0, stop: async () => {}, log: () => '' }
  : await startServer({ port });
const rows = [];
let failed = 0;
try {
  // Remote runs never load or flood someone else's server, and can't cut a TLS link.
  for (const sc of scenarios.filter((s) => s.name.includes(filter) && (!s.slow || (filter && s.name.startsWith(filter))) && !(remote && (s.kind === 'load' || s.kind === 'spam' || s.players?.some((p) => p.drops))))) {
    const mem0 = (await srv.stats(true)).mem;
    const t0 = Date.now();
    let row;
    try {
      row = await RUN[sc.kind](srv, sc);
      const st = await srv.stats();
      if (!remote) Object.assign(row, { loopP99: st.loop.p99, loopMax: st.loop.max, mem: st.mem, memGrowth: st.mem - mem0, ...st.counts });
    } catch (e) { row = { error: String(e.message || e).slice(0, 120) }; }
    const bad = row.error ? [row.error] : checks(row, sc.expect || {});
    if (bad.length) failed++;
    rows.push({ name: sc.name, ok: !bad.length, secs: Math.round((Date.now() - t0) / 1000), ...row, bad });
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${sc.name.padEnd(14)} ${Object.entries(row).map(([k, v]) => `${k}=${v}`).join(' ')}${bad.length ? '\n     ✗ ' + bad.join(', ') : ''}`);
    await wait(500);
  }
} finally { cutters.forEach((c) => c.close()); await srv.stop(); }
if (process.env.JSON) console.log(JSON.stringify(rows, null, 1));
if (/Error|error/.test(srv.log())) console.log('--- server log ---\n' + srv.log().split('\n').filter((l) => /rror/.test(l)).slice(0, 20).join('\n'));
process.exit(failed ? 1 : 0);
