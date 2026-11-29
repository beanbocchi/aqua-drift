import express from 'express';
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
    if (web) app.use(express.static(web, { maxAge: '10m' }));
  },
});

process.on('exit', flushBoard);
server.listen(port).then(() => console.log(`aqua-drift server on :${port}${web ? ` serving ${web}` : ''}`));
