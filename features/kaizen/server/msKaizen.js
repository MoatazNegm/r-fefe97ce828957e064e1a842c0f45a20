
















const crypto = require('crypto');
let C = null;
const D = () => C.db;
const MANAGE = ['Admin', 'System Administrator', 'Continuous Improvement Lead'];
const READ = ['Supervisor', 'Continuous Improvement Lead', 'Plant Manager', 'Admin', 'System Administrator'];
const ASSIGNABLE = ['Machine Operator', 'Maintenance Technician', 'Supervisor', 'Continuous Improvement Lead', 'Plant Manager'];
const P_STATUS = ['Planned', 'Running', 'On hold', 'Done', 'Cancelled'];
const PH_STATUS = ['Not started', 'In progress', 'Done'];
const STAGES = ['Plan', 'Do', 'Check', 'Act', 'Done'];
const TASK_STAGES = STAGES.slice(0, 4);

const stageOf = p => (p && STAGES.includes(p.stage) ? p.stage : p && p.status === 'Planned' ? 'Plan' : p && p.status === 'Done' ? 'Done' : 'Do');
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const bad = (res, m) => res.status(400).json({ error: 'Validation Error: ' + m });
const nowIso = () => new Date().toISOString();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const txt = (v, max) => (v === undefined || v === null ? null : typeof v !== 'string' ? false : v.length > max ? false : v.trim());
const id = p => `${p}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
const pj = v => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return undefined; } };

function userRow(un) {
  let u = null; try { u = C.masterDb.prepare('SELECT username, name, role, site, plants, lines, products, active FROM users WHERE username = ?').get(String(un)); } catch (e) { u = null; }
  if (!u) return null;
  return Object.assign({}, u, { plants: pj(u.plants), lines: pj(u.lines), products: pj(u.products) });
}
const userActive = u => !!u && (u.active === undefined || u.active === null || Number(u.active) === 1 || u.active === true);




function reaches(u, site, line) {
  if (!C.sopInUserScope(u, { site, line, product: 'All Products' })) return false;
  if (!require('../../../server/scope').MANAGERS.includes(u.role)) return true;
  return require('../../../server/scope').inAssignment(u, { site, line }, { managers: true });
}

function checkPeople(list, site, line, what) {
  if (list === undefined || list === null) return { list: [] };
  if (!Array.isArray(list) || list.some(x => typeof x !== 'string')) return { error: `${what} must be a list of user names.` };
  const out = [];
  for (const un of [...new Set(list.map(x => x.trim()).filter(Boolean))]) {
    const u = userRow(un);
    if (!u || !userActive(u)) return { error: `unknown or inactive user '${un}' in ${what}.` };
    if (!ASSIGNABLE.includes(u.role)) return { error: `${un} (${u.role}) cannot hold a Kaizen SOP; allowed roles: ${ASSIGNABLE.join(', ')}.` };
    if (!reaches(u, site, line)) return { error: `${un} is not assigned to ${site} / ${line}, so the Kaizen SOP would not reach him.` };
    out.push(u.username);
  }
  return { list: out };
}

function roleUsers(role, site, line) {
  let rows = []; try { rows = C.masterDb.prepare('SELECT username FROM users WHERE role = ?').all(role); } catch (e) { rows = []; }
  return rows.map(r => userRow(r.username)).filter(u => u && userActive(u) && reaches(u, site, line)).map(u => u.username);
}
function checkRoles(list, site, line, what) {
  if (list === undefined || list === null) return { list: [] };
  if (!Array.isArray(list) || list.some(x => typeof x !== 'string')) return { error: `${what} must be a list of roles.` };
  const out = [...new Set(list.map(x => x.trim()).filter(Boolean))];
  for (const r of out) {
    if (!ASSIGNABLE.includes(r)) return { error: `${what}: '${r}' cannot hold a Kaizen SOP; allowed roles: ${ASSIGNABLE.join(', ')}.` };
    if (!roleUsers(r, site, line).length) return { error: `${what}: no active ${r} is assigned to ${site} / ${line}, so the Kaizen SOP would reach nobody.` };
  }
  return { list: out };
}

function checkTask(x, i, P) {
  if (!x || typeof x !== 'object') return { error: `task ${i} must be an object.` };
  const name = txt(x.title !== undefined ? x.title : x.name, 150); if (!name) return { error: `task ${i}: title is required (150 characters at most).` };
  const desc = txt(x.description, 1000); if (desc === false) return { error: `task ${i}: description is too long (1000 characters at most).` };
  if (!TASK_STAGES.includes(x.stage)) return { error: `task ${i}: stage must be one of ${TASK_STAGES.join(', ')}.` };
  for (const k of ['start_date', 'due_date']) { const e = checkDate(x[k], `task ${i} ${k}`); if (e) return { error: e }; }
  if (x.start_date && x.due_date && x.due_date < x.start_date) return { error: `task ${i}: due_date must not be before start_date.` };

  if (x.due_date && P.start_date && x.due_date < P.start_date) return { error: `task ${i}: due_date must not be before the project start (${P.start_date}).` };
  const rr = checkRoles(x.roles, P.site, P.line, `task ${i} roles`); if (rr.error) return rr;
  const pp = checkPeople(x.assignees, P.site, P.line, `task ${i} assignees`); if (pp.error) return pp;
  if (!rr.list.length && !pp.list.length) return { error: `task ${i}: give at least one role or person (the Kaizen SOP goes to them).` };
  return { task: { name, description: desc || null, stage: x.stage, start_date: x.start_date || null, due_date: x.due_date || null, roles: rr.list, assignees: pp.list } };
}
function checkDate(v, what, required) {
  if (v === undefined || v === null || v === '') return required ? `${what} is required (YYYY-MM-DD).` : null;
  if (typeof v !== 'string' || !YMD.test(v) || !Number.isFinite(Date.parse(v + 'T00:00:00Z')) || new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) !== v) return `${what} must be a date YYYY-MM-DD.`;
  return null;
}
function checkMoney(v, what) {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) return `${what} must be a number of 0 or more (USD).`;
  return null;
}

const find = pid => D().prepare('SELECT * FROM kaizen_projects WHERE project_id = ? OR id = ?').get(String(pid), Number(pid) || -1);
const phasesOf = pid => D().prepare('SELECT * FROM kaizen_phases WHERE project_id = ? ORDER BY seq').all(pid);
const milestonesOf = pid => D().prepare('SELECT * FROM kaizen_milestones WHERE project_id = ? ORDER BY due_date, id').all(pid);
const sopsOf = pid => D().prepare("SELECT id, sop_id, title, assigned_user, assigned_role, kaizen_phase_id, active, kaizen_paused FROM standard_work_instructions WHERE kaizen_project_id = ? ORDER BY id").all(pid);
function ackCounts(sopIds) {
  if (!sopIds.length) return { confirmed: 0, staged: 0, missed: 0 };
  const q = D().prepare(`SELECT status, COUNT(*) AS n FROM sop_compliance_logs WHERE sop_id IN (${sopIds.map(() => '?').join(',')}) GROUP BY status`).all(...sopIds);
  const g = s => (q.find(x => x.status === s) || {}).n || 0;
  return { confirmed: g('COMMITTED_ON_TIME'), staged: g('STAGED'), missed: g('MISSED_DEADLINE') };
}

function acksOf(sopId) {
  try { return D().prepare("SELECT status, checked_at, operator_id, ack_comment, window_start FROM sop_compliance_logs WHERE sop_id = ? AND status IN ('STAGED', 'COMMITTED_ON_TIME') ORDER BY COALESCE(checked_at, created_at) DESC, id DESC LIMIT 10").all(sopId)
    .map(r => ({ at: r.checked_at, status: r.status === 'STAGED' ? 'confirmed (window open)' : 'confirmed', by: r.operator_id, comment: r.ack_comment || '' })); } catch (e) { return []; }
}



function workOf(p, users) {
  const out = {}; for (const u of users) out[u] = { devices: [], events: 0, seconds: 0, minutes: 0 };
  if (!users.length || !p.start_date) return { per: out, totals: { devices: [], events: 0, seconds: 0, minutes: 0 } };
  const t = today(); const to = p.end_date && p.end_date < t ? p.end_date : t;
  let rows = [];
  try {
    rows = D().prepare(`SELECT operator_id, device_id, site, line, duration_sec, COALESCE(start_timestamp, event_timestamp) AS ts FROM events WHERE operator_id IN (${users.map(() => '?').join(',')}) AND site = ?`).all(...users, p.site);
  } catch (e) { rows = []; }
  const S = require('../../../server/scope');
  const key = {}; const tot = {};
  for (const r of rows) {
    const day = String(r.ts || '').slice(0, 10);
    if (!YMD.test(day) || day < p.start_date || day > to) continue;
    if (p.line && !S.lineHit(p.line, r.line)) continue;
    const sec = Number(r.duration_sec) > 0 ? Number(r.duration_sec) : 0;
    const k = r.operator_id + '\u0000' + r.line + '\u0000' + r.device_id;
    const e = key[k] || (key[k] = { user: r.operator_id, site: r.site, line: r.line, device: r.device_id, events: 0, seconds: 0 });
    e.events++; e.seconds += sec;
    const tk = r.line + '\u0000' + r.device_id;
    const te = tot[tk] || (tot[tk] = { site: r.site, line: r.line, device: r.device_id, events: 0, seconds: 0 });
    te.events++; te.seconds += sec;
  }
  const mins = x => Object.assign(x, { seconds: r2(x.seconds), minutes: Math.round(x.seconds / 60 * 10) / 10 });
  for (const e of Object.values(key).sort((a, b) => (a.line + a.device).localeCompare(b.line + b.device))) {
    const w = out[e.user]; if (!w) continue; w.devices.push(mins(e)); w.events += e.events; w.seconds += e.seconds;
  }
  for (const w of Object.values(out)) mins(w);
  const devices = Object.values(tot).sort((a, b) => (a.line + a.device).localeCompare(b.line + b.device)).map(mins);
  const totals = mins({ devices, events: devices.reduce((a, d) => a + d.events, 0), seconds: devices.reduce((a, d) => a + d.seconds, 0) });
  return { per: out, totals };
}



function peopleOf(p, phases) {
  const ended = ['Done', 'Cancelled'].includes(p.status);
  const map = {};
  const add = (un, task) => {
    if (!un) return;
    const u = map[un] || (map[un] = { user: un, role: '', site: p.site, line: p.line, tasks: [] });
    if (!u.tasks.some(t => t.phase_id === task.phase_id)) u.tasks.push(task);
  };
  for (const x of phases.filter(y => y.stage)) {
    const mine = {};
    for (const s of x.sops) (mine[s.assigned_user] = mine[s.assigned_user] || []).push(s);
    const names = new Set([...(x.assignees || []), ...x.sops.map(s => s.assigned_user)]);
    for (const r of (x.roles || [])) for (const un of roleUsers(r, p.site, p.line)) names.add(un);
    for (const un of names) {
      const sl = mine[un] || [];
      const acks = [].concat(...sl.map(s => s.acks));
      add(un, { phase_id: x.phase_id, name: x.name, stage: x.stage, status: x.status, due_date: x.due_date || null, overdue: !!x.overdue,
        confirmed: acks.length > 0, last_comment: acks.length ? acks[0].comment : '', last_at: acks.length ? acks[0].at : null });
    }
  }
  return Object.values(map).map(u => {
    const row = userRow(u.user); u.role = row ? row.role : '';
    const done = u.tasks.filter(t => t.confirmed);
    const left = u.tasks.filter(t => !t.confirmed && t.status !== 'Done' && !ended);
    const last = done.filter(t => t.last_at).sort((a, b) => String(b.last_at).localeCompare(String(a.last_at)))[0];
    return Object.assign(u, { tasks_given: u.tasks.length, tasks_confirmed: done.length, tasks_left: left.map(t => t.name), last_comment: last ? last.last_comment : '', last_at: last ? last.last_at : null });
  }).sort((a, b) => a.user.localeCompare(b.user));
}
function detail(p, full) {
  const ph = phasesOf(p.project_id), ms = milestonesOf(p.project_id), sops = sopsOf(p.project_id), t = today();
  const ack = ackCounts(sops.map(s => s.sop_id));
  const phases = ph.map(x => Object.assign({}, x, { assignees: pj(x.assignees) || [], roles: pj(x.roles) || [], overdue: x.status !== 'Done' && !!x.due_date && x.due_date < t,
    sops: sops.filter(s => s.kaizen_phase_id === x.phase_id).map(s => { const a = acksOf(s.sop_id); return { sop_id: s.sop_id, assigned_user: s.assigned_user, assigned_role: s.assigned_role, active: !!s.active, paused: !!s.kaizen_paused, ack: ackCounts([s.sop_id]), acks: a, last_comment: a.length ? a[0].comment : '', last_ack_at: a.length ? a[0].at : null }; }) }));
  const stage = stageOf(p);
  const inStage = phases.filter(x => x.stage === stage);
  const live = [].concat(...inStage.map(x => x.sops.filter(s => s.active || s.paused)));


  const byUser = {}; for (const s of live) (byUser[s.assigned_user] = byUser[s.assigned_user] || []).push(s);
  const stageUsers = Object.keys(byUser);
  const milestones = ms.map(m => Object.assign({}, m, { overdue: m.status !== 'Done' && !!m.due_date && m.due_date < t }));
  let losses = null;
  try {
    if (p.start_date) {
      const to = p.end_date && p.end_date < t ? p.end_date : t;
      const rows = require('../../losses/server/msLosses').lossRows(C.db, p.start_date, to).filter(r => !p.line || require('../../../server/scope').lineHit(p.line, r.line));
      losses = { from: p.start_date, to, total_usd: r2(rows.reduce((a, r) => a + r.total_usd, 0)), events: rows.length };
    }
  } catch (e) { losses = null; }
  return Object.assign({}, p, {
    phases, milestones,
    stage, stages: STAGES, tasks: phases.filter(x => x.stage),
    progress: { phases_done: ph.filter(x => x.status === 'Done').length, phases: ph.length, milestones_done: ms.filter(m => m.status === 'Done').length, milestones: ms.length,
      overdue_phases: phases.filter(x => x.overdue).length, overdue_milestones: milestones.filter(m => m.overdue).length,
      tasks: phases.filter(x => x.stage).length, tasks_done: phases.filter(x => x.stage && x.status === 'Done').length,
      stage_tasks: inStage.length, stage_people: stageUsers.length, stage_people_acked: stageUsers.filter(u => byUser[u].every(s => s.acks.length)).length,
      stage_sops: live.length, stage_sops_acked: live.filter(s => s.acks.length).length,
      comments: [].concat(...phases.map(x => x.sops.map(s => s.acks.filter(a => a.comment).length))).reduce((a, b) => a + b, 0) },
    sop_acknowledgements: ack, line_losses_usd: losses
  }, full ? (() => { const people = peopleOf(p, phases); const w = workOf(p, people.map(u => u.user)); for (const u of people) u.work = w.per[u.user]; return { people, work_totals: w.totals }; })() : {});
}


const inScope = (user, row) => require('../../../server/scope').inAssignment(user, { site: row.site, line: row.line }, { managers: true });
const mayRead = (user, p) => READ.includes(user && user.role) && inScope(user, p);


const P_NEXT = { 'Planned': ['Running', 'On hold', 'Done', 'Cancelled'], 'Running': ['On hold', 'Done', 'Cancelled'], 'On hold': ['Running', 'Done', 'Cancelled'], 'Done': [], 'Cancelled': [] };
function pauseSops(pid, by) {
  const rows = D().prepare('SELECT id, sop_id FROM standard_work_instructions WHERE kaizen_project_id = ? AND active = 1').all(pid);

  D().prepare('UPDATE standard_work_instructions SET line_retired = 0 WHERE kaizen_project_id = ? AND line_retired = 1').run(pid);
  for (const r of rows) { D().prepare('UPDATE standard_work_instructions SET active = 0, kaizen_paused = 1 WHERE id = ?').run(r.id); C.logAudit('standard_work_instructions', r.id, 'UPDATE', by, { active: 1 }, { sop_id: r.sop_id, active: 0, paused: 1, reason: 'kaizen project on hold' }); }
  return rows.length;
}

function lineRetired(site, line) {
  const rs = D().prepare('SELECT active FROM master_lines WHERE site_name = ? AND name = ?').all(site, line);
  return rs.length > 0 && !rs.some(x => x.active);
}
function resumeSops(pid, by) {

  const live = "kaizen_phase_id IS NULL OR kaizen_phase_id IN (SELECT phase_id FROM kaizen_phases WHERE status = 'In progress')";
  stopSops(`kaizen_project_id = ? AND NOT (${live})`, pid, by);
  const rows = D().prepare(`SELECT id, sop_id FROM standard_work_instructions WHERE kaizen_project_id = ? AND kaizen_paused = 1 AND (${live})`).all(pid);
  const pr = D().prepare('SELECT site, line FROM kaizen_projects WHERE project_id = ?').get(pid);
  if (pr && lineRetired(pr.site, pr.line)) {

    for (const r of rows) D().prepare('UPDATE standard_work_instructions SET active = 0, kaizen_paused = 0, line_retired = 0 WHERE id = ?').run(r.id);
    return 0;
  }
  for (const r of rows) { D().prepare('UPDATE standard_work_instructions SET active = 1, kaizen_paused = 0 WHERE id = ?').run(r.id); C.logAudit('standard_work_instructions', r.id, 'UPDATE', by, { active: 0, paused: 1 }, { sop_id: r.sop_id, active: 1, paused: 0, reason: 'kaizen project running again' }); }
  return rows.length;
}


function startPhaseSops(p, ph, by) {

  const people = [...new Set([...(pj(ph.assignees) || []), ...[].concat(...(pj(ph.roles) || []).map(r => roleUsers(r, p.site, p.line)))])];
  const made = [], retired = lineRetired(p.site, p.line);
  for (const un of people) {
    const u = userRow(un); if (!u || !userActive(u)) continue;
    const has = D().prepare('SELECT 1 FROM standard_work_instructions WHERE kaizen_phase_id = ? AND assigned_user = ? AND (active = 1 OR line_retired = 1)').get(ph.phase_id, un);
    if (has) continue;
    const sopId = `SOP-KZN-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const r = D().prepare(`INSERT INTO standard_work_instructions (site, sop_id, process_type, line, product, step, title, description, frequency_type, frequency_value, assigned_role, standard_sec, critical_safety, duration_window_mins, active, created_at, assigned_user, kaizen_project_id, kaizen_phase_id)
      VALUES (?, ?, 'kaizen', ?, 'All Products', ?, ?, ?, 'once_per_task', 1, ?, 0, '', 1440, 1, ?, ?, ?, ?)`).run(
      p.site, sopId, p.line, ph.seq, `Kaizen ${p.title}: ${ph.name}`.slice(0, 200), (ph.description || (ph.stage ? `Kaizen task (${ph.stage} stage) of project ${p.project_id}: ${ph.name}` : `Phase ${ph.seq} of Kaizen project ${p.project_id}`)), u.role, nowIso(), un, p.project_id, ph.phase_id);
    if (retired) D().prepare('UPDATE standard_work_instructions SET active = 0, kaizen_paused = 0, line_retired = 1 WHERE id = ?').run(r.lastInsertRowid);
    C.logAudit('standard_work_instructions', r.lastInsertRowid, 'CREATE', by, null, { sop_id: sopId, kaizen_project_id: p.project_id, kaizen_phase_id: ph.phase_id, assigned_user: un });
    made.push(sopId);
  }
  return made;
}


function stopSops(where, arg, by) {
  const rows = D().prepare(`SELECT id, sop_id FROM standard_work_instructions WHERE (${where}) AND (active = 1 OR kaizen_paused = 1)`).all(arg);
  const at = nowIso();

  D().prepare(`UPDATE standard_work_instructions SET line_retired = 0 WHERE (${where}) AND line_retired = 1`).run(arg);
  for (const r of rows) {
    D().prepare('UPDATE standard_work_instructions SET active = 0, kaizen_paused = 0 WHERE id = ?').run(r.id); C.logAudit('standard_work_instructions', r.id, 'DELETE', by, null, { sop_id: r.sop_id, reason: 'kaizen phase or project ended' });

    try { D().prepare("UPDATE sop_compliance_logs SET status = 'COMMITTED_ON_TIME', window_end = ? WHERE sop_id = ? AND status = 'STAGED'").run(at, r.sop_id); } catch (e) {  }
  }
  return rows.length;
}


function enterStage(p, stage, by, at) {
  let made = [];
  for (const x of phasesOf(p.project_id).filter(x => x.stage === stage)) {
    if (x.status !== 'In progress') D().prepare("UPDATE kaizen_phases SET status = 'In progress', started_at = COALESCE(started_at, ?), done_at = NULL WHERE id = ?").run(at, x.id);
    made = made.concat(startPhaseSops(p, x, by));
  }
  return made;
}



function moveStage(p, to, by) {
  const ti = STAGES.indexOf(to); const at = nowIso(); let ended = 0, reopened = 0;
  for (const x of phasesOf(p.project_id).filter(x => x.stage && x.stage !== to)) {
    const xi = STAGES.indexOf(x.stage);
    if (x.status === 'In progress') {
      const st = xi < ti ? 'Done' : 'Not started';
      D().prepare('UPDATE kaizen_phases SET status = ?, done_at = ? WHERE id = ?').run(st, st === 'Done' ? at : null, x.id);
      ended += stopSops('kaizen_phase_id = ?', x.phase_id, by);
    } else if (x.status === 'Done' && xi > ti) { D().prepare("UPDATE kaizen_phases SET status = 'Not started', done_at = NULL WHERE id = ?").run(x.id); reopened++; }
  }
  const made = to === 'Done' ? [] : enterStage(p, to, by, at);
  if (to === 'Done') ended += stopSops('kaizen_project_id = ?', p.project_id, by);
  const status = to === 'Plan' ? 'Planned' : to === 'Done' ? 'Done' : 'Running';
  D().prepare('UPDATE kaizen_projects SET stage = ?, status = ?, stage_changed_at = ?, updated_at = ? WHERE id = ?').run(to, status, at, at, p.id);
  return { made, ended, reopened };
}

function projectInput(b, creating) {
  if (!b || typeof b !== 'object') return { error: 'the body must be an object.' };
  const out = {};
  for (const [k, max, req] of [['title', 150, true], ['goal', 1000], ['site', 100, true], ['line', 100, true], ['resources', 2000], ['dependencies', 2000], ['owner', 100]]) {
    if (!creating && b[k] === undefined) continue;
    const v = txt(b[k], max);
    if (v === false) return { error: `${k} must be text of at most ${max} characters.` };
    if (req && !v) return { error: `${k} is required.` };
    out[k] = v;
  }
  for (const k of ['start_date', 'end_date']) if (creating || b[k] !== undefined) { const e = checkDate(b[k], k, creating && k === 'start_date'); if (e) return { error: e }; out[k] = b[k] || null; }
  for (const k of ['budget_usd', 'expected_savings_usd', 'actual_savings_usd']) if (b[k] !== undefined) { const e = checkMoney(b[k], k); if (e) return { error: e }; out[k] = b[k] === '' || b[k] === null ? null : r2(b[k]); }
  if (b.status !== undefined) { if (!P_STATUS.includes(b.status)) return { error: `status must be one of: ${P_STATUS.join(', ')}.` }; out.status = b.status; }
  if (out.owner) { const u = userRow(out.owner); if (!u || !userActive(u)) return { error: `unknown or inactive owner '${out.owner}'.` }; out.owner = u.username; }
  return { out };
}

function register(app, ctx) {
  C = ctx;
  const { requireAuth, requireRole } = ctx;


  const creators = (req, res, next) => (req.user && MANAGE.includes(req.user.role) ? next() : res.status(403).json({ error: `Forbidden: Kaizen project plans are created by the Admin and the CI Lead only (your role: ${req.user ? req.user.role : 'none'}).`, allowed_roles: MANAGE }));
  app.post('/api/kaizen/projects', requireAuth, creators, (req, res) => {
    const b = req.body || {};
    const pi = projectInput(b, true); if (pi.error) return bad(res, pi.error);
    const P = pi.out;
    if (P.end_date && P.start_date && P.end_date < P.start_date) return bad(res, 'end_date must not be before start_date.');
    if (!inScope(req.user, P)) return res.status(403).json({ error: 'Forbidden: this plant or line is outside your assignment.' });
    const phases = b.phases === undefined ? [] : b.phases;
    const tasks = b.tasks === undefined ? [] : b.tasks;
    if (!Array.isArray(phases) || !Array.isArray(tasks)) return bad(res, 'tasks (and phases) must be lists.');
    if (!phases.length && !tasks.length) return bad(res, 'tasks must be a list with at least one task.');
    if (phases.length + tasks.length > 30) return bad(res, 'at most 30 tasks.');
    const TK = [];
    for (const [i, x] of tasks.entries()) { const c = checkTask(x, i + 1, P); if (c.error) return bad(res, c.error); TK.push(c.task); }
    const PH = [];
    for (const [i, x] of phases.entries()) {
      if (!x || typeof x !== 'object') return bad(res, `phase ${i + 1} must be an object.`);
      const name = txt(x.name, 150); if (!name) return bad(res, `phase ${i + 1}: name is required (150 characters at most).`);
      const desc = txt(x.description, 1000); if (desc === false) return bad(res, `phase ${i + 1}: description is too long.`);
      for (const k of ['start_date', 'due_date']) { const e = checkDate(x[k], `phase ${i + 1} ${k}`); if (e) return bad(res, e); }
      if (x.start_date && x.due_date && x.due_date < x.start_date) return bad(res, `phase ${i + 1}: due_date must not be before start_date.`);
      const pp = checkPeople(x.assignees, P.site, P.line, `phase ${i + 1} assignees`); if (pp.error) return bad(res, pp.error);
      PH.push({ seq: i + 1, name, description: desc || null, start_date: x.start_date || null, due_date: x.due_date || null, assignees: pp.list });
    }
    const milestones = b.milestones === undefined ? [] : b.milestones;
    if (!Array.isArray(milestones) || milestones.length > 100) return bad(res, 'milestones must be a list (at most 100).');
    const MS = [];
    for (const [i, m] of milestones.entries()) {
      if (!m || typeof m !== 'object') return bad(res, `milestone ${i + 1} must be an object.`);
      const name = txt(m.name, 150); if (!name) return bad(res, `milestone ${i + 1}: name is required.`);
      const e = checkDate(m.due_date, `milestone ${i + 1} due_date`, true); if (e) return bad(res, e);
      let owner = null; if (m.owner !== undefined && m.owner !== null && m.owner !== '') { const u = typeof m.owner === 'string' ? userRow(m.owner.trim()) : null; if (!u || !userActive(u)) return bad(res, `milestone ${i + 1}: unknown or inactive owner.`); owner = u.username; }
      const ps = m.phase === undefined || m.phase === null || m.phase === '' ? null : Number(m.phase);
      if (ps !== null && !(Number.isInteger(ps) && ps >= 1 && ps <= PH.length + TK.length)) return bad(res, `milestone ${i + 1}: phase must be a task number 1..${PH.length + TK.length}.`);
      MS.push({ name, due_date: m.due_date, owner, phase: ps });
    }
    const pid = id('KZP'); const at = nowIso(); let made = [];
    D().transaction(() => {
      D().prepare(`INSERT INTO kaizen_projects (project_id, title, goal, site, line, status, start_date, end_date, budget_usd, resources, dependencies, expected_savings_usd, actual_savings_usd, owner, created_by, created_at, updated_at, stage, stage_changed_at)
        VALUES (?, ?, ?, ?, ?, 'Planned', ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`).run(pid, P.title, P.goal || null, P.site, P.line, P.start_date, P.end_date || null,
        P.budget_usd === undefined ? null : P.budget_usd, P.resources || null, P.dependencies || null, P.expected_savings_usd === undefined ? null : P.expected_savings_usd, P.owner || req.user.username, req.user.username, at, at, 'Plan', at);
      const phIds = [];
      for (const x of PH) { const phid = id('KZPH'); phIds.push(phid); D().prepare('INSERT INTO kaizen_phases (phase_id, project_id, seq, name, description, start_date, due_date, status, assignees) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(phid, pid, x.seq, x.name, x.description, x.start_date, x.due_date, 'Not started', JSON.stringify(x.assignees)); }
      for (const [i, x] of TK.entries()) { const phid = id('KZPH'); phIds.push(phid); D().prepare('INSERT INTO kaizen_phases (phase_id, project_id, seq, name, description, start_date, due_date, status, assignees, stage, roles) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(phid, pid, PH.length + i + 1, x.name, x.description, x.start_date, x.due_date, 'Not started', JSON.stringify(x.assignees), x.stage, JSON.stringify(x.roles)); }
      for (const m of MS) D().prepare("INSERT INTO kaizen_milestones (milestone_id, project_id, phase_id, name, due_date, owner, status) VALUES (?, ?, ?, ?, ?, ?, 'Open')").run(id('KZM'), pid, m.phase ? phIds[m.phase - 1] : null, m.name, m.due_date, m.owner);
      made = enterStage(find(pid), 'Plan', req.user.username, at);
    })();
    C.logAudit('kaizen_projects', pid, 'CREATE', req.user.username, null, { title: P.title, site: P.site, line: P.line, phases: PH.length, tasks: TK.length, milestones: MS.length, stage: 'Plan', sops_created: made });
    res.status(201).json(Object.assign(detail(find(pid)), { sops_created: made }));
  });

  app.get('/api/kaizen/projects', requireAuth, requireRole(READ), (req, res) => {
    const st = req.query.status;
    if (st !== undefined && !P_STATUS.includes(st)) return bad(res, `status must be one of: ${P_STATUS.join(', ')}.`);
    for (const k of ['from', 'to']) if (req.query[k] !== undefined && req.query[k] !== '') { const e = checkDate(req.query[k], k); if (e) return bad(res, e); }
    const from = req.query.from || null, to = req.query.to || null;
    const sg = req.query.stage;
    if (sg !== undefined && sg !== '' && !STAGES.includes(sg)) return bad(res, `stage must be one of: ${STAGES.join(', ')}.`);
    const rows = D().prepare(`SELECT * FROM kaizen_projects ${st ? 'WHERE status = ?' : ''} ORDER BY start_date DESC, id DESC`).all(...(st ? [st] : []))
      .filter(p => mayRead(req.user, p)).filter(p => !sg || stageOf(p) === sg)
      .filter(p => (!to || !p.start_date || p.start_date <= to) && (!from || !p.end_date || p.end_date >= from))
      .filter(p => !req.query.project || p.project_id === String(req.query.project))
      .map(p => detail(p));
    if (req.query.format === 'csv') {
      const cell = require('../../../server/csvCell').csvCell;
      const head = ['project_id', 'title', 'site', 'line', 'stage', 'status', 'owner', 'start_date', 'end_date', 'phases_done', 'phases', 'overdue_phases', 'milestones_done', 'milestones', 'overdue_milestones', 'sop_confirmed', 'sop_missed', 'budget_usd', 'expected_savings_usd', 'actual_savings_usd', 'line_losses_usd'];
      const lines = [head.join(',')].concat(rows.map(p => [p.project_id, p.title, p.site, p.line, p.stage, p.status, p.owner, p.start_date, p.end_date, p.progress.phases_done, p.progress.phases, p.progress.overdue_phases, p.progress.milestones_done, p.progress.milestones, p.progress.overdue_milestones, p.sop_acknowledgements.confirmed + p.sop_acknowledgements.staged, p.sop_acknowledgements.missed, p.budget_usd, p.expected_savings_usd, p.actual_savings_usd, p.line_losses_usd ? p.line_losses_usd.total_usd : ''].map(cell).join(',')));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="zqapp-kaizen-projects.csv"');
      return res.send(lines.join('\n') + '\n');
    }
    if (req.query.format !== undefined && req.query.format !== 'json') return bad(res, 'format must be json or csv.');
    res.json(rows);
  });
  app.get('/api/kaizen/projects/:id', requireAuth, requireRole(READ), (req, res) => {
    const p = find(req.params.id);
    if (!p || !mayRead(req.user, p)) return res.status(404).json({ error: 'Kaizen project not found in your scope.' });
    const fmt = req.query.format;
    if (fmt !== undefined && fmt !== 'json' && fmt !== 'csv') return bad(res, 'format must be json or csv.');
    const d = detail(p, true);
    if (fmt === 'csv') {


      const cell = require('../../../server/csvCell').csvCell;
      const head = ['project_id', 'project_title', 'site', 'line', 'stage', 'status', 'user', 'role', 'tasks_given', 'tasks_confirmed', 'tasks_left', 'last_comment', 'work_line', 'device', 'events', 'seconds', 'minutes', 'sop_confirmed', 'sop_missed', 'overdue_phases'];
      const base = [d.project_id, d.title, d.site, d.line, d.stage, d.status];
      const tail = [d.sop_acknowledgements.confirmed + d.sop_acknowledgements.staged, d.sop_acknowledgements.missed, d.progress.overdue_phases];
      const lines = [head.join(',')];
      for (const u of d.people) {
        const who = [u.user, u.role, u.tasks_given, u.tasks_confirmed, u.tasks_left.join('; '), u.last_comment];
        const devs = u.work && u.work.devices.length ? u.work.devices : [{ line: '', device: '', events: 0, seconds: 0, minutes: 0 }];
        for (const w of devs) lines.push([...base, ...who, w.line, w.device, w.events, w.seconds, w.minutes, ...tail].map(cell).join(','));
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="zqapp-kaizen-${String(d.project_id).replace(/[^A-Za-z0-9_-]/g, '')}.csv"`);
      return res.send('\ufeff' + lines.join('\n') + '\n');
    }
    res.json(d);
  });
  app.patch('/api/kaizen/projects/:id', requireAuth, requireRole(MANAGE), (req, res) => {
    const p = find(req.params.id);
    if (!p || !mayRead(req.user, p)) return res.status(404).json({ error: 'Kaizen project not found in your scope.' });
    const b = req.body || {};
    for (const k of ['site', 'line', 'phases', 'milestones']) if (b[k] !== undefined) return bad(res, `${k} cannot be changed here.`);
    const pi = projectInput(b, false); if (pi.error) return bad(res, pi.error);
    const U = pi.out; const keys = Object.keys(U);
    if (!keys.length) return bad(res, 'nothing to change.');
    const sd = U.start_date !== undefined ? U.start_date : p.start_date, ed = U.end_date !== undefined ? U.end_date : p.end_date;
    if (sd && ed && ed < sd) return bad(res, 'end_date must not be before start_date.');
    const moving = U.status !== undefined && U.status !== p.status;
    if (moving && !(P_NEXT[p.status] || P_STATUS).includes(U.status)) return res.status(409).json({ error: `The project is ${p.status}; it cannot be set to ${U.status}${(P_NEXT[p.status] || []).length ? ` (allowed: ${P_NEXT[p.status].join(', ')})` : ' (final state)'}.`, allowed: P_NEXT[p.status] || [] });
    if (U.status === 'Done' && (U.actual_savings_usd === undefined ? p.actual_savings_usd : U.actual_savings_usd) === null) return bad(res, 'actual_savings_usd is required to set a project Done (0 when there was none).');
    D().prepare(`UPDATE kaizen_projects SET ${keys.map(k => k + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map(k => U[k]), nowIso(), p.id);
    let stopped = 0, paused = 0, resumed = 0, made = [];

    if (moving && U.status === 'Done') { const m = moveStage(find(p.project_id), 'Done', req.user.username); stopped = m.ended; }
    else if (moving && U.status === 'Cancelled') {
      stopped = stopSops('kaizen_project_id = ?', p.project_id, req.user.username);
    } else if (moving && U.status === 'On hold') paused = pauseSops(p.project_id, req.user.username);
    else if (moving && U.status === 'Running' && p.status === 'On hold') {
      resumed = resumeSops(p.project_id, req.user.username);
      const q = find(p.project_id); if (q.stage) made = enterStage(q, stageOf(q), req.user.username, nowIso());
    } else if (moving && U.status === 'Running' && p.status === 'Planned') made = moveStage(find(p.project_id), 'Do', req.user.username).made;
    C.logAudit('kaizen_projects', p.project_id, 'UPDATE', req.user.username, Object.fromEntries(keys.map(k => [k, p[k]])), U);
    res.json(Object.assign(detail(find(p.project_id)), { sops_ended: stopped, sops_paused: paused, sops_resumed: resumed, sops_created: made }));
  });


  app.post('/api/kaizen/projects/:id/stage', requireAuth, requireRole(MANAGE), (req, res) => {
    const p = find(req.params.id);
    if (!p || !mayRead(req.user, p)) return res.status(404).json({ error: 'Kaizen project not found in your scope.' });
    const b = req.body || {}; const to = b.stage;
    if (!STAGES.includes(to)) return bad(res, `stage must be one of: ${STAGES.join(', ')}.`);
    if (['Done', 'Cancelled'].includes(p.status)) return res.status(409).json({ error: `The project is ${p.status}; it does not move to another stage (final state).` });
    if (p.status === 'On hold') return res.status(409).json({ error: 'The project is On hold; set it Running again before moving it to another stage.' });
    const from = stageOf(p);
    if (to === from) return res.json(Object.assign(detail(p), { from, to, unchanged: true, sops_created: [], sops_ended: 0 }));
    if (to === 'Done') {
      if (b.actual_savings_usd !== undefined) { const e = checkMoney(b.actual_savings_usd, 'actual_savings_usd'); if (e) return bad(res, e); }
      const sv = b.actual_savings_usd !== undefined && b.actual_savings_usd !== '' && b.actual_savings_usd !== null ? r2(b.actual_savings_usd) : p.actual_savings_usd;
      if (sv === null || sv === undefined) return bad(res, 'actual_savings_usd is required to move a project to Done (0 when there was none).');
      D().prepare('UPDATE kaizen_projects SET actual_savings_usd = ? WHERE id = ?').run(sv, p.id);
    }
    let m = null;
    D().transaction(() => { m = moveStage(p, to, req.user.username); })();
    C.logAudit('kaizen_projects', p.project_id, 'STAGE', req.user.username, { stage: from, status: p.status }, { stage: to, sops_created: m.made, sops_ended: m.ended });
    res.json(Object.assign(detail(find(p.project_id)), { from, to, sops_created: m.made, sops_ended: m.ended, tasks_reopened: m.reopened }));
  });

  app.post('/api/kaizen/projects/:id/tasks', requireAuth, requireRole(MANAGE), (req, res) => {
    const p = find(req.params.id);
    if (!p || !mayRead(req.user, p)) return res.status(404).json({ error: 'Kaizen project not found in your scope.' });
    if (['Done', 'Cancelled'].includes(p.status)) return res.status(409).json({ error: `The project is ${p.status}; no task is added.` });
    const c = checkTask(req.body, 1, p); if (c.error) return bad(res, c.error.replace(/^task 1:? ?/, ''));
    const all = phasesOf(p.project_id); if (all.length >= 30) return bad(res, 'at most 30 tasks.');
    const x = c.task; const phid = id('KZPH'); const at = nowIso(); let made = [];
    D().transaction(() => {
      D().prepare('INSERT INTO kaizen_phases (phase_id, project_id, seq, name, description, start_date, due_date, status, assignees, stage, roles) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(phid, p.project_id, all.length + 1, x.name, x.description, x.start_date, x.due_date, 'Not started', JSON.stringify(x.assignees), x.stage, JSON.stringify(x.roles));
      if (x.stage === stageOf(p) && p.status !== 'On hold') { const ph = D().prepare('SELECT * FROM kaizen_phases WHERE phase_id = ?').get(phid); D().prepare("UPDATE kaizen_phases SET status = 'In progress', started_at = ? WHERE id = ?").run(at, ph.id); made = startPhaseSops(p, ph, req.user.username); }
    })();
    C.logAudit('kaizen_phases', phid, 'CREATE', req.user.username, null, { project_id: p.project_id, stage: x.stage, roles: x.roles, assignees: x.assignees, sops_created: made });
    res.status(201).json(Object.assign(detail(find(p.project_id)), { task_id: phid, sops_created: made }));
  });
  app.post('/api/kaizen/phases/:phaseId/status', requireAuth, requireRole(MANAGE), (req, res) => {
    const ph = D().prepare('SELECT * FROM kaizen_phases WHERE phase_id = ?').get(String(req.params.phaseId));
    const p = ph && find(ph.project_id);
    if (!ph || !p || !mayRead(req.user, p)) return res.status(404).json({ error: 'Kaizen phase not found in your scope.' });
    const st = req.body && req.body.status;
    if (!PH_STATUS.includes(st)) return bad(res, `status must be one of: ${PH_STATUS.join(', ')}.`);
    if (['Done', 'Cancelled'].includes(p.status)) return res.status(409).json({ error: `The project is ${p.status}; its phases do not change.` });
    if (st === ph.status) return res.json(Object.assign(detail(p), { sops_created: [], sops_ended: 0 }));

    if (ph.status === 'Done') return res.status(409).json({ error: 'The phase is Done; it is not started or reopened again.' });
    if (p.status === 'On hold' && st === 'In progress') return res.status(409).json({ error: 'The project is On hold; set it Running again before starting a phase.' });
    const at = nowIso(); let made = [], ended = 0;
    D().transaction(() => {
      D().prepare('UPDATE kaizen_phases SET status = ?, started_at = CASE WHEN ? = \'In progress\' AND started_at IS NULL THEN ? ELSE started_at END, done_at = CASE WHEN ? = \'Done\' THEN ? ELSE NULL END WHERE id = ?').run(st, st, at, st, at, ph.id);
      if (st === 'In progress') { made = startPhaseSops(p, ph, req.user.username); if (p.status === 'Planned' && !ph.stage) D().prepare("UPDATE kaizen_projects SET status = 'Running', stage = 'Do', stage_changed_at = ?, updated_at = ? WHERE id = ?").run(at, at, p.id); }
      else ended = stopSops('kaizen_phase_id = ?', ph.phase_id, req.user.username);
    })();
    C.logAudit('kaizen_phases', ph.phase_id, 'STATUS', req.user.username, { status: ph.status }, { status: st, sops_created: made, sops_ended: ended });
    res.json(Object.assign(detail(find(p.project_id)), { sops_created: made, sops_ended: ended }));
  });
  app.post('/api/kaizen/milestones/:mid/done', requireAuth, (req, res) => {
    const m = D().prepare('SELECT * FROM kaizen_milestones WHERE milestone_id = ?').get(String(req.params.mid));
    const p = m && find(m.project_id);
    const may = p && (MANAGE.includes(req.user.role) || m.owner === req.user.username) && (m.owner === req.user.username || mayRead(req.user, p));
    if (!m || !p || !may) return res.status(404).json({ error: 'Kaizen milestone not found in your scope.' });
    const done = req.body && req.body.done;
    if (typeof done !== 'boolean') return bad(res, 'done must be true or false.');
    D().prepare('UPDATE kaizen_milestones SET status = ?, done_at = ?, done_by = ? WHERE id = ?').run(done ? 'Done' : 'Open', done ? nowIso() : null, done ? req.user.username : null, m.id);
    C.logAudit('kaizen_milestones', m.milestone_id, done ? 'DONE' : 'REOPEN', req.user.username, { status: m.status }, { status: done ? 'Done' : 'Open' });
    res.json(D().prepare('SELECT * FROM kaizen_milestones WHERE id = ?').get(m.id));
  });
}

module.exports = { register, READ, MANAGE, STAGES };
