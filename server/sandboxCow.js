'use strict';









const Database = require('better-sqlite3');

const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const ID_BASE = 1000000;

module.exports = function createCow(masterDb) {
  const livePath = masterDb.name;
  const pool = new Map();
  const clean = (id) => String(id || '').replace(/[^a-zA-Z0-9_\-]/g, '_');

  function layeredTables(conn) {
    return conn.prepare("SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_%' ESCAPE '\\'")
      .all().map(r => r.name).filter(n => !n.startsWith('sbx_'));
  }


  function getState(id) {
    return masterDb.prepare('SELECT mode, rev FROM sbx_state WHERE sandbox_id = ?').get(id) || { mode: 'detached', rev: 0 };
  }

  function build(id) {
    const conn = new Database(livePath, { readonly: true, fileMustExist: true });
    const st = getState(id);
    const tables = layeredTables(conn);
    const meta = {};
    conn.exec('CREATE TEMP TABLE _tomb(tbl TEXT NOT NULL, pk TEXT NOT NULL, PRIMARY KEY(tbl,pk)); CREATE TEMP TABLE _cl(id INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, pk TEXT);' +
      'CREATE TEMP TABLE _lastid(k INTEGER PRIMARY KEY, v); CREATE TEMP TABLE _chg(k INTEGER PRIMARY KEY, n INTEGER); INSERT INTO _chg VALUES (1,0);');
    for (const t of tables) {
      const ci = conn.prepare(`PRAGMA main.table_info(${q(t)})`).all();
      const pkc = ci.filter(c => c.pk > 0).sort((a, b) => a.pk - b.pk).map(c => c.name);
      const pk = pkc.length ? pkc : ci.map(c => c.name);
      const cols = ci.map(c => c.name);
      const intPk = pkc.length === 1 && /^INTEGER$/i.test(ci.find(c => c.name === pkc[0]).type || '');
      const defs = ci.map(c => {
        let d = q(c.name) + ' ' + (c.type || '');
        if (intPk && c.name === pkc[0]) return d + ' PRIMARY KEY AUTOINCREMENT';
        if (c.notnull) d += ' NOT NULL';
        if (c.dflt_value != null) d += ' DEFAULT ' + c.dflt_value;
        return d;
      });
      if (!intPk) defs.push(`PRIMARY KEY (${pk.map(q).join(',')})`);
      const uniq = [];
      for (const ix of conn.prepare(`PRAGMA main.index_list(${q(t)})`).all()) {
        if (ix.unique && ix.origin === 'u') uniq.push(conn.prepare(`PRAGMA main.index_info(${q(ix.name)})`).all().map(r => q(r.name)).join(','));
      }
      uniq.forEach(u => defs.push(`UNIQUE (${u})`));
      const ov = q(t + '__ov');
      conn.exec(`CREATE TEMP TABLE ${ov} (${defs.join(', ')})`);
      if (intPk) {
        const mx = conn.prepare(`SELECT COALESCE(MAX(${q(pkc[0])}),0) m FROM main.${q(t)}`).get().m;
        conn.prepare("INSERT INTO temp.sqlite_sequence(name,seq) VALUES (?,?)").run(t + '__ov', Math.max(ID_BASE, mx));
      }
      meta[t] = { cols, pk, ov: t + '__ov' };
    }

    for (const r of masterDb.prepare('SELECT tbl, pk, kind, row_json FROM sbx_overlay WHERE sandbox_id = ?').all(id)) {
      const m = meta[r.tbl]; if (!m) continue;
      if (r.kind === 'D') { conn.prepare('INSERT OR IGNORE INTO temp._tomb(tbl,pk) VALUES (?,?)').run(r.tbl, r.pk); continue; }
      const row = JSON.parse(r.row_json); const cs = m.cols.filter(c => c in row);
      conn.prepare(`INSERT OR REPLACE INTO temp.${q(m.ov)} (${cs.map(q).join(',')}) VALUES (${cs.map(() => '?').join(',')})`).run(...cs.map(c => row[c]));
    }
    const detached = st.mode === 'detached';
    for (const t of tables) {
      const { cols, pk, ov } = meta[t];
      const T = q(t), OV = `temp.${q(ov)}`;
      const cl = cols.map(q).join(',');
      const bcl = cols.map(c => 'b.' + q(c)).join(',');
      const pkEq = (a, b) => pk.map(c => `${a}.${q(c)} IS ${b}.${q(c)}`).join(' AND ');
      const pkArr = (p) => 'json_array(' + pk.map(c => `${p}.${q(c)}`).join(',') + ')';
      const defaults = conn.prepare(`PRAGMA main.table_info(${T})`).all();
      const newVals = defaults.map(c => c.dflt_value != null ? `COALESCE(new.${q(c.name)}, ${c.dflt_value})` : `new.${q(c.name)}`).join(',');
      const baseHas = (p) => detached ? '0' : `EXISTS (SELECT 1 FROM main.${T} x WHERE ${pk.map(c => `x.${q(c)} IS ${p}.${q(c)}`).join(' AND ')})`;
      const n = clean(t);
      const zero = t === 'production_logs' ? ` AND NOT (b."work_order" IS 'MISSED-WINDOW' AND EXISTS (SELECT 1 FROM ${OV} w WHERE w."date" IS b."date" AND w."site" IS b."site" AND w."line" IS b."line" AND w."product" IS b."product" AND w."work_order" IS NOT 'LATE-ENTRY'))` : '';
      conn.exec(`
        CREATE TEMP VIEW ${T} AS SELECT ${cl} FROM ${OV}` + (detached ? '' :
          ` UNION ALL SELECT ${bcl} FROM main.${T} b WHERE NOT EXISTS (SELECT 1 FROM ${OV} o WHERE ${pkEq('o', 'b')}) AND NOT EXISTS (SELECT 1 FROM temp._tomb z WHERE z.tbl='${t.replace(/'/g, "''")}' AND z.pk = ${pkArr('b')})${zero}`) + `;
        CREATE TEMP TRIGGER ${q('_vi_' + n)} INSTEAD OF INSERT ON ${T} BEGIN
          INSERT INTO ${OV} (${cl}) VALUES (${newVals});
          INSERT OR REPLACE INTO temp._lastid(k,v) VALUES (1, last_insert_rowid());
          DELETE FROM temp._tomb WHERE tbl='${t.replace(/'/g, "''")}' AND pk = ${pkArr('new')} AND ${pk.length === 1 && cols.includes(pk[0]) ? 'new.' + q(pk[0]) + ' IS NOT NULL' : '1'};
          UPDATE temp._chg SET n = n + 1;
        END;
        CREATE TEMP TRIGGER ${q('_vu_' + n)} INSTEAD OF UPDATE ON ${T} BEGIN
          DELETE FROM ${OV} WHERE ${pkEq(OV, 'old')} AND ${pkArr('old')} IS NOT ${pkArr('new')};
          INSERT OR IGNORE INTO temp._tomb(tbl,pk) SELECT '${t.replace(/'/g, "''")}', ${pkArr('old')} WHERE ${pkArr('old')} IS NOT ${pkArr('new')} AND ${baseHas('old')};
          INSERT OR REPLACE INTO ${OV} (${cl}) VALUES (${cols.map(c => 'new.' + q(c)).join(',')});
          DELETE FROM temp._tomb WHERE tbl='${t.replace(/'/g, "''")}' AND pk = ${pkArr('new')};
          UPDATE temp._chg SET n = n + 1;
        END;
        CREATE TEMP TRIGGER ${q('_vd_' + n)} INSTEAD OF DELETE ON ${T} BEGIN
          DELETE FROM ${OV} WHERE ${pkEq(OV, 'old')};
          INSERT OR IGNORE INTO temp._tomb(tbl,pk) SELECT '${t.replace(/'/g, "''")}', ${pkArr('old')} WHERE ${baseHas('old')};
          UPDATE temp._chg SET n = n + 1;
        END;
        CREATE TEMP TRIGGER ${q('_ci_' + n)} AFTER INSERT ON ${OV} BEGIN INSERT INTO temp._cl(tbl,pk) VALUES ('${t.replace(/'/g, "''")}', ${pkArr('new')}); END;
        CREATE TEMP TRIGGER ${q('_cu_' + n)} AFTER UPDATE ON ${OV} BEGIN INSERT INTO temp._cl(tbl,pk) VALUES ('${t.replace(/'/g, "''")}', ${pkArr('old')}); INSERT INTO temp._cl(tbl,pk) VALUES ('${t.replace(/'/g, "''")}', ${pkArr('new')}); END;
        CREATE TEMP TRIGGER ${q('_cd_' + n)} AFTER DELETE ON ${OV} BEGIN INSERT INTO temp._cl(tbl,pk) VALUES ('${t.replace(/'/g, "''")}', ${pkArr('old')}); END;
      `);
    }
    conn.exec(`CREATE TEMP TRIGGER _tt_i AFTER INSERT ON temp._tomb BEGIN INSERT INTO temp._cl(tbl,pk) VALUES (new.tbl,new.pk); END;
      CREATE TEMP TRIGGER _tt_d AFTER DELETE ON temp._tomb BEGIN INSERT INTO temp._cl(tbl,pk) VALUES (old.tbl,old.pk); END;`);
    const entry = { id, conn, meta, mode: st.mode, rev: st.rev, schema: conn.pragma('schema_version', { simple: true }) };
    entry.wrapper = wrap(entry);
    return entry;
  }

  const isWrite = (sql) => /^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql);
  function wrap(entry) {
    const conn = entry.conn;
    return new Proxy(conn, {
      get(t, p) {
        if (p === 'prepare') return (sql) => {
          let s = String(sql);
          if (/ON\s+CONFLICT\s*\([^)]*\)\s*DO\s+UPDATE/i.test(s)) {
            s = s.replace(/\bINSERT\s+INTO\b/i, 'INSERT OR REPLACE INTO').replace(/\s+ON\s+CONFLICT[\s\S]*$/i, '');
          }
          const stmt = conn.prepare(s);
          if (!isWrite(s)) return stmt;
          return new Proxy(stmt, {
            get(st, k) {
              if (k !== 'run') { const v = st[k]; return typeof v === 'function' ? v.bind(st) : v; }
              return (...a) => {
                conn.prepare('UPDATE temp._chg SET n = 0').run();
                const r = st.run(...a);
                const n = conn.prepare('SELECT n FROM temp._chg').get().n;
                const li = /^\s*(INSERT|REPLACE)\b/i.test(s) ? (conn.prepare('SELECT v FROM temp._lastid').get() || {}).v : undefined;
                return { changes: n, lastInsertRowid: li !== undefined && n > 0 ? li : r.lastInsertRowid };
              };
            }
          });
        };
        const v = t[p];
        return typeof v === 'function' ? v.bind(t) : v;
      }
    });
  }

  function ensureFresh(id) {
    const e = pool.get(id);
    if (!e) return;
    const st = getState(id);
    const sv = (() => { try { return e.conn.pragma('schema_version', { simple: true }); } catch (_) { return e.schema; } })();
    if (st.rev !== e.rev || st.mode !== e.mode || sv !== e.schema) { try { e.conn.close(); } catch (_) {} pool.delete(id); }
  }
  function get(sandboxId) {
    const id = clean(sandboxId);
    ensureFresh(id);
    if (!pool.has(id)) pool.set(id, build(id));
    return pool.get(id).wrapper;
  }


  function persist(sandboxId) {
    const id = clean(sandboxId);
    const e = pool.get(id);
    if (!e) return false;
    const dirty = e.conn.prepare('SELECT DISTINCT tbl, pk FROM temp._cl').all();
    if (!dirty.length) return false;
    masterDb.transaction(() => {
      for (const d of dirty) {
        const m = e.meta[d.tbl]; if (!m) continue;
        const where = m.pk.map((c, i) => `${q(c)} IS json_extract(?, '$[${i}]')`).join(' AND ');
        const row = e.conn.prepare(`SELECT * FROM temp.${q(m.ov)} WHERE ${where}`).get(...m.pk.map(() => d.pk));
        if (row) {
          masterDb.prepare("INSERT OR REPLACE INTO sbx_overlay(sandbox_id,tbl,pk,kind,row_json) VALUES (?,?,?,'U',?)").run(id, d.tbl, d.pk, JSON.stringify(row));
        } else if (e.conn.prepare('SELECT 1 FROM temp._tomb WHERE tbl = ? AND pk = ?').get(d.tbl, d.pk)) {
          masterDb.prepare("INSERT OR REPLACE INTO sbx_overlay(sandbox_id,tbl,pk,kind,row_json) VALUES (?,?,?,'D',NULL)").run(id, d.tbl, d.pk);
        } else {
          masterDb.prepare('DELETE FROM sbx_overlay WHERE sandbox_id = ? AND tbl = ? AND pk = ?').run(id, d.tbl, d.pk);
        }
      }
      bump(id, null);
    })();
    e.conn.prepare('DELETE FROM temp._cl').run();
    e.rev = getState(id).rev;
    return true;
  }
  function bump(id, mode) {
    masterDb.prepare("INSERT INTO sbx_state(sandbox_id, mode, rev) VALUES (?, 'detached', 1) ON CONFLICT(sandbox_id) DO UPDATE SET rev = rev + 1").run(id);
    if (mode) masterDb.prepare('UPDATE sbx_state SET mode = ? WHERE sandbox_id = ?').run(mode, id);
  }
  function emptyOverlay(id) {
    const e = pool.get(id); if (e) { try { e.conn.close(); } catch (_) {} pool.delete(id); }
    masterDb.transaction(() => { masterDb.prepare('DELETE FROM sbx_overlay WHERE sandbox_id = ?').run(id); })();
  }
  function layers(sandboxId) {
    const id = clean(sandboxId); get(id);
    const e = pool.get(id); const st = getState(id);
    const tables = []; const tot = { base: 0, overlay: 0, tombstones: 0, effective: 0 };
    for (const t of Object.keys(e.meta)) {
      const b = e.conn.prepare(`SELECT COUNT(*) c FROM main.${q(t)}`).get().c;
      const o = e.conn.prepare(`SELECT COUNT(*) c FROM temp.${q(e.meta[t].ov)}`).get().c;
      const z = e.conn.prepare('SELECT COUNT(*) c FROM temp._tomb WHERE tbl = ?').get(t).c;
      const f = e.conn.prepare(`SELECT COUNT(*) c FROM temp.${q(t)}`).get().c;
      const base = st.mode === 'detached' ? 0 : b;
      if (base || o || z || f) tables.push({ table: t, base, overlay: o, tombstones: z, effective: f });
      tot.base += base; tot.overlay += o; tot.tombstones += z; tot.effective += f;
    }
    return { sandbox_id: id, mode: st.mode, attached: st.mode !== 'detached', totals: tot, tables };
  }

  function clear(sandboxId) { const id = clean(sandboxId); emptyOverlay(id); masterDb.transaction(() => bump(id, 'detached'))(); }
  function useLive(sandboxId) { const id = clean(sandboxId); emptyOverlay(id); masterDb.transaction(() => bump(id, 'live'))(); }


  function attach(sandboxId) {
    const id = clean(sandboxId);
    const e = pool.get(id); if (e) { try { persist(id); } catch (_) {} try { e.conn.close(); } catch (_) {} pool.delete(id); }
    masterDb.transaction(() => bump(id, 'live'))();
  }

  function state(sandboxId) {
    const id = clean(sandboxId);
    const row = masterDb.prepare('SELECT mode, rev FROM sbx_state WHERE sandbox_id = ?').get(id);
    const ov = masterDb.prepare('SELECT COUNT(*) AS n FROM sbx_overlay WHERE sandbox_id = ?').get(id).n;
    return { sandbox_id: id, fresh: !row, mode: row ? row.mode : 'detached', attached: row ? row.mode !== 'detached' : false, overlay_rows: ov };
  }
  function start(sandboxId, mode) {
    const id = clean(sandboxId);
    const e = pool.get(id); if (e) { try { e.conn.close(); } catch (_) {} pool.delete(id); }
    masterDb.transaction(() => bump(id, mode === 'live' ? 'live' : 'detached'))();
  }
  function discard(sandboxId) { const id = clean(sandboxId); emptyOverlay(id); masterDb.transaction(() => bump(id, null))(); }
  function drop(sandboxId) {
    const id = clean(sandboxId); emptyOverlay(id);
    masterDb.prepare('DELETE FROM sbx_state WHERE sandbox_id = ?').run(id);
  }
  return { get, persist, layers, clear, useLive, attach, state, start, discard, drop, clean };
};
