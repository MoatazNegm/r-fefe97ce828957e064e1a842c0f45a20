

let C = null;
const D = () => C.db;
const ADMIN = ['Admin', 'System Administrator'];
const { MANAGERS } = require('../../../server/scope');
const DISPO = ['rework', 'scrap', 'use_as_is', 'sort', 'return_to_supplier'];
const bad = (res, m) => res.status(400).json({ error: 'Validation Error: ' + m });
const r2 = n => Math.round(n * 100) / 100;
const canon = (site, line) => { try { return C.canonLine(site || null, line) || line; } catch (e) { return line; } };
function visible(u, row) { try { const o = require('../../../server/msOps'); return o.covers(o.userRow(u.username) || u, row.site, row.line); } catch (e) { return true; } }

function thresholdFor(site, line, product) {
  const rows = D().prepare('SELECT * FROM quality_thresholds WHERE site = ? AND (line = ? OR line = ?) AND (product = ? OR product = ?)').all(site || '', line, '', product, '');
  rows.sort((a, b) => (b.line ? 2 : 0) + (b.product ? 1 : 0) - ((a.line ? 2 : 0) + (a.product ? 1 : 0)));
  return rows.length ? rows[0].pct : null;
}

function afterFinalize(ev, body, user, code) {
  if (!C || code !== 201) return;
  const total = Number(body.total_output), good = Number(body.good_output);
  if (!Number.isFinite(total) || !Number.isFinite(good)) return;
  const rej = Math.max(0, total - good);
  const rate = total > 0 ? r2(rej / total * 100) : null;
  const site = body.site || ev.site || '';
  const line = canon(site, body.line || ev.line);
  const product = body.product || ev.product_sku;
  const lot = body.lot ? String(body.lot) : null;
  const wo = body.work_order ? String(body.work_order) : null;
  const thr = thresholdFor(site, line, product);
  let holdId = null;
  if (thr !== null && rate !== null && rate > thr) {
    holdId = 'QH-' + require('crypto').randomUUID().slice(0, 8).toUpperCase();
    D().prepare('INSERT INTO quality_holds (hold_id, status, site, line, product, work_order, lot, slot_start, username, total, rejects, defect_rate, threshold, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(holdId, 'Open', site, line, product, wo, lot, ev.start_timestamp, user.username, total, rej, rate, thr, new Date().toISOString());
    try { C.logAudit('quality_holds', holdId, 'HOLD_OPENED', user.username, null, { line, product, lot, work_order: wo, defect_rate: rate, threshold: thr }); } catch (e) {  }
  }
  D().prepare('INSERT OR REPLACE INTO production_trace (site, line, product, work_order, lot, slot_start, username, total, good, rejects, defect_rate, hold_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(site, line, product, wo, lot, ev.start_timestamp, user.username, total, good, rej, rate, holdId);
}
const present = h => ({ ...h, lot_text: h.lot || 'lot not recorded', work_order_text: h.work_order || 'work order not recorded' });
function queueItems(user) {
  if (!user || user.role !== 'Supervisor') return [];
  return D().prepare("SELECT * FROM quality_holds WHERE status = 'Open' ORDER BY id").all().filter(h => visible(user, h)).map(h => ({
    kind: 'quality', source: 'quality', id: h.hold_id, title: `Quality hold: ${h.product} ${h.defect_rate} % (threshold ${h.threshold} %)`, line: h.line, product: h.product, action: 'release_hold', urgency_tier: 'RED', view: 8 }));
}

function register(app, ctx) {
  C = ctx;
  const { requireAuth, forbidSystemAdmin } = ctx;
  app.put('/api/config/ms/quality-threshold', requireAuth, (req, res) => {
    if (!ADMIN.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden: only the admin sets the defect-rate threshold.' });
    const b = req.body || {};
    const pct = Number(b.pct);
    if (b.pct === undefined || b.pct === '' || !Number.isFinite(pct) || pct < 0 || pct > 100) return bad(res, 'pct must be a number from 0 to 100.');
    const site = String(b.site || '').trim();
    if (!site) return bad(res, 'site (plant) is required.');
    const line = b.line ? canon(site, String(b.line)) : '';
    const product = b.product ? String(b.product) : '';
    if (product && !line) return bad(res, 'a product threshold needs its line.');
    const old = D().prepare('SELECT pct FROM quality_thresholds WHERE site = ? AND line = ? AND product = ?').get(site, line, product);
    D().prepare('INSERT INTO quality_thresholds (site, line, product, pct, set_by, set_at) VALUES (?,?,?,?,?,?) ON CONFLICT(site, line, product) DO UPDATE SET pct = excluded.pct, set_by = excluded.set_by, set_at = excluded.set_at')
      .run(site, line, product, pct, req.user.username, new Date().toISOString());
    ctx.logAudit('quality_thresholds', `${site}/${line}/${product}`, 'THRESHOLD_SET', req.user.username, old ? { pct: old.pct } : null, { pct });
    res.json({ success: true, site, line, product, pct, old_pct: old ? old.pct : null });
  });
  app.get('/api/config/ms/quality-thresholds', requireAuth, (req, res) => {
    const l = D().prepare('SELECT site, line, product, pct, set_by, set_at FROM quality_thresholds ORDER BY site, line, product').all();
    res.json(MANAGERS.includes(req.user.role) ? l.filter(r => visible(req.user, r)) : l);
  });
  app.get('/api/quality/holds', requireAuth, (req, res) => {
    let l = D().prepare('SELECT * FROM quality_holds ORDER BY id').all().filter(h => ADMIN.includes(req.user.role) || visible(req.user, h));
    if (req.query.status) l = l.filter(h => h.status === req.query.status);
    res.json(l.map(present));
  });

  app.get('/api/quality/alerts', requireAuth, (req, res) => {
    if (!['Supervisor', 'Plant Manager'].includes(req.user.role)) return res.json([]);
    const out = [];
    for (const h of D().prepare("SELECT * FROM quality_holds WHERE status = 'Open' ORDER BY id").all()) {
      if (!visible(req.user, h)) continue;
      const r = D().prepare('INSERT OR IGNORE INTO quality_hold_alerts (hold_id, username, delivered_at) VALUES (?,?,?)').run(h.hold_id, req.user.username, new Date().toISOString());
      if (r.changes) out.push(present(h));
    }
    res.json(out);
  });
  app.post('/api/quality/holds/:id/release', requireAuth, forbidSystemAdmin, (req, res) => {
    if (!['Supervisor', 'Plant Manager'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden: only the supervisor or the plant manager releases a quality hold.' });
    const h = D().prepare('SELECT * FROM quality_holds WHERE hold_id = ?').get(req.params.id);
    if (!h) return res.status(404).json({ error: 'Quality hold not found.' });
    if (!visible(req.user, h)) return res.status(403).json({ error: 'Forbidden: that hold is outside your scope.' });
    if (h.status !== 'Open') return res.status(409).json({ error: 'Conflict: the hold is already released.' });
    const b = req.body || {};
    const note = String(b.note || '').trim(), disp = String(b.disposition || '').trim();
    if (!note || !disp) return bad(res, 'disposition and note are mandatory.');
    if (!DISPO.includes(disp)) return bad(res, `disposition must be one of ${DISPO.join(', ')}.`);
    if (note.length > 500) return bad(res, 'note is at most 500 characters.');
    D().prepare("UPDATE quality_holds SET status = 'Released', released_by = ?, released_at = ?, disposition = ?, release_note = ? WHERE id = ?").run(req.user.username, new Date().toISOString(), disp, note, h.id);
    ctx.logAudit('quality_holds', h.hold_id, 'HOLD_RELEASED', req.user.username, { status: 'Open' }, { status: 'Released', disposition: disp, note });
    res.json(present(D().prepare('SELECT * FROM quality_holds WHERE id = ?').get(h.id)));
  });
  app.get('/api/quality/trace', requireAuth, (req, res) => {
    const lot = String(req.query.lot || '').trim(), wo = String(req.query.work_order || '').trim();
    if (!lot && !wo) return bad(res, 'lot or work_order is required.');
    const rows = D().prepare('SELECT * FROM production_trace WHERE (? = \'\' OR lot = ?) AND (? = \'\' OR work_order = ?) ORDER BY slot_start, id').all(lot, lot, wo, wo)
      .filter(r => ADMIN.includes(req.user.role) || visible(req.user, r));
    res.json({ rows, total_rejects: rows.reduce((a, r) => a + r.rejects, 0), message: rows.length ? null : `No production found for ${lot ? 'lot ' + lot : 'work order ' + wo}.` });
  });
  app.get('/api/quality/report', requireAuth, (req, res) => {
    const holds = D().prepare('SELECT * FROM quality_holds ORDER BY id').all().filter(h => ADMIN.includes(req.user.role) || visible(req.user, h));
    const rows = D().prepare('SELECT * FROM production_trace ORDER BY slot_start, id').all().filter(r => ADMIN.includes(req.user.role) || visible(req.user, r));
    res.json({ holds_opened: holds.length, holds_released: holds.filter(h => h.status === 'Released').length, holds_open: holds.filter(h => h.status === 'Open').length,
      records: rows.length, total_rejects: rows.reduce((a, r) => a + r.rejects, 0), holds: holds.map(present), rows });
  });
}
module.exports = { register, afterFinalize, queueItems, thresholdFor: (site, line, product) => (C ? thresholdFor(site, canon(site, line), product) : null) };
