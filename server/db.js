// STUB (do not edit): same shape as the real module. A temp-file database with the existing tables; requests made inside
// asyncLocalStorage.run({db: sandboxDb}, fn) go to that sandbox.
const fs = require('fs'), os = require('os'), path = require('path'), Database = require('better-sqlite3');
const { AsyncLocalStorage } = require('async_hooks');
const file = process.env.STUB_DB || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'db-')), 'stub.db');
const db = new Database(file); db.pragma('journal_mode = WAL');
const root = path.join(__dirname, '..');
for (const f of ['schema.sql', 'app_comments.sql', 'schema5s.sql']) {
  if (!fs.existsSync(path.join(root, f))) continue;
  const sql = fs.readFileSync(path.join(root, f), 'utf8').split('\n').filter(l => !l.startsWith('--')).join('\n');
  for (const stmt of sql.split(/;[ \t]*(?:--[^\n]*)?(?:\n|$)/)) { if (!stmt.trim()) continue; try { db.exec(stmt); } catch (e) { if (!/duplicate column|already exists/.test(e.message)) console.warn('schema:', e.message); } }
}
db.exec("CREATE TABLE IF NOT EXISTS sbx_state(sandbox_id TEXT PRIMARY KEY, mode TEXT, rev INTEGER); CREATE TABLE IF NOT EXISTS sbx_overlay(sandbox_id TEXT, tbl TEXT, pk TEXT, kind TEXT, row_json TEXT, PRIMARY KEY(sandbox_id,tbl,pk));");
const asyncLocalStorage = new AsyncLocalStorage();
const current = () => (asyncLocalStorage.getStore() || {}).db || db;
module.exports = new Proxy({}, { get(t, p) {
  if (p === 'masterDb') return db;
  if (p === 'asyncLocalStorage') return asyncLocalStorage;
  if (p === 'cow') return cow;
  const d = current(); const v = d[p]; return typeof v === 'function' ? v.bind(d) : v;
} });
const cow = fs.existsSync(path.join(__dirname, 'sandboxCow.js')) ? require('./sandboxCow')(db) : null;
