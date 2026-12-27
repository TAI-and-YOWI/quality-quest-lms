// Applies db/migrations/*.sql once each, in order.
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const dir = new URL('../db/migrations/', import.meta.url);
export async function migrate(query) {
  await query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  for (const f of (await readdir(dir)).filter((x) => x.endsWith('.sql')).sort()) {
    if (done.has(f)) continue;
    await query(`BEGIN;\n${await readFile(new URL(f, dir), 'utf8')}\nINSERT INTO schema_migrations (name) VALUES ('${f}');\nCOMMIT;`);
    console.log('applied', f);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { databaseUrl, makePool } = await import('../server/db.js');
  if (!databaseUrl()) { console.warn('DATABASE_URL is not set: skipping migrations. Connect a database (Vercel > Storage > Neon) and redeploy.'); process.exit(0); }
  const pool = makePool(true), c = await pool.connect();
  try { await migrate((t) => c.query(t)); } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); await pool.end(); }
}
