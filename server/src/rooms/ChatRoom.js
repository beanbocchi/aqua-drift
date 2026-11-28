import { Room } from '@colyseus/core';
import { clean, num } from './BaseRoom.js';
import { NAME_MAX, CHAT_MAX, AVATARS } from '../../../shared/duel.js';

const HISTORY = 30;
const GAP_MS = 700;

/** One chat channel shared by everyone in the open sea, whichever sea room they are in. */
export class ChatRoom extends Room {
  maxClients = 500;
  history = [];
  users = new Map();
  messages = { say: (c, m) => this.say(c, m && m.text) };

  onJoin(client, options) {
    this.users.set(client.sessionId, { name: clean(options.name, NAME_MAX) || 'Guest', avatar: num(options.avatar, 0, AVATARS - 1) | 0, last: 0 });
    client.send('history', this.history);
  }

  onLeave(client) { this.users.delete(client.sessionId); }

  say(client, text) {
    const u = this.users.get(client.sessionId);
    const msg = clean(text, CHAT_MAX);
    const now = Date.now();
    if (!u || !msg || now - u.last < GAP_MS) return;
    u.last = now;
    const m = { name: u.name, avatar: u.avatar, text: msg };
    this.history.push(m);
    if (this.history.length > HISTORY) this.history.shift();
    this.broadcast('say', m);
  }
}
