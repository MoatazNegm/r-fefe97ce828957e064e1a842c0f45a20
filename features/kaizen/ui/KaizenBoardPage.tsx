
import React from 'react';
import { useApp } from '@app/AppContext';
import { useCommonUi } from '@app/useCommonUi';
import { TableSearchBox } from '@shared/TableSearchBox';
import { KAIZEN_READ, KaizenIdeaActions, KaizenIdeaForm, KaizenPage } from './Kaizen';

export function KaizenBoardPage() {
  const {
    activeLine, activeSite, authFetch, currentUser, isManagerRole, kaizenData, masterData, mgrLines, mgrSites,
    refreshSoon, setTableSearches, tableSearches,
  } = useApp();
  const { getProcessedTableData } = useCommonUi();


  const kaizenScope = (): { site: string; line: string } => {
    let site = isManagerRole && mgrSites.length === 1 ? mgrSites[0] : activeSite;
    const raw = isManagerRole && mgrLines.length === 1 ? mgrLines[0] : activeLine;

    if (isManagerRole && mgrLines.length === 1 && mgrSites.length !== 1 && raw && !/^all/i.test(raw)) {
      const own = (masterData.lines || []).filter((l: any) => l.name === raw || String(l.name).startsWith(raw + ' - '));
      const plants = Array.from(new Set(own.map((l: any) => l.site_name)));
      if (plants.length === 1) site = plants[0] as string;
    }
    if (!raw || /^all/i.test(raw)) return { site, line: raw };
    const ls = (masterData.lines || []).filter((l: any) => !site || l.site_name === site);
    if (ls.some((l: any) => l.name === raw)) return { site, line: raw };
    const m = ls.find((l: any) => String(l.name).startsWith(raw + ' - '));
    return { site, line: m ? m.name : raw };
  };
  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: '800', color: '#fff' }}>Kaizen Projects</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
          Kaizen project plans on a Kanban board (Plan, Do, Check, Act, Done), the tasks of each stage as Kaizen SOPs with progress comments, and the frontline idea pipeline.
        </p>
      </div>
      {currentUser && KAIZEN_READ.includes(currentUser.role) && <KaizenPage authFetch={authFetch} role={currentUser.role} site={kaizenScope().site} line={kaizenScope().line} user={currentUser.username} />} {}
      {currentUser && ['Machine Operator', 'Maintenance Technician', 'Supervisor', 'Continuous Improvement Lead', 'Plant Manager'].includes(currentUser.role) && <KaizenIdeaForm authFetch={authFetch} site={activeSite} line={activeLine} onSaved={() => refreshSoon(0)} />} {}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px', marginBottom: '24px' }}>
        <div
          className="metric-box"
          data-balloon-title="Verified Annual Run-Rate Savings"
          data-balloon-category="Continuous Improvement ROI"
          data-balloon-formula="∑ (Verified Hard & Soft Cost Reductions)"
          data-balloon-desc="Direct financial savings audited and approved by industrial engineering and plant finance from implemented shopfloor Kaizens."
        >
          <span className="metric-title">Verified Annual Run-Rate Savings</span>
          <span className="metric-val mono" style={{ color: '#10b981' }}>{}{kaizenData?.metrics?.verified_annual_savings !== undefined ? '$' + Number(kaizenData.metrics.verified_annual_savings).toLocaleString() : '-'}</span>
          <span className="metric-sub">From Implemented Kaizens</span>
        </div>
        <div
          className="metric-box"
          data-balloon-title="Implemented Kaizen Countermeasures"
          data-balloon-category="Frontline Engagement"
          data-balloon-desc="Completed and validated continuous improvement initiatives submitted by operators and cross-functional teams."
        >
          <span className="metric-title">Implemented Improvements</span>
          <span className="metric-val mono" style={{ color: '#a78bfa' }}>{kaizenData?.metrics?.implemented_count ?? '-'}</span>
          <span className="metric-sub">Active On Shop Floor</span>
        </div>
      </div>

      {(() => {
        const processed = getProcessedTableData(kaizenData?.kaizen_ideas, 'kaizen');
        return (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0 }}>Kaizen Idea Pipeline</h3>
              <TableSearchBox searches={tableSearches} setSearches={setTableSearches}
                tableKey="kaizen"
                placeholder="Search idea, zone, team..."
                totalCount={kaizenData?.kaizen_ideas?.length || 0}
                filteredCount={processed.length}
              />
            </div>
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Area &amp; Zone</th>
                    <th>Submitter Team</th>
                    <th>Annual Financial Impact</th>
                    <th style={{ textAlign: 'right' }}>Implementation Status</th>
                  </tr>
                </thead>
                <tbody>
                  {processed.length > 0 ? (
                    processed.map((k: any) => (
                      <React.Fragment key={k.id}>
                        {}
                        <tr
                          style={{
                            borderLeft: k.status === 'Implemented' ? '4px solid #10b981' : '4px solid #3b82f6',
                            background: 'rgba(30, 41, 59, 0.75)',
                            borderTop: '2px solid rgba(255, 255, 255, 0.12)'
                          }}
                        >
                          <td colSpan={4} style={{ padding: '12px 16px 8px 16px', borderBottom: 'none' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '6px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span className="mono" style={{ fontWeight: 800, color: '#93c5fd', background: 'rgba(96, 165, 250, 0.15)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px' }}>
                                  KAIZEN-{k.id}
                                </span>
                                <span style={{ fontWeight: 700, color: '#fff', fontSize: '14px' }}>
                                  💡 {k.title}
                                </span>
                              </div>
                              <span className={`badge ${k.status === 'Implemented' ? 'badge-success' : 'badge-warning'}`}>
                                {k.status}
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(0, 0, 0, 0.25)', padding: '8px 12px', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                              <div style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: '1.5' }}>
                                <span style={{ color: '#f87171', fontWeight: 600 }}>Problem Statement &amp; Waste: </span>
                                {k.problem_statement}
                              </div>
                              <div style={{ fontSize: '13px', color: '#93c5fd', lineHeight: '1.5', marginTop: '2px' }}>
                                <span style={{ color: '#34d399', fontWeight: 600 }}>Proposed Kaizen Solution: </span>
                                {k.proposed_solution}
                              </div>
                            </div>
                          </td>
                        </tr>

                        {}
                        <tr
                          style={{
                            borderLeft: k.status === 'Implemented' ? '4px solid #10b981' : '4px solid #3b82f6',
                            background: 'rgba(30, 41, 59, 0.4)',
                            borderBottom: '2px solid rgba(255, 255, 255, 0.12)'
                          }}
                        >
                          <td>
                            <div style={{ fontWeight: 600, color: '#fff' }}>{k.area_zone}</div>
                          </td>
                          <td>
                            <span className="badge badge-info">{k.submitter}</span>
                          </td>
                          <td className="mono" style={{ color: '#34d399', fontWeight: '700', fontSize: '13px' }}>
                            ${(k.actual_annual_savings || k.estimated_annual_savings).toLocaleString()} <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>/ year</span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <span data-testid={`ki-status-${k.id}`} className={`badge ${k.status === 'Implemented' || k.status === 'Verified' ? 'badge-success' : k.status === 'Rejected' ? 'badge-danger' : 'badge-warning'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {k.status }
                            </span>
                            <KaizenIdeaActions authFetch={authFetch} idea={k} role={currentUser?.role} onDone={() => refreshSoon(0)} />
                          </td>
                        </tr>
                      </React.Fragment>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        {tableSearches['kaizen'] ? `No Kaizen ideas matching "${tableSearches['kaizen']}" found.` : 'No Kaizen ideas registered.'}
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
