

const db = require('../db');
const { HHMM } = require('./validation');
function localMidnight(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
function nextMidnight(ms) { const d = new Date(localMidnight(ms)); d.setDate(d.getDate() + 1); return d.getTime(); }








const SCHEDULE_KEYS = ['shift_start_time', 'shift_duration_hours', 'shift_count', 'working_days'];
function scheduleValuesNow() {
  const o = {};
  for (const k of SCHEDULE_KEYS) { try { const r = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(k); o[k] = r ? r.value : null; } catch (e) { o[k] = null; } }
  return o;
}
function productionShiftPlan(vals) {
  const v = vals || scheduleValuesNow();
  const get = k => (v[k] === undefined ? null : v[k]);
  const dur = Number(get('shift_duration_hours')) || 8;
  const [h, m] = String(get('shift_start_time') || '08:00').split(':').map(Number);
  const perDay = Math.max(1, Math.floor(24 / dur + 1e-9));
  const rawCount = get('shift_count');
  const count = rawCount === undefined || rawCount === null || rawCount === '' ? null : Number(rawCount);
  let days = null;
  try { const d = JSON.parse(get('working_days') || 'null'); if (Array.isArray(d)) days = d.map(Number); } catch (e) { days = null; }
  const limited = (Number.isInteger(count) && count >= 1 && count < perDay) || (Array.isArray(days) && days.length < 7);
  return { all: !limited, startH: h || 0, startM: m || 0, durMs: dur * 3600000, count: Number.isInteger(count) && count >= 1 ? Math.min(count, perDay) : perDay, days };
}
function readScheduleChanges() {
  let ch = [];
  try { ch = JSON.parse((db.prepare("SELECT value FROM system_settings WHERE key = 'production_schedule_changes'").get() || {}).value || '[]'); } catch (e) { ch = []; }
  return (Array.isArray(ch) ? ch : []).filter(c => c && Number.isFinite(Number(c.from_ms)) && c.prev && typeof c.prev === 'object')
    .map(c => ({ ...c, from_ms: Number(c.from_ms) })).sort((x, y) => x.from_ms - y.from_ms);
}

function shiftPlans() {
  return readScheduleChanges().map(c => ({ until: c.from_ms, plan: productionShiftPlan(c.prev) })).concat([{ until: Infinity, plan: productionShiftPlan() }]);
}
function planAt(ms, P) {
  for (const p of P) if (ms < p.until) return p.plan;
  return P[P.length - 1].plan;
}

function recordScheduleChange(updates, by) {
  if (!updates || !SCHEDULE_KEYS.some(k => updates[k] !== undefined)) return null;
  const before = scheduleValuesNow();
  const after = { ...before };
  for (const k of SCHEDULE_KEYS) if (updates[k] !== undefined) after[k] = typeof updates[k] === 'object' ? JSON.stringify(updates[k]) : String(updates[k]);
  if (JSON.stringify(productionShiftPlan(before)) === JSON.stringify(productionShiftPlan(after))) return null;
  const nowMs = Date.now();
  const entry = { from_ms: nowMs, from: new Date(nowMs).toISOString(), prev: before, changed_at: new Date(nowMs).toISOString(), by: by || null };
  const all = readScheduleChanges().filter(c => c.from_ms <= nowMs).concat([entry]).slice(-100);
  db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES ('production_schedule_changes', ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP").run(JSON.stringify(all));
  return entry;
}


function inSiteShift(ms, plan, site) {
  let sh = 0; try { sh = require('../../features/site-time/server/msTime').siteWallShiftMin(site, ms); } catch (e) { sh = 0; }
  return inScheduledShift(ms + sh * 60000, plan);
}
function inScheduledShift(ms, plan) {
  if (!plan || plan.all) return true;
  const mid = localMidnight(ms);
  for (const back of [0, 1]) {
    const day = new Date(mid); day.setDate(day.getDate() - back);
    if (plan.days && !plan.days.includes(day.getDay())) continue;
    const base = new Date(day); base.setHours(plan.startH, plan.startM, 0, 0);
    const off = ms - base.getTime();
    if (off < 0) continue;
    if (Math.floor(off / plan.durMs) < plan.count) return true;
  }
  return false;
}

function shiftLabelAtWall(wallMs) {
  const plan = planAt(wallMs, shiftPlans());
  const mid = localMidnight(wallMs);
  for (const back of [0, 1]) {
    const day = new Date(mid); day.setDate(day.getDate() - back);
    if (plan.days && !plan.days.includes(day.getDay())) continue;
    const base = new Date(day); base.setHours(plan.startH, plan.startM, 0, 0);
    const off = wallMs - base.getTime();
    if (off < 0) continue;
    const k = Math.floor(off / plan.durMs);
    if (k < plan.count) return 'Shift ' + (k + 1);
  }
  return 'Off-shift';
}

function entryShift(site, date, hhmm) {
  let sh = 0; try { sh = require('../../features/site-time/server/msTime').siteWallShiftMin(site, Date.now()); } catch (e) { sh = 0; }
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date)) && hhmm && HHMM.test(String(hhmm))) {
    const [y, mo, d] = String(date).split('-').map(Number); const [h, mi] = String(hhmm).split(':').map(Number);
    return shiftLabelAtWall(new Date(y, mo - 1, d, h, mi).getTime());
  }
  return shiftLabelAtWall(Date.now() + sh * 60000);
}

module.exports = { entryShift, inScheduledShift, inSiteShift, localMidnight, nextMidnight, planAt, recordScheduleChange, shiftLabelAtWall, shiftPlans };
