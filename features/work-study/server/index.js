



const crypto = require('crypto');
const { requireAuth } = require('../../../server/auth');
const { scopedDb } = require('../../../server/scope');
const db = require('../../../server/db');
const { calendarDateOf, givenVal } = require('../../andon/server');
const { logAudit } = require('../../../server/platform/audit');
const { forbidSystemAdmin } = require('../../../server/platform/guards');
const { badText, strictNum } = require('../../../server/platform/validation');

function register(app) {




  app.get('/api/work-studies', requireAuth, forbidSystemAdmin, (req, res) => {
    const SD = scopedDb(req, res); if (!SD) return;
    const rows = SD.prepare('SELECT * FROM work_studies ORDER BY id ASC').all();

    let totalTime = 0;
    let vaTime = 0;
    let vaSupportTime = 0;
    let nvaTime = 0;
    let avoidableTime = 0;
    let totalDistance = 0;

    rows.forEach(r => {
      totalTime += r.total_time_per_cycle_sec;
      totalDistance += r.distance_m;
      const cls = r.classification.toLowerCase();
      if (cls.includes('support')) vaSupportTime += r.total_time_per_cycle_sec;
      else if (cls.includes('non-value') || cls.includes('nva')) nvaTime += r.total_time_per_cycle_sec;
      else if (cls.includes('avoidable')) avoidableTime += r.total_time_per_cycle_sec;
      else vaTime += r.total_time_per_cycle_sec;
    });

    res.json({
      studies: rows,
      breakdown: {
        total_time_sec: totalTime,
        total_distance_m: totalDistance,
        value_adding_share: totalTime > 0 ? Number(((vaTime / totalTime) * 100).toFixed(1)) : 0,
        va_support_share: totalTime > 0 ? Number(((vaSupportTime / totalTime) * 100).toFixed(1)) : 0,
        nva_waste_share: totalTime > 0 ? Number(((nvaTime / totalTime) * 100).toFixed(1)) : 0,
        avoidable_waste_share: totalTime > 0 ? Number(((avoidableTime / totalTime) * 100).toFixed(1)) : 0
      }
    });
  });

  app.post('/api/work-studies', requireAuth, forbidSystemAdmin, (req, res) => {
    const { study_id, date, operator_team, workstation, job_product, work_element, observed_time_sec, distance_m, occurrences_cycle, classification, reason_notes, potential_waste_flag } = req.body;
    if (!work_element || !observed_time_sec) {
      return res.status(400).json({ error: 'Validation Error: work_element and observed_time_sec are required.' });
    }
    if (!(strictNum(observed_time_sec) > 0) || strictNum(observed_time_sec) > 86400 || badText(work_element, 500)
        || (occurrences_cycle !== undefined && occurrences_cycle !== '' && !(strictNum(occurrences_cycle) > 0 && strictNum(occurrences_cycle) <= 10000))) {
      return res.status(400).json({ error: 'Validation Error: observed_time_sec and occurrences_cycle must be positive numbers.' });
    }


    if (givenVal(distance_m) && !(strictNum(distance_m) >= 0 && strictNum(distance_m) <= 100000)) {
      return res.status(400).json({ error: 'Validation Error: distance_m must be a number from 0 to 100000.' });
    }
    const wsDate = givenVal(date) ? calendarDateOf(date) : null;
    if (givenVal(date) && !wsDate) return res.status(400).json({ error: 'Validation Error: date must be a calendar date YYYY-MM-DD.' });
    if (badText(study_id, 100) || badText(operator_team, 200) || badText(workstation, 200) || badText(job_product, 200) || badText(classification, 100)
      || badText(reason_notes, 2000) || badText(potential_waste_flag, 50)) {
      return res.status(400).json({ error: 'Validation Error: text fields must be text within length limits (names 200, notes 2000 characters).' });
    }

    const sId = study_id || `WS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const total = (Number(observed_time_sec) || 5) * (Number(occurrences_cycle) || 1);

    const stmt = db.prepare(`
    INSERT INTO work_studies (study_id, date, operator_team, workstation, job_product, work_element, observed_time_sec, distance_m, occurrences_cycle, classification, reason_notes, total_time_per_cycle_sec, potential_waste_flag)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

    const result = stmt.run(
      sId,
      wsDate || new Date().toISOString().slice(0, 10),
      operator_team || 'Team A',
      workstation || 'Assembly 03',
      job_product || 'Product A',
      work_element,
      Number(observed_time_sec),
      givenVal(distance_m) ? strictNum(distance_m) : 0,
      Number(occurrences_cycle) || 1,
      classification || 'Value-adding',
      reason_notes || '',
      total,
      potential_waste_flag || 'No'
    );

    const operator = req.user ? req.user.username : 'CI-Lead';
    logAudit('work_studies', result.lastInsertRowid, 'CREATE', operator, null, req.body);

    res.status(201).json({ success: true, study_id: sId, total_time: total });
  });
}

module.exports = { register };
