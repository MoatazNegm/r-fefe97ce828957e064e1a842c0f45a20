



const crypto = require('crypto');
const { requireAuth } = require('../../../server/auth');
const db = require('../../../server/db');
const { masterDb } = require('../../../server/db');
const { scopedDb } = require('../../../server/scope');
const ms = require('../../../server/msFeatures');
const { logAudit } = require('../../../server/platform/audit');
const { forbidSystemAdmin } = require('../../../server/platform/guards');
const { lineHitAny, retiredLine, retiredProduct, sopInUserScope } = require('../../../server/platform/masterScope');
const { inSiteShift, localMidnight, nextMidnight, planAt, shiftPlans } = require('../../../server/platform/shifts');
const { badText, strictNum } = require('../../../server/platform/validation');

function withVersionInfo(rows) {
  const ids = rows.map(r => r.id).filter(Number.isInteger);
  const m = new Map();
  if (ids.length) for (const v of db.prepare(`SELECT log_id, MAX(version) AS v, COUNT(*) AS n FROM production_log_versions WHERE log_id IN (${ids.map(() => '?').join(',')}) GROUP BY log_id`).all(...ids)) m.set(v.log_id, v);
  return rows.map(r => { const v = m.get(r.id); const late = Number(r.late_entry) === 1; return { ...r, version: v ? v.v : 1, corrected: !!v && v.v > 1, late_entry: late, late_entry_text: late ? 'entered after the window' : null }; });
}



function productIdealCycle(line, product) {
  if (!product) return null;
  const l = String(line || '');
  const pick = rows => rows.find(r => r.line_name === l) || rows.find(r => l && (String(r.line_name).startsWith(l + ' ') || l.startsWith(String(r.line_name) + ' ')));
  let hit = pick(db.prepare('SELECT line_name, ideal_cycle_time FROM master_products WHERE active = 1 AND name = ? ORDER BY id ASC').all(String(product)));



  if (!hit) hit = pick(db.prepare('SELECT line_name, ideal_cycle_time FROM master_products WHERE active = 0 AND name = ? ORDER BY id DESC').all(String(product)));

  if (!hit) hit = pick(db.prepare('SELECT line_name, ideal_cycle_time FROM master_products WHERE active = 1 AND sku = ? ORDER BY id ASC').all(String(product)));
  if (!hit) hit = pick(db.prepare('SELECT line_name, ideal_cycle_time FROM master_products WHERE active = 0 AND sku = ? ORDER BY id DESC').all(String(product)));
  const v = hit ? Number(hit.ideal_cycle_time) : NaN;
  return Number.isFinite(v) && v > 0 ? v : null;
}


function idealCycleConflict(line, product, given) {
  if (given === undefined || given === null || given === '') return null;
  const g = strictNum(given);
  if (!(g >= 0)) return null;
  const m = productIdealCycle(line, product);
  if (m !== null && Math.abs(m - g) < 1e-9) return null;
  return `Validation Error: ${product} has ${m === null ? 'no ideal cycle time in the master data' : 'the ideal cycle ' + m + ' s in the master data'}; a different ideal cycle (${g} s) is not accepted here. Only the admin changes it (Sites, Lines & SKUs).`;
}

const hasMax2Dec = v => Number.isFinite(v) && Math.abs(Math.round(v * 100) / 100 - v) < 1e-9;
const SPEED_OK = 'COALESCE(speed_available, 1) = 1';


const NOT_MISSED = "COALESCE(work_order, '') != 'MISSED-WINDOW'";
const AVG_PERF = `AVG(CASE WHEN ${SPEED_OK} AND ${NOT_MISSED} THEN performance END)`;
const AVG_QUAL = `AVG(CASE WHEN ${NOT_MISSED} THEN quality END)`;
const AVG_OEE = `AVG(CASE WHEN ${SPEED_OK} THEN oee END)`;
function presentProductionRow(r) {
  if (r && Number(r.speed_available) === 0) return { ...r, performance: null, oee: null, ideal_cycle_time: null, speed_not_available: true };
  return r;
}

function recordProduction(body, user, res) {
  const {
    date, shift, line, work_order, product,
    planned_production_time, run_time, ideal_cycle_time, total_output, good_output, rejects
  } = body;


  if (planned_production_time === undefined || run_time === undefined || total_output === undefined || good_output === undefined) {
    return res.status(400).json({
      error: 'Validation Error: planned_production_time, run_time, total_output, and good_output are required fields.'
    });
  }

  const planned = strictNum(planned_production_time);
  const run = strictNum(run_time);

  if (ideal_cycle_time !== undefined && ideal_cycle_time !== '' && ideal_cycle_time !== null && !(strictNum(ideal_cycle_time) >= 0)) {
    return res.status(400).json({ error: 'Validation Error: ideal_cycle_time must be a non-negative number (or left empty).' });
  }
  const isMissedRow = body.work_order === 'MISSED-WINDOW';
  const masterIdeal = productIdealCycle(line, product);

  const icMsg = idealCycleConflict(line, product, ideal_cycle_time);
  if (icMsg) return res.status(400).json({ error: icMsg });
  const speedKnown = masterIdeal !== null || isMissedRow;
  const ideal = masterIdeal !== null ? masterIdeal : 0;
  const total = strictNum(total_output);
  const good = strictNum(good_output);
  if (badText(line, 100) || badText(product, 100) || badText(work_order, 100)) {
    return res.status(400).json({ error: 'Validation Error: line, product and work_order must be text of at most 100 characters.' });
  }
  if ([planned, run, total, good].some(x => Number.isFinite(x) && x > 1e9)) {
    return res.status(400).json({ error: 'Validation Error: numeric inputs are out of range.' });
  }

  if (isNaN(planned) || isNaN(run) || isNaN(total) || isNaN(good) || isNaN(ideal)) {
    return res.status(400).json({ error: 'Validation Error: numeric inputs must be valid numbers.' });
  }

  if (planned < 0 || run < 0 || total < 0 || good < 0 || ideal < 0) {
    return res.status(400).json({ error: 'Validation Error: planned time, run time, ideal cycle, total output and good output cannot be negative.' });
  }
  if (good > total) {
    return res.status(400).json({ error: `Validation Error: Good output (${good}) cannot exceed total output (${total}).` });
  }
  if (run > planned) {
    return res.status(400).json({ error: `Validation Error: Run time (${run} min) cannot exceed planned production time (${planned} min).` });
  }


  let rej = (rejects !== undefined && !isNaN(Number(rejects))) ? Number(rejects) : Math.max(0, total - good);
  if (good + rej !== total) {
    return res.status(400).json({
      error: `Validation Error: Good output (${good}) + Rejects (${rej}) must equal Total output (${total}).`
    });
  }


  const availability = planned > 0 ? run / planned : 0;
  const performance = speedKnown && (run * 60) > 0 ? (ideal * total) / (run * 60) : 0;
  const quality = total > 0 ? good / total : 0;
  const oee = speedKnown ? availability * performance * quality : 0;
  const throughput = (run / 60) > 0 ? good / (run / 60) : 0;

  const eventId = `EVT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const operator = user ? user.username : 'ShiftLead';

  const stmt = db.prepare(`
    INSERT INTO production_logs (date, shift, line, work_order, product, planned_production_time, run_time, ideal_cycle_time, total_output, good_output, rejects, availability, performance, quality, oee, throughput, event_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const nowObj = new Date();
  const pad = n => String(n).padStart(2, '0');
  const nowDateTime = `${nowObj.getFullYear()}-${pad(nowObj.getMonth() + 1)}-${pad(nowObj.getDate())} ${pad(nowObj.getHours())}:${pad(nowObj.getMinutes())}:${pad(nowObj.getSeconds())}`;

  let recordDateTime = (date && String(date).trim()) || nowDateTime;
  if (recordDateTime.length === 10) {
    recordDateTime = `${recordDateTime} ${pad(nowObj.getHours())}:${pad(nowObj.getMinutes())}:${pad(nowObj.getSeconds())}`;
  }

  const generatedWo = work_order || `WO-${Math.floor(1000 + Math.random() * 9000)}`;

  const result = stmt.run(
    recordDateTime,
    shift || 'A',
    line || 'Line 1',
    generatedWo,
    product || 'Standard Product',
    planned, run, ideal, total, good, rej,
    Number(availability.toFixed(4)),
    Number(performance.toFixed(4)),
    Number(quality.toFixed(4)),
    Number(oee.toFixed(4)),
    Number(throughput.toFixed(1)),
    eventId
  );


  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO events (event_id, event_type, event_timestamp, server_received_at, operator_id, device_id, site, line, work_order, product_sku, quantity, unit, source, sync_status, verification_status, notes)
    VALUES (?, 'OutputRecorded', ?, ?, ?, 'WebForm', 'Plant A', ?, ?, ?, ?, 'Units', 'WebShiftEntry', 'Synced', 'Recorded', 'Shift Production OEE Entry')
  `).run(eventId, now, now, operator, line || 'Line 1', work_order || '', product || '', total);

  try { const st = body.site || (user && user.site) || null; db.prepare('UPDATE production_logs SET site = ?, recorded_by = ? WHERE id = ?').run(st ? String(st) : null, operator, result.lastInsertRowid); } catch (e) {  }
  if (!speedKnown) { try { db.prepare('UPDATE production_logs SET speed_available = 0 WHERE id = ?').run(result.lastInsertRowid); } catch (e) {  } }
  logAudit('production_logs', result.lastInsertRowid, 'CREATE', operator, null, body);

  res.status(201).json({
    id: result.lastInsertRowid,
    availability, performance: speedKnown ? performance : null, quality, oee: speedKnown ? oee : null, throughput,
    speed_not_available: !speedKnown,
    warnings: {
      performanceExceeds100: speedKnown && performance > 1.0,
      runExceedsPlanned: run > planned
    }
  });
}








const PROCESS_START_MS = Date.now();
function readCadenceChanges() {
  let ch = [];
  try { ch = JSON.parse((db.prepare("SELECT value FROM system_settings WHERE key = 'production_cadence_changes'").get() || {}).value || '[]'); } catch (e) { ch = []; }
  return (Array.isArray(ch) ? ch : []).filter(c => c && Number.isFinite(Number(c.from_ms)) && Number(c.cad) > 0)
    .map(c => ({ ...c, from_ms: Number(c.from_ms), cad: Number(c.cad), win: Number(c.win) || 5, prev_cad: Number(c.prev_cad) || 30, prev_win: Number(c.prev_win) || 5 }))
    .sort((x, y) => x.from_ms - y.from_ms);
}
function cadenceRegimes() {
  const get = k => db.prepare('SELECT value FROM system_settings WHERE key = ?').get(k)?.value;
  const cad = Number(get('production_cadence_minutes')) || 30;
  const win = Math.min(Number(get('production_window_mins')) || 5, cad);
  const ch = readCadenceChanges();
  const R = [{ from: -Infinity, cad: ch.length ? ch[0].prev_cad : cad, win: ch.length ? Math.min(ch[0].prev_win, ch[0].prev_cad) : win }]
    .concat(ch.map(c => ({ from: c.from_ms, cad: c.cad, win: Math.min(c.win, c.cad) })));

  R[R.length - 1] = { ...R[R.length - 1], cad, win };
  return R;
}
function slotAt(ms, R) {
  R = R || cadenceRegimes();
  let i = R.length - 1;
  while (i > 0 && R[i].from > ms) i--;
  const r = R[i];
  const nextFrom = i + 1 < R.length ? R[i + 1].from : Infinity;
  const day = localMidnight(ms), len = r.cad * 60000;
  let start = day + Math.floor((ms - day) / len) * len;
  const end = Math.min(start + len, nextMidnight(ms), nextFrom);
  if (start < r.from) start = r.from;
  const winEnd = Math.min(start + r.win * 60000, end);
  return { slotMs: start, slotEndMs: end, endMs: winEnd, lenMin: (end - start) / 60000, cad: r.cad, win: r.win, short: end - start < len };
}
function productionSlot(nowMs) {
  const s = slotAt(nowMs);
  return { ...s, open: nowMs < s.endMs, slotStart: new Date(s.slotMs).toISOString(), windowEnd: new Date(s.endMs).toISOString(), slotEnd: new Date(s.slotEndMs).toISOString() };
}

function recordCadenceChange(updates, by) {
  if (!updates || (updates.production_cadence_minutes === undefined && updates.production_window_mins === undefined)) return null;
  const get = k => db.prepare('SELECT value FROM system_settings WHERE key = ?').get(k)?.value;
  const newCad = Number(updates.production_cadence_minutes !== undefined ? updates.production_cadence_minutes : get('production_cadence_minutes')) || 30;
  const newWin = Math.min(Number(updates.production_window_mins !== undefined ? updates.production_window_mins : get('production_window_mins')) || 5, newCad);
  const nowMs = Date.now();
  const R = cadenceRegimes();
  const cur = slotAt(nowMs, R);
  const all = readCadenceChanges();
  if (newCad === cur.cad && newWin === cur.win) {

    const keep = all.filter(c => c.from_ms <= nowMs);
    if (keep.length === all.length) return null;
    db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_cadence_changes', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP").run(JSON.stringify(keep));
    return null;
  }



  const fromMs = cur.slotEndMs;

  const before = slotAt(fromMs - 1, R);
  const entry = { from_ms: fromMs, from: new Date(fromMs).toISOString(), cad: newCad, win: newWin, prev_cad: before.cad, prev_win: before.win, open_slot_kept: true, changed_at: new Date(nowMs).toISOString(), by: by || null };
  const trimmed = all.filter(c => c.from_ms < fromMs).concat([entry]).slice(-50);
  db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_cadence_changes', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP").run(JSON.stringify(trimmed));
  return entry;
}



function canonLine(site, line) {
  const l = String(line || '').trim();
  if (!l) return l;
  try {
    const { lineHit } = require('../../../server/scope');
    const rows = db.prepare('SELECT DISTINCT site_name, name FROM master_lines WHERE active = 1').all().filter(r => lineHit(r.name, l));
    const pick = site ? rows.filter(r => r.site_name === site) : rows;
    const names = Array.from(new Set(pick.map(r => r.name)));
    if (names.length === 1) return names[0];
  } catch (e) {  }
  return l;
}
function stagedKey(body, slotStart) {



  const h = parts => 'STG-' + crypto.createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16).toUpperCase();
  const raw = String(body.line || '');
  const canon = canonLine(body.site, raw);
  const prod = body.product || '';
  const has = k => { try { return !!db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(k); } catch (e) { return false; } };
  if (!body.site) {
    const k = h([canon, prod, slotStart]);
    if (!has(k) && canon !== raw && has(h([raw, prod, slotStart]))) return h([raw, prod, slotStart]);
    return k;
  }
  const key = h([body.site, canon, prod, slotStart]);
  if (has(key)) return key;
  if (canon !== raw && has(h([body.site, raw, prod, slotStart]))) return h([body.site, raw, prod, slotStart]);
  for (const ln of Array.from(new Set([raw, canon]))) {
    const old = h([ln, prod, slotStart]);
    try { if (db.prepare("SELECT 1 FROM events WHERE event_id = ? AND (site = ? OR site IS NULL OR site = '')").get(old, body.site)) return old; } catch (e) {  }
  }
  return key;
}
function finalizeStagedProduction(force) {
  const nowIso = new Date().toISOString();
  const rows = db.prepare("SELECT * FROM events WHERE event_type = 'PRODUCTION_STAGED' AND end_timestamp <= ?").all(nowIso);
  let n = 0;
  for (const ev of rows) {
    let body; try { body = JSON.parse(ev.notes); } catch (e) { continue; }
    body.date = body.date || ev.start_timestamp;
    delete body.ideal_cycle_time;
    let outCode = 0;
    const cap = { status(c) { outCode = c; return this; }, json() { return this; } };

    let sender = { username: ev.operator_id };
    try { const u = db.prepare('SELECT site FROM users WHERE username = ?').get(ev.operator_id); if (u && u.site) sender = { username: ev.operator_id, site: u.site }; } catch (e) {  }
    if (typeof body.site === 'string' && !body.site.trim()) delete body.site;
    recordProduction(body, sender, cap);
    ms.afterFinalize(ev, body, sender, outCode);
    db.prepare("UPDATE events SET event_type = 'PRODUCTION_FINALISED', sync_status = 'Synced' WHERE event_id = ?").run(ev.event_id);
    n++;
  }
  return n;
}









function assignedProductionScopes() {
  const { assignmentOf } = require('../../../server/scope');
  const pj = v => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return undefined; } };
  let users = [];
  try { users = masterDb.prepare("SELECT username, role, site, plants, lines, products FROM users WHERE role = 'Machine Operator'").all(); } catch (e) { users = []; }
  let mlines = [], mprods = [];
  try { mlines = db.prepare('SELECT DISTINCT site_name, name FROM master_lines WHERE active = 1').all(); } catch (e) { mlines = []; }
  try { mprods = db.prepare('SELECT DISTINCT line_name, name FROM master_products WHERE active = 1').all(); } catch (e) { mprods = []; }
  const { lineHit } = require('../../../server/scope');
  const out = new Map();
  for (const u of users) {
    const A = assignmentOf({ role: u.role, site: u.site, plants: pj(u.plants), lines: pj(u.lines), products: pj(u.products) });
    const sites = A.sites || Array.from(new Set(mlines.map(m => m.site_name)));
    for (const site of sites) {
      let lines = mlines.filter(m => m.site_name === site && (!A.lines || A.lines.some(a => lineHit(a, m.name)))).map(m => m.name);
      if (!lines.length && A.lines) lines = A.lines.map(l => canonLine(site, l));
      for (const line of Array.from(new Set(lines))) {
        const ofLine = mprods.filter(p => p.line_name === line).map(p => p.name);
        let prods = A.products ? (ofLine.length ? A.products.filter(p => ofLine.includes(p)) : A.products) : ofLine;
        for (const product of Array.from(new Set(prods))) {
          if (retiredProduct(product, line)) continue;
          const k = site + '|' + line + '|' + product;
          if (!out.has(k)) out.set(k, { site, line, product, key: k });
        }
      }
    }
  }
  return Array.from(out.values());
}


function noteProductionScopes(nowMs, scopes) {
  scopes = scopes || assignedProductionScopes();
  let seen = {};
  try { seen = JSON.parse((db.prepare("SELECT value FROM system_settings WHERE key = 'production_scope_seen'").get() || {}).value || '{}') || {}; } catch (e) { seen = {}; }
  const firstSweep = !Object.keys(seen).length && !db.prepare("SELECT 1 FROM system_settings WHERE key = 'production_scope_seen'").get();
  const nextSeen = {};
  for (const s of scopes) nextSeen[s.key] = Number(seen[s.key]) || (firstSweep ? Math.min(PROCESS_START_MS, nowMs) : nowMs);



  const gone = Object.keys(seen).filter(k => !(k in nextSeen) && Number(seen[k]) > 0);
  if (gone.length) {
    let swept = {}, ended = {};
    try { swept = JSON.parse((db.prepare("SELECT value FROM system_settings WHERE key = 'production_scope_swept'").get() || {}).value || '{}') || {}; } catch (e) { swept = {}; }
    try { ended = JSON.parse((db.prepare("SELECT value FROM system_settings WHERE key = 'production_scope_ended'").get() || {}).value || '{}') || {}; } catch (e) { ended = {}; }
    for (const k of gone) {
      const [site, line, ...rest] = k.split('|');
      const ek = k + '|' + Number(seen[k]);
      if (!ended[ek]) ended[ek] = { site, line, product: rest.join('|'), since: Number(seen[k]), until: nowMs, swept: Number(swept[k]) || null };
    }
    db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_scope_ended', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP").run(JSON.stringify(ended));
  }



  if (!db.prepare("SELECT 1 FROM system_settings WHERE key = 'production_misses_every_line_since'").get()) {
    const TYPES = "event_type IN ('PRODUCTION_STAGED','PRODUCTION_FINALISED','PRODUCTION_MISSED') AND product_sku IS NOT NULL AND start_timestamp IS NOT NULL";
    const lineFirst = new Map();
    for (const e of db.prepare(`SELECT site, line, MIN(start_timestamp) AS first FROM events WHERE ${TYPES} GROUP BY site, line`).all()) {
      const ms = Date.parse(e.first); if (!(ms > 0)) continue;
      const lk = (e.site || '') + '|' + canonLine(e.site || null, e.line);
      if (!lineFirst.has(lk) || ms < lineFirst.get(lk)) lineFirst.set(lk, ms);
    }
    for (const s of scopes) {
      const first = lineFirst.get(s.site + '|' + s.line);
      nextSeen[s.key] = first > 0 ? Math.max(nextSeen[s.key], slotAt(first).slotMs) : Math.max(nextSeen[s.key], nowMs);
    }
    db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_misses_every_line_since', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO NOTHING").run(new Date(nowMs).toISOString());
  }
  if (JSON.stringify(nextSeen) !== JSON.stringify(seen)) {
    db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_scope_seen', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP").run(JSON.stringify(nextSeen));
  }
  return nextSeen;
}




const MISSED_SWEEP_BATCH = 500;
function sweepMissedProduction(nowMs) {
  const R = cadenceRegimes();
  const cur = slotAt(nowMs, R);
  const lastClosed = nowMs >= cur.endMs ? cur : slotAt(cur.slotMs - 1, R);
  if (!(lastClosed.endMs <= nowMs)) return 0;
  const scopes = assignedProductionScopes();
  const nextSeen = noteProductionScopes(nowMs, scopes);
  let swept = {};
  try { swept = JSON.parse((db.prepare("SELECT value FROM system_settings WHERE key = 'production_scope_swept'").get() || {}).value || '{}') || {}; } catch (e) { swept = {}; }
  const nextSwept = {};
  for (const s of scopes) {
    const from = slotAt(nextSeen[s.key], R).slotMs;
    nextSwept[s.key] = Math.max(Number(swept[s.key]) || from, from);
  }
  const saveSwept = () => {
    if (JSON.stringify(nextSwept) !== JSON.stringify(swept)) {
      db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_scope_swept', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP").run(JSON.stringify(nextSwept));
    }
  };

  let ended = {};
  try { ended = JSON.parse((db.prepare("SELECT value FROM system_settings WHERE key = 'production_scope_ended'").get() || {}).value || '{}') || {}; } catch (e) { ended = {}; }
  const endedIn = JSON.stringify(ended);
  const saveEnded = () => {
    const out = JSON.stringify(ended);
    if (out !== endedIn) db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_scope_ended', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP").run(out);
  };
  const work = scopes.map(s => ({ s, since: nextSeen[s.key], until: Infinity, get t() { return nextSwept[s.key]; }, set t(v) { nextSwept[s.key] = v; } }));
  for (const [ek, e] of Object.entries(ended)) {
    if (!e || !e.line || !e.product || !(Number(e.until) > 0)) { delete ended[ek]; continue; }
    if (Number(e.until) <= Number(e.since)) { delete ended[ek]; continue; }
    if (!(Number(e.swept) > 0)) e.swept = slotAt(Number(e.since), R).slotMs;
    work.push({ s: { site: e.site || '', line: e.line, product: e.product }, since: Number(e.since), until: Number(e.until), ek, get t() { return ended[ek].swept; }, set t(v) { ended[ek].swept = v; } });
  }
  if (!work.length) { saveSwept(); saveEnded(); return 0; }
  const lowMs = Math.min(...work.map(w => w.t));
  if (!(lowMs <= lastClosed.slotMs)) {
    for (const w of work) if (w.ek && slotAt(w.t, R).endMs > w.until) delete ended[w.ek];
    saveSwept(); saveEnded(); return 0;
  }
  const plans = shiftPlans();
  const cal = ms.calendarFor();

  const TYPES = "event_type IN ('PRODUCTION_STAGED','PRODUCTION_FINALISED','PRODUCTION_MISSED') AND product_sku IS NOT NULL AND start_timestamp IS NOT NULL";
  const done = new Set();
  const canonCache = new Map();
  const cl = (site, line) => { const k = (site || '') + '|' + (line || ''); if (!canonCache.has(k)) canonCache.set(k, canonLine(site || null, line)); return canonCache.get(k); };
  for (const e of db.prepare(`SELECT site, line, product_sku AS product, start_timestamp FROM events WHERE ${TYPES} AND start_timestamp >= ?`).all(new Date(lowMs).toISOString())) {
    const ms = Date.parse(e.start_timestamp); if (!(ms > 0)) continue;
    done.add([e.site || '', cl(e.site, e.line), e.product, ms].join('|'));
  }
  const isDone = (s, ms) => done.has([s.site, s.line, s.product, ms].join('|')) || done.has(['', s.line, s.product, ms].join('|'));
  const nowIso = new Date(nowMs).toISOString();
  const ins = db.prepare(`INSERT OR IGNORE INTO events (event_id, event_type, event_timestamp, server_received_at, operator_id, device_id, site, line, product_sku, start_timestamp, end_timestamp, quantity, unit, source, sync_status, verification_status, notes)
    VALUES (?, 'PRODUCTION_MISSED', ?, ?, 'SYSTEM', 'Sweep', ?, ?, ?, ?, ?, 0, 'Units', 'WebShiftEntry', 'Synced', 'Recorded', ?)`);
  const has = db.prepare('SELECT 1 FROM events WHERE event_id = ?');
  let n = 0;

  db.transaction(() => {
    outer:
    for (const w of work) {
      const { s, since } = w;
      let t = w.t;
      for (;;) {
        const sl = slotAt(t, R);
        if (!(sl.slotEndMs > t)) break;
        if (sl.endMs > w.until) { delete ended[w.ek]; break; }
        if (t > lastClosed.slotMs || sl.endMs > nowMs) break;
        if (n >= MISSED_SWEEP_BATCH) break outer;
        t = sl.slotEndMs;
        w.t = t;
        if (sl.endMs <= since) continue;
        if (!inSiteShift(sl.slotMs, planAt(sl.endMs, plans), s.site)) continue;
        if (cal.any && cal(sl.slotMs, s.site, s.line)) continue;
        if (isDone(s, sl.slotMs)) continue;
        const slotIso = new Date(sl.slotMs).toISOString();
        const key = stagedKey({ site: s.site, line: s.line, product: s.product }, slotIso);
        if (has.get(key)) continue;
        const r = ins.run('MISS-' + key.slice(4), nowIso, nowIso, s.site, s.line, s.product, slotIso, new Date(sl.endMs).toISOString(), '[SYSTEM MISSED WINDOW] nothing submitted for ' + slotIso);
        if (!r.changes) continue;
        done.add([s.site, s.line, s.product, sl.slotMs].join('|'));
        const cap = { status() { return this; }, json() { return this; } };
        recordProduction({ date: slotIso, site: s.site, line: s.line, product: s.product, work_order: 'MISSED-WINDOW', planned_production_time: sl.lenMin, run_time: 0, total_output: 0, good_output: 0, rejects: 0 }, { username: 'SYSTEM' }, cap);
        n++;
      }
    }
    saveSwept();
    saveEnded();
  })();
  return n;
}

const b0site = req => String((req.body && req.body.site) || (req.user && req.user.site) || '').trim();
function productionLogsPost(req, res) {


  if (req.user && !['Machine Operator', 'Supervisor', 'Admin'].includes(req.user.role)) {
    return res.status(403).json({ error: `Forbidden: ${req.user.role} cannot post production records (the machine operator or the supervisor records production).` });
  }


  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body) && req.user && typeof req.user.site === 'string' && req.user.site.trim() !== '' &&
      (req.body.site === undefined || req.body.site === null || (typeof req.body.site === 'string' && req.body.site.trim() === ''))) {
    req.body.site = req.user.site;
  }
  try { finalizeStagedProduction(); } catch (e) { console.error('finalize staged production failed:', e.message); }



  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) req.body.windowed = true;

  if (req.body && !sopInUserScope(req.user, { site: req.body.site, line: req.body.line, product: req.body.product })) {
    return res.status(403).json({ error: 'Forbidden: this site, line or product is outside your assignment.' });
  }
  if (!req.body || typeof req.body.line !== 'string' || !req.body.line.trim() || typeof req.body.product !== 'string' || !req.body.product.trim()) {
    return res.status(400).json({ error: 'Validation Error: line and product are required.' });
  }
  if (req.body && retiredLine(req.body.line)) {
    return res.status(400).json({ error: `Validation Error: line ${String(req.body.line).trim()} is retired (no longer active).` });
  }
  if (req.body && retiredProduct(req.body.product, req.body.line)) {
    return res.status(400).json({ error: `Validation Error: product retired: ${String(req.body.product).trim()} on ${String(req.body.line).trim()} is no longer active.` });
  }

  const fwb = req.body || {};
  const forWhat = ` for ${String(fwb.product ?? '(no product)').trim()} on ${String(fwb.line ?? '(no line)').trim()}${fwb.site ? ' (' + String(fwb.site).trim() + ')' : ''}`;
  if (req.body && req.body.windowed && strictNum(req.body.planned_production_time) <= 0 && !(req.body.planned_production_time === undefined || req.body.planned_production_time === null || req.body.planned_production_time === '')) {
    return res.status(400).json({ error: `Validation Error: Planned Time must be above zero${forWhat}.` });
  }
  if (req.body && req.body.windowed) {

    const slLen = productionSlot(Date.now()).lenMin;
    if (strictNum(req.body.planned_production_time) > slLen) return res.status(400).json({ error: `Validation Error: Planned Time ${strictNum(req.body.planned_production_time)} min is more than the slot length (${slLen} min)${forWhat}.` });
  }
  if (req.body && req.body.windowed) {
    const slot = productionSlot(Date.now());
    if (!slot.open) return res.status(409).json({ error: 'Window closed: production inputs are accepted only inside the slot window.', window_open: false });

    if (!inSiteShift(slot.slotMs, planAt(slot.endMs, shiftPlans()), b0site(req))) return res.status(409).json({ error: 'Outside the scheduled shift: this line does not run now, so no production window is open.', window_open: false, in_scheduled_shift: false });

    const ess = req.body.slot_start;
    if (!(ess === undefined || ess === null || ess === '')) {
      const essMs = typeof ess === 'string' ? Date.parse(ess) : NaN;
      if (!Number.isFinite(essMs)) return res.status(400).json({ error: 'Validation Error: slot_start must be a date and time as text.' });
      if (essMs !== slot.slotMs) {
        const essIso = new Date(essMs).toISOString();
        return res.status(409).json({ error: `Window closed: the entry was typed for the slot that started at ${essIso}, which is not the slot in progress.`, slot_closed: true, entry_slot_start: essIso, slot_start: slot.slotStart });
      }
    }
    const b = req.body;
    const t = strictNum(b.total_output), g = strictNum(b.good_output);
    {
      const pl = strictNum(b.planned_production_time), rn = strictNum(b.run_time);
      const idl = (b.ideal_cycle_time === undefined || b.ideal_cycle_time === '' || b.ideal_cycle_time === null) ? 0 : strictNum(b.ideal_cycle_time);
      const missing = [['run_time', 'Run Time'], ['total_output', 'Total Output'], ['good_output', 'Good Output'], ['planned_production_time', 'Planned Time']]
        .filter(([k]) => b[k] === undefined || b[k] === null || b[k] === '').map(([, n]) => n + ' is required');
      if (missing.length) return res.status(400).json({ error: 'Validation Error: ' + missing.join('; ') + forWhat + '.', missing });


      {
        let thr = null;
        try { thr = require('../../quality/server/msQuality').thresholdFor(String(b.site || (req.user && req.user.site) || '').trim(), String(b.line).trim(), String(b.product).trim()); } catch (e) { thr = null; }
        if (thr !== null && thr !== undefined) {
          const need = [['work_order', 'Work order'], ['lot', 'Lot']].filter(([k]) => b[k] === undefined || b[k] === null || String(b[k]).trim() === '').map(([k, n]) => ({ k, n }));
          if (need.length) return res.status(400).json({ error: `Validation Error: ${need.map(x => x.n).join(' and ')} ${need.length > 1 ? 'are' : 'is'} required${forWhat}: a defect threshold of ${thr} % is set for this product (ruling 16).`, missing: need.map(x => x.k), defect_threshold_pct: thr });
        }
      }
      if (![pl, rn, idl, t, g].every(Number.isFinite)) return res.status(400).json({ error: `Validation Error: Planned Time, Run Time, Total Output and Good Output must be numbers${forWhat}.` });
      if ([pl, rn, t, g].some(x => x > 1e9)) return res.status(400).json({ error: `Validation Error: numeric inputs are out of range (at most 1000000000)${forWhat}.` });
      if (badText(b.line, 100) || badText(b.product, 100) || badText(b.work_order, 100) || badText(b.site, 100) || (b.lot !== undefined && b.lot !== null && b.lot !== '' && badText(b.lot, 100))) return res.status(400).json({ error: 'Validation Error: line, product, site, work_order and lot must be text of at most 100 characters.' });
    }
    if (b.planned_production_time === undefined || b.run_time === undefined || isNaN(t) || isNaN(g)) return res.status(400).json({ error: `Validation Error: Planned Time, Run Time, Total Output and Good Output are required numbers${forWhat}.` });
    if ([b.planned_production_time, b.run_time, b.ideal_cycle_time, t, g].some(x => x !== undefined && x !== '' && Number(x) < 0)) return res.status(400).json({ error: `Validation Error: Planned Time, Run Time, ideal cycle, Total Output and Good Output cannot be negative${forWhat} (0 or more).` });


    if (!Number.isInteger(t) || !Number.isInteger(g)) return res.status(400).json({ error: `Validation Error: Total Output ${t} and Good Output ${g} must be whole units${forWhat}.` });
    if (b.rejects !== undefined && b.rejects !== null && b.rejects !== '' && Number.isFinite(strictNum(b.rejects)) && !Number.isInteger(strictNum(b.rejects))) return res.status(400).json({ error: `Validation Error: Rejects ${strictNum(b.rejects)} must be whole units${forWhat}.` });
    if (g > t) return res.status(400).json({ error: `Validation Error: Good Output ${g} is more than Total Output ${t}${forWhat} (Good Output must be ${t} or less).` });

    if (b.rejects !== undefined && b.rejects !== null && b.rejects !== '') {
      const rj = strictNum(b.rejects);
      if (!Number.isFinite(rj) || rj < 0) return res.status(400).json({ error: `Validation Error: Rejects must be a whole number of 0 or more${forWhat}.` });
      if (Math.abs(g + rj - t) > 1e-9) return res.status(400).json({ error: `Validation Error: Rejects ${rj} do not match${forWhat}: Rejects must equal Total Output - Good Output (${t - g}).` });
    }
    if (Number(b.run_time) > Number(b.planned_production_time)) return res.status(400).json({ error: `Validation Error: Run Time ${Number(b.run_time)} min is more than Planned Time ${Number(b.planned_production_time)} min${forWhat} (Run Time must be ${Number(b.planned_production_time)} min or less).` });
    { const icMsg = idealCycleConflict(b.line, b.product, b.ideal_cycle_time); if (icMsg) return res.status(400).json({ error: icMsg }); }
    const id = stagedKey(b, slot.slotStart);
    b.line = canonLine(b.site, b.line);
    const exists = db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(id);

    if (exists && req.importNoOverwrite) return res.status(409).json({ error: `Already exists: ${String(b.product).trim()} on ${String(b.line).trim()} already has a record for this window; the import does not overwrite it.` });
    const now = new Date().toISOString();
    const payload = JSON.stringify({ ...b, windowed: undefined, date: b.date || slot.slotStart });


    let before = null;
    if (exists) { try { const ev = db.prepare('SELECT notes, operator_id, server_received_at FROM events WHERE event_id = ?').get(id); before = ev ? { ...JSON.parse(ev.notes || '{}'), by: ev.operator_id, at: ev.server_received_at } : null; } catch (e) { before = null; } }
    const auditVals = x => x ? { site: x.site, line: x.line, product: x.product, planned_production_time: x.planned_production_time, run_time: x.run_time, total_output: x.total_output, good_output: x.good_output, rejects: x.rejects, by: x.by, at: x.at } : null;
    if (exists) {
      db.prepare("UPDATE events SET notes = ?, server_received_at = ?, operator_id = ?, quantity = ? WHERE event_id = ?").run(payload, now, req.user.username, t, id);
    } else {
      db.prepare(`INSERT INTO events (event_id, event_type, event_timestamp, server_received_at, operator_id, device_id, site, line, product_sku, start_timestamp, end_timestamp, quantity, unit, source, sync_status, verification_status, notes)
        VALUES (?, 'PRODUCTION_STAGED', ?, ?, ?, 'WebForm', ?, ?, ?, ?, ?, ?, 'Units', 'WebShiftEntry', 'Staged', 'Recorded', ?)`)
        .run(id, now, now, req.user.username, b.site || 'Plant A', b.line || 'Line 1', b.product || '', slot.slotStart, slot.windowEnd, t, payload);
    }
    try { logAudit('events', id, exists ? 'PRODUCTION_RESTAGED' : 'PRODUCTION_STAGED', req.user.username, auditVals(before), auditVals({ ...b, by: req.user.username, at: now })); } catch (e) {  }
    return res.status(202).json({ staged: true, staged_by: req.user.username, staged_at: now, product: b.product, replaced: !!exists, slot_start: slot.slotStart, window_end: slot.windowEnd, final_at: slot.windowEnd, slot_end: slot.slotEnd, slot_length_min: slot.lenMin });
  }

  return res.status(409).json({ error: 'Window closed: production inputs are accepted only inside the slot window.', window_open: false });
}



const WB_COLS = {
  site: ['site', 'plant'], line: ['line', 'lineName'], product: ['product', 'sku', 'productsku', 'productname'],
  work_order: ['workorder', 'wo', 'workorderno'], date: ['date'], shift: ['shift'], lot: ['lot', 'lotno'],
  planned_production_time: ['plannedproductiontime', 'plannedtime', 'plannedmin', 'plannedminutes', 'planned', 'plannedproductiontimemin'],
  run_time: ['runtime', 'runtimemin', 'run'], ideal_cycle_time: ['idealcycletime', 'idealcycle', 'idealcycles', 'idealcyclesec', 'idealcycletimesecunit', 'idealcyclesecunit'],
  total_output: ['totaloutput', 'total', 'totalunits', 'totaloutputunits'], good_output: ['goodoutput', 'good', 'goodunits', 'goodoutputunits'], rejects: ['rejects', 'reject', 'rejectsunits']
};
const XLSX = require('xlsx');
function parseProductionSheets(buffer) {
  let wb; try { wb = XLSX.read(buffer, { cellDates: false }); } catch (e) { return null; }
  const norm = v => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, '');
  const out = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
    let hi = -1, map = null;
    for (let i = 0; i < Math.min(rows.length, 6) && hi < 0; i++) {
      const m = {};
      rows[i].forEach((c, ci) => { const n = norm(c); if (!n) return; for (const [k, names] of Object.entries(WB_COLS)) if (m[k] === undefined && names.map(norm).includes(n)) m[k] = ci; });
      if (m.product !== undefined && m.total_output !== undefined && m.good_output !== undefined) { hi = i; map = m; }
    }
    if (hi < 0) continue;
    const data = [];
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r.some(c => String(c).trim() !== '')) continue;
      const body = {};
      for (const [k, ci] of Object.entries(map)) { let v = r[ci]; if (typeof v === 'string') v = v.trim(); if (v !== '' && v !== undefined) body[k] = v; }
      data.push({ sheet: name, row: i + 1, body });
    }
    out.push({ sheet: name, rows: data });
  }
  return out;
}
function importProductionRows(sheets, req) {
  const results = [];
  try { finalizeStagedProduction(); } catch (e) {  }
  for (const sh of sheets) for (const r of sh.rows) {
    const body = { ...r.body };
    if (!body.site && req.user && req.user.site) body.site = req.user.site;
    for (const k of ['site', 'line', 'product', 'work_order', 'lot', 'shift']) if (body[k] !== undefined) body[k] = String(body[k]);
    if (body.date !== undefined) body.date = String(body.date);
    let status = 0, payload = null;
    const cap = { status(c) { status = c; return this; }, json(o) { payload = o; return this; } };
    try { productionLogsPost({ body, user: req.user, db: req.db, importNoOverwrite: true }, cap); } catch (e) { status = 500; payload = { error: e.message }; }
    const ok = status === 202;
    results.push({ sheet: r.sheet, row: r.row, product: body.product || null, line: body.line || null, site: body.site || null, accepted: ok, status,
      reason: ok ? null : String((payload && payload.error) || 'Refused'), staged: ok ? true : undefined });
  }
  const accepted = results.filter(x => x.accepted).length;
  return { rows: results, accepted, refused: results.length - accepted };
}

function register(app) {






  app.get('/api/production-logs/staged', requireAuth, forbidSystemAdmin, (req, res) => {


    const nowIso = new Date().toISOString();
    const rows = db.prepare("SELECT event_id, operator_id, site, line, product_sku, start_timestamp, end_timestamp, server_received_at, notes FROM events WHERE event_type = 'PRODUCTION_STAGED' AND end_timestamp > ? ORDER BY server_received_at ASC").all(nowIso);
    const out = [];
    for (const r of rows) {
      let b = {}; try { b = JSON.parse(r.notes) || {}; } catch (e) { b = {}; }
      const site = b.site || r.site, line = b.line || r.line, product = b.product || r.product_sku;


      if (!sopInUserScope(req.user, { site, line, product })) continue;

      if (req.user.role === 'Maintenance Technician' && r.operator_id !== req.user.username) continue;
      const hmss = new Date(r.server_received_at); const pad = n => String(n).padStart(2, '0');
      out.push({ site, line, product, planned: Number(b.planned_production_time), run: Number(b.run_time),
        total: Number(b.total_output), good: Number(b.good_output), rejects: b.rejects === undefined || b.rejects === '' ? null : Number(b.rejects),
        ideal_cycle_time: productIdealCycle(line, product), slot_start: r.start_timestamp, window_end: r.end_timestamp, staged_at: r.server_received_at,
        staged_by: r.operator_id, mine: r.operator_id === req.user.username,
        staged_text: `staged by ${r.operator_id} at ${pad(hmss.getHours())}:${pad(hmss.getMinutes())}:${pad(hmss.getSeconds())}` });
    }
    res.json(out);
  });

  app.get('/api/production-logs/slot', requireAuth, (req, res) => {
    const now = Date.now();
    const s = productionSlot(now);
    const n = slotAt(s.slotEndMs);

    const inShift = inSiteShift(s.slotMs, planAt(s.endMs, shiftPlans()), req.query.site || (req.user && req.user.site));
    res.json({ now: new Date(now).toISOString(), slot_start: s.slotStart, window_end: s.windowEnd, slot_end: s.slotEnd, slot_length_min: s.lenMin,
      window_open: s.open && inShift, in_scheduled_shift: inShift, short_slot: s.short, cadence_minutes: s.cad, window_mins: s.win, next_slot_start: new Date(n.slotMs).toISOString(), next_window_end: new Date(n.endMs).toISOString() });
  });
  app.get('/api/production-logs', requireAuth, forbidSystemAdmin, (req, res) => {
    const SD = scopedDb(req, res); if (!SD) return;
    const { line } = req.query;
    let sql = 'SELECT * FROM production_logs WHERE 1=1';
    const params = [];


    const lim = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 500);
    sql += ' ORDER BY id DESC LIMIT ' + lim;


    const off = new Set(db.prepare('SELECT username FROM users WHERE COALESCE(active, 1) = 0').all().map(u => u.username));
    const rows = withVersionInfo(SD.prepare(sql).all(...params)).map(presentProductionRow)
      .map(r => ({ ...r, operator_inactive: r.recorded_by != null && off.has(r.recorded_by), item_retired: retiredProduct(r.product, r.line) }));

    if (req.query.format === 'csv') {
      const cols = ['id', 'date', 'site', 'line', 'product', 'work_order', 'recorded_by', 'planned_production_time', 'run_time', 'total_output', 'good_output', 'rejects', 'availability', 'performance', 'quality', 'oee', 'version', 'corrected', 'late_entry'];


      const esc = require('../../../server/csvCell').csvCell;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send([cols.join(',')].concat(rows.map(r => cols.map(c => esc(r[c])).join(','))).join('\n') + '\n');
    }
    res.json(rows);
  });
  app.get('/api/production-logs/:id/versions', requireAuth, forbidSystemAdmin, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const row = Number.isInteger(id) ? db.prepare('SELECT * FROM production_logs WHERE id = ?').get(id) : null;


    if (!row) return res.status(404).json({ error: 'Production record not found.' });
    if (!sopInUserScope(req.user, { site: row.site, line: row.line, product: row.product })) return res.status(403).json({ error: 'Forbidden: this production record is outside your scope.' });
    let versions = db.prepare('SELECT version, kind, planned_production_time, run_time, total_output, good_output, rejects, by_user, at, reason FROM production_log_versions WHERE log_id = ? ORDER BY version').all(id);
    if (!versions.length) versions = [{ version: 1, kind: row.work_order === 'MISSED-WINDOW' ? 'missed_window' : 'original', planned_production_time: row.planned_production_time, run_time: row.run_time, total_output: row.total_output, good_output: row.good_output, rejects: row.rejects, by_user: row.recorded_by || null, at: row.created_at || row.date || null, reason: null }];
    const late = Number(row.late_entry) === 1;
    res.json({ log_id: id, product: row.product, line: row.line, site: row.site, slot: row.date, latest: versions[versions.length - 1].version, corrected: versions.length > 1, late_entry: late, late_entry_text: late ? 'entered after the window' : null, versions });
  });



  app.patch('/api/production-logs/:id', requireAuth, forbidSystemAdmin, (req, res) => {
    const deny = () => res.status(403).json({ error: 'Forbidden: only the assigned supervisor may correct this production record.' });
    if (!req.user || req.user.role !== 'Supervisor') return deny();
    const id = parseInt(req.params.id, 10);
    const row = Number.isInteger(id) ? db.prepare('SELECT * FROM production_logs WHERE id = ?').get(id) : null;

    if (!row) return res.status(404).json({ error: 'Production record not found.' });
    if (!sopInUserScope(req.user, { site: row.site, line: row.line, product: row.product })) return deny();
    const b = req.body || {};


    {
      const same = (k, v) => String(v === null || v === undefined ? '' : v).trim() === String(row[k] === null || row[k] === undefined ? '' : row[k]).trim();
      const idf = [['product', 'product'], ['date', 'date'], ['slot', 'date'], ['slot_start', 'date'], ['line', 'line'], ['site', 'site'], ['shift', 'shift'], ['recorded_by', 'recorded_by'], ['work_order', 'work_order']]
        .filter(([k, col]) => b[k] !== undefined && !(k === 'line' && lineHitAny(b[k], row.line)) && !same(col, b[k])).map(([k]) => k);
      if (idf.length) return res.status(400).json({ error: `Validation Error: ${idf.join(', ')} cannot be corrected (the identity of a record stays; correct only planned time, run time, total, good or rejects). Nothing was changed.`, identity_fields: idf });
    }
    const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
    if (!reason) return res.status(400).json({ error: 'Validation Error: a correction reason is required.' });
    if (reason.length > 500) return res.status(400).json({ error: 'Validation Error: the reason must be at most 500 characters.' });
    const forWhat = ` for ${row.product || '(no product)'} on ${row.line}`;
    const keys = ['planned_production_time', 'run_time', 'total_output', 'good_output', 'rejects'];
    const nv = {};
    for (const k of keys) {
      if (b[k] === undefined || b[k] === null || b[k] === '') { nv[k] = row[k]; continue; }
      const v = strictNum(b[k]);
      if (!Number.isFinite(v) || v < 0 || v > 1e9) return res.status(400).json({ error: `Validation Error: ${k} must be a number from 0 to 1000000000${forWhat}.` });
      nv[k] = v;
    }
    if (!keys.some(k => b[k] !== undefined && b[k] !== null && b[k] !== '')) return res.status(400).json({ error: 'Validation Error: no corrected value was sent.' });
    const t = nv.total_output, g = nv.good_output;
    if (!Number.isInteger(t) || !Number.isInteger(g)) return res.status(400).json({ error: `Validation Error: Total Output ${t} and Good Output ${g} must be whole units${forWhat}.` });
    if (g > t) return res.status(400).json({ error: `Validation Error: Good Output ${g} is more than Total Output ${t}${forWhat} (Good Output must be ${t} or less).` });
    if (b.rejects === undefined || b.rejects === null || b.rejects === '') nv.rejects = t - g;
    else if (!Number.isInteger(nv.rejects) || Math.abs(g + nv.rejects - t) > 1e-9) return res.status(400).json({ error: `Validation Error: Rejects ${nv.rejects} do not match${forWhat}: Rejects must equal Total Output - Good Output (${t - g}).` });
    if (nv.planned_production_time <= 0) return res.status(400).json({ error: `Validation Error: Planned Time must be above zero${forWhat}.` });
    if (nv.run_time > nv.planned_production_time) return res.status(400).json({ error: `Validation Error: Run Time ${nv.run_time} min is more than Planned Time ${nv.planned_production_time} min${forWhat}.` });

    const lateIc = row.work_order === 'MISSED-WINDOW' ? (Number(productIdealCycle(row.line, row.product)) || 0) : null;
    const ic = lateIc !== null ? lateIc : (Number(row.ideal_cycle_time) || 0);
    const availability = nv.run_time / nv.planned_production_time;
    const performance = (ic > 0 && nv.run_time > 0) ? (ic * t) / (nv.run_time * 60) : 0;
    const quality = t > 0 ? g / t : 0;
    const oee = availability * performance * quality;
    const throughput = nv.run_time > 0 ? t / nv.run_time : 0;



    const missedRow = row.work_order === 'MISSED-WINDOW';
    const nowIso = new Date().toISOString();
    const vers = db.prepare('SELECT MAX(version) AS v FROM production_log_versions WHERE log_id = ?').get(id);
    let ver = (vers && vers.v) || 0;
    const insV = db.prepare('INSERT INTO production_log_versions (log_id, version, kind, planned_production_time, run_time, total_output, good_output, rejects, by_user, at, reason) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
    let tid = id;
    const tx = db.transaction(() => {
      if (missedRow) {
        tid = Number(db.prepare(`INSERT INTO production_logs (date, shift, line, work_order, product, planned_production_time, run_time, ideal_cycle_time, total_output, good_output, rejects, availability, performance, quality, oee, throughput, site, recorded_by, speed_available, late_entry)
          SELECT date, shift, line, 'LATE-ENTRY', product, planned_production_time, run_time, ?, total_output, good_output, rejects, availability, performance, quality, oee, throughput, site, ?, ?, 1 FROM production_logs WHERE id = ?`).run(Number(ic), req.user.username, ic > 0 ? 1 : 0, id).lastInsertRowid);
        ver = 0;
      }
      if (!ver && !missedRow) { ver = 1; insV.run(id, 1, 'original', row.planned_production_time, row.run_time, row.total_output, row.good_output, row.rejects, row.recorded_by || null, row.created_at || row.date || null, null); }
      ver += 1;
      const kind = missedRow ? 'late_entry' : 'correction';
      insV.run(tid, ver, kind, nv.planned_production_time, nv.run_time, t, g, nv.rejects, req.user.username, nowIso, reason);
      db.prepare(`UPDATE production_logs SET planned_production_time=?, run_time=?, total_output=?, good_output=?, rejects=?,
      availability=?, performance=?, quality=?, oee=?, throughput=?, version_no=? WHERE id=?`).run(nv.planned_production_time, nv.run_time, t, g,
        nv.rejects, availability, performance, quality, oee, throughput, ver, tid);
    });
    tx();
    const old = {}; for (const k of keys) old[k] = row[k];
    logAudit('production_logs', String(tid), missedRow ? 'LATE_ENTRY' : 'CORRECTION', req.user.username, old, { ...nv, reason, version: ver, ...(missedRow ? { entered_after_window: true } : {}) });
    const updated = db.prepare('SELECT * FROM production_logs WHERE id = ?').get(tid);
    res.json({ ok: true, record: presentProductionRow(withVersionInfo([updated])[0]), version: ver, late_entry: missedRow || Number(row.late_entry) === 1, correction: { by: req.user.username, old, new: nv, reason } });
  });

  app.post('/api/production-logs', requireAuth, forbidSystemAdmin, (req, res) => productionLogsPost(req, res));
}

module.exports = { register, AVG_OEE, AVG_PERF, AVG_QUAL, NOT_MISSED, SPEED_OK, cadenceRegimes, canonLine, finalizeStagedProduction, hasMax2Dec, importProductionRows, noteProductionScopes, parseProductionSheets, presentProductionRow, productIdealCycle, productionSlot, recordCadenceChange, slotAt, sweepMissedProduction };
