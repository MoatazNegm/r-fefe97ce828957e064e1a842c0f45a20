







import { useEffect, useRef, useState } from 'react';
import BusyButton from '@shared/BusyButton';
import { PrintScope } from '@features/five-s/ui/FiveS';
import { translator } from '@shared/i18n';

type AF = (url: string, init?: RequestInit) => Promise<Response>;
const card: React.CSSProperties = { border: '1px solid var(--border-color, #334155)', borderRadius: 10, padding: 14, marginBottom: 16, background: 'rgba(30,41,59,0.5)' };
const inp: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid #475569', background: '#0f172a', color: '#e2e8f0', fontSize: 13, width: '100%', minHeight: 32 };
const lab: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12, color: '#94a3b8' };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 10 };
const usd = (n: any) => (n === null || n === undefined || n === '' ? '-' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
async function errText(r: Response): Promise<string> { try { const j = await r.json(); return j.error || j.message || `HTTP ${r.status}`; } catch (e) { return `HTTP ${r.status}`; } }
export const KAIZEN_MANAGE = ['Admin', 'System Administrator', 'Continuous Improvement Lead'];
export const KAIZEN_READ = ['Supervisor', 'Continuous Improvement Lead', 'Plant Manager', 'Admin', 'System Administrator'];
const people = (s: string) => s.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);



export const KAIZEN_STAGES = ['Plan', 'Do', 'Check', 'Act', 'Done'];
export const STAGE_COLOR: Record<string, string> = { Plan: '#60a5fa', Do: '#f59e0b', Check: '#a78bfa', Act: '#22d3ee', Done: '#10b981' };
const STAGE_HINT: Record<string, string> = { Plan: 'define the problem and the plan', Do: 'try the countermeasure', Check: 'measure the result', Act: 'standardise and spread', Done: 'closed with savings' };
export const KAIZEN_TASK_ROLES = ['Machine Operator', 'Maintenance Technician', 'Supervisor', 'Continuous Improvement Lead', 'Plant Manager'];


const KZ_AR: Record<string, string> = { Plan: 'التخطيط', Do: 'التنفيذ', Check: 'التحقق', Act: 'التصحيح', Done: 'منجز', Planned: 'مخطط', Running: 'قيد التنفيذ', 'On hold': 'معلّق', Cancelled: 'ملغى' };
const kzWord = (w: string) => (translator.lang === 'ar' ? (KZ_AR[w] || w) : w);
const ISO = (t: string) => (translator.lang === 'ar' ? '\u2068' + t + '\u2069' : t);
const PEOPLE_RULE = 'A person counts as acknowledged only when all his Kaizen SOPs of this stage are confirmed.';
type TaskIn = { title: string; stage: string; roles: string[]; assignees: string; due_date: string; description: string };
type MsIn = { name: string; due_date: string; owner: string; phase: string };
const blankT = (stage = 'Plan'): TaskIn => ({ title: '', stage, roles: [], assignees: '', due_date: '', description: '' });
function TaskFields({ t, i, set, remove }: { t: TaskIn; i: number; set: (t: TaskIn) => void; remove?: () => void }) {
  return (
    <fieldset data-testid="kz-task" style={{ border: '1px solid #334155', borderLeft: `4px solid ${STAGE_COLOR[t.stage] || '#3b82f6'}`, borderRadius: 8, padding: 10, marginBottom: 8 }}>
      <legend style={{ fontSize: 12, color: '#94a3b8', padding: '0 4px' }}>Task {i + 1}</legend>
      <div style={grid}>
        <label style={lab}>Task title<input data-testid={`kz-task-title-${i}`} style={inp} maxLength={150} value={t.title} onChange={e => set({ ...t, title: e.target.value })} /></label>
        <label style={lab}>Stage<select data-testid={`kz-task-stage-${i}`} style={inp} value={t.stage} onChange={e => set({ ...t, stage: e.target.value })}>{KAIZEN_STAGES.slice(0, 4).map(s => <option key={s} value={s}>{s}</option>)}</select></label>
        <label style={lab}>Due date<input type="date" data-testid={`kz-task-due-${i}`} style={inp} value={t.due_date} onChange={e => set({ ...t, due_date: e.target.value })} /></label>
        <label style={lab}>People (user names, optional)<input data-testid={`kz-task-people-${i}`} style={inp} value={t.assignees} onChange={e => set({ ...t, assignees: e.target.value })} placeholder="operator.1, tech.dave" /></label>
      </div>
      <fieldset style={{ border: 'none', padding: 0, margin: '0 0 8px', display: 'flex', flexWrap: 'wrap', gap: 6 }} aria-label={`Task ${i + 1} roles`}>
        <legend style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>Roles (every user of the role on this plant/line gets the task)</legend>
        {KAIZEN_TASK_ROLES.map(r => (
          <label key={r} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '4px 10px', borderRadius: 999, minHeight: 32, cursor: 'pointer', border: '1px solid ' + (t.roles.includes(r) ? '#60a5fa' : '#334155'), background: t.roles.includes(r) ? 'rgba(59,130,246,.15)' : 'transparent', color: '#e2e8f0' }}>
            <input type="checkbox" data-testid={`kz-task-role-${i}-${r.replace(/\s+/g, '-')}`} checked={t.roles.includes(r)} onChange={e => set({ ...t, roles: e.target.checked ? [...t.roles, r] : t.roles.filter(x => x !== r) })} /> {r}
          </label>))}
      </fieldset>
      <label style={lab}>What to do<input style={inp} maxLength={1000} value={t.description} onChange={e => set({ ...t, description: e.target.value })} aria-label={`Task ${i + 1} description`} /></label>
      {remove && <BusyButton type="button" className="btn btn-outline kz-small-btn" style={{ marginTop: 6 }} onClick={remove}>Remove task {i + 1}</BusyButton>}
    </fieldset>
  );
}
const taskBody = (t: TaskIn) => ({ title: t.title, stage: t.stage, roles: t.roles, assignees: people(t.assignees), due_date: t.due_date || undefined, description: t.description || undefined });
export function KaizenProjectForm({ authFetch, site, line, onSaved }: { authFetch: AF; site?: string; line?: string; onSaved?: (okText: string) => void }) {
  const [f, setF] = useState({ title: '', goal: '', site: site && !/^all/i.test(site) ? site : '', line: line && !/^all/i.test(line) ? line : '', start_date: '', end_date: '', budget_usd: '', expected_savings_usd: '', resources: '', dependencies: '', owner: '' });

  const touched = useRef<{ site: boolean; line: boolean }>({ site: false, line: false });
  useEffect(() => {
    setF(prev => ({ ...prev,
      site: touched.current.site ? prev.site : (site && !/^all/i.test(site) ? site : prev.site),
      line: touched.current.line ? prev.line : (line && !/^all/i.test(line) ? line : prev.line) }));
  }, [site, line]);
  const [tasks, setTasks] = useState<TaskIn[]>([blankT('Plan')]);
  const [ms, setMs] = useState<MsIn[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);


  const msgRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (msg && msgRef.current) msgRef.current.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [msg]);
  const set = (k: string) => (e: any) => { if (k === 'site' || k === 'line') touched.current[k] = true; setF({ ...f, [k]: e.target.value }); };
  const setM = (i: number, k: keyof MsIn) => (e: any) => setMs(ms.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));
  const save = async (e?: any) => {
    if (e && e.preventDefault) e.preventDefault();
    setMsg(null);


    const bad = !f.title.trim() ? 'enter the project title.' : !f.site.trim() || !f.line.trim() ? 'enter the plant and the line.' : !f.start_date ? 'choose the start date.'
      : f.end_date && f.end_date < f.start_date ? 'the end date is before the start date.'
      : tasks.map((t, i) => !t.title.trim() ? `task ${i + 1} needs a title.` : !t.roles.length && !people(t.assignees).length ? `task ${i + 1}: give at least one role or person.` : t.due_date && t.due_date < f.start_date ? `task ${i + 1}: the due date is before the project start.` : '').find(Boolean) || '';
    if (bad) { setMsg({ ok: false, text: 'Not saved: ' + bad }); return; }
    const body: any = { ...f, tasks: tasks.map(taskBody), milestones: ms.map(m => ({ name: m.name, due_date: m.due_date, owner: m.owner || undefined, phase: m.phase ? Number(m.phase) : undefined })) };
    for (const k of ['budget_usd', 'expected_savings_usd']) body[k] = body[k] === '' ? undefined : Number(body[k]);
    for (const k of Object.keys(body)) if (body[k] === '') delete body[k];
    const r = await authFetch('/api/kaizen/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });


    if (r.ok) { const j = await r.json(); const ok = `Kaizen project ${j.project_id} '${j.title}' saved in Plan with ${j.tasks.length} task(s); Kaizen SOPs sent now: ${(j.sops_created || []).length}.`; setF({ ...f, title: '', goal: '', budget_usd: '', expected_savings_usd: '', resources: '', dependencies: '' }); setTasks([blankT('Plan')]); setMs([]); if (onSaved) onSaved(ok); else setMsg({ ok: true, text: ok }); }
    else setMsg({ ok: false, text: 'Not saved: ' + await errText(r) });
  };
  return (
    <form data-testid="kaizen-project-form" style={card} onSubmit={save}>
      <h3 style={{ fontSize: 16, fontWeight: 700, color: '#fff', marginBottom: 4 }}>New Kaizen project plan</h3>
      <p style={{ fontSize: 12, color: '#94a3b8', margin: '0 0 10px' }}>The project starts in the Plan column of the board. Each task belongs to a stage; when you move the card into that stage, the task's roles and people get their own Kaizen SOP and acknowledge it with a progress comment.</p>
      <div style={grid}>
        <label style={lab}>Title<input data-testid="kz-title" style={inp} maxLength={150} value={f.title} onChange={set('title')} /></label>
        <label style={lab}>Goal<input data-testid="kz-goal" style={inp} maxLength={1000} value={f.goal} onChange={set('goal')} /></label>
        <label style={lab}>Plant<input data-testid="kz-site" style={inp} maxLength={100} value={f.site} onChange={set('site')} /></label>
        <label style={lab}>Line<input data-testid="kz-line" style={inp} maxLength={100} value={f.line} onChange={set('line')} /></label>
        <label style={lab}>Start<input data-testid="kz-start" type="date" style={inp} value={f.start_date} onChange={set('start_date')} /></label>
        <label style={lab}>End<input data-testid="kz-end" type="date" style={inp} value={f.end_date} onChange={set('end_date')} /></label>
        <label style={lab}>Budget (USD)<input autoComplete="off" data-testid="kz-budget" type="number" min="0" step="0.01" style={inp} value={f.budget_usd} onChange={set('budget_usd')} /></label>
        <label style={lab}>Expected savings (USD)<input autoComplete="off" data-testid="kz-expected" type="number" min="0" step="0.01" style={inp} value={f.expected_savings_usd} onChange={set('expected_savings_usd')} /></label>
        <label style={lab}>Owner (user name, empty = you)<input data-testid="kz-owner" style={inp} maxLength={100} value={f.owner} onChange={set('owner')} /></label>
      </div>
      <div style={grid}>
        <label style={lab}>Resources needed<input data-testid="kz-resources" style={inp} maxLength={2000} value={f.resources} onChange={set('resources')} /></label>
        <label style={lab}>Dependencies<input data-testid="kz-deps" style={inp} maxLength={2000} value={f.dependencies} onChange={set('dependencies')} /></label>
      </div>
      <h4 style={{ fontSize: 13, color: '#fff', margin: '6px 0' }}>Tasks</h4>
      {tasks.map((t, i) => <TaskFields key={i} t={t} i={i} set={x => setTasks(tasks.map((y, j) => (j === i ? x : y)))} remove={tasks.length > 1 ? () => setTasks(tasks.filter((_, j) => j !== i)) : undefined} />)}
      <BusyButton type="button" data-testid="kz-add-task" className="btn btn-outline kz-small-btn" style={{ marginBottom: 10 }} onClick={() => setTasks([...tasks, blankT(tasks.length ? tasks[tasks.length - 1].stage : 'Plan')])}>Add task</BusyButton>
      <h4 style={{ fontSize: 13, color: '#fff', margin: '6px 0' }}>Milestones</h4>
      {ms.map((m, i) => (
        <div key={i} data-testid="kz-milestone" style={grid}>
          <label style={lab}>Milestone<input data-testid={`kz-ms-name-${i}`} style={inp} maxLength={150} value={m.name} onChange={setM(i, 'name')} /></label>
          <label style={lab}>Due<input data-testid={`kz-ms-due-${i}`} type="date" style={inp} value={m.due_date} onChange={setM(i, 'due_date')} /></label>
          <label style={lab}>Owner<input style={inp} value={m.owner} onChange={setM(i, 'owner')} aria-label={`Milestone ${i + 1} owner`} /></label>
          <label style={lab}>Task number<input autoComplete="off" type="number" min="1" style={inp} value={m.phase} onChange={setM(i, 'phase')} aria-label={`Milestone ${i + 1} task number`} /></label>
        </div>
      ))}
      <BusyButton type="button" data-testid="kz-add-ms" className="btn btn-outline kz-small-btn" style={{ marginBottom: 10 }} onClick={() => setMs([...ms, { name: '', due_date: '', owner: '', phase: '' }])}>Add milestone</BusyButton>
      <div><BusyButton type="submit" data-testid="kz-save" className="btn btn-primary">Save Kaizen project</BusyButton></div>
      {msg && <div ref={msgRef} role={msg.ok ? 'status' : 'alert'} data-testid="kz-msg" style={{ fontSize: 12, marginTop: 8, color: msg.ok ? '#34d399' : '#fca5a5', scrollMarginBottom: 16 }}>{msg.text}</div>}
    </form>
  );
}



const fmtAt = (v: any) => { const d = new Date(v); return Number.isFinite(d.getTime()) ? d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : ''; };
function ProjectDetail({ authFetch, p, manage, onChanged }: { authFetch: AF; p: any; manage: boolean; onChanged: () => void }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [nt, setNt] = useState<TaskIn | null>(null);
  const [all, setAll] = useState<string | null>(null);
  const cur = KAIZEN_STAGES.indexOf(p.stage);
  const final = ['Done', 'Cancelled'].includes(p.status);
  const status = async (st: string) => {
    const r = await authFetch(`/api/kaizen/projects/${p.project_id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: st }) });
    setMsg(r.ok ? { ok: true, text: st === 'On hold' ? 'Project on hold: its Kaizen SOPs are paused.' : st === 'Running' ? 'Project running again: its Kaizen SOPs are back.' : `Project ${st}.` } : { ok: false, text: 'Not changed: ' + await errText(r) }); onChanged();
  };
  const addTask = async () => {
    if (!nt) return;
    const r = await authFetch(`/api/kaizen/projects/${p.project_id}/tasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(taskBody(nt)) });
    if (r.ok) { const j = await r.json(); setMsg({ ok: true, text: `Task added${(j.sops_created || []).length ? `; Kaizen SOPs sent: ${j.sops_created.length}` : ' (it starts when the project enters its stage)'}.` }); setNt(null); onChanged(); }
    else setMsg({ ok: false, text: 'Not added: ' + await errText(r) });
  };
  const tasks: any[] = p.tasks || [];
  const legacy: any[] = (p.phases || []).filter((x: any) => !x.stage);
  return (
    <section className="kzd" data-testid="kz-detail" data-project-id={p.project_id} aria-label={`Kaizen project ${p.title}`} style={{ ['--kzb-c' as any]: STAGE_COLOR[p.stage] }}>
      <div className="kzd-head">
        <div>
          <h3>{p.title}</h3>
          <div className="kzb-meta" style={{ marginTop: 4 }}><span>{p.project_id}</span><span>{p.site} / {p.line}</span><span>{p.start_date} - {p.end_date || 'open'}</span><span>Owner {p.owner}</span></div>
          {p.goal && <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 6 }}><b>Goal:</b> {p.goal}</div>}
        </div>
        <div className="kzb-badges">
          <span className="badge badge-info" data-testid="kz-detail-stage">{p.stage}</span>
          <span className={`badge ${p.status === 'On hold' ? 'badge-warning' : p.status === 'Cancelled' ? 'badge-danger' : p.status === 'Done' ? 'badge-success' : 'badge-neutral'}`}>{p.status}</span>
          {manage && !final && (p.status === 'On hold'
            ? <BusyButton type="button" className="btn btn-outline" data-testid="kz-resume" style={{ padding: '2px 10px', fontSize: 11 }} onClick={() => status('Running')}>Resume</BusyButton>
            : <BusyButton type="button" className="btn btn-outline" data-testid="kz-hold" style={{ padding: '2px 10px', fontSize: 11 }} onClick={() => status('On hold')}>Put on hold</BusyButton>)}
        </div>
      </div>
      <div className="kzd-track" aria-label="Stages">
        {KAIZEN_STAGES.map((s, i) => <div key={s} className={`kzd-step print-keep-fill${i === cur ? ' on' : i < cur ? ' past' : ''}`} aria-current={i === cur ? 'step' : undefined}>{s}</div>)}
      </div>
      <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }} title={PEOPLE_RULE} data-testid="kz-detail-people">
        In {p.stage}: {p.progress.stage_people_acked} of {p.progress.stage_people} people acknowledged their Kaizen SOP; {p.progress.comments} progress comment(s) in total; tasks done {p.progress.tasks_done}/{p.progress.tasks}.
      </div>
      {msg && <div role={msg.ok ? 'status' : 'alert'} data-testid="kz-detail-msg" style={{ fontSize: 12, marginBottom: 8, color: msg.ok ? '#34d399' : '#fca5a5' }}>{msg.text}</div>}
      <div className="kzd-tasks">
        {KAIZEN_STAGES.slice(0, 4).map(st => (
          <div key={st} data-testid={`kz-detail-col-${st}`}>
            <div style={{ fontSize: 12, fontWeight: 800, color: STAGE_COLOR[st], margin: '0 0 6px' }}>{st}</div>
            {tasks.filter(t => t.stage === st).length === 0 && <div className="kzb-empty">No task</div>}
            {tasks.filter(t => t.stage === st).map(t => (
              <div key={t.phase_id} className="kzd-task" data-testid="kz-task-card" data-task-id={t.phase_id} data-status={t.status}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <b style={{ color: '#fff' }}>{t.name}</b>
                  <span className={`badge ${t.status === 'In progress' ? 'badge-info' : t.status === 'Done' ? 'badge-success' : 'badge-neutral'}`} style={{ fontSize: 10, whiteSpace: 'nowrap' }}>{t.status}</span>
                </div>
                {t.description && <div style={{ color: '#94a3b8' }}>{t.description}</div>}
                <div>{t.roles.map((r: string) => <span key={r} className="kzd-chip">{r}</span>)}{t.assignees.map((u: string) => <span key={u} className="kzd-chip" style={{ background: 'rgba(16,185,129,.15)', color: '#6ee7b7' }}>{u}</span>)}</div>
                {t.due_date && <div style={{ color: t.overdue ? '#fca5a5' : '#94a3b8' }}>Due {t.due_date}{t.overdue ? ' (overdue)' : ''}</div>}
                {t.sops.length === 0 ? <div style={{ color: '#94a3b8' }}>{t.status === 'Not started' ? 'Starts when the project enters ' + st + '.' : 'No Kaizen SOP.'}</div> : t.sops.map((s: any) => (
                  <div key={s.sop_id} className="kzd-person" data-testid="kz-person" data-user={s.assigned_user} data-sop-id={s.sop_id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span><b>{s.assigned_user}</b> <span style={{ color: '#94a3b8' }}>({s.assigned_role})</span></span>
                      <span style={{ color: s.active ? '#93c5fd' : '#94a3b8' }}>{s.active ? 'active' : s.paused ? 'paused' : 'ended'}</span>
                    </div>
                    <div style={{ color: '#94a3b8' }}>{s.ack.confirmed + s.ack.staged} acknowledgement(s), {s.ack.missed} missed</div>
                    {s.last_comment ? <div className="kzd-comment" data-testid="kz-last-comment">"{s.last_comment}"<div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{fmtAt(s.last_ack_at)}</div></div>
                      : <div className="kzd-none">No progress comment yet.</div>}
                    {s.acks.length > 1 && <button type="button" className="btn btn-outline" style={{ padding: '1px 8px', fontSize: 10, marginTop: 4 }} aria-expanded={all === s.sop_id} onClick={() => setAll(all === s.sop_id ? null : s.sop_id)}>{all === s.sop_id ? 'Hide history' : `All ${s.acks.length} comments`}</button>}
                    {all === s.sop_id && <ul data-testid="kz-ack-history" style={{ margin: '4px 0 0', paddingLeft: 14 }}>{s.acks.map((a: any, k: number) => <li key={k}>{fmtAt(a.at)}: {a.comment || '(no comment)'} <span style={{ color: '#94a3b8' }}>[{a.status}]</span></li>)}</ul>}
                  </div>))}
              </div>))}
          </div>))}
      </div>
      {legacy.length > 0 && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 10 }}>Older phases (before the board, started by hand in the report): {legacy.map(x => `${x.name} (${x.status})`).join(', ')}</div>}
      {manage && !final && (nt
        ? <div style={{ marginTop: 12 }}><TaskFields t={nt} i={tasks.length} set={setNt} />
            <div style={{ display: 'flex', gap: 8 }}><BusyButton type="button" className="btn btn-primary" data-testid="kz-task-save" onClick={addTask}>Add the task</BusyButton><BusyButton type="button" className="btn btn-outline" onClick={() => setNt(null)}>Cancel</BusyButton></div></div>
        : <BusyButton type="button" className="btn btn-outline kz-small-btn" data-testid="kz-task-new" style={{ marginTop: 12 }} onClick={() => setNt(blankT(p.stage === 'Done' ? 'Act' : p.stage))}>Add a task</BusyButton>)}
      {(p.milestones || []).length > 0 && <div style={{ marginTop: 12, fontSize: 12 }}><b style={{ color: '#fff' }}>Milestones:</b> {p.milestones.map((m: any) => `${m.name} ${m.due_date} (${m.status}${m.overdue ? ', overdue' : ''})`).join('; ')}</div>}
    </section>
  );
}



export function KaizenBoard({ authFetch, role, rows, onReload, listErr, project, onActivity }: { authFetch: AF; role?: string; rows: any[] | null; onReload: () => void; listErr?: string; project?: string; onActivity?: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [doneFor, setDoneFor] = useState<{ id: string; v: string } | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const manage = !!role && KAIZEN_MANAGE.includes(role);
  const load = onReload;


  const refocus = useRef<string | null>(null);
  useEffect(() => {
    const id = refocus.current; if (!id || !rows) return; refocus.current = null;
    const b = ['kzb-next-', 'kzb-back-', 'kzb-open-'].map(k => document.querySelector(`[data-testid="${k}${id}"]`) as HTMLElement | null).find(Boolean);
    if (b) b.focus();
  }, [rows]);
  const move = async (p: any, to: string, savings?: string) => {
    setMsg(null);
    if (onActivity) onActivity();
    const ae = document.activeElement; if (ae && ae !== document.body) refocus.current = p.project_id;
    const body: any = { stage: to }; if (savings !== undefined && savings !== '') body.actual_savings_usd = Number(savings);
    const r = await authFetch(`/api/kaizen/projects/${p.project_id}/stage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) { const j = await r.json(); setMsg({ ok: true, text: `'${p.title}' moved from ${j.from} to ${j.to}. Kaizen SOPs sent: ${(j.sops_created || []).length}, ended: ${j.sops_ended || 0}.` }); setDoneFor(null); }
    else setMsg({ ok: false, text: `'${p.title}' not moved: ` + await errText(r) });
    load();
  };
  const ask = (p: any, to: string) => (to === 'Done' && (p.actual_savings_usd === null || p.actual_savings_usd === undefined) ? setDoneFor({ id: p.project_id, v: '' }) : move(p, to));
  const list = (rows || []).filter(p => !project || p.project_id === project);
  const live = list.filter(p => p.status !== 'Cancelled');
  const cancelled = list.filter(p => p.status === 'Cancelled');
  const sel = list.find(p => p.project_id === open);
  return (
    <div data-testid="kaizen-board">
      <p style={{ fontSize: 12, color: '#94a3b8', margin: '0 0 10px' }}>{manage ? 'Move a card with its arrows (or drag it to a column) when the progress comments show real progress. Entering a stage sends that stage\'s tasks as Kaizen SOPs; leaving it ends them.' : 'Kaizen projects of your plants and lines. Your own Kaizen tasks are in your SOP list; the Admin and the CI Lead move the cards.'}</p>
      {msg && <div role={msg.ok ? 'status' : 'alert'} data-testid="kzb-msg" style={{ fontSize: 12, marginBottom: 8, color: msg.ok ? '#34d399' : '#fca5a5' }}>{msg.text}</div>}
      {!msg && listErr && <div role="alert" data-testid="kzb-msg" style={{ fontSize: 12, marginBottom: 8, color: '#fca5a5' }}>{listErr}</div>}
      {rows !== null && rows.length === 0 && !listErr && <div data-testid="kzb-empty-all" style={{ fontSize: 13, color: '#cbd5e1', marginBottom: 8 }}>No Kaizen project yet.</div>}
      {rows === null ? <div role="status" aria-busy="true" style={{ fontSize: 12, color: '#94a3b8' }}>Loading the Kaizen board...</div> : (
        <div className="kzb-board" role="list" aria-label="Kaizen board">
          {KAIZEN_STAGES.map((st, si) => {
            const cards = live.filter(p => p.stage === st);
            return (
              <div key={st} role="listitem" className={`kzb-col${over === st ? ' kzb-drop' : ''}`} data-testid={`kzb-col-${st}`} style={{ ['--kzb-c' as any]: STAGE_COLOR[st] }}
                onDragOver={manage ? e => { if (drag) { e.preventDefault(); setOver(st); } } : undefined} onDragLeave={() => setOver(o => (o === st ? null : o))}
                onDrop={manage ? e => { e.preventDefault(); setOver(null); const p = live.find(x => x.project_id === drag); setDrag(null); if (p && p.stage !== st) ask(p, st); } : undefined}>
                <div className="kzb-colhead"><div><h3>{st}</h3><small>{STAGE_HINT[st]}</small></div><span className="kzb-count" aria-label={`${cards.length} project(s)`}>{cards.length}</span></div>
                <div className="kzb-cards">
                  {cards.length === 0 && <div className="kzb-empty">No project in {st}</div>}
                  {cards.map(p => {
                    const pr = p.progress || {}; const pct = pr.stage_people ? Math.round(pr.stage_people_acked / pr.stage_people * 100) : 0;
                    const late = (pr.overdue_phases || 0) + (pr.overdue_milestones || 0);
                    const canMove = manage && !['Done', 'Cancelled', 'On hold'].includes(p.status);
                    return (
                      <article key={p.project_id} className={`kzb-card${p.status === 'On hold' ? ' kzb-hold' : ''}${open === p.project_id ? ' kzb-open' : ''}`} data-testid="kzb-card" data-project-id={p.project_id} data-stage={p.stage}
                        draggable={canMove} onDragStart={canMove ? e => { setDrag(p.project_id); e.dataTransfer.setData('text/plain', p.project_id); } : undefined} onDragEnd={() => { setDrag(null); setOver(null); }}>
                        <div className="kzb-title">{p.title}</div>
                        <div className="kzb-meta"><span>{p.line}</span><span>{p.start_date}{p.end_date ? ' - ' + p.end_date : ''}</span><span>{p.owner}</span></div>
                        <div className="kzb-badges">
                          {p.status === 'On hold' && <span className="badge badge-warning">On hold</span>}
                          {late > 0 && <span className="badge badge-danger">{late} overdue</span>}
                          {p.status === 'Done' && p.actual_savings_usd !== null && <span className={`badge ${Number(p.actual_savings_usd) > 0 ? 'badge-success' : 'badge-neutral'}`}>{usd(p.actual_savings_usd)} saved</span>}
                          {p.status !== 'Done' && p.expected_savings_usd !== null && p.expected_savings_usd !== undefined && <span className="badge badge-neutral">exp. {usd(p.expected_savings_usd)}</span>}
                        </div>
                        {st !== 'Done' && <>
                          <div className="kzb-barlab" title={PEOPLE_RULE}><span>Acknowledged in {st}</span><span><span data-testid="kzb-acked">{pr.stage_people_acked || 0}/{pr.stage_people || 0}</span> <span>people</span></span></div>
                          <div className="kzb-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${p.title}: acknowledged in ${st}`}><span style={{ width: pct + '%' }} /></div>
                        </>}
                        {doneFor && doneFor.id === p.project_id && (
                          <div className="kzb-done"><label>Actual savings (USD)<br /><input autoComplete="off" type="number" min="0" step="0.01" data-testid="kzb-savings" value={doneFor.v} onChange={e => setDoneFor({ id: p.project_id, v: e.target.value })} autoFocus /></label>
                            <BusyButton type="button" className="btn btn-primary" data-testid="kzb-done-save" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => move(p, 'Done', doneFor.v)}>Move to Done</BusyButton>
                            <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setDoneFor(null)}>Cancel</button></div>)}
                        {}
                        <div className="kzb-actions">
                          {canMove && <div className="kzb-moves">
                          {si > 0 && <BusyButton type="button" className="btn btn-outline" data-testid={`kzb-back-${p.project_id}`} aria-label={`Move ${p.title} back to ${KAIZEN_STAGES[si - 1]}`} onClick={() => move(p, KAIZEN_STAGES[si - 1])}>&#8592; {KAIZEN_STAGES[si - 1]}</BusyButton>}
                          {si < 4 && <BusyButton type="button" className="btn btn-primary" data-testid={`kzb-next-${p.project_id}`} aria-label={`Move ${p.title} to ${KAIZEN_STAGES[si + 1]}`} onClick={() => ask(p, KAIZEN_STAGES[si + 1])}>{KAIZEN_STAGES[si + 1]} &#8594;</BusyButton>}
                          </div>}
                          <button type="button" className="btn btn-outline kzb-prog" data-testid={`kzb-open-${p.project_id}`} aria-expanded={open === p.project_id} onClick={() => setOpen(open === p.project_id ? null : p.project_id)}>{open === p.project_id ? 'Close' : 'Progress'}</button>
                        </div>
                      </article>);
                  })}
                </div>
              </div>);
          })}
        </div>)}
      {cancelled.length > 0 && <div className="kzb-cancelled" data-testid="kzb-cancelled">Cancelled: {cancelled.map(p => <button key={p.project_id} type="button" className="btn btn-outline" style={{ padding: '1px 8px', fontSize: 11, margin: '0 4px 4px 0' }} onClick={() => setOpen(p.project_id)}>{p.title}</button>)}</div>}
      {sel && <ProjectDetail authFetch={authFetch} p={sel} manage={manage} onChanged={load} />}
    </div>
  );
}


const pickKey = (user?: string) => 'zqapp_kz_project_' + (user || '');
const readPick = (user?: string) => { if (!user) return ''; try { return localStorage.getItem(pickKey(user)) || ''; } catch (e) { return ''; } };
export function KaizenPage({ authFetch, role, site, line, user }: { authFetch: AF; role?: string; site?: string; line?: string; user?: string }) {
  const manage = !!role && KAIZEN_MANAGE.includes(role);
  const [tab, setTab] = useState<'board' | 'new' | 'report'>('board');
  const [reload, setReload] = useState(0);


  const [list, setList] = useState<any[] | null>(null);
  const [listErr, setListErr] = useState('');
  const [project, setProjectS] = useState<string>(() => readPick(user));
  useEffect(() => { setProjectS(readPick(user)); }, [user]);
  const setProject = (v: string) => { setProjectS(v); if (user) { try { if (v) localStorage.setItem(pickKey(user), v); else localStorage.removeItem(pickKey(user)); } catch (e) {  } } };
  const listSeq = useRef(0);
  const loadList = async () => {
    const seq = ++listSeq.current;
    const r = await authFetch('/api/kaizen/projects').catch(() => null);
    if (seq !== listSeq.current) return;
    if (r && r.ok) {
      const rows: any[] = await r.json();
      if (seq !== listSeq.current) return;
      setList(rows); setListErr('');
      setProjectS(cur => { if (cur && !rows.some(p => p.project_id === cur)) { if (user) { try { localStorage.removeItem(pickKey(user)); } catch (e) {  } } return ''; } return cur; });
    } else { setList(prev => prev || []); setListErr(r ? await errText(r) : 'No answer from the server; the list on screen may be old.'); }
  };
  useEffect(() => { loadList(); const t = setInterval(loadList, 10000); return () => clearInterval(t); }, [reload]);
  const sorted = (list || []).slice().sort((a, b) => (KAIZEN_STAGES.indexOf(a.stage) - KAIZEN_STAGES.indexOf(b.stage)) || String(a.title).localeCompare(String(b.title)));
  const chosen = sorted.find(p => p.project_id === project) || null;
  const allLabel = translator.lang === 'ar' ? `كل المشاريع (${sorted.length})` : `All projects (${sorted.length})`;
  const [saved, setSaved] = useState('');



  const savedRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!saved || tab !== 'board') return;
    const el = savedRef.current; if (!el) return;
    try { el.focus({ preventScroll: true }); } catch {  }


    const tl = tablistRef.current;
    if (tl && window.matchMedia && window.matchMedia('(max-width: 900px)').matches) tl.scrollIntoView({ block: 'start', inline: 'nearest' });
    else el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [saved, tab]);
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const tabs: [typeof tab, string][] = [['board', 'Kanban board'], ...(manage ? [['new', 'New project plan'] as [typeof tab, string]] : []), ['report', 'Report & CSV']];
  return (
    <div data-testid="kaizen-page" style={card}>
      <div className="kz-switch" data-testid="kz-switch">
        <label htmlFor="kz-project-select" className="kz-switch-label">Project</label>
        <select id="kz-project-select" data-testid="kz-project-select" translate="no" className="kz-switch-select" value={chosen ? project : ''} onChange={e => setProject(e.target.value)}>
          <option value="">{allLabel}</option>
          {sorted.map(p => <option key={p.project_id} value={p.project_id} data-stage={p.stage} data-status={p.status}>{`${ISO(p.title)} - ${kzWord(p.stage)} - ${kzWord(p.status)}`}</option>)}
        </select>
        {chosen && <span className="kz-switch-heading" data-testid="kz-project-heading"><span>Shown:</span> <bdi translate="no">{chosen.title}</bdi></span>}
      </div>
      <div ref={tablistRef} role="tablist" aria-label="Kaizen" className="kz-tabs" style={{ scrollMarginTop: 8 }}>
        {tabs.map(([k, l]) => <button key={k} type="button" role="tab" className="kz-tab" data-testid={`kz-tab-${k}`} aria-selected={tab === k} onClick={() => { setSaved(''); setTab(k); }}>{l}</button>)}
      </div>
      {saved && tab === 'board' && <div ref={savedRef} tabIndex={-1} role="status" data-testid="kz-msg" style={{ fontSize: 12, margin: '0 0 8px', color: '#34d399', scrollMarginTop: 64, scrollMarginBottom: 16 }}>{saved}</div>}
      {tab === 'board' && <KaizenBoard authFetch={authFetch} role={role} rows={list} onReload={loadList} listErr={listErr} project={chosen ? project : ''} onActivity={() => setSaved('')} />}
      {tab === 'new' && manage && <KaizenProjectForm authFetch={authFetch} site={site} line={line} onSaved={ok => { setSaved(ok); setReload(n => n + 1); setTab('board'); }} />}
      {tab === 'report' && <KaizenProjectsReport authFetch={authFetch} role={role} reloadKey={reload} project={chosen ? project : ''} onChanged={loadList} />}
    </div>
  );
}


const commentStore: Record<string, string> = {};
export function kaizenCommentFor(rowId: string | number) { const v = commentStore[String(rowId)]; return v === undefined ? undefined : v; }
export function clearKaizenComment(rowId: string | number) { delete commentStore[String(rowId)]; }
export function KaizenCommentNeed({ sop }: { sop: any }) {
  const key = String(sop && sop.id);
  const [v, setV] = useState(commentStore[key] || '');
  useEffect(() => { setV(commentStore[key] || ''); }, [key]);
  if (!sop || sop.process_type !== 'kaizen') return null;
  const n = v.trim().length;
  return (
    <div className="kz-comment-need" data-testid="kz-comment-need" data-sop-id={key} style={{ textAlign: 'left', marginBottom: 6, fontSize: 11 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 3, color: '#c4b5fd', fontWeight: 600 }}>Progress comment (required for this Kaizen task)
        <textarea data-testid={`kz-comment-${key}`} maxLength={1000} value={v} placeholder="What did you do for the project? e.g. trial 2 done, changeover 31 min"
          onChange={e => { commentStore[key] = e.target.value; setV(e.target.value); }} aria-describedby={`kz-comment-hint-${key}`} />
      </label>
      <span id={`kz-comment-hint-${key}`} style={{ color: n >= 3 ? '#94a3b8' : '#fbbf24' }}>{n >= 3 ? `${n}/1000` : 'Write at least 3 characters before you confirm.'}</span>
    </div>
  );
}




function ProjectReportDetail({ authFetch, id, manage, tick, phase, msDone }: { authFetch: AF; id: string; manage: boolean; tick: number; phase: (phId: string, st: string) => void; msDone: (mid: string, done: boolean) => void }) {
  const [p, setP] = useState<any | null>(null);
  const [err, setErr] = useState('');
  const want = useRef(id);
  want.current = id;
  const read = async (quiet: boolean) => {
    const asked = id;
    const r = await authFetch(`/api/kaizen/projects/${encodeURIComponent(asked)}`).catch(() => null);
    if (want.current !== asked) return;
    if (r && r.ok) { const j = await r.json().catch(() => null); if (want.current !== asked) return; if (j) { setP(j); setErr(''); return; } }
    if (quiet) return;
    setP(null);
    setErr(r ? (r.status === 404 ? 'Kaizen project not found in your scope.' : await errText(r)) : 'No answer from the server.');
  };
  useEffect(() => { setP(null); setErr(''); read(false); const t = setInterval(() => read(true), 10000); return () => clearInterval(t); }, [id]);
  useEffect(() => { if (tick) read(true); }, [tick]);
  const csv = async () => {
    const r = await authFetch(`/api/kaizen/projects/${encodeURIComponent(id)}?format=csv`); if (!r.ok) { setErr(await errText(r)); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `zqapp-kaizen-${id}.csv`; document.body.appendChild(a); a.click(); a.remove();
  };
  if (err && (!p || p.project_id !== id)) return <div role="alert" data-testid="kzr-detail-error" style={{ marginTop: 10, fontSize: 13, color: '#fca5a5' }}><span>Could not load the project report:</span> <span>{err}</span></div>;
  if (!p || p.project_id !== id) return <div role="status" aria-busy="true" data-testid="kzr-detail-loading" style={{ marginTop: 10, fontSize: 12, color: '#cbd5e1' }}>Loading the project report...</div>;
  return (
            <div data-testid="kzr-detail" data-project-id={p.project_id} style={{ marginTop: 10, fontSize: 12 }}>
              <div><b>Goal:</b> {p.goal || '-'} <b>Resources:</b> {p.resources || '-'} <b>Dependencies:</b> {p.dependencies || '-'}</div>
              <table className="data-table" style={{ width: '100%', fontSize: 12, marginTop: 6 }}>
                <thead><tr><th>#</th><th>Task / phase</th><th>Stage</th><th>Dates</th><th>Roles / people</th><th>Status</th><th>Kaizen SOPs (last comment)</th><th className="no-print"></th></tr></thead>
                <tbody>{p.phases.map((x: any) => (
                  <tr key={x.phase_id} data-testid="kzr-phase" data-phase-id={x.phase_id}>
                    <td>{x.seq}</td><td>{x.name}</td><td>{x.stage || 'manual'}</td><td>{x.start_date || '-'} - {x.due_date || '-'}{x.overdue ? ' (overdue)' : ''}</td><td>{[...(x.roles || []), ...x.assignees].join(', ') || '-'}</td><td>{x.status}</td>
                    <td>{x.sops.map((s: any) => `${s.assigned_user}: ${s.active ? 'active' : s.paused ? 'paused (project on hold)' : 'ended'}, ${s.ack.confirmed + s.ack.staged} confirm(s), ${s.ack.missed} miss(es)${s.last_comment ? ` - "${s.last_comment}"` : ''}`).join('; ') || '-'}</td>
                    <td className="no-print">{manage && !x.stage && x.status !== 'In progress' && x.status !== 'Done' && !['On hold', 'Done', 'Cancelled'].includes(p.status) && <BusyButton type="button" className="btn btn-primary" data-testid={`kzr-start-${x.phase_id}`} style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => phase(x.phase_id, 'In progress')}>Start</BusyButton>}
                      {manage && !x.stage && x.status === 'In progress' && <BusyButton type="button" className="btn btn-outline" data-testid={`kzr-done-${x.phase_id}`} style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => phase(x.phase_id, 'Done')}>Done</BusyButton>}</td>
                  </tr>))}</tbody>
              </table>
              {p.milestones.length > 0 && (
                <table className="data-table" style={{ width: '100%', fontSize: 12, marginTop: 6 }}>
                  <thead><tr><th>Milestone</th><th>Due</th><th>Owner</th><th>Status</th><th></th></tr></thead>
                  <tbody>{p.milestones.map((m: any) => (
                    <tr key={m.milestone_id} data-testid="kzr-ms" data-ms-id={m.milestone_id}>
                      <td>{m.name}</td><td>{m.due_date}{m.overdue ? ' (overdue)' : ''}</td><td>{m.owner || '-'}</td><td>{m.status}{m.done_by ? ` (${m.done_by})` : ''}</td>
                      <td>{manage && <BusyButton type="button" className="btn btn-outline" style={{ padding: '2px 8px', fontSize: 11 }} data-testid={`kzr-ms-toggle-${m.milestone_id}`} onClick={() => msDone(m.milestone_id, m.status !== 'Done')}>{m.status === 'Done' ? 'Reopen' : 'Done'}</BusyButton>}</td>
                    </tr>))}</tbody>
                </table>)}
              <PeopleAndWork p={p} />
              <div className="no-print" style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <BusyButton type="button" className="btn btn-outline" data-testid="kzr-project-csv" onClick={csv}>Export project CSV</BusyButton>
                <button type="button" className="btn btn-outline" data-testid="kzr-print" onClick={() => window.print()}>Print</button>
              </div>
            </div>
  );
}
function PeopleAndWork({ p }: { p: any }) {
  const ppl: any[] = p.people || [];
  const t = p.work_totals || { devices: [], events: 0, seconds: 0, minutes: 0 };
  const m1 = (v: any) => Number(v || 0).toFixed(1);
  return (
    <div data-testid="kzr-people-work" style={{ marginTop: 10 }}>
      <h4 style={{ fontSize: 13, fontWeight: 700, color: '#fff', margin: '8px 0 4px' }}>People and work</h4>
      <div data-testid="kzr-people-ack" title={PEOPLE_RULE} style={{ color: '#cbd5e1', marginBottom: 4 }}>{`In ${p.stage}: ${p.progress.stage_people_acked} of ${p.progress.stage_people} people acknowledged their Kaizen SOP`}</div>
      <div style={{ color: '#cbd5e1', marginBottom: 6 }}>{PEOPLE_RULE}</div>
      {ppl.length === 0 ? <div data-testid="kzr-people-none" style={{ color: '#cbd5e1' }}>No person has a task in this project yet.</div> : (
        <table className="data-table" data-testid="kzr-people" style={{ width: '100%', fontSize: 12 }}>
          <thead><tr><th>User</th><th>Role</th><th>Plant / line</th><th>Tasks given</th><th>Confirmed</th><th>Left</th><th>Last comment</th><th>Work in the project period</th><th>Minutes</th></tr></thead>
          <tbody>{ppl.map(u => (
            <tr key={u.user} data-testid="kzr-person" data-user={u.user}>
              <td><bdi translate="no">{u.user}</bdi></td><td>{u.role}</td><td><bdi translate="no">{u.site} / {u.line}</bdi></td>
              <td data-testid="kzr-person-given">{u.tasks_given}</td><td data-testid="kzr-person-confirmed">{u.tasks_confirmed}</td>
              <td data-testid="kzr-person-left">{u.tasks_left.length ? <bdi translate="no">{u.tasks_left.join(', ')}</bdi> : <span>nothing left</span>}</td>
              <td>{u.last_comment ? <><bdi translate="no">"{u.last_comment}"</bdi><div style={{ fontSize: 10, color: '#cbd5e1' }}>{fmtAt(u.last_at)}</div></> : '-'}</td>
              <td data-testid="kzr-person-work">{u.work && u.work.devices.length ? u.work.devices.map((w: any) => (
                <div key={w.line + w.device} data-testid="kzr-person-device" data-device={w.device}><bdi translate="no" style={{ fontWeight: 700, marginInlineEnd: 6 }}>{w.device}:</bdi><span>{`${w.events} event(s), ${m1(w.minutes)} min`}</span></div>)) : <span>no work recorded in the project period</span>}</td>
              <td data-testid="kzr-person-min">{m1(u.work ? u.work.minutes : 0)}</td>
            </tr>))}</tbody>
        </table>)}
      <div data-testid="kzr-work-total" style={{ marginTop: 6, color: '#e2e8f0' }}>
        <span>{`Project total: ${t.events} event(s), ${t.seconds} s = ${m1(t.minutes)} min`}</span>
        {t.devices.map((d: any) => <div key={d.line + d.device} data-testid="kzr-total-device" data-device={d.device} style={{ color: '#cbd5e1' }}><bdi translate="no" style={{ fontWeight: 700, marginInlineEnd: 6 }}>{d.device}:</bdi><span>{`${d.events} event(s), ${d.seconds} s = ${m1(d.minutes)} min`}</span></div>)}
      </div>
    </div>
  );
}

export function KaizenProjectsReport({ authFetch, role, reloadKey, project, onChanged }: { authFetch: AF; role?: string; reloadKey?: number; project?: string; onChanged?: () => void }) {
  const [rows0, setRows] = useState<any[] | null>(null);

  const rows = rows0 === null ? null : rows0.filter(p => !project || p.project_id === project);
  const [tick, setTick] = useState(0);
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [status, setStatus] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const manage = !!role && KAIZEN_MANAGE.includes(role);
  const qs = (x = '') => [from && `from=${from}`, to && `to=${to}`, status && `status=${encodeURIComponent(status)}`, x].filter(Boolean).join('&');
  const [shown, setShown] = useState({ from: '', to: '', status: '' });
  const load = async () => { const f = { from, to, status }; const r = await authFetch('/api/kaizen/projects?' + qs()).catch(() => null); setRows(r && r.ok ? await r.json() : []); if (r && r.ok) setShown(f); if (r && !r.ok) setMsg({ ok: false, text: await errText(r) }); setTick(n => n + 1); if (onChanged) onChanged(); };
  useEffect(() => { load(); }, [reloadKey, status]);
  useEffect(() => { if (project) setOpen(project); }, [project]);
  const shownOpen = project || open;
  const phase = async (phId: string, st: string) => {
    const r = await authFetch(`/api/kaizen/phases/${phId}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: st }) });
    if (r.ok) { const j = await r.json(); setMsg({ ok: true, text: st === 'In progress' ? `Phase started; Kaizen SOPs created: ${j.sops_created.length}.` : `Phase set to ${st}; Kaizen SOPs ended: ${j.sops_ended}.` }); }
    else setMsg({ ok: false, text: 'Not changed: ' + await errText(r) });
    load();
  };
  const msDone = async (mid: string, done: boolean) => {
    const r = await authFetch(`/api/kaizen/milestones/${mid}/done`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ done }) });
    setMsg(r.ok ? { ok: true, text: done ? 'Milestone done.' : 'Milestone open again.' } : { ok: false, text: 'Not changed: ' + await errText(r) }); load();
  };
  const exportCsv = async () => {
    const r = await authFetch('/api/kaizen/projects?' + qs('format=csv')); if (!r.ok) { setMsg({ ok: false, text: await errText(r) }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'zqapp-kaizen-projects.csv'; document.body.appendChild(a); a.click(); a.remove();
  };
  return (
    <div data-testid="kaizen-projects" style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 700, color: '#fff', marginBottom: 8 }}>Kaizen projects report</h3>
      {!manage && <p data-testid="kzr-who-creates" style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>Kaizen project plans are created by the Admin and the CI Lead (Continuous Improvement Lead). Your Kaizen task SOPs are in your SOP list.</p>} {}
      <PrintScope testid="kzr-print-scope" from={shown.from} to={shown.to} label="Status" value={shown.status || 'all statuses'} />
      <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', marginBottom: 10 }}>
        <label style={lab}>From<input type="date" data-testid="kzr-from" style={inp} value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label style={lab}>To<input type="date" data-testid="kzr-to" style={inp} value={to} onChange={e => setTo(e.target.value)} /></label>
        <label style={lab}>Status<select data-testid="kzr-status" style={inp} value={status} onChange={e => setStatus(e.target.value)}><option value="">all</option>{['Planned', 'Running', 'On hold', 'Done', 'Cancelled'].map(s => <option key={s}>{s}</option>)}</select></label>
        <BusyButton type="button" className="btn btn-primary" data-testid="kzr-apply" onClick={load}>Show</BusyButton>
        <BusyButton type="button" className="btn btn-outline" data-testid="kzr-csv" onClick={exportCsv}>Export CSV</BusyButton>
      </div>
      {msg && <div role={msg.ok ? 'status' : 'alert'} data-testid="kzr-msg" style={{ fontSize: 12, marginBottom: 8, color: msg.ok ? '#34d399' : '#fca5a5' }}>{msg.text}</div>}
      {rows === null ? <div style={{ fontSize: 12, color: '#94a3b8' }}>Loading Kaizen projects...</div> : rows.length === 0 ? <div style={{ fontSize: 12, color: '#94a3b8' }}>No Kaizen project in this period.</div> : (
        <div className="fs-tblwrap" style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', fontSize: 12 }}>
            <thead><tr><th>Project</th><th>Line</th><th>Stage</th><th>Status</th><th>Owner</th><th>Phases</th><th>Milestones</th><th>Overdue</th><th>SOP confirms / misses</th><th>Budget / savings</th><th>Line losses</th><th className="no-print"></th></tr></thead>
            <tbody>{rows.map(p => (
              <tr key={p.project_id} data-testid="kzr-row" data-project-id={p.project_id}>
                <td style={{ fontWeight: 600 }}>{p.title}<div style={{ fontSize: 10, color: '#94a3b8' }}>{p.project_id} {p.start_date} - {p.end_date || 'open'}</div></td>
                <td>{p.line}</td><td data-testid="kzr-stage">{p.stage}</td><td>{p.status}</td><td>{p.owner}</td>
                <td>{p.progress.phases_done}/{p.progress.phases}</td><td>{p.progress.milestones_done}/{p.progress.milestones}</td>
                <td data-testid="kzr-overdue" style={{ color: p.progress.overdue_phases + p.progress.overdue_milestones ? '#fca5a5' : undefined }}>{p.progress.overdue_phases} phase(s), {p.progress.overdue_milestones} milestone(s)</td>
                <td>{p.sop_acknowledgements.confirmed + p.sop_acknowledgements.staged} / {p.sop_acknowledgements.missed}</td>
                <td>{usd(p.budget_usd)} / exp. {usd(p.expected_savings_usd)}{p.actual_savings_usd !== null ? `, actual ${usd(p.actual_savings_usd)}` : ''}</td>
                <td>{p.line_losses_usd ? usd(p.line_losses_usd.total_usd) : '-'}</td>
                <td className="no-print">{!project && <BusyButton type="button" className="btn btn-outline" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setOpen(open === p.project_id ? null : p.project_id)} aria-label={`Details of ${p.title}`}>{open === p.project_id ? 'Hide' : 'Details'}</BusyButton>}</td>
              </tr>))}</tbody>
          </table>
          {shownOpen && rows.some(p => p.project_id === shownOpen) && <ProjectReportDetail authFetch={authFetch} id={shownOpen} manage={manage} tick={tick} phase={phase} msDone={msDone} />}
        </div>)}
    </div>
  );
}


export function KaizenIdeaForm({ authFetch, site, line, onSaved }: { authFetch: AF; site?: string; line?: string; onSaved?: () => void }) {
  const [f, setF] = useState({ title: '', problem_statement: '', proposed_solution: '', estimated_annual_savings: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const send = async (e?: any) => {
    if (e && e.preventDefault) e.preventDefault();
    setMsg(null);
    const body: any = { ...f, site, line: line && !/^all/i.test(line) ? line : undefined, area_zone: line && !/^all/i.test(line) ? line : 'Floor' };
    body.estimated_annual_savings = f.estimated_annual_savings === '' ? undefined : Number(f.estimated_annual_savings);
    const r = await authFetch('/api/kaizen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) { setMsg({ ok: true, text: 'Kaizen idea submitted; the CI Lead reviews it.' }); setF({ title: '', problem_statement: '', proposed_solution: '', estimated_annual_savings: '' }); if (onSaved) onSaved(); }
    else setMsg({ ok: false, text: 'Not submitted: ' + await errText(r) });
  };
  return (
    <form data-testid="kaizen-idea-form" style={card} onSubmit={send}>
      <h3 style={{ fontSize: 15, fontWeight: 700, color: '#fff', marginBottom: 8 }}>Submit a Kaizen idea</h3>
      <div style={grid}>
        <label style={lab}>Idea title<input data-testid="ki-title" style={inp} maxLength={200} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label style={lab}>Expected savings per year (USD, optional)<input autoComplete="off" data-testid="ki-savings" type="number" min="0" step="1" style={inp} value={f.estimated_annual_savings} onChange={e => setF({ ...f, estimated_annual_savings: e.target.value })} /></label>
      </div>
      <label style={{ ...lab, marginBottom: 8 }}>Problem<input data-testid="ki-problem" style={inp} maxLength={5000} value={f.problem_statement} onChange={e => setF({ ...f, problem_statement: e.target.value })} /></label>
      <label style={{ ...lab, marginBottom: 8 }}>Proposed solution<input data-testid="ki-solution" style={inp} maxLength={5000} value={f.proposed_solution} onChange={e => setF({ ...f, proposed_solution: e.target.value })} /></label>
      <BusyButton type="submit" data-testid="ki-send" className="btn btn-primary">Submit idea</BusyButton>
      {msg && <span role={msg.ok ? 'status' : 'alert'} data-testid="ki-msg" style={{ marginLeft: 12, fontSize: 12, color: msg.ok ? '#34d399' : '#fca5a5' }}>{msg.text}</span>}
    </form>
  );
}
const IDEA_NEXT: Record<string, string[]> = { 'Submitted': ['Under review', 'Rejected'], 'Under review': ['Approved', 'Rejected'], 'Approved': ['Implemented', 'Rejected'], 'Implemented': ['Verified'], 'In Review': ['Under review', 'Approved', 'Rejected'] };
export function KaizenIdeaActions({ authFetch, idea, role, onDone }: { authFetch: AF; idea: any; role?: string; onDone?: () => void }) {
  const [err, setErr] = useState('');
  if (!role || !['Continuous Improvement Lead', 'Plant Manager'].includes(role)) return null;
  const next = IDEA_NEXT[idea.status] || [];
  const go = async (to: string) => {
    setErr('');
    const body: any = { status: to };
    if (to === 'Implemented' || to === 'Verified') { const v = window.prompt('Actual annual savings in USD (0 or more):', String(idea.actual_annual_savings || idea.estimated_annual_savings || 0)); if (v === null) return; body.actual_annual_savings = Number(v); }
    if (to === 'Rejected') { const v = window.prompt('Reason for rejecting:', ''); if (!v) return; body.reason = v; }
    const r = await authFetch(`/api/kaizen/${idea.id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) setErr(await errText(r)); else if (onDone) onDone();
  };
  return (
    <span data-testid={`ki-actions-${idea.id}`} style={{ display: 'inline-flex', gap: 4, marginLeft: 6, flexWrap: 'wrap' }}>
      {next.map(s => <BusyButton key={s} type="button" className="btn btn-outline" data-testid={`ki-to-${idea.id}-${s.replace(' ', '-')}`} style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => go(s)}>{s}</BusyButton>)}
      {err && <span role="alert" style={{ color: '#fca5a5', fontSize: 11 }}>{err}</span>}
    </span>
  );
}
