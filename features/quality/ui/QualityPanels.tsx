
import { useCallback, useEffect, useState } from 'react';
import BusyButton from '@shared/BusyButton';
import { useDataTick, usePoll } from '@shared/netHealth';
import { type AF, API, card, errText, inp, jsonInit, td, th } from '@shared/panelKit';

export function QualityHoldBanner({ authFetch, role }: { authFetch: AF; role: string }) {
  const [alerts, setAlerts] = useState<any[]>([]);
  const ok = role === 'Supervisor' || role === 'Plant Manager';

  usePoll(async () => {
    if (!ok) return;
    {
      try {
        const r = await authFetch(`${API}/quality/alerts`);
        if (!r.ok) return;
        const l = await r.json();
        if (l.length) {
          setAlerts(a => a.concat(l));
          try { const C: any = (window as any).AudioContext || (window as any).webkitAudioContext; const c = new C(); const o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 660; o.start(); o.stop(c.currentTime + 0.4); } catch (e) {  }
        }
      } catch (e) {  }
    }
  }, 20000, { enabled: ok });
  if (!alerts.length) return null;
  return (
    <div role="alert" data-testid="quality-hold-banner" style={{ background: '#7f1d1d', color: '#fff', padding: '10px 14px', borderRadius: 8, margin: '8px 0' }}>
      {alerts.map(h => <div key={h.hold_id}>Quality hold {h.hold_id}: {h.line} {h.product}, defect rate {h.defect_rate} % over threshold {h.threshold} %, {h.work_order_text}, {h.lot_text}.</div>)}
      <button type="button" onClick={() => setAlerts([])} style={{ marginTop: 6 }}>Dismiss</button>
    </div>
  );
}

export function QualityPanel({ authFetch, role }: { authFetch: AF; role: string }) {
  const [holds, setHolds] = useState<any[]>([]);
  const [rep, setRep] = useState<any>(null);
  const [q, setQ] = useState({ lot: '', work_order: '' });
  const [res, setRes] = useState<any>(null);
  const [rel, setRel] = useState<any>({});
  const [msg, setMsg] = useState('');
  const can = role === 'Supervisor' || role === 'Plant Manager';
  const load = useCallback(async () => {
    const h = await authFetch(`${API}/quality/holds`); setHolds(h.ok ? await h.json() : []);
    const r = await authFetch(`${API}/quality/report`); setRep(r.ok ? await r.json() : null);
  }, [authFetch]);
  const tick = useDataTick();
  useEffect(() => { load().catch(() => {}); }, [load, tick]);
  const search = async () => {
    const p = new URLSearchParams(); if (q.lot) p.set('lot', q.lot); if (q.work_order) p.set('work_order', q.work_order);
    const r = await authFetch(`${API}/quality/trace?${p}`); setRes(r.ok ? await r.json() : { rows: [], message: await errText(r) });
  };
  const release = async (h: any) => {
    setMsg(''); const r = await authFetch(`${API}/quality/holds/${h.hold_id}/release`, jsonInit('POST', rel[h.hold_id] || {}));
    if (!r.ok) setMsg(await errText(r)); else { setMsg('Hold released.'); await load(); }
  };
  return (
    <div className="card" style={card} data-testid="quality-panel">
      <h3 style={{ marginTop: 0 }}>Quality holds and traceability</h3>
      {rep && <div style={{ fontSize: 13 }}>Holds opened {rep.holds_opened}, released {rep.holds_released}, open {rep.holds_open}; rejects in final records {rep.total_rejects}.</div>}
      {msg && <div style={{ marginTop: 8, fontSize: 13 }}>{msg}</div>}
      {holds.map(h => (
        <div key={h.hold_id} style={{ marginTop: 10, padding: 8, border: '1px solid #334155', borderRadius: 8, fontSize: 13 }}>
          <b>{h.hold_id}</b> {h.status}: {h.line} {h.product}, {h.work_order_text}, {h.lot_text}, slot {String(h.slot_start).slice(0, 16)}, {h.username}, rejects {h.rejects}, defect rate {h.defect_rate} % (threshold {h.threshold} %)
          {h.status === 'Released' && <div>Released by {h.released_by}: {h.disposition} - {h.release_note}</div>}
          {h.status === 'Open' && can && (
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <select aria-label="Disposition" style={inp} value={rel[h.hold_id]?.disposition || ''} onChange={e => setRel({ ...rel, [h.hold_id]: { ...rel[h.hold_id], disposition: e.target.value } })}>
                <option value="">Disposition...</option><option value="rework">Rework</option><option value="scrap">Scrap</option><option value="use_as_is">Use as is</option><option value="sort">Sort</option><option value="return_to_supplier">Return to supplier</option>
              </select>
              <input aria-label="Release note" style={{ ...inp, minWidth: 220 }} placeholder="Note (mandatory)" value={rel[h.hold_id]?.note || ''} onChange={e => setRel({ ...rel, [h.hold_id]: { ...rel[h.hold_id], note: e.target.value } })} />
              <BusyButton type="button" className="btn btn-outline zqapp-ms-btn" onClick={() => release(h)}>Release hold</BusyButton>
            </div>
          )}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <input autoComplete="off" aria-label="Search lot" style={inp} placeholder="Lot" value={q.lot} onChange={e => setQ({ ...q, lot: e.target.value })} />
        <input autoComplete="off" aria-label="Search work order" style={inp} placeholder="Work order" value={q.work_order} onChange={e => setQ({ ...q, work_order: e.target.value })} />
        <BusyButton type="button" className="btn btn-outline zqapp-ms-btn" disabled={!q.lot && !q.work_order} onClick={search}>Trace</BusyButton>
      </div>
      {res && (res.rows.length === 0 ? <div style={{ marginTop: 8 }}>{res.message || 'Nothing found.'}</div> : (
        <table style={{ marginTop: 8, width: '100%', fontSize: 13 }}><thead><tr><th style={th}>Slot</th><th style={th}>Line</th><th style={th}>Product</th><th style={th}>Work order</th><th style={th}>Lot</th><th style={th}>User</th><th style={th}>Rejects</th></tr></thead>
          <tbody>{res.rows.map((r: any) => <tr key={r.id}><td style={td}>{String(r.slot_start).slice(0, 16)}</td><td style={td}>{r.line}</td><td style={td}>{r.product}</td><td style={td}>{r.work_order || '-'}</td><td style={td}>{r.lot || '-'}</td><td style={td}>{r.username}</td><td style={td}>{r.rejects}</td></tr>)}
            <tr><td style={td} colSpan={6}><b>Total rejects</b></td><td style={td}><b>{res.total_rejects}</b></td></tr></tbody></table>
      ))}
    </div>
  );
}

export function QualityThresholdAdmin({ authFetch }: { authFetch: AF }) {
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ site: '', line: '', product: '', pct: '' });
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => { const r = await authFetch(`${API}/config/ms/quality-thresholds`); setRows(r.ok ? await r.json() : []); }, [authFetch]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    const r = await authFetch(`${API}/config/ms/quality-threshold`, jsonInit('PUT', { ...f, pct: Number(f.pct) }));
    setMsg(r.ok ? 'Threshold saved.' : await errText(r)); if (r.ok) await load();
  };
  return (
    <div className="card" style={card} data-testid="quality-threshold-admin">
      <h3 style={{ marginTop: 0 }}>Defect-rate threshold</h3>
      <p style={{ fontSize: 12, color: '#94a3b8' }}>A final record with a defect rate strictly above the threshold opens a quality hold. Plant, plant + line, or plant + line + product (the most specific wins).</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input aria-label="Plant" style={inp} placeholder="Plant" value={f.site} onChange={e => setF({ ...f, site: e.target.value })} />
        <input aria-label="Line" style={inp} placeholder="Line (optional)" value={f.line} onChange={e => setF({ ...f, line: e.target.value })} />
        <input aria-label="Product" style={inp} placeholder="Product (optional)" value={f.product} onChange={e => setF({ ...f, product: e.target.value })} />
        <input autoComplete="off" aria-label="Threshold percent" style={{ ...inp, width: 90 }} type="number" step="0.01" placeholder="%" value={f.pct} onChange={e => setF({ ...f, pct: e.target.value })} />
        <BusyButton type="button" className="btn btn-outline zqapp-ms-btn" disabled={!f.site || f.pct === ''} onClick={save}>Save</BusyButton>
      </div>
      {msg && <div style={{ marginTop: 8, fontSize: 13 }}>{msg}</div>}
      <table style={{ marginTop: 8, fontSize: 13 }}><tbody>{rows.map((r, i) => <tr key={i}><td style={td}>{r.site}</td><td style={td}>{r.line || 'all lines'}</td><td style={td}>{r.product || 'all products'}</td><td style={td}>{r.pct} %</td><td style={td}>{r.set_by}</td></tr>)}</tbody></table>
    </div>
  );
}
