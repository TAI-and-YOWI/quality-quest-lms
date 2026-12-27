// Node wiring: PostgreSQL, password hashing, e-mail and the HTTP adapter.
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { createApp } from './core.js';
import { open } from './private-content.js';
import { postgresStore } from './store-postgres.js';

const kdf = promisify(scrypt), OPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const randomToken = (n) => randomBytes(n).toString('hex');
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export async function hashPassword(p) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await kdf(p, salt, 32, OPT)).toString('hex')}`; }
const DUMMY = '00'.repeat(16) + ':' + '00'.repeat(32);
export async function verifyPassword(p, stored) { // does the same work for unknown emails, so timing tells nothing
  const [s, h] = (stored || DUMMY).split(':'), k = await kdf(p, Buffer.from(s, 'hex'), 32, OPT);
  return timingSafeEqual(k, Buffer.from(h, 'hex')) && !!stored;
}
export const loadContent = () => {
  const at = (f) => new URL(`../content/${f}`, import.meta.url), text = (f) => readFileSync(at(f), 'utf8'), j = (f) => JSON.parse(text(f));
  const p = existsSync(at('private/course.json')) ? { course: j('private/course.json'), bank: j('private/question-bank.json') } : open(text('private.enc').replace(/\s/g, ''), process.env.CONTENT_KEY);
  return { course: p.course, game: j('game.json'), bank: p.bank, tracks: j('tracks.json') };
};
async function sendMail(to, subject, html) {
  const { RESEND_API_KEY: key, MAIL_FROM: from } = process.env;
  if (!key || !from) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to, subject, html }) });
    return r.ok;
  } catch { return false; }
}
const appUrl = () => process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');

export function nodeApp(query, over = {}) {
  return createApp({ store: postgresStore(query), content: loadContent(), randomToken, sha256, hashPassword, verifyPassword, sendMail, env: { ...process.env, APP_URL: appUrl() }, onError: (e) => console.error(e), ...over });
}

const COOKIE = 'qq_session';
async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
  let s = ''; for await (const c of req) { s += c; if (s.length > 200_000) throw new Error('too large'); }
  return s ? JSON.parse(s) : {};
}
export function httpHandler(app) {
  return async (req, res) => {
    const url = new URL(req.url, 'http://x'), route = url.searchParams.get('__r') ?? url.pathname.replace(/^\/api\/?/, '');
    const send = (status, data, cookie) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); if (cookie) res.setHeader('Set-Cookie', cookie); res.end(JSON.stringify(data)); };
    // Writes must come from our own page: a custom header cannot be sent cross-site without permission.
    if (req.method !== 'GET' && req.headers['x-quality-quest'] !== '1') return send(403, { error: 'Request blocked.' });
    let body; try { body = req.method === 'GET' ? {} : await readBody(req); } catch { return send(400, { error: 'Bad request.' }); }
    const token = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || null;
    const r = await app({ method: req.method, route, query: Object.fromEntries(url.searchParams), body, token });
    const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
    const cookie = r.session === undefined ? null : r.session ? `${COOKIE}=${r.session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure}` : `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
    send(r.status, r.data, cookie);
  };
}
