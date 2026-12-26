// SQLite in memory, dressed up like Cloudflare's D1, so the service can't tell the difference.
export function localDb(SQL, bytes) {
  const db = new SQL.Database(bytes);
  const all = (sql, v) => { const s = db.prepare(sql); try { s.bind(v); const results = []; while (s.step()) results.push(s.getAsObject()); return { results }; } finally { s.free(); } };
  const make = (sql, v = []) => ({ sql, v, bind: (...v) => make(sql, v), all: async () => all(sql, v), run: async () => all(sql, v), first: async () => all(sql, v).results[0] ?? null });
  return { prepare: sql => make(sql), save: () => db.export(),
    async batch(list) { db.exec("BEGIN"); try { const out = list.map(s => all(s.sql, s.v)); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
}
