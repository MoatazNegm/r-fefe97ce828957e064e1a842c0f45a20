



const crypto = require('crypto');
const { requireAuth } = require('../../../server/auth');
const { inAssignment, scopedDb } = require('../../../server/scope');
const db = require('../../../server/db');
const ms = require('../../../server/msFeatures');
const { calendarDateOf, givenVal } = require('../../andon/server');
const { logAudit } = require('../../../server/platform/audit');
const { forbidSystemAdmin } = require('../../../server/platform/guards');
const { entryShift } = require('../../../server/platform/shifts');
const { HHMM, badText, strictNum } = require('../../../server/platform/validation');


function downtimeReasonList() {
  try { return db.prepare("SELECT value FROM andon_dropdown_configs WHERE active = 1 AND config_type = 'downtime_reason' ORDER BY display_order ASC, id ASC").all().map(r => String(r.value)); } catch (e) { return []; }
}


const WASTE_CATEGORIES = ['Waiting', 'Defects', 'Overproduction', 'Transportation', 'Inventory', 'Motion', 'Extra-Processing', 'Non-Utilized Talent'];
function dropdownList(type) {
  try { return db.prepare('SELECT value FROM andon_dropdown_configs WHERE active = 1 AND config_type = ? ORDER BY display_order ASC, id ASC').all(type).map(r => String(r.value)); } catch (e) { return []; }
}
function wasteList() { const l = dropdownList('waste_category'); return l.length ? l : WASTE_CATEGORIES; }

function inListCi(list, v) { const k = String(v == null ? '' : v).trim().toLowerCase(); return list.find(x => x.toLowerCase() === k) || null; }



const VERIFY_ROLES = ['Supervisor', 'Continuous Improvement Lead', 'Plant Manager', 'Admin'];

function register(app) {




  app.get('/api/downtime', requireAuth, forbidSystemAdmin, (req, res) => {
    const SD = scopedDb(req, res); if (!SD) return;
    const src = req.query.source;
    if (src !== undefined && !['andon', 'manual'].includes(src)) return res.status(400).json({ error: 'Validation Error: source must be andon or manual.' });


    const qy = req.query || {};
    for (const k of ['from', 'to']) if (qy[k] !== undefined && qy[k] !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(String(qy[k]))) return res.status(400).json({ error: `Validation Error: ${k} must be a date YYYY-MM-DD.` });
    for (const k of ['limit', 'offset']) if (qy[k] !== undefined && qy[k] !== '' && !/^\d+$/.test(String(qy[k]))) return res.status(400).json({ error: `Validation Error: ${k} must be a whole number.` });
    const lim = Math.min(500, Math.max(1, Number(qy.limit) || 50)), off = Math.max(0, Number(qy.offset) || 0);
    const cond = [], args = [];
    if (src) { cond.push("COALESCE(source, 'manual') = ?"); args.push(src); }
    if (qy.from) { cond.push('substr(date, 1, 10) >= ?'); args.push(String(qy.from)); }
    if (qy.to) { cond.push('substr(date, 1, 10) <= ?'); args.push(String(qy.to)); }
    const wh = cond.length ? ' WHERE ' + cond.join(' AND ') : '';
    const total = (SD.prepare(`SELECT COUNT(*) AS n FROM downtime_events${wh}`).get(...args) || {}).n || 0;
    const rows = SD.prepare(`SELECT * FROM downtime_events${wh} ORDER BY id DESC LIMIT ${lim} OFFSET ${off}`).all(...args);
    res.setHeader('X-Total-Count', String(total));
    res.json(rows);
  });
  app.get('/api/downtime/reasons', requireAuth, forbidSystemAdmin, (req, res) => {
    const list = downtimeReasonList();

    res.json({ reasons: list, controlled: list.length > 0, wastes: wasteList(), defect_types: dropdownList('defect_type'), defect_reasons: dropdownList('defect_reason') });
  });

  app.get('/api/downtime/pareto', requireAuth, forbidSystemAdmin, (req, res) => {

    const SD = scopedDb(req, res); if (!SD) return;
    const rows = SD.prepare(`
    SELECT reason_code, waste_category, SUM(duration_min) as total_duration, COUNT(*) as event_count, MIN(id) AS first_id
    FROM downtime_events
    GROUP BY LOWER(TRIM(reason_code)), waste_category
    ORDER BY total_duration DESC
  `).all();
    res.json(rows);
  });

  app.post('/api/downtime', requireAuth, forbidSystemAdmin, (req, res) => {
    if (req.user && !['Machine Operator', 'Supervisor', 'Admin'].includes(req.user.role)) return res.status(403).json({ error: `Forbidden: ${req.user.role} cannot log downtime (operators and supervisors log downtime, ruling 8).` });
    if (!inAssignment(req.user, { site: req.body && req.body.site, line: req.body && req.body.line })) return res.status(403).json({ error: 'Forbidden: this site, line or product is outside your assignment.' });

    const prodGiven = req.body && typeof req.body.product === 'string' ? req.body.product.trim() : '';
    if (!prodGiven) return res.status(400).json({ error: 'Validation Error: product is required and must be text.' });

    if (/^all\b/i.test(prodGiven) && !inAssignment(req.user, { site: req.body.site, line: req.body.line, product: '\u0000none' })) return res.status(403).json({ error: 'Forbidden: this product is outside your assignment.' });
    if (!inAssignment(req.user, { site: req.body.site, line: req.body.line, product: prodGiven })) return res.status(403).json({ error: 'Forbidden: this product is outside your assignment.' });
    const {
      date, shift, line, workstation, work_order, reason_code,
      start_time, end_time, duration_min, planned_unplanned, waste_category, action_taken, verified_cause
    } = req.body;

    if (!reason_code || !line) {
      return res.status(400).json({ error: 'Validation Error: reason_code and line are required.' });
    }


    if (duration_min !== undefined && duration_min !== '' && duration_min !== null && (!Number.isFinite(strictNum(duration_min)) || strictNum(duration_min) < 0)) {
      return res.status(400).json({ error: 'Validation Error: duration_min must be a non-negative number.' });
    }


    const dtDate = givenVal(date) ? calendarDateOf(date) : null;
    if (givenVal(date) && !dtDate) return res.status(400).json({ error: 'Validation Error: date must be a calendar date YYYY-MM-DD.' });
    if (badText(reason_code, 100) || badText(line, 100) || badText(action_taken, 2000)) {
      return res.status(400).json({ error: 'Validation Error: reason_code, line and action_taken must be text within length limits.' });
    }


    let reasonStored = String(reason_code).trim();
    {
      const list = downtimeReasonList();
      if (list.length) {
        const hit = list.find(v => v.toLowerCase() === reasonStored.toLowerCase());
        if (!hit) return res.status(400).json({ error: `Validation Error: reason_code '${reasonStored.slice(0, 80)}' is not in the downtime reason list. Choose one of: ${list.join(', ')}.`, allowed: list });
        reasonStored = hit;
      }
    }
    if (Number(duration_min) > 1440) {
      return res.status(400).json({ error: 'Validation Error: duration_min cannot exceed 1440 (one day).' });
    }
    {
      const hasDur = duration_min !== undefined && duration_min !== '' && duration_min !== null && Number(duration_min) > 0;
      const hasTimes = start_time && end_time;
      if (!hasDur && !hasTimes) return res.status(400).json({ error: 'Validation Error: give duration_min above zero, or both start_time and end_time.' });
    }
    for (const t of [start_time, end_time]) {
      if (t !== undefined && t !== null && t !== '' && !(typeof t === 'string' && HHMM.test(t))) {
        return res.status(400).json({ error: 'Validation Error: start_time and end_time must be HH:MM.' });
      }
    }

    if (start_time && end_time && start_time === end_time) return res.status(400).json({ error: 'Validation Error: start_time and end_time are the same (' + start_time + '); the end must differ from the start.' });
    if (start_time && end_time) {
      const [ssh, ssm] = start_time.split(':').map(Number), [eeh, eem] = end_time.split(':').map(Number);
      const lenMin = ((eeh * 60 + eem) - (ssh * 60 + ssm) + 1440) % 1440;
      if (eeh * 60 + eem < ssh * 60 + ssm && lenMin > 720) return res.status(400).json({ error: 'Validation Error: end_time ' + end_time + ' is before start_time ' + start_time + '; a stop across midnight may be at most 12 hours long.' });
      const givenDur = strictNum(duration_min);
      if (Number.isFinite(givenDur) && givenDur > 0 && Math.abs(givenDur - lenMin) >= 1) return res.status(400).json({ error: 'Validation Error: duration_min ' + givenDur + ' does not match start_time and end_time (' + lenMin + ' minutes).' });
    }
    {
      const ov = ms.manualOverlap(line, dtDate || new Date().toISOString().slice(0, 10), start_time, end_time);
      if (ov) return res.status(409).json({ error: `Conflict: overlaps downtime ${ov.event_id} from andon ${ov.andon_id}; the stop is already recorded by the andon.`, downtime_id: ov.event_id, andon_id: ov.andon_id });
    }
    const eventId = `DT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    let dur = strictNum(duration_min);
    if (!Number.isFinite(dur)) dur = 0;
    if (!dur && start_time && end_time) {

      const [sh, sm] = start_time.split(':').map(Number);
      const [eh, em] = end_time.split(':').map(Number);
      const sFrac = (sh * 60 + sm) / 1440;
      const eFrac = (eh * 60 + em) / 1440;
      dur = Math.round(((eFrac - sFrac + 1) % 1) * 1440);
    }


    let stT = start_time || null, enT = end_time || null;
    if (!stT && !enT) {
      const nowD = new Date(), em = nowD.getUTCHours() * 60 + nowD.getUTCMinutes(), sm = ((em - Math.round(dur)) % 1440 + 1440) % 1440;
      const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
      stT = hm(sm); enT = hm(em);
    } else if (!stT || !enT) {
      const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
      if (stT) { const [h, m] = stT.split(':').map(Number); enT = hm(((h * 60 + m + Math.round(dur)) % 1440 + 1440) % 1440); }
      else { const [h, m] = enT.split(':').map(Number); stT = hm(((h * 60 + m - Math.round(dur)) % 1440 + 1440) % 1440); }
    }


    let wasteStored = 'Waiting';
    if (waste_category !== undefined && waste_category !== null && waste_category !== '') {
      wasteStored = typeof waste_category === 'string' ? inListCi(wasteList(), waste_category) : null;
      if (!wasteStored) return res.status(400).json({ error: `Validation Error: waste_category must be one of: ${wasteList().join(', ')}.`, allowed: wasteList() });
    }
    let puStored = 'Unplanned';
    if (planned_unplanned !== undefined && planned_unplanned !== null && planned_unplanned !== '') {
      puStored = typeof planned_unplanned === 'string' ? inListCi(['Planned', 'Unplanned'], planned_unplanned) : null;
      if (!puStored) return res.status(400).json({ error: 'Validation Error: planned_unplanned must be Planned or Unplanned.' });
    }
    const shiftStored = entryShift(String((req.body && req.body.site) || (req.user && req.user.site) || ''), dtDate || null, stT || null);
    const stmt = db.prepare(`
    INSERT INTO downtime_events (event_id, date, shift, line, workstation, work_order, reason_code, start_time, end_time, duration_min, planned_unplanned, waste_category, action_taken, verified_cause)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

    const result = stmt.run(
      eventId,
      dtDate || new Date().toISOString().slice(0, 10),
      shiftStored,
      line,
      workstation || 'General',
      work_order || '',
      reasonStored,
      stT,
      enT,
      dur,
      puStored,
      wasteStored,
      action_taken || '',
      'No'
    );

    const operator = req.user ? req.user.username : 'OP-LOG';


    const now = new Date().toISOString();
    db.prepare(`
    INSERT OR IGNORE INTO events (event_id, event_type, event_timestamp, server_received_at, operator_id, device_id, site, line, workstation, work_order, reason_code, duration_sec, source, sync_status, verification_status, notes)
    VALUES (?, 'DowntimeStarted', ?, ?, ?, 'WebForm', 'Plant A', ?, ?, ?, ?, ?, 'DowntimeLogger', 'Synced', 'Recorded', ?)
  `).run(eventId, now, now, operator, line, workstation || 'General', work_order || '', reasonStored, dur * 60, action_taken || '');

    try { db.prepare('UPDATE downtime_events SET logged_by = ? WHERE id = ?').run(operator, result.lastInsertRowid); } catch (e) {  }
    try { db.prepare('UPDATE downtime_events SET site = ? WHERE id = ?').run(String(req.body.site || (req.user && req.user.site) || '') || null, result.lastInsertRowid); } catch (e) {  }

    try { db.prepare('UPDATE downtime_events SET product = ? WHERE id = ?').run(prodGiven, result.lastInsertRowid); } catch (e) {  }
    logAudit('downtime_events', result.lastInsertRowid, 'CREATE', operator, null, req.body);
    res.status(201).json({ success: true, event_id: eventId, duration_min: dur });
  });
  app.post('/api/downtime/:id/verify', requireAuth, forbidSystemAdmin, (req, res) => {
    if (!VERIFY_ROLES.includes(req.user && req.user.role)) return res.status(403).json({ error: 'Forbidden: only a Supervisor, CI Lead or Plant Manager verifies a downtime cause.' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Validation Error: id must be a whole number.' });
    const v = req.body ? req.body.verified : undefined;
    if (v !== undefined && typeof v !== 'boolean') return res.status(400).json({ error: 'Validation Error: verified must be true or false.' });
    const SD = scopedDb(req, res); if (!SD) return;
    const row = SD.prepare('SELECT * FROM downtime_events WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Downtime event not found in your scope.' });
    const val = v === false ? 'No' : 'Yes';
    db.prepare('UPDATE downtime_events SET verified_cause = ? WHERE id = ?').run(val, id);
    logAudit('downtime_events', id, 'VERIFY', req.user.username, { verified_cause: row.verified_cause }, { verified_cause: val });
    res.json({ success: true, id, verified_cause: val });
  });
}

module.exports = { register, dropdownList, inListCi };
