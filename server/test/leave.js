// Leaving: a closed or reloaded tab (1001; 1000 here, as clients cannot send 1001) is gone at once; a lost connection keeps its seat;
// the same tab joining again drops the seat its old session still held, so nobody shows up twice.
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';

const url = process.env.URL || 'http://localhost:6767';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout: ' + fn); await wait(30); } };
const code = 'L' + Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[01IO]/g, 'Z');
const quiet = (r) => { for (const k of ['chat', 'nudged', 'run', 'ev', 'snap', 'world']) r.onMessage(k, () => {}); return r; };

const host = quiet(await new Client(url).create('match', { code, name: 'Host', tab: 'host' }));
const names = () => [...host.state.players.values()].map((p) => p.name).sort().join(',');

const a = quiet(await new Client(url).join('match', { code, name: 'Tab', tab: 'tab-a' }));
await until(() => host.state.players.size === 2);
a.reconnection.enabled = false;
a.connection.close(1000);
await until(() => host.state.players.size === 1, 3000);
console.log('closed tab gone:', names());

const b = quiet(await new Client(url).join('match', { code, name: 'Drop', tab: 'tab-b' }));
await until(() => host.state.players.size === 2);
b.reconnection.enabled = false;
b.connection.close(4999);
await until(() => [...host.state.players.values()].some((p) => p.name === 'Drop' && !p.connected));
await wait(500);
assert.equal(host.state.players.size, 2, 'a lost connection keeps its seat');
console.log('dropped seat held:', names());

const b2 = quiet(await new Client(url).join('match', { code, name: 'Drop', tab: 'tab-b' }));
await until(() => host.state.players.size === 2 && [...host.state.players.values()].every((p) => p.connected), 3000);
assert.equal(names(), 'Drop,Host');
console.log('reloaded tab once:', names());

host.leave(); b2.leave();
await wait(200);
console.log('leave ok');
process.exit(0);
