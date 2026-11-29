import express from 'express';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
import { defineServer, defineRoom, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { MatchRoom } from './rooms/MatchRoom.js';
import { SeaRoom } from './rooms/SeaRoom.js';
import { ChatRoom } from './rooms/ChatRoom.js';
import { DEFAULT_PORT } from '../../shared/duel.js';
import { topBoard, flushBoard } from './leaderboard.js';
import { feedbackRoute } from './feedback.js';
import { stats } from './stats.js';

const port = Number(process.env.PORT) || DEFAULT_PORT;
const web = process.env.WEB_DIR;

let online = null, onlineAt = 0;
async function countOnline() {
  if (online && Date.now() - onlineAt < 2000) return online;
  const out = { sea: 0, match: 0 };
  for (const r of await matchMaker.query({})) if (r.name in out) out[r.name] += r.clients;
  onlineAt = Date.now();
  return (online = out);
}

// The page inlines its code, so it is big and worth compressing once at start instead of per request.
const page = web && readFile(`${web}/index.html`).then(async (raw) => ({
  raw,
  br: await promisify(zlib.brotliCompress)(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }),
  gz: await promisify(zlib.gzip)(raw, { level: 9 }),
  tag: `"${createHash('sha1').update(raw).digest('base64url')}"`,
})).catch(() => null);

async function sendPage(req, res, next) {
  const p = await page;
  if (!p) return next();
  res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: p.tag, Vary: 'Accept-Encoding' });
  if (req.headers['if-none-match'] === p.tag) return res.status(304).end();
  const ae = req.headers['accept-encoding'] || '';
  const [body, enc] = /\bbr\b/.test(ae) ? [p.br, 'br'] : /\bgzip\b/.test(ae) ? [p.gz, 'gzip'] : [p.raw, null];
  if (enc) res.set('Content-Encoding', enc);
  res.send(body);
}

const server = defineServer({
  transport: new WebSocketTransport({ pingInterval: 5000, pingMaxRetries: 3 }),
  greet: false,
  rooms: {
    match: defineRoom(MatchRoom).filterBy(['code']),
    sea: defineRoom(SeaRoom),
    chat: defineRoom(ChatRoom),
  },
  express: (app) => {
    app.get('/healthz', (_req, res) => res.send('ok'));
    if (process.env.AQUA_STATS === '1') app.get('/stats', async (req, res) => res.json({ ...stats(req.query.reset === '1'), rooms: (await matchMaker.query({})).length }));
    feedbackRoute(app);
    app.get('/leaderboard', (_req, res) => { res.set('Access-Control-Allow-Origin', '*'); res.set('Cache-Control', 'no-store'); res.json(topBoard()); });
    app.get('/online', async (_req, res) => {
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Cache-Control', 'no-store');
      try { res.json(await countOnline()); } catch { res.status(500).json({}); }
    });
    if (web) app.get(['/', '/index.html'], sendPage);
    if (web) app.use(express.static(web, { maxAge: '10m' }));
  },
});

process.on('exit', flushBoard);
server.listen(port).then(() => console.log(`aqua-drift server on :${port}${web ? ` serving ${web}` : ''}`));
