// Player feedback from the desktop's Feedback window, one JSON line each in DATA_DIR/feedback.jsonl.
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';

const DIR = process.env.DATA_DIR || '';
const FILE = DIR ? join(DIR, 'feedback.jsonl') : '';
const TEXT_MAX = 1000, NAME_MAX = 24, PER_HOUR = 6;
const recent = new Map();

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);

function allowed(ip) {
  const now = Date.now(), list = (recent.get(ip) || []).filter((t) => now - t < 3600e3);
  if (list.length >= PER_HOUR) return false;
  list.push(now);
  recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return true;
}

export function feedbackRoute(app) {
  app.post('/feedback', express.text({ type: '*/*', limit: '4kb' }), (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    let m;
    try { m = JSON.parse(req.body || '{}'); } catch { return res.status(400).json({ ok: false }); }
    const text = clean(m.text, TEXT_MAX);
    if (!text) return res.status(400).json({ ok: false });
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (!allowed(ip)) return res.status(429).json({ ok: false });
    const line = { at: new Date().toISOString(), name: clean(m.name, NAME_MAX), text, mode: clean(m.mode, 12), best: Number(m.best) | 0, ua: clean(req.headers['user-agent'], 160) };
    try {
      if (FILE) { mkdirSync(DIR, { recursive: true }); appendFileSync(FILE, JSON.stringify(line) + '\n'); }
      else console.log('feedback', line);
    } catch (e) { console.warn('feedback save failed', e.message); return res.status(500).json({ ok: false }); }
    res.json({ ok: true });
  });
}
