import express from 'express';
import { defineServer, defineRoom } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { RoyaleRoom } from './rooms/RoyaleRoom.js';
import { FvwRoom } from './rooms/FvwRoom.js';
import { CoopRoom } from './rooms/CoopRoom.js';
import { SeaRoom } from './rooms/SeaRoom.js';
import { ChatRoom } from './rooms/ChatRoom.js';
import { DEFAULT_PORT } from '../../shared/duel.js';
import { topBoard, flushBoard } from './leaderboard.js';

const port = Number(process.env.PORT) || DEFAULT_PORT;
const web = process.env.WEB_DIR;

const server = defineServer({
  transport: new WebSocketTransport({ pingInterval: 5000, pingMaxRetries: 3 }),
  greet: false,
  rooms: {
    royale: defineRoom(RoyaleRoom).filterBy(['code']),
    fvw: defineRoom(FvwRoom).filterBy(['code']),
    coop: defineRoom(CoopRoom).filterBy(['code']),
    sea: defineRoom(SeaRoom),
    chat: defineRoom(ChatRoom),
  },
  express: (app) => {
    app.get('/healthz', (_req, res) => res.send('ok'));
    app.get('/leaderboard', (_req, res) => { res.set('Access-Control-Allow-Origin', '*'); res.set('Cache-Control', 'no-store'); res.json(topBoard()); });
    if (web) app.use(express.static(web, { maxAge: '10m' }));
  },
});

process.on('exit', flushBoard);
server.listen(port).then(() => console.log(`aqua-drift server on :${port}${web ? ` serving ${web}` : ''}`));
