



const crypto = require('crypto');
const { requireAuth } = require('../../../server/auth');
const { inAssignment, scopedDb } = require('../../../server/scope');
const db = require('../../../server/db');
const { dropdownList, inListCi } = require('../../downtime/server');
const { logAudit } = require('../../../server/platform/audit');
const { forbidSystemAdmin } = require('../../../server/platform/guards');
const { entryShift } = require('../../../server/platform/shifts');
const { badText } = require('../../../server/platform/validation');

function register(app) {




  app.get('/api/quality', requireAuth, forbidSystemAdmin, (req, res) => {
    const SD = scopedDb(req, res, { managers: true }); if (!SD) return;
    const rows = SD.prepare('SELECT * FROM quality_defects ORDER BY id DESC').all();
    let totalCost = 0;
    let totalDefects = 0;
    let scrappedCost = 0;





    const isScrap = d => /^scrap(ped)?$/i.test(String(d || '').trim());
    rows.forEach(r => {
      totalCost += Number(r.total_cost) || 0;
      totalDefects += Number(r.defect_count) || 0;
      if (isScrap(r.disposition)) scrappedCost += Number(r.total_cost) || 0;
    });


    const prodTotals = SD.prepare('SELECT SUM(good_output) as good, SUM(total_output) as total FROM production_logs').get();
    const overallFpy = (prodTotals && prodTotals.total > 0) ? Number((prodTotals.good / prodTotals.total).toFixed(4)) : null;

    res.json({
      defects: rows,
      metrics: {
        overall_fpy: overallFpy,
        total_defect_cost: Number(totalCost.toFixed(2)),
        scrapped_loss_cost: Number(scrappedCost.toFixed(2)),
        total_defect_count: totalDefects
      }
    });
  });

  app.post('/api/quality', requireAuth, forbidSystemAdmin, (req, res) => {
    if (req.user && !['Machine Operator', 'Supervisor', 'Admin'].includes(req.user.role)) return res.status(403).json({ error: `Forbidden: ${req.user.role} cannot log quality defects (operators and supervisors log defects, ruling 8).` });
    if (!inAssignment(req.user, { site: req.body && req.body.site, line: req.body && req.body.line, product: req.body && req.body.product })) return res.status(403).json({ error: 'Forbidden: this site, line or product is outside your assignment.' });
    const { date, shift, line, product, work_order, defect_type, defect_count, unit_cost, disposition, reason_code, note } = req.body;

    for (const [k, v] of [['defect_count', defect_count], ['unit_cost', unit_cost], ['defect_type', defect_type], ['disposition', disposition], ['reason_code', reason_code], ['note', note]]) {
      if (v !== undefined && v !== null && typeof v === 'object') return res.status(400).json({ error: `Validation Error: ${k} must be ${['defect_type', 'disposition', 'reason_code', 'note'].includes(k) ? 'text' : 'a number'}.` });
    }
    if (!defect_type || !defect_count) {
      return res.status(400).json({ error: 'Validation Error: defect_type and defect_count are required.' });
    }

    if (!Number.isFinite(Number(defect_count)) || Number(defect_count) <= 0) {
      return res.status(400).json({ error: 'Validation Error: defect_count must be a positive number.' });
    }
    if (unit_cost !== undefined && unit_cost !== null && unit_cost !== '' && (!Number.isFinite(Number(unit_cost)) || Number(unit_cost) < 0)) {
      return res.status(400).json({ error: 'Validation Error: unit_cost must be a non-negative number.' });
    }
    if (!Number.isInteger(Number(defect_count)) || Number(defect_count) > 1e7) {
      return res.status(400).json({ error: 'Validation Error: defect_count must be a whole number up to 10,000,000.' });
    }
    if (Number(unit_cost) > 1e7) {
      return res.status(400).json({ error: 'Validation Error: unit_cost is out of range.' });
    }

    const blank = v => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (blank(line) || blank(product)) {
      return res.status(400).json({ error: 'Validation Error: line and product are required.' });
    }
    if (badText(defect_type, 100) || badText(disposition, 50) || badText(line, 100) || badText(product, 100)) {
      return res.status(400).json({ error: 'Validation Error: text fields exceed the allowed length.' });
    }
    if (disposition !== undefined && disposition !== '' && !['Scrap', 'Rework', 'Use-as-is', 'Use As Is', 'Return', 'Hold', 'Sort', 'Downgrade'].includes(disposition)) {
      return res.status(400).json({ error: 'Validation Error: unknown disposition.' });
    }


    let typeStored = String(defect_type).trim();
    const typeList = dropdownList('defect_type');
    if (typeList.length) {
      typeStored = inListCi(typeList, defect_type);
      if (!typeStored) return res.status(400).json({ error: `Validation Error: defect_type must be one of: ${typeList.join(', ')}.`, allowed: typeList });
    }
    let reasonStored = null;
    if (reason_code !== undefined && reason_code !== null && String(reason_code).trim() !== '') {
      if (badText(reason_code, 100)) return res.status(400).json({ error: 'Validation Error: reason_code is too long (100 characters at most).' });
      const rl = dropdownList('defect_reason');
      reasonStored = rl.length ? inListCi(rl, reason_code) : String(reason_code).trim();
      if (!reasonStored) return res.status(400).json({ error: `Validation Error: reason_code must be one of: ${rl.join(', ')}.`, allowed: rl });
    }
    if (note !== undefined && note !== null && badText(note, 500)) return res.status(400).json({ error: 'Validation Error: note is too long (500 characters at most).' });
    const noteStored = note === undefined || note === null ? null : (String(note).trim() || null);
    const qShift = entryShift(String((req.body && req.body.site) || (req.user && req.user.site) || ''), null, null);
    const count = Number(defect_count);
    const unit = (unit_cost === undefined || unit_cost === null || unit_cost === '') ? 10 : Number(unit_cost);
    const totalCost = Number((count * unit).toFixed(2));
    const defectId = `DEF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const base = db.prepare('SELECT SUM(total_output) AS o, SUM(good_output) AS g FROM production_logs WHERE line = ?').get(line) || {};
    const inspected = base.o || 0;
    const fpGood = base.g || 0;
    const fpyVal = inspected > 0 ? Number((fpGood / inspected).toFixed(4)) : 0;

    const result = db.prepare(`
    INSERT INTO quality_defects (defect_id, date, shift, line, product, work_order, defect_type, defect_count, unit_cost, total_cost, disposition, first_pass_good_units, total_units_inspected, fpy)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
      defectId, date || new Date().toISOString().slice(0, 10), qShift , line,
      product, work_order || '', typeStored, count, unit, totalCost,
      disposition || 'Scrapped', fpGood, inspected, fpyVal
    );

    const operator = req.user ? req.user.username : 'QualityLead';
    try { db.prepare('UPDATE quality_defects SET site = ? WHERE id = ?').run(String(req.body.site || (req.user && req.user.site) || '') || null, result.lastInsertRowid); } catch (e) {  }
    try { db.prepare('UPDATE quality_defects SET logged_by = ? WHERE id = ?').run(operator, result.lastInsertRowid); } catch (e) {  }
    try { db.prepare('UPDATE quality_defects SET reason_code = ?, note = ?, logged_at = ? WHERE id = ?').run(reasonStored, noteStored, new Date().toISOString(), result.lastInsertRowid); } catch (e) {  }
    logAudit('quality_defects', result.lastInsertRowid, 'CREATE', operator, null, req.body);

    res.status(201).json({ success: true, defect_id: defectId, total_cost: totalCost, shift: qShift, defect_type: typeStored });
  });
}

module.exports = { register };
