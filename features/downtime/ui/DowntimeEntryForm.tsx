
import { useApp } from '@app/AppContext';
import { useEffect, useState } from 'react';
import BusyButton from '@shared/BusyButton';
import { type AF, canLogFloor, card, errText, grid, inp, lab, useEntryLists } from '@shared/floorEntryKit';
export const WASTES = ['Waiting', 'Defects', 'Overproduction', 'Transportation', 'Inventory', 'Motion', 'Extra-Processing', 'Non-Utilized Talent'];

export function DowntimeEntryForm({ authFetch, role, site, line, product, onSaved }: { authFetch: AF; role?: string; site?: string; line?: string; product?: string; onSaved?: () => void }) {
  const { stopFormRef, stopRestoreRef } = useApp();
  const [f, setF] = useState<any>(() => ({ reason_code: '', waste_category: 'Waiting', planned_unplanned: 'Unplanned', duration_min: '', start_time: '', end_time: '', workstation: '', work_order: '', action_taken: '' , ...(stopRestoreRef.current || {}) }));
  useEffect(() => { stopRestoreRef.current = null; }, []);
  useEffect(() => { stopFormRef.current = f; return () => { stopFormRef.current = null; }; }, [f]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const lists = useEntryLists(authFetch, canLogFloor(role));
  const wastes = lists.wastes.includes(f.waste_category) ? lists.wastes : [f.waste_category, ...lists.wastes].filter(Boolean);
  useEffect(() => { if (!lists.wastes.includes(f.waste_category) && lists.wastes.length) setF((p: any) => ({ ...p, waste_category: lists.wastes[0] })); }, [lists.wastes]);

  useEffect(() => { if (lists.reasons && f.reason_code && !lists.reasons.includes(f.reason_code)) setF((p: any) => ({ ...p, reason_code: '' })); }, [lists.reasons]);
  if (!canLogFloor(role)) return null;
  const set = (k: string) => (e: any) => setF((p: any) => ({ ...p, [k]: e.target.value }));
  const save = async (e?: any) => {
    if (e && e.preventDefault) e.preventDefault();
    setMsg(null);
    const body: any = { ...f, line, site, product };
    Object.keys(body).forEach(k => { if (body[k] === '' || body[k] === undefined) delete body[k]; });
    if (body.duration_min !== undefined) body.duration_min = Number(body.duration_min);
    try {
      const r = await authFetch('/api/downtime', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) {
        const j = await r.json().catch(() => ({}));
        setMsg({ ok: true, text: `Downtime saved${j.event_id ? ' (' + j.event_id + ')' : ''}. The cause stays unverified until a Supervisor, CI Lead or Plant Manager verifies it.` });
        setF((p: any) => ({ ...p, reason_code: '', duration_min: '', start_time: '', end_time: '', action_taken: '' }));
        if (onSaved) onSaved();
      } else setMsg({ ok: false, text: 'Downtime not saved: ' + await errText(r) });
    } catch (err) { setMsg({ ok: false, text: 'Downtime not saved: network error, please retry.' }); }
  };
  return (
    <form data-testid="downtime-entry-form" style={card} onSubmit={save}>
      <h3 style={{ fontSize: 16, fontWeight: 700, color: '#fff', marginBottom: 10 }}>Log downtime ({line || 'no line selected'})</h3>
      <div style={grid}>
        <label style={lab}>Reason{lists.reasons
          ? <select data-testid="dt-reason" style={inp} value={f.reason_code} onChange={set('reason_code')}><option value=""></option>{lists.reasons.map(r => <option key={r} value={r}>{r}</option>)}</select>
          : <input data-testid="dt-reason" style={inp} value={f.reason_code} onChange={set('reason_code')} placeholder="e.g. Jam at labeller" />}</label>
        <label style={lab}>Waste category<select data-testid="dt-waste" style={inp} value={f.waste_category} onChange={set('waste_category')}>{wastes.map(w => <option key={w}>{w}</option>)}</select></label>
        <label style={lab}>Planned / unplanned<select data-testid="dt-planned" style={inp} value={f.planned_unplanned} onChange={set('planned_unplanned')}><option>Unplanned</option><option>Planned</option></select></label>
        <label style={lab}>Duration (min)<input autoComplete="off" data-testid="dt-duration" style={inp} type="number" min="0" step="any" value={f.duration_min} onChange={set('duration_min')} /></label>
        <label style={lab}>Start (HH:MM, optional)<input data-testid="dt-start" style={inp} value={f.start_time} onChange={set('start_time')} placeholder="08:10" /></label>
        <label style={lab}>End (HH:MM, optional)<input data-testid="dt-end" style={inp} value={f.end_time} onChange={set('end_time')} placeholder="08:16" /></label>
        <label style={lab}>Workstation<input data-testid="dt-station" style={inp} value={f.workstation} onChange={set('workstation')} /></label>
        <label style={lab}>Work order<input data-testid="dt-wo" style={inp} value={f.work_order} onChange={set('work_order')} /></label>
      </div>
      <label style={{ ...lab, marginBottom: 10 }}>Action taken<input data-testid="dt-action" style={inp} value={f.action_taken} onChange={set('action_taken')} /></label>
      <BusyButton type="submit" data-testid="dt-save" className="btn btn-primary">Save downtime</BusyButton>
      {msg && <span role="alert" data-testid={msg.ok ? 'dt-saved' : 'dt-refused'} style={{ marginLeft: 12, fontSize: 12, color: msg.ok ? '#34d399' : '#fca5a5' }}>{msg.text}</span>}
    </form>
  );
}
