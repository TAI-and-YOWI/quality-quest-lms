// Local server: `npm run dev`. Uses DATABASE_URL if set, else an embedded PostgreSQL (PGlite) in .data/.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { databaseUrl, makePool } from './db.js';
import { nodeApp, httpHandler } from './node.js';
import { migrate } from '../scripts/migrate.js';
const root = new URL('../public', import.meta.url).pathname, port = Number(process.env.PORT || 3000);
let query;
if (databaseUrl()) { const pool = makePool(); query = (t, p) => pool.query(t, p); await migrate(query); }
else { const { PGlite } = await import('@electric-sql/pglite'); const db = new PGlite(process.env.PGLITE_DIR || '.data'); query = (t, p) => (p ? db.query(t, p) : db.exec(t).then((r) => r.at(-1) || { rows: [] })); await migrate(query); }
const api = httpHandler(nodeApp(query)), types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const headers = Object.fromEntries(JSON.parse(await readFile(new URL('../vercel.json', import.meta.url))).headers[0].headers.map((h) => [h.key, h.value]).filter(([k]) => k !== 'Strict-Transport-Security'));
http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  const p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api')) return api(req, res);
  try { const f = normalize(join(root, p === '/' ? 'index.html' : p)); if (!f.startsWith(root)) throw 0; const b = await readFile(f); res.setHeader('Content-Type', types[extname(f)] || 'application/octet-stream'); res.end(b); }
  catch { res.statusCode = 404; res.end('Not found'); }
}).listen(port, () => console.log(`Quality Quest on http://localhost:${port}`));
