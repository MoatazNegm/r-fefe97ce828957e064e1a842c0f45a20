



const { requireAuth, requireRole } = require('../../../server/auth');
const { inAssignment, scopedDb } = require('../../../server/scope');
const db = require('../../../server/db');
const { logAudit } = require('../../../server/platform/audit');
const { forbidSystemAdmin } = require('../../../server/platform/guards');
const { entryShift } = require('../../../server/platform/shifts');
const { badText, strictNum } = require('../../../server/platform/validation');

const KAIZEN_IDEA_ROLES = ['Machine Operator', 'Maintenance Technician', 'Supervisor', 'Continuous Improvement Lead', 'Plant Manager'];




const KAIZEN_NEXT = { 'Submitted': ['Under review', 'Rejected'], 'Under review': ['Approved', 'Rejected'], 'Approved': ['Implemented', 'Rejected'], 'Implemented': ['Verified'], 'In Review': ['Under review', 'Approved', 'Rejected'] };

function register(app) {




  app.get('/api/kaizen', requireAuth, forbidSystemAdmin, (req, res) => {
    const SD = scopedDb(req, res); if (!SD) return;


    const rows = SD.prepare('SELECT * FROM kaizen_and_5s ORDER BY id DESC').all().filter(r => inAssignment(req.user, { site: r.site, line: r.line }, { managers: true }));
    const ideas = rows.filter(r => r.item_type === 'KaizenIdea');
    const audits = rows.filter(r => r.item_type === '5SAudit');



    let totalSavings = 0, verifiedSavings = 0;
    ideas.forEach(i => { if (i.status !== 'Rejected') totalSavings += (Number(i.estimated_annual_savings) || 0); if (i.status === 'Implemented' || i.status === 'Verified') verifiedSavings += (Number(i.actual_annual_savings) || 0); });



    const scored = audits.filter(a => a.score_sort !== null && a.score_sort !== undefined && ['score_set', 'score_shine', 'score_standardize', 'score_sustain'].every(k => a[k] !== null && a[k] !== undefined));
    const auditAvg = scored.length ? scored.reduce((t, a) => t + (Number(a.score_sort) + Number(a.score_set) + Number(a.score_shine) + Number(a.score_standardize) + Number(a.score_sustain)) / 5, 0) / scored.length : null;

    res.json({
      kaizen_ideas: ideas,
      five_s_audits: audits,
      metrics: {
        total_annual_savings_pipeline: totalSavings,
        verified_annual_savings: verifiedSavings,
        audit_count: audits.length,
        implemented_count: ideas.filter(i => i.status === 'Implemented' || i.status === 'Verified').length,
        average_5s_score: auditAvg ? Number(auditAvg.toFixed(2)) : null
      }
    });
  });
  app.post('/api/kaizen', requireAuth, forbidSystemAdmin, (req, res) => {

    if (req.user && !KAIZEN_IDEA_ROLES.includes(req.user.role)) return res.status(403).json({ error: `Forbidden: ${req.user.role} does not submit Kaizen ideas.` });
    for (const k of ['site', 'line']) if (req.body && req.body[k] !== undefined && req.body[k] !== null && (typeof req.body[k] !== 'string' || req.body[k].length > 100)) return res.status(400).json({ error: `Validation Error: ${k} must be text of at most 100 characters.` });
    const kSite = String((req.body && req.body.site) || (req.user && req.user.site) || '').trim() || null;
    const kLine = String((req.body && req.body.line) || '').trim() || null;
    if (!inAssignment(req.user, { site: kSite, line: kLine }, { managers: true })) return res.status(403).json({ error: 'Forbidden: this site or line is outside your assignment.' });
    const { title, area_zone, submitter, problem_statement, proposed_solution, estimated_annual_savings } = req.body;
    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Validation Error: title is a required field.' });
    }
    if (title.length > 200 || badText(problem_statement, 5000) || badText(proposed_solution, 5000) || badText(area_zone, 100) || badText(submitter, 100)) {
      return res.status(400).json({ error: 'Validation Error: text fields exceed the allowed length.' });
    }
    if (estimated_annual_savings !== undefined && estimated_annual_savings !== null && estimated_annual_savings !== '') {
      const sv = strictNum(estimated_annual_savings);
      if (!Number.isFinite(sv) || sv < 0 || sv > 1e12) {
        return res.status(400).json({ error: 'Validation Error: estimated_annual_savings must be a non-negative number.' });
      }
    }

    const result = db.prepare(`
    INSERT INTO kaizen_and_5s (item_type, title, area_zone, submitter, problem_statement, proposed_solution, estimated_annual_savings, status)
    VALUES ('KaizenIdea', ?, ?, ?, ?, ?, ?, 'Submitted')
  `).run(
      title,
      area_zone || kLine || 'Floor',

      req.user ? req.user.username : (submitter || 'Operator Team'),
      problem_statement || '',
      proposed_solution || '',
      Number(estimated_annual_savings) || 0
    );

    const operator = req.user ? req.user.username : 'CI-Lead';
    try { db.prepare('UPDATE kaizen_and_5s SET site = ?, line = ?, shift_no = ? WHERE id = ?').run(kSite, kLine, entryShift(kSite || '', null, null), result.lastInsertRowid); } catch (e) {  }
    logAudit('kaizen_and_5s', result.lastInsertRowid, 'CREATE', operator, null, req.body);

    res.status(201).json({ success: true, id: result.lastInsertRowid });
  });
  app.patch('/api/kaizen/:id/status', requireAuth, forbidSystemAdmin, requireRole(['Continuous Improvement Lead', 'Plant Manager']), (req, res) => {
    const SD = scopedDb(req, res); if (!SD) return;
    const row = SD.prepare("SELECT * FROM kaizen_and_5s WHERE id = ? AND item_type = 'KaizenIdea'").get(Number(req.params.id) || -1);
    if (!row || !inAssignment(req.user, { site: row.site, line: row.line }, { managers: true })) return res.status(404).json({ error: 'Kaizen idea not found in your scope.' });
    const b = req.body || {}; const to = b.status;
    const allowed = KAIZEN_NEXT[row.status] || [];
    if (typeof to !== 'string' || !allowed.includes(to)) return res.status(409).json({ error: `The idea is ${row.status}; next status can be ${allowed.join(' or ') || 'none'}.`, allowed });
    let actual = row.actual_annual_savings;
    if (to === 'Implemented' || to === 'Verified') {
      const v = typeof b.actual_annual_savings === 'number' ? b.actual_annual_savings : (typeof b.actual_annual_savings === 'string' && b.actual_annual_savings.trim() !== '' ? Number(b.actual_annual_savings) : NaN);
      if (!Number.isFinite(v) || v < 0 || v > 1e12) return res.status(400).json({ error: `Validation Error: actual_annual_savings (0 or more) is required to set ${to}.` });
      actual = v;
    }
    let reason = null;
    if (to === 'Rejected') { reason = typeof b.reason === 'string' ? b.reason.trim() : ''; if (!reason || reason.length > 1000) return res.status(400).json({ error: 'Validation Error: reason (1000 characters at most) is required to reject.' }); }
    const at = new Date().toISOString();
    db.prepare('UPDATE kaizen_and_5s SET status = ?, actual_annual_savings = ? WHERE id = ?').run(to, actual, row.id);
    try { db.prepare('UPDATE kaizen_and_5s SET status_by = ?, status_at = ?, reject_reason = COALESCE(?, reject_reason) WHERE id = ?').run(req.user.username, at, reason, row.id); } catch (e) {  }
    logAudit('kaizen_and_5s', row.id, 'STATUS', req.user.username, { status: row.status, actual_annual_savings: row.actual_annual_savings }, { status: to, actual_annual_savings: actual, reason });
    res.json(db.prepare('SELECT * FROM kaizen_and_5s WHERE id = ?').get(row.id));
  });
}

module.exports = { register };
