# The data layer your server code runs on
`server/db.js` exports a proxy: in an ordinary request it is the SQLite database (better-sqlite3 API); in a SANDBOX request it is a layered copy made by `server/sandboxCow.js`.
In a sandbox **every table is a TEMP VIEW with INSTEAD OF triggers**. Code that writes or reads must work on both:
- `ON CONFLICT ... DO NOTHING` fails ("cannot UPSERT a view"). `ON CONFLICT ... DO UPDATE` is rewritten to `INSERT OR REPLACE`.
- `INSERT OR IGNORE` is NOT safe: it reports 1 change even when the row exists (double audit) and can overwrite a row that exists in the live data. Look the row up first.
- Views have no `rowid`. Order by real columns, e.g. `created_at, id`. `last_insert_rowid` comes only through the wrapper's `run()` result.
- Writes must go through `prepare(sql).run()`. `db.transaction(fn)` works.
Test your code on the plain database and on a sandbox (`require('./sandboxCow')(db).get('t1')` after `useLive('t1')`).
