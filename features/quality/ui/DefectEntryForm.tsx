
import { useState } from 'react';
import BusyButton from '@shared/BusyButton';
import { type AF, canLogFloor, card, errText, grid, inp, lab, useEntryLists } from '@shared/floorEntryKit';
const DISPOSITIONS = ['Scrap', 'Rework', 'Use-as-is', 'Return', 'Hold', 'Sort', 'Downgrade'];

export function DefectEntryForm({ authFetch, role, site, line, product, onSaved }: { authFetch: AF; role?: string; site?: string; line?: string; product?: string; onSaved?: () => void }) {
  const [f, setF] = useState<any>({ defect_type: '', defect_count: '', disposition: 'Scrap', unit_cost: '', work_order: '', reason_code: '', note: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const lists = useEntryLists(authFetch, canLogFloor(role));
  if (!canLogFloor(role)) return null;
  const set = (k: string) => (e: any) => setF((p: any) => ({ ...p, [k]: e.target.value }));
  const save = async (e?: any) => {
    if (e && e.preventDefault) e.preventDefault();
    setMsg(null);
    const body: any = { ...f, line, site, product };
    Object.keys(body).forEach(k => { if (body[k] === '' || body[k] === undefined) delete body[k]; });
    if (body.defect_count !== undefined) body.defect_count = Number(body.defect_count);
    if (body.unit_cost !== undefined) body.unit_cost = Number(body.unit_cost);
    try {
      const r = await authFetch('/api/quality', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) {
        const j = await r.json().catch(() => ({}));
        setMsg({ ok: true, text: `Defect saved${j.defect_id ? ' (' + j.defect_id + ')' : ''}${j.shift ? ', ' + j.shift : ''}.` });
        setF((p: any) => ({ ...p, defect_type: '', defect_count: '', unit_cost: '', reason_code: '', note: '' }));
        if (onSaved) onSaved();
      } else setMsg({ ok: false, text: 'Defect not saved: ' + await errText(r) });
    } catch (err) { setMsg({ ok: false, text: 'Defect not saved: network error, please retry.' }); }
  };
  return (
    <form data-testid="defect-entry-form" style={card} onSubmit={save}>
      <h3 style={{ fontSize: 16, fontWeight: 700, color: '#fff', marginBottom: 10 }}>Log quality defect ({line || 'no line selected'}{product ? ' / ' + product : ''})</h3>
      <div style={grid}>
        {lists.defect_types.length
          ? <label style={lab}>Defect type<select data-testid="qd-type" style={inp} value={f.defect_type} onChange={set('defect_type')}><option value="">Choose a type</option>{lists.defect_types.map(w => <option key={w}>{w}</option>)}</select></label>
          : <label style={lab}>Defect type<input data-testid="qd-type" style={inp} value={f.defect_type} onChange={set('defect_type')} placeholder="e.g. Scratch" /></label>}
        {lists.defect_reasons.length
          ? <label style={lab}>Reason (optional)<select data-testid="qd-reason" style={inp} value={f.reason_code} onChange={set('reason_code')}><option value="">No reason</option>{lists.defect_reasons.map(w => <option key={w}>{w}</option>)}</select></label>
          : <label style={lab}>Reason (optional)<input data-testid="qd-reason" style={inp} maxLength={100} value={f.reason_code} onChange={set('reason_code')} placeholder="e.g. Worn tool" /></label>}
        <label style={lab}>Defect count<input autoComplete="off" data-testid="qd-count" style={inp} type="number" min="1" step="1" value={f.defect_count} onChange={set('defect_count')} /></label>
        <label style={lab}>Disposition<select data-testid="qd-disposition" style={inp} value={f.disposition} onChange={set('disposition')}>{DISPOSITIONS.map(w => <option key={w}>{w}</option>)}</select></label>
        <label style={lab}>Unit cost (optional)<input autoComplete="off" data-testid="qd-cost" style={inp} type="number" min="0" step="any" value={f.unit_cost} onChange={set('unit_cost')} /></label>
        <label style={lab}>Work order<input data-testid="qd-wo" style={inp} value={f.work_order} onChange={set('work_order')} /></label>
      </div>
      <label style={{ ...lab, marginBottom: 10 }}>Note (optional)<input data-testid="qd-note" style={inp} maxLength={500} value={f.note} onChange={set('note')} /></label>
      <BusyButton type="submit" data-testid="qd-save" className="btn btn-primary">Save defect</BusyButton>
      {msg && <span role="alert" data-testid={msg.ok ? 'qd-saved' : 'qd-refused'} style={{ marginLeft: 12, fontSize: 12, color: msg.ok ? '#34d399' : '#fca5a5' }}>{msg.text}</span>}
    </form>
  );
}
