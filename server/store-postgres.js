// PostgreSQL store. Table and column names come from code only; values are always bound parameters.
const JSONB = new Set(['data', 'detail', 'questions', 'answers', 'items', 'weak', 'value']);
const TABLES = new Set(['users', 'invites', 'sessions', 'progress', 'attempts', 'events', 'signoffs', 'surveys', 'settings']);
const id = (n) => { if (!/^[a-z_]+$/.test(n)) throw new Error('bad identifier'); return `"${n}"`; };
const tbl = (n) => { if (!TABLES.has(n)) throw new Error('bad table'); return id(n); };
const val = (k, v) => (JSONB.has(k) && v !== null && v !== undefined ? JSON.stringify(v) : v);
const fix = (r) => { for (const k in r) if (r[k] instanceof Date) r[k] = r[k].toISOString(); return r; };

export function postgresStore(query) { // query(text, params) -> { rows }
  const where = (w, params) => {
    const c = Object.entries(w).map(([k, v]) => (v === null ? `${id(k)} IS NULL` : (params.push(v), `${id(k)} = $${params.length}`)));
    return c.length ? ' WHERE ' + c.join(' AND ') : '';
  };
  return {
    async find(table, w = {}, { order, desc, limit } = {}) {
      const p = [];
      let sql = `SELECT * FROM ${tbl(table)}${where(w, p)}`;
      if (order) sql += ` ORDER BY ${id(order)}${desc ? ' DESC' : ''}`;
      if (limit) sql += ` LIMIT ${Number(limit) | 0}`;
      return (await query(sql, p)).rows.map(fix);
    },
    async insert(table, row) {
      const k = Object.keys(row);
      const r = await query(`INSERT INTO ${tbl(table)} (${k.map(id)}) VALUES (${k.map((_, i) => '$' + (i + 1))}) RETURNING *`, k.map((x) => val(x, row[x])));
      return fix(r.rows[0]);
    },
    async update(table, w, patch) {
      const p = [];
      const set = Object.entries(patch).map(([k, v]) => (p.push(val(k, v)), `${id(k)} = $${p.length}`));
      return (await query(`UPDATE ${tbl(table)} SET ${set}${where(w, p)} RETURNING *`, p)).rows.map(fix);
    },
    async remove(table, w) {
      if (!Object.keys(w).length) throw new Error('refusing to delete a whole table');
      const p = []; await query(`DELETE FROM ${tbl(table)}${where(w, p)}`, p);
    },
    async merge(user_id, module_id, patch, updated_at) {
      const r = await query(
        `INSERT INTO progress (user_id, module_id, data, updated_at) VALUES ($1,$2,$3::jsonb,$4)
         ON CONFLICT (user_id, module_id) DO UPDATE SET data = progress.data || EXCLUDED.data, updated_at = EXCLUDED.updated_at RETURNING data`,
        [user_id, module_id, JSON.stringify(patch), updated_at]);
      return r.rows[0].data;
    },
    async setting(key, value) {
      if (value === undefined) return (await query('SELECT value FROM settings WHERE key=$1', [key])).rows[0]?.value;
      await query('INSERT INTO settings (key,value) VALUES ($1,$2::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value', [key, JSON.stringify(value)]);
    },
  };
}
