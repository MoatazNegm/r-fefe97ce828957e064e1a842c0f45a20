
import React from 'react';
import { useApp } from '@app/AppContext';
import { useCommonUi } from '@app/useCommonUi';
import { BusyButton } from '@shared/BusyButton';
import { lineHitC, textHasLineC } from '@shared/lines';
import { LoadingSpinner } from '@shared/LoadingSpinner';
import { TableSearchBox } from '@shared/TableSearchBox';
import { DowntimeEntryForm } from './DowntimeEntryForm';
import { DowntimeSummaryBar } from './DowntimeSummaryBar';

export function DowntimePage() {
  const {
    activeLine, activeProduct, activeSite, authFetch, currentUser, downtimeEvents, downtimeLimitRef, downtimePareto,
    downtimeTotal, pushToast, ready, refreshAllData, refreshSoon, scopeRef, selectedLines, setTableSearches,
    tableSearches, userRole,
  } = useApp();
  const { getProcessedTableData } = useCommonUi();
  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: '800', color: '#fff' }}>Downtime & 8-Wastes Event Logger</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
          Pareto loss analysis categorized by Lean 8 Wastes with midnight-rollover modulo calculations.
        </p>
      </div>

      {currentUser && <DowntimeEntryForm authFetch={authFetch} role={currentUser.role} site={activeSite} line={activeLine} product={activeProduct} onSaved={() => refreshSoon(0)} />}
      {currentUser && <DowntimeSummaryBar authFetch={authFetch} scopeQs={scopeRef.current.qs} />}
      <div className="card" style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px', color: '#fff' }}>Downtime Reason Pareto</h3>
        {!ready('production') && <LoadingSpinner />}
        {ready('production') && downtimePareto.length === 0 && (
          <div data-testid="pareto-empty" style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '8px 0' }}>No downtime events in the selection yet, so there is no Pareto.</div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px' }}>
          {(ready('production') ? downtimePareto : []).slice(0, 5).map((d: any, i: number) => (
            <div
              key={i}
              style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderTop: '3px solid #ef4444' }}
              data-balloon-title={`Downtime Loss: ${d.reason_code}`}
              data-balloon-category={`Lean Waste: ${d.waste_category}`}
              data-balloon-formula="Sum(Duration Minutes) per Reason Code"
              data-balloon-benchmark="Pareto Principle: 20% causes = 80% losses"
              data-balloon-desc={`Cumulative unplanned downtime of ${d.total_duration} minutes logged under ${d.waste_category} waste. Immediate candidate for Root Cause Analysis.`}
            >
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '4px' }}>{d.reason_code}</div>
              <div style={{ fontSize: '20px', fontWeight: '800', color: '#f87171' }} className="mono">{d.total_duration} min</div>
              <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>Waste: {d.waste_category}</div>
            </div>
          ))}
        </div>
      </div>

      {(() => {
        const filteredDt = !ready('production') ? [] : (currentUser?.role || userRole) === 'Supervisor'
          ? downtimeEvents.filter(d => selectedLines.some((l: string) => lineHitC(d.line, l) || textHasLineC(d.line, l)))
          : downtimeEvents;
        const processed = getProcessedTableData(filteredDt, 'downtime');
        return (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0 }}>Recent Downtime Incidents</h3>
                {(currentUser?.role || userRole) === 'Supervisor' && (
                  <span className="badge badge-info" style={{ fontSize: '11px' }}>
                    Lines: {selectedLines.join(', ')}
                  </span>
                )}
              </div>
              <TableSearchBox searches={tableSearches} setSearches={setTableSearches}
                tableKey="downtime"
                placeholder="Search event, reason, waste..."
                totalCount={filteredDt.length}
                filteredCount={processed.length}
              />
            </div>
            {}
            {ready('production') && downtimeTotal !== null && downtimeTotal > downtimeEvents.length && (
              <div data-testid="dt-list-cut" role="status" style={{ fontSize: '12px', color: '#fbbf24', marginBottom: '10px', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span>Showing the latest {downtimeEvents.length} of {downtimeTotal} downtime events in your selection.</span>
                {downtimeLimitRef.current < 500 && (
                  <BusyButton type="button" className="btn btn-outline" data-testid="dt-list-more" style={{ fontSize: '12px', padding: '4px 10px' }}
                    onClick={async () => { downtimeLimitRef.current = 500; await refreshAllData(); }}>Show up to 500</BusyButton>)}
              </div>
            )}
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Shift</th>
                    <th>Line &amp; Workstation</th>
                    <th>Waste Category</th>
                    <th>Timeline (Start &rarr; End)</th>
                    <th>Duration</th>
                    <th style={{ textAlign: 'right' }}>Root Cause Verified?</th>
                  </tr>
                </thead>
                <tbody>
                  {processed.length > 0 ? (
                    processed.map(d => (
                      <React.Fragment key={d.id}>
                        {}
                        <tr
                          style={{
                            borderLeft: d.planned_unplanned === 'Unplanned' ? '4px solid #ef4444' : '4px solid #3b82f6',
                            background: 'rgba(30, 41, 59, 0.75)',
                            borderTop: '2px solid rgba(255, 255, 255, 0.12)'
                          }}
                        >
                          <td colSpan={6} style={{ padding: '12px 16px 8px 16px', borderBottom: 'none' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '6px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span className="mono" style={{ fontWeight: 800, color: '#93c5fd', background: 'rgba(96, 165, 250, 0.15)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px' }}>
                                  {d.event_id}
                                </span>
                                <span style={{ fontWeight: 700, color: '#fff', fontSize: '14px' }}>
                                  {d.reason_code}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span className={`badge ${d.planned_unplanned === 'Unplanned' ? 'badge-danger' : 'badge-info'}`}>
                                  {d.planned_unplanned} Downtime
                                </span>
                              </div>
                            </div>
                            <div style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: '1.5', background: 'rgba(0, 0, 0, 0.25)', padding: '8px 12px', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                              <span style={{ color: '#93c5fd', fontWeight: 600 }}>Action Taken &amp; Immediate Countermeasure: </span>
                              {d.action_taken || 'No operational containment notes logged.'}
                              <div data-testid="downtime-logged-by" style={{ marginTop: '4px', fontSize: '12px', color: 'var(--text-dim)' }}>Logged by: <span className="mono">{d.logged_by || (d.source === 'andon' ? 'andon (automatic)' : 'not available')}</span></div>
                            </div>
                          </td>
                        </tr>

                        {}
                        <tr
                          style={{
                            borderLeft: d.planned_unplanned === 'Unplanned' ? '4px solid #ef4444' : '4px solid #3b82f6',
                            background: 'rgba(30, 41, 59, 0.4)',
                            borderBottom: '2px solid rgba(255, 255, 255, 0.12)'
                          }}
                        >
                          <td>
                            <span className="badge badge-info">{d.shift}</span>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, color: '#fff' }}>{d.line}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Station: {d.workstation}</div>
                          </td>
                          <td>
                            <span className="badge badge-warning">{d.waste_category}</span>
                          </td>
                          <td className="mono" style={{ fontSize: '12px' }}>
                            {d.start_time} &rarr; {d.end_time}
                          </td>
                          <td className="mono" style={{ fontWeight: 700, color: '#f87171' }}>
                            {d.duration_min}m
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <span className={`badge ${d.verified_cause === 'Yes' ? 'badge-success' : 'badge-danger'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {d.verified_cause === 'Yes' ? '✔ Verified Root Cause' : '✖ Unverified Root Cause'}
                            </span>
                            {}
                            {currentUser && ['Supervisor', 'Continuous Improvement Lead', 'Plant Manager', 'Admin'].includes(currentUser.role) && d.id && (
                              <BusyButton type="button" className="btn btn-outline" data-testid={`dt-verify-${d.id}`}
                                aria-label={`${d.verified_cause === 'Yes' ? 'Undo verification of' : 'Verify'} the cause of downtime ${d.event_id || d.id}`}
                                style={{ marginLeft: 6, padding: '2px 8px', fontSize: 11 }}
                                onClick={async () => {
                                  const r = await authFetch(`/api/downtime/${d.id}/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ verified: d.verified_cause !== 'Yes' }) });
                                  if (r.ok) { pushToast({ key: 'dt-verify-' + d.id, kind: 'success', text: d.verified_cause === 'Yes' ? 'Cause set back to not verified.' : 'Cause verified.', testid: 'dt-verify-toast' }); refreshSoon(0); }
                                  else { const j = await r.json().catch(() => ({})); pushToast({ key: 'dt-verify-' + d.id, kind: 'error', text: 'Not verified: ' + (j.error || ('HTTP ' + r.status)), testid: 'dt-verify-toast' }); }
                                }}>{d.verified_cause === 'Yes' ? 'Undo' : 'Verify'}</BusyButton>
                            )}
                          </td>
                        </tr>
                      </React.Fragment>
                    ))
                  ) : !ready('production') ? (

                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px' }}><LoadingSpinner /></td></tr>
                  ) : (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        {tableSearches['downtime'] ? `No downtime incidents matching "${tableSearches['downtime']}" found.` : 'No downtime incidents recorded.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
