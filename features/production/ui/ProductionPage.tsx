
import { AlertTriangle, CheckCircle2, CheckSquare, Clock, PlusCircle, TrendingUp } from 'lucide-react';
import React from 'react';
import { useApp } from '@app/AppContext';
import { useCommonUi } from '@app/useCommonUi';
import { useSopsActions } from '@features/sops/ui/useSopsActions';
import { API_BASE } from '@shared/api';
import { BusyButton } from '@shared/BusyButton';
import { downloadText, stampName, toCsv } from '@shared/csvExport';
import { DT24 } from '@shared/fmtTime';
import { pctNA } from '@shared/format';
import { lineHitC, textHasLineC } from '@shared/lines';
import { TableSearchBox } from '@shared/TableSearchBox';

export function ProductionPage() {
  const {
    activeLine, activeProduct, activeProductIdeal, activeSite, activeWindowEnd, activeWindowStart,
    allStagedList, authFetch, busyKeys, cadenceByLine, cadenceMinutes, cadenceOutsideShift,
    cadenceSecondsRemaining, cadenceWindowOpen, calcAvailability, calcOee, calcPerformance, calcQuality,
    calcThroughput, currentUser, formatCurrentDateTime, formatDateTimeDisplay, lc, lcEmpty, lcFilled, liveCalc,
    nextSlotStart, oeeBlockMsg, oeeBlocked, oeeDraftLine, oeeHintRow, oeeInput, oeeNoticeLines, plCorrectForm,
    plCorrectId, plCorrectMsg, plVersions, prodPostReason, prodReasonLine, productionLogs, productionWindowMins,
    qualityThresholds, ready, refreshAllData, runOnce, selectedLines, setPlCorrectForm, setPlCorrectId,
    setPlCorrectMsg, setPlVersions, setTableSearches, setTraceInfo, shiftSchedule, slotCap, slotLenMin,
    stagedNotification, stagedRecord, submitWindowRecord, tableSearches, traceInfo, userRole, windowLoading,
  } = useApp();
  const { exportScopeLabel, getProcessedTableData } = useCommonUi();
  const { renderPriorityUrgencyDashboard } = useSopsActions();



  const hasEnteredDataInCurrentWindow = !!stagedRecord;




  const oeeTiles = (() => {
    const num = (v: any) => (v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
    const na = (why: string) => ({ text: 'not available', why });
    const ok = (text: string) => ({ text, why: null as string | null });
    const noIdeal = 'no ideal cycle for this product';
    const ld0 = { text: '-', why: null as string | null };
    if (windowLoading) return { source: 'loading', caption: 'Loading...', availability: ld0, performance: ld0, quality: ld0, oee: ld0, throughput: ld0 };
    if (!cadenceWindowOpen) {

      const ts = (p: any) => { const v = Date.parse(String(p.date || '').replace(' ', 'T')); return Number.isFinite(v) ? v : 0; };
      const rec: any = (productionLogs || []).filter((p: any) => p && p.product === activeProduct && lineHitC(p.line, activeLine) && (!p.site || !activeSite || lineHitC(p.site, activeSite)))
        .reduce((best: any, p: any) => (!best || ts(p) > ts(best) ? p : best), null);
      const recWhen = rec ? String(rec.date || '').replace('T', ' ').slice(0, 16) : '';
      if (!rec && !ready('production')) {


        const ld = { text: '-', why: null as string | null };
        return { source: 'loading', caption: 'Loading...', availability: ld, performance: ld, quality: ld, oee: ld, throughput: ld };
      }
      if (!rec) {
        const why = 'window closed, no closed record yet for this product';
        return { source: 'none', caption: why, availability: na(why), performance: na(activeProductIdeal === null ? noIdeal : why), quality: na(why), oee: na(activeProductIdeal === null ? noIdeal : why), throughput: na(why) };
      }
      if (rec.work_order === 'MISSED-WINDOW') {
        const why = 'last window missed, no record (counts as zero)';
        return { source: 'missed', caption: `${why} (${recWhen})`, availability: na(why), performance: na(why), quality: na(why), oee: na(why), throughput: na(why) };
      }
      const speedNA = !!rec.speed_not_available || num(rec.performance) === null;
      const a = num(rec.availability), q = num(rec.quality), p = speedNA ? null : num(rec.performance), o = speedNA ? null : num(rec.oee), t = num(rec.throughput);
      return {
        source: 'record', caption: `last closed record ${recWhen}`,
        availability: a === null ? na('no availability in the last record') : ok(pctNA(a)),
        performance: p === null ? na(noIdeal) : ok(pctNA(p)),
        quality: q === null ? na('no quality in the last record') : ok(pctNA(q)),
        oee: o === null ? na(noIdeal) : ok(pctNA(o)),
        throughput: t === null ? na('no throughput in the last record') : ok(`${t.toFixed(0)} u/hr`)
      };
    }
    const enter = 'enter planned, run, total and good';
    const aWhy = !lcFilled ? enter : (lc.planned > 0 ? null : 'planned time is 0');
    const pWhy = activeProductIdeal === null ? noIdeal : (!lcFilled ? enter : ((lc.run * 60) > 0 ? null : 'run time is 0'));
    const qWhy = !lcFilled ? enter : (lc.total > 0 ? null : 'total output is 0');
    const tWhy = !lcFilled ? enter : ((lc.run / 60) > 0 ? null : 'run time is 0');
    return {
      source: 'live', caption: null as string | null,
      availability: aWhy || calcAvailability === null ? na(aWhy || enter) : ok(pctNA(calcAvailability)),
      performance: pWhy || calcPerformance === null ? na(pWhy || enter) : ok(pctNA(calcPerformance)),
      quality: qWhy || calcQuality === null ? na(qWhy || enter) : ok(pctNA(calcQuality)),
      oee: calcOee === null ? na(pWhy || aWhy || qWhy || enter) : ok(pctNA(calcOee)),
      throughput: tWhy ? na(tWhy) : ok(`${calcThroughput.toFixed(0)} u/hr`)
    };
  })();
  const togglePlVersions = (id: number) => runOnce(`plversions:${id}`, () => togglePlVersionsNow(id));
  const togglePlVersionsNow = async (id: number) => {
    if (plVersions[id]) { setPlVersions(v => { const n = { ...v }; delete n[id]; return n; }); return; }
    try {
      const r = await authFetch(`${API_BASE}/production-logs/${id}/versions`);
      const j = await r.json().catch(() => ({}));
      setPlVersions(v => ({ ...v, [id]: Array.isArray(j?.versions) ? j.versions : [] }));
    } catch { setPlVersions(v => ({ ...v, [id]: [] })); }
  };


  const submitPlCorrection = (id: number) => runOnce(`plcorrect:${id}`, () => submitPlCorrectionNow(id));
  const submitPlCorrectionNow = async (id: number) => {
    const body: any = { reason: plCorrectForm.reason };
    for (const k of ['planned_production_time', 'run_time', 'total_output', 'good_output'] as const) if (plCorrectForm[k] !== '') body[k] = Number(plCorrectForm[k]);
    try {
      const r = await authFetch(`${API_BASE}/production-logs/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setPlCorrectMsg({ id, ok: true, text: `Correction saved as version ${j?.version ?? ''}.` });
        setPlCorrectId(null);
        setPlVersions(v => { const n = { ...v }; delete n[id]; return n; });
        refreshAllData();
      } else setPlCorrectMsg({ id, ok: false, text: j?.error || j?.message || `Correction refused (${r.status}).` });
    } catch { setPlCorrectMsg({ id, ok: false, text: 'Correction could not be sent.' }); }
  };

  const traceRequiredFor = (site: any, line: any, product: any) => qualityThresholds.some((t: any) => String(t.site || '') === String(site || '') && (!t.line || lineHitC(t.line, line)) && (!t.product || t.product === product));
  const traceRequired = traceRequiredFor(activeSite, activeLine, activeProduct);
  return (
    <div>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '800', color: '#fff' }}>Production Log & Real-Time OEE Entry</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
            Cadenced shopfloor entry running literal customer Zqsheet formulas without synthetic clamping.
          </p>
        </div>

        {}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}
            data-balloon-title="Production Entry Cadence Window"
            data-balloon-category="Operational Cadence"
            data-balloon-desc={`Production entries are scoped every ${cadenceMinutes || 30} minutes. Data remains open for adjustments until the window expires.`}
          >
            <Clock size={16} color="#60a5fa" />
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700 }}>
                CADENCE WINDOW{cadenceOutsideShift ? '' : <>: {activeWindowStart || '08:00'} &ndash; {activeWindowEnd || '08:30'}</>}
              </div>
              <div className="mono" style={{ fontSize: '14px', fontWeight: 800, color: cadenceSecondsRemaining < 120 ? '#f87171' : cadenceSecondsRemaining < 300 ? '#fbbf24' : '#34d399' }}>
                {cadenceOutsideShift ? <span data-testid="outside-shift-note">Outside the scheduled shift - no window open</span> : windowLoading ? 'Loading...' : cadenceWindowOpen ? `${Math.floor(cadenceSecondsRemaining / 60)}m ${String(cadenceSecondsRemaining % 60).padStart(2, '0')}s remaining` : `Window closed - next slot ${nextSlotStart} in ${Math.floor(cadenceSecondsRemaining / 60)}m ${String(cadenceSecondsRemaining % 60).padStart(2, '0')}s`}
              </div>
            </div>
          </div>
        </div>
      </div>

      {}
      {(() => {
        const activeLineCadence = slotLenMin || cadenceByLine[activeLine] || cadenceMinutes || 30;
        const cadSecTotal = (cadenceWindowOpen ? Math.min(productionWindowMins > 0 ? productionWindowMins : 5, activeLineCadence) : activeLineCadence) * 60;
        const ratio = cadenceSecondsRemaining / (cadSecTotal > 0 ? cadSecTotal : 1800);
        let urgencyColor = '#10b981';
        let urgencyText = `Active entry window open (${activeLineCadence}m cadence). Please enter cycle figures for the current window.`;
        let borderBoxClass = '';

        if (cadenceOutsideShift) {
          urgencyColor = '#f59e0b';
          urgencyText = 'Outside the scheduled shift: this line does not run now, so no entry window is open and the form is disabled.';
        } else if (windowLoading) {
          urgencyColor = '#f59e0b';
          urgencyText = 'Loading the entry window...';
        } else if (!cadenceWindowOpen) {
          urgencyColor = '#f59e0b';
          urgencyText = `Entry window closed (${activeWindowStart} - ${activeWindowEnd}). The next slot opens at ${nextSlotStart}; the form is disabled until then.`;
        } else if (hasEnteredDataInCurrentWindow) {
          urgencyColor = '#10b981';
          urgencyText = `✓ Data entered for current window (${activeWindowStart} - ${activeWindowEnd}). You may edit values until window closes; current values will be committed upon expiration.`;
        } else if (ratio <= 0.05) {
          urgencyColor = '#dc2626';
          urgencyText = '⚠️ URGENT: Less than 1 minute remaining! Enter data now, or an empty missed-window record will be automatically logged.';
          borderBoxClass = 'flicker-alert';
        } else if (ratio <= 0.20) {
          urgencyColor = '#ef4444';
          urgencyText = 'Critical: Window deadline approaching. Enter production counts before window expiration.';
        } else if (ratio <= 0.50) {
          urgencyColor = '#f59e0b';
          urgencyText = 'Mid-window reminder: Pending cycle input for active production cadence.';
        }

        return (
          <div
            className={borderBoxClass}
            style={{
              padding: '12px 18px',
              borderRadius: '8px',
              background: `rgba(${urgencyColor === '#10b981' ? '16, 185, 129' : urgencyColor === '#f59e0b' ? '245, 158, 11' : '239, 68, 68'}, 0.12)`,
              border: `2px solid ${urgencyColor}`,
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '13px',

              color: (urgencyColor === '#dc2626' || urgencyColor === '#ef4444') ? 'var(--urgency-red-text)' : urgencyColor
            }}
            data-testid="urgency-banner"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <AlertTriangle size={18} />
              <span style={{ fontWeight: 600 }}>{urgencyText}</span>
            </div>
            {prodPostReason && (
              <span className="badge badge-info" data-testid="window-readonly-badge" style={{ fontWeight: 700 }}>
                Read-only view
              </span>
            )}
          </div>
        );
      })()}

      {}
      {(() => {
        const activeLineCadence = slotLenMin || cadenceByLine[activeLine] || cadenceMinutes || 30;
        const cadSecTotal = (cadenceWindowOpen ? Math.min(productionWindowMins > 0 ? productionWindowMins : 5, activeLineCadence) : activeLineCadence) * 60;
        const ratio = cadenceSecondsRemaining / (cadSecTotal > 0 ? cadSecTotal : 1800);
        let formBorder = '2px solid #10b981';
        let formClass = '';

        if (!hasEnteredDataInCurrentWindow) {
          if (ratio <= 0.05) {
            formBorder = '3px solid #dc2626';
            formClass = 'flicker-alert';
          } else if (ratio <= 0.20) {
            formBorder = '2px solid #ef4444';
          } else if (ratio <= 0.50) {
            formBorder = '2px solid #f59e0b';
          } else {
            formBorder = '2px solid #10b981';
          }
        }

        return (
          <div className={`card ${formClass}`} style={{ marginBottom: '24px', border: formBorder, transition: 'border-color 0.4s' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#60a5fa', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <TrendingUp size={18} /> Live Formula Engine (Calculates as You Type &bull; Cadence: {activeLineCadence}m)
              </h3>
              {hasEnteredDataInCurrentWindow && (
                <span className="badge badge-success" style={{ fontSize: '11px' }}>
                  ✓ Submitted in this window
                </span>
              )}
            </div>

            {}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
              padding: '8px 14px',
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              borderRadius: '6px',
              marginBottom: '14px',
              fontSize: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Active Production Scope:</span>
                <span style={{ color: '#fff', fontWeight: '600' }}>🏭 Plant: <strong style={{ color: '#60a5fa' }}>{activeSite}</strong></span>
                <span style={{ color: '#fff', fontWeight: '600' }}>⚙️ Line: <strong style={{ color: '#34d399' }}>{activeLine}</strong></span>
                <span style={{ color: '#fff', fontWeight: '600' }}>📦 Product: <strong style={{ color: '#fbbf24' }}>{activeProduct}</strong> <span data-testid="scope-ideal-cycle" title="Read-only: set by the admin in the product master" style={{ color: 'var(--text-dim)', fontWeight: 500 }}>({activeProductIdeal !== null ? `ideal cycle: ${activeProductIdeal}` : 'ideal cycle: not set'})</span></span>
              </div>
              <span style={{ fontSize: '11px', color: '#93c5fd', fontStyle: 'italic' }}>
                Inputs &amp; formulas below directly apply to this Plant, Line &amp; Product
              </span>
            </div>

            {stagedNotification && (
              <div data-testid="window-record-msg" data-product={activeProduct} style={{ padding: '8px 12px', background: stagedNotification.startsWith('Not stored') ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)', border: `1px solid ${stagedNotification.startsWith('Not stored') ? '#ef4444' : '#10b981'}`, borderRadius: '6px', color: stagedNotification.startsWith('Not stored') ? '#fca5a5' : '#34d399', fontSize: '12px', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                {stagedNotification.startsWith('Not stored') ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                <span>{stagedNotification}</span>
              </div>
            )}

            <form
              onKeyDown={(e) => { if (e.repeat && e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault(); }}
              onSubmit={(e) => {
                e.preventDefault();
                if (prodPostReason) return;
                const stagedKey = `${activeSite}::${activeLine}::${activeProduct || 'SKU-PRO-01'}`;
                const staged = {
                  key: stagedKey,
                  planned: lcEmpty(liveCalc.planned) ? slotCap : Number(liveCalc.planned),
                  run: lcEmpty(liveCalc.run) ? '' : Number(liveCalc.run),
                  ideal: activeProductIdeal,
                  total: lcEmpty(liveCalc.total) ? '' : Number(liveCalc.total),
                  good: lcEmpty(liveCalc.good) ? '' : Number(liveCalc.good),
                  rejects: lcFilled ? Math.max(0, lc.total - lc.good) : '',
                  availability: calcAvailability,
                  performance: calcPerformance,
                  quality: calcQuality,
                  oee: calcOee,
                  throughput: calcThroughput,
                  site: activeSite,
                  line: activeLine,
                  product: activeProduct || 'SKU-PRO-01',
                  windowStart: activeWindowStart || '08:00',
                  windowEnd: activeWindowEnd || '08:30',
                  stagedAt: formatCurrentDateTime()
                };
                submitWindowRecord(staged);
              }}
              data-window-closed={cadenceWindowOpen ? undefined : 'true'}
              style={{ opacity: cadenceWindowOpen && !windowLoading ? 1 : 0.45, filter: cadenceWindowOpen && !windowLoading ? 'none' : 'grayscale(0.6)', cursor: cadenceWindowOpen && !windowLoading ? 'auto' : 'not-allowed', transition: 'opacity 0.3s', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '20px' }}
            >
            <fieldset data-testid="window-fieldset" disabled={windowLoading || !cadenceWindowOpen} style={{ display: 'contents', border: 0, margin: 0, padding: 0 }}>
              <div>
                <label htmlFor="oee-planned-input" style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: 'var(--text-muted)' }}>Planned Time (min, whole slot, max {slotCap}; not the time left)</label>
                {oeeInput('planned', { width: '100%' })}
              </div>
              <div>
                <label htmlFor="oee-run-input" style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: 'var(--text-muted)' }}>Run Time (min)</label>
                {oeeInput('run', { width: '100%' })}
              </div>
              <div>
                <label htmlFor="oee-total-input" style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: 'var(--text-muted)' }}>Total Output (units)</label>
                {oeeInput('total', { width: '100%' })}
              </div>
              <div>
                <label htmlFor="oee-good-input" style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: 'var(--text-muted)' }}>Good Output (units)</label>
                {oeeInput('good', { width: '100%' })}
              </div>
              <div>
                <label htmlFor="trace-work-order-input" style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: 'var(--text-muted)' }}>Work order ({traceRequired ? 'required: defect threshold set' : 'optional'})</label>
                <input id="trace-work-order-input" name="trace_work_order" autoComplete="off" data-testid="trace-work-order" maxLength={100} aria-required={traceRequired} value={traceInfo.work_order} onChange={e => setTraceInfo({ ...traceInfo, work_order: e.target.value })} style={{ width: '100%' }} />
              </div>
              <div>
                <label htmlFor="trace-lot-input" style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px', color: 'var(--text-muted)' }}>Lot ({traceRequired ? 'required: defect threshold set' : 'optional'})</label>
                <input id="trace-lot-input" name="trace_lot" autoComplete="off" data-testid="trace-lot" maxLength={100} aria-required={traceRequired} value={traceInfo.lot} onChange={e => setTraceInfo({ ...traceInfo, lot: e.target.value })} style={{ width: '100%' }} />
              </div>

              {oeeHintRow()}
              {prodReasonLine()}
              {oeeDraftLine()}{oeeNoticeLines()}
              <div style={{ gridColumn: 'span 4', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#93c5fd' }}>
                  <Clock size={16} style={{ color: '#60a5fa' }} />
                  <span>{cadenceOutsideShift ? null : <>Window: <strong>{activeWindowStart} - {activeWindowEnd}</strong> &bull; </>}{cadenceOutsideShift ? 'Outside the scheduled shift: no window is open' : windowLoading ? 'Loading the entry window...' : cadenceWindowOpen ? 'Edits open until the window closes' : `Window closed: the form opens at the next slot start (${nextSlotStart})`}</span>
                </div>
                  <BusyButton type="submit" data-testid="submit-window-record" disabled={!!prodPostReason || windowLoading || !cadenceWindowOpen || !!busyKeys.window || oeeBlocked} aria-disabled={!!prodPostReason || windowLoading || !cadenceWindowOpen || !!busyKeys.window || oeeBlocked} busy={!!busyKeys.window} title={prodPostReason ? prodPostReason : windowLoading ? 'Loading the entry window...' : !cadenceWindowOpen ? `Window closed: no record can be added until ${nextSlotStart}` : oeeBlocked ? oeeBlockMsg : undefined} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {busyKeys.window ? <>Submitting...</> : <><PlusCircle size={16} /> Submit Window Record</>}
                  </BusyButton>
              </div>
            </fieldset>
            </form>

            {allStagedList.length > 0 && (
              <div style={{ marginTop: '12px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>⚡ Submitted Records ({allStagedList.length} submitted in current window):</span>
                </div>
                {allStagedList.map((staged) => {
                  const isCurrent = staged.site === activeSite && staged.line === activeLine && staged.product === activeProduct;
                  return (
                    <div
                      key={staged.key}
                      style={{
                        padding: '10px 14px',
                        background: isCurrent ? 'rgba(59, 130, 246, 0.18)' : 'rgba(30, 41, 59, 0.7)',
                        border: isCurrent ? '1.5px solid #3b82f6' : '1px solid rgba(255, 255, 255, 0.1)',
                        borderRadius: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span className="badge" style={{ background: isCurrent ? '#2563eb' : '#475569', color: '#fff', fontWeight: '800', fontSize: '10px' }}>
                          {isCurrent ? '⚡ ACTIVE SELECTION' : 'SUBMITTED'}
                        </span>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#fff' }}>
                          🏭 {staged.site} &bull; ⚙️ {staged.line} &bull; 📦 <strong style={{ color: '#fbbf24' }}>{staged.product}</strong>
                        </span>
                        <span style={{ fontSize: '12px', color: '#cbd5e1' }}>
                          Planned: <strong>{staged.planned}m</strong> &bull; Run: <strong>{staged.run}m</strong> &bull; Good: <strong>{staged.good}u</strong> &bull; OEE: <strong style={{ color: '#34d399' }}>{pctNA(staged.oee)}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {}
            {oeeTiles.caption && (
              <div data-testid="tiles-caption" style={{ fontSize: '11px', color: 'var(--text-dim)', marginBottom: '6px' }}>
                Tiles: {oeeTiles.caption}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px', padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
              <div
                data-balloon-title="Reactive Availability Evaluation"
                data-balloon-category="Live Formula Engine"
                data-balloon-formula="Run Time / Planned Time"
                data-balloon-benchmark="Target: ≥ 90.0%"
                data-balloon-desc="Real-time evaluation of equipment availability uptime as operating minutes are adjusted."
              >
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: '700' }}>AVAILABILITY</div>
                <div style={{ fontSize: '22px', fontWeight: '800', color: '#60a5fa' }} className="mono">
                  <span data-testid="tile-availability" style={{ fontSize: oeeTiles.availability.why ? '14px' : undefined }}>{oeeTiles.availability.text}</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>= Run / Planned</div>
                {oeeTiles.availability.why && <div data-testid="tile-availability-reason" style={{ fontSize: '10px', color: '#fbbf24', marginTop: '2px' }}>{oeeTiles.availability.why}</div>}
              </div>
              <div
                data-balloon-title="Reactive Performance Evaluation"
                data-balloon-category="Live Formula Engine"
                data-balloon-formula="(Ideal Cycle × Total Output) / (Run Time × 60)"
                data-balloon-benchmark="Target: ≥ 95.0%"
                data-balloon-desc="Real-time evaluation of machine speed relative to rated design cycle. Values >100% indicate fast cycling."
              >
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: '700' }}>PERFORMANCE</div>
                <div style={{ fontSize: '22px', fontWeight: '800', color: (calcPerformance ?? 0) > 1.0 ? '#fbbf24' : '#34d399' }} className="mono">
                  <span data-testid="tile-performance" style={{ fontSize: oeeTiles.performance.why ? '14px' : undefined }}>{oeeTiles.performance.text}</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>= (Ideal × Total)/(Run×60)</div>
                {oeeTiles.performance.why && <div data-testid="tile-performance-reason" style={{ fontSize: '10px', color: '#fbbf24', marginTop: '2px' }}>{oeeTiles.performance.why}</div>}
                {oeeTiles.source === 'live' && (calcPerformance ?? 0) > 1.0 && (
                  <span className="badge badge-warning" style={{ marginTop: '4px', fontSize: '10px' }}>
                    Data-quality signal &gt;100%
                  </span>
                )}
              </div>
              <div
                data-balloon-title="Reactive Quality Rate"
                data-balloon-category="Live Formula Engine"
                data-balloon-formula="Good Output / Total Output"
                data-balloon-benchmark="Target: ≥ 99.0%"
                data-balloon-desc="Real-time first-pass yield reflecting reject units deducted from total manufactured output."
              >
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: '700' }}>QUALITY</div>
                <div style={{ fontSize: '22px', fontWeight: '800', color: '#a78bfa' }} className="mono">
                  <span data-testid="tile-quality" style={{ fontSize: oeeTiles.quality.why ? '14px' : undefined }}>{oeeTiles.quality.text}</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>= Good / Total</div>
                {oeeTiles.quality.why && <div data-testid="tile-quality-reason" style={{ fontSize: '10px', color: '#fbbf24', marginTop: '2px' }}>{oeeTiles.quality.why}</div>}
              </div>
              <div
                data-balloon-title="Reactive Overall OEE"
                data-balloon-category="Live Formula Engine"
                data-balloon-formula="Availability × Performance × Quality"
                data-balloon-benchmark="World-Class: ≥ 85.0%"
                data-balloon-desc="Instantaneous OEE evaluation showing compound impact of availability, speed, and quality adjustments."
              >
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: '700' }}>OEE</div>
                <div style={{ fontSize: '22px', fontWeight: '800', color: '#f59e0b' }} className="mono">
                  <span data-testid="tile-oee" style={{ fontSize: oeeTiles.oee.why ? '14px' : undefined }}>{oeeTiles.oee.text}</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>= A × P × Q</div>
                {oeeTiles.oee.why && <div data-testid="tile-oee-reason" style={{ fontSize: '10px', color: '#fbbf24', marginTop: '2px' }}>{oeeTiles.oee.why}</div>}
              </div>
              <div
                data-balloon-title="Hourly Production Throughput"
                data-balloon-category="Throughput Pacing"
                data-balloon-formula="Good Output / (Run Time / 60)"
                data-balloon-desc="Effective finished goods delivery rate per net operating run hour."
              >
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: '700' }}>THROUGHPUT</div>
                <div style={{ fontSize: '22px', fontWeight: '800', color: '#38bdf8' }} className="mono">
                  <span data-testid="tile-throughput" style={{ fontSize: oeeTiles.throughput.why ? '14px' : undefined }}>{oeeTiles.throughput.text}</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>= Good / Run Hours</div>
                {oeeTiles.throughput.why && <div data-testid="tile-throughput-reason" style={{ fontSize: '10px', color: '#fbbf24', marginTop: '2px' }}>{oeeTiles.throughput.why}</div>}
              </div>
            </div>
          </div>
        );
      })()}

      {}
      {(() => {
        const isSupervisor = (currentUser?.role || userRole) === 'Supervisor';
        const filteredLogs = isSupervisor
          ? productionLogs.filter(p => selectedLines.some((l: string) => lineHitC(p.line, l) || textHasLineC(p.line, l)))
          : productionLogs;
        const processed = getProcessedTableData(filteredLogs, 'production_logs');
        return (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0 }}>Historical Shift Records (Customer Workbook Parity)</h3>
              <BusyButton type="button" className="btn btn-outline no-print" data-testid="production-export" aria-label="Export the shown production records as CSV" disabled={!processed.length}
                onClick={() => {
                  const pref = ['date', 'shift', 'site', 'line', 'product', 'work_order', 'planned_production_time', 'run_time', 'ideal_cycle_time', 'total_output', 'good_output', 'rejects', 'availability', 'performance', 'quality', 'oee', 'throughput', 'status', 'operator_id'];
                  const cols = pref.filter(k => processed.some((r: any) => r && r[k] !== undefined));
                  downloadText(stampName('production-log', exportScopeLabel(), shiftSchedule?.site_tz), toCsv(cols, processed.map((r: any) => cols.map(k => r[k]))));
                }}>Export CSV</BusyButton>
              <TableSearchBox searches={tableSearches} setSearches={setTableSearches}
                tableKey="production_logs"
                placeholder="Search date, shift, order, OEE..."
                totalCount={productionLogs.length}
                filteredCount={processed.length}
              />
            </div>
            {allStagedList.length > 0 && (
              <div style={{
                padding: '10px 14px',
                background: 'linear-gradient(90deg, rgba(59, 130, 246, 0.22) 0%, rgba(37, 99, 235, 0.12) 100%)',
                border: '1px solid #3b82f6',
                borderRadius: '8px',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '14px' }}>⚡</span>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#60a5fa' }}>
                    SUBMITTED WINDOW RECORDS ({allStagedList.length} Submitted &bull; window closes at {activeWindowEnd || 'Window Close'})
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#cbd5e1' }}>
                  Products with no submission will automatically log empty missed-window entries.
                </div>
              </div>
            )}
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Shift</th>
                    <th>Line</th>
                    <th>Work Order</th>
                    <th>Product</th>
                    <th>Planned (m)</th>
                    <th>Run (m)</th>
                    <th>Ideal (s)</th>
                    <th>Total</th>
                    <th>Good</th>
                    <th>Rejects</th>
                    <th>Avail</th>
                    <th>Perf</th>
                    <th>Qual</th>
                    <th>OEE</th>
                    <th>Throughput</th>
                    <th>Recorded by</th>
                  </tr>
                </thead>
                <tbody>
                  {allStagedList.map((staged) => (
                    <tr
                      key={staged.key}
                      style={{
                        background: 'rgba(59, 130, 246, 0.18)',
                        borderLeft: '4px solid #3b82f6'
                      }}
                    >
                      <td className="mono" style={{ whiteSpace: 'nowrap', fontWeight: '700', color: '#60a5fa' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className="badge" style={{ background: '#2563eb', color: '#fff', fontSize: '10px', padding: '2px 6px', borderRadius: '4px', fontWeight: '800' }}>⚡ STAGED</span>
                          <span>{staged.stagedAt}{(staged as any).stagedBy ? ` (staged by ${(staged as any).stagedBy})` : ''}</span>
                        </div>
                      </td>
                      <td style={{ fontWeight: '600', color: '#93c5fd' }}>{shiftSchedule?.current_shift_name || 'Shift 1'}</td>
                      <td style={{ fontWeight: '600' }}>{staged.line}</td>
                      <td className="mono" style={{ color: '#93c5fd' }}>WO-CADENCE</td>
                      <td style={{ fontWeight: 700, color: '#fbbf24' }}>{staged.product}</td>
                      <td className="mono">{staged.planned}</td>
                      <td className="mono">{staged.run}</td>
                      <td className="mono">{staged.ideal ?? 'not available'}</td>
                      <td className="mono" style={{ fontWeight: '700' }}>{staged.total}</td>
                      <td className="mono" style={{ fontWeight: '700', color: '#34d399' }}>{staged.good}</td>
                      <td className="mono" style={{ color: staged.rejects > 0 ? '#f87171' : 'inherit' }}>{staged.rejects}</td>
                      <td className="mono">{pctNA(staged.availability)}</td>
                      <td className="mono">{pctNA(staged.performance)}</td>
                      <td className="mono">{pctNA(staged.quality)}</td>
                      <td>
                        <span className="badge badge-amber mono" style={{ border: '1px solid #f59e0b', fontWeight: '800' }}>
                          {pctNA(staged.oee)} (SUBMITTED)
                        </span>
                      </td>
                      <td className="mono" style={{ fontWeight: '700' }}>{staged.throughput}</td>
                      <td data-testid="prod-recorded-by">{(staged as any).stagedBy || currentUser?.username || ''}</td>
                    </tr>
                  ))}
                  {processed.length > 0 ? (
                    processed.map(p => (
                      <React.Fragment key={p.id}>
                      <tr data-testid="prod-history-row" data-log-id={p.id}>
                        <td className="mono" style={{ whiteSpace: 'nowrap', fontWeight: '600' }}>
                          {formatDateTimeDisplay(p.date, p.created_at)}
                          {p.corrected ? (
                            <span data-testid="prod-corrected-badge" className="badge badge-amber" style={{ marginLeft: '6px', fontSize: '10px' }}>Corrected (v{p.version})</span>
                          ) : null}
                          {p.late_entry ? (
                            <span data-testid="prod-late-entry-badge" className="badge badge-red" style={{ marginLeft: '6px', fontSize: '10px' }}>{p.late_entry_text || 'entered after the window'}</span>
                          ) : null}
                          <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                            {(p.corrected || p.late_entry) ? (
                              <BusyButton type="button" data-testid="prod-versions-toggle" className="btn btn-secondary" style={{ fontSize: '10px', padding: '2px 6px' }} onClick={() => togglePlVersions(p.id)}>
                                {plVersions[p.id] ? 'Hide versions' : 'Versions'}
                              </BusyButton>
                            ) : null}
                            {currentUser?.role === 'Supervisor' ? (
                              <BusyButton type="button" data-testid="prod-correct-open" className="btn btn-secondary" style={{ fontSize: '10px', padding: '2px 6px' }}
                                onClick={() => { setPlCorrectMsg(null); if (plCorrectId === p.id) { setPlCorrectId(null); return; } setPlCorrectId(p.id); setPlCorrectForm({ planned_production_time: String(p.planned_production_time ?? ''), run_time: String(p.run_time ?? ''), total_output: String(p.total_output ?? ''), good_output: String(p.good_output ?? ''), reason: '' }); }}>
                                Correct
                              </BusyButton>
                            ) : null}
                          </div>
                        </td>
                        <td>{p.shift}</td>
                        <td>{p.line}</td>
                        <td className="mono">{p.work_order}</td>
                        <td>{p.product}{(p as any).item_retired && <span className="badge" data-testid="prod-retired" style={{ marginInlineStart: '6px', opacity: 0.8 }}>Retired</span>}</td>
                        <td className="mono">{p.planned_production_time}</td>
                        <td className="mono">{p.run_time}</td>
                        <td className="mono">{p.ideal_cycle_time ?? 'not available'}</td>
                        <td className="mono">{p.total_output}</td>
                        <td className="mono">{p.good_output}</td>
                        <td className="mono" style={{ color: p.rejects > 0 ? '#f87171' : 'inherit' }}>{p.rejects}</td>
                        <td className="mono">{(p.availability * 100).toFixed(1)}%</td>
                        <td className="mono">{pctNA(p.performance)}</td>
                        <td className="mono">{(p.quality * 100).toFixed(1)}%</td>
                        <td><span className="badge badge-purple mono">{pctNA(p.oee)}</span></td>
                        <td className="mono">{p.throughput}</td>
                        <td data-testid="prod-recorded-by">{p.recorded_by || 'not available'}{(p as any).operator_inactive && <span className="badge" data-testid="prod-inactive" style={{ marginInlineStart: '6px', opacity: 0.8 }}>Inactive</span>}</td>
                      </tr>
                      {plCorrectMsg && plCorrectMsg.id === p.id ? (
                        <tr><td colSpan={17} data-testid="prod-correct-msg" role="status" style={{ color: plCorrectMsg.ok ? '#34d399' : '#f87171', fontSize: '12px' }}>{plCorrectMsg.text}</td></tr>
                      ) : null}
                      {plCorrectId === p.id ? (
                        <tr data-testid="prod-correct-form">
                          <td colSpan={17}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-end', fontSize: '12px' }}>
                              {([['planned_production_time', 'Planned time (min)'], ['run_time', 'Run time (min)'], ['total_output', 'Total output'], ['good_output', 'Good output']] as const).map(([k, lbl]) => (
                                <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                  {lbl}
                                  <input autoComplete="off" data-testid={`prod-correct-${k}`} type="number" step="any" min={0} value={plCorrectForm[k]} onChange={e => setPlCorrectForm(f => ({ ...f, [k]: e.target.value }))} style={{ width: '110px' }} />
                                </label>
                              ))}
                              <label style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: '1 1 220px' }}>
                                Reason (required)
                                <input data-testid="prod-correct-reason" type="text" maxLength={500} value={plCorrectForm.reason} onChange={e => setPlCorrectForm(f => ({ ...f, reason: e.target.value }))} />
                              </label>
                              <BusyButton type="button" data-testid="prod-correct-save" className="btn btn-primary" busy={!!busyKeys[`plcorrect:${p.id}`]} onClick={() => submitPlCorrection(p.id)}>Save correction</BusyButton>
                              <BusyButton type="button" data-testid="prod-correct-cancel" className="btn btn-secondary" disabled={!!busyKeys[`plcorrect:${p.id}`]} onClick={() => setPlCorrectId(null)}>Cancel</BusyButton>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                      {plVersions[p.id] ? (
                        <tr data-testid="prod-versions-panel">
                          <td colSpan={17}>
                            {plVersions[p.id].length === 0 ? <span style={{ fontSize: '12px' }}>No versions recorded.</span> : (
                              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                {plVersions[p.id].map((v: any) => (
                                  <div key={v.version} data-testid="prod-version-card" style={{ border: '1px solid var(--border-color, #334155)', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', minWidth: '170px' }}>
                                    <div style={{ fontWeight: 700 }}>Version {v.version} ({v.kind === 'original' ? 'original' : v.kind === 'late_entry' ? 'entered after the window' : 'correction'})</div>
                                    <div>Planned {v.planned_production_time} min, run {v.run_time} min</div>
                                    <div>Total {v.total_output}, good {v.good_output}, rejects {v.rejects}</div>
                                    <div>By {v.by_user || 'not available'} at {v.at ? new Date(v.at).toLocaleString([], DT24) : 'not available'}</div>
                                    {v.reason ? <div>Reason: {v.reason}</div> : null}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : null}
                      </React.Fragment>
                    ))
                  ) : !stagedRecord ? (
                    <tr>
                      <td colSpan={17} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        {tableSearches['production_logs'] ? `No shift records matching "${tableSearches['production_logs']}" found.` : 'No historical shift records logged.'}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {}
      <div style={{ marginTop: '32px' }}>
        <div style={{ fontSize: '16px', fontWeight: '800', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckSquare size={20} color="#ef4444" />
          <span>Immediate Action &amp; SOP Urgency Queue (Prioritized by Criticality)</span>
        </div>
        {renderPriorityUrgencyDashboard(false)}
      </div>
    </div>
  );
}
