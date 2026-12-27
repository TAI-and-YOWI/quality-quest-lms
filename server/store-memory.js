// In-memory store with the same interface as store-postgres.js. Used by the tests and the browser demo.
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const match = (row, where) => Object.entries(where).every(([k, v]) => (v === null ? row[k] == null : row[k] === v));
export function memoryStore(seed = {}) {
  const t = clone(seed);
  const tab = (n) => (t[n] ||= []);
  return {
    async find(table, where = {}, { order, desc, limit } = {}) {
      let r = tab(table).filter((x) => match(x, where));
      if (order) r = r.map((x, i) => [x, i]).sort(([a, i], [b, j]) => ((a[order] > b[order] ? 1 : a[order] < b[order] ? -1 : i - j) * (desc ? -1 : 1))).map(([x]) => x);
      return clone(limit ? r.slice(0, limit) : r);
    },
    async insert(table, row) { tab(table).push(clone(row)); return clone(row); },
    async update(table, where, patch) {
      const r = tab(table).filter((x) => match(x, where));
      r.forEach((x) => Object.assign(x, clone(patch)));
      return clone(r);
    },
    async remove(table, where) { t[table] = tab(table).filter((x) => !match(x, where)); },
    async merge(user_id, module_id, patch, updated_at) {
      let r = tab('progress').find((x) => x.user_id === user_id && x.module_id === module_id);
      if (!r) { r = { user_id, module_id, data: {} }; tab('progress').push(r); }
      Object.assign(r.data, clone(patch)); r.updated_at = updated_at;
      return clone(r.data);
    },
    async setting(key, value) {
      if (value === undefined) return clone(tab('settings').find((x) => x.key === key)?.value);
      await this.remove('settings', { key }); tab('settings').push({ key, value: clone(value) });
    },
    dump: () => clone(t),
  };
}
