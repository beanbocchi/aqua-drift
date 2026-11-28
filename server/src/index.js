import express from 'express';
import { defineServer, defineRoom } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DuelRoom } from './rooms/DuelRoom.js';
import { RoyaleRoom } from './rooms/RoyaleRoom.js';
import { CoopRoom } from './rooms/CoopRoom.js';
import { SeaRoom } from './rooms/SeaRoom.js';
import { ChatRoom } from './rooms/ChatRoom.js';
import { DEFAULT_PORT } from '../../shared/duel.js';

const port = Number(process.env.PORT) || DEFAULT_PORT;
const web = process.env.WEB_DIR;

const server = defineServer({
  transport: new WebSocketTransport({ pingInterval: 5000, pingMaxRetries: 3 }),
  greet: false,
  rooms: {
    duel: defineRoom(DuelRoom).filterBy(['code']),
    royale: defineRoom(RoyaleRoom).filterBy(['code']),
    coop: defineRoom(CoopRoom).filterBy(['code']),
    sea: defineRoom(SeaRoom),
    chat: defineRoom(ChatRoom),
  },
  express: (app) => {
    app.get('/healthz', (_req, res) => res.send('ok'));
    if (web) app.use(express.static(web, { maxAge: '10m' }));
  },
});

server.listen(port).then(() => console.log(`aqua-drift server on :${port}${web ? ` serving ${web}` : ''}`));
