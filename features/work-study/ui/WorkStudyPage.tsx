
import { useApp } from '@app/AppContext';
import { useCommonUi } from '@app/useCommonUi';
import { TableSearchBox } from '@shared/TableSearchBox';

export function WorkStudyPage() {
  const { setTableSearches, tableSearches, workStudyData } = useApp();
  const { getProcessedTableData } = useCommonUi();
  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: '800', color: '#fff' }}>Work Study & 4-Tier Motion Waste Analyzer</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
          Operator motion analysis breaking elements into 4 tiers with walking distance and waste flags.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
        <div
          className="metric-box"
          data-balloon-title="Value-Adding (VA) Share"
          data-balloon-category="Motion Tier 1"
          data-balloon-formula="(VA Seconds / Total Cycle Seconds) × 100"
          data-balloon-benchmark="Target: ≥ 60.0%"
          data-balloon-desc="Portion of operator cycle time directly transforming material into customer-purchased product (e.g. assembly, welding, fastening)."
        >
          <span className="metric-title">Value-Adding (VA)</span>
          <span className="metric-val mono" style={{ color: '#10b981' }}>{workStudyData?.breakdown?.value_adding_share || 41.1}%</span>
          <span className="metric-sub">Direct transformation work</span>
        </div>
        <div
          className="metric-box"
          data-balloon-title="VA Supporting Activities"
          data-balloon-category="Motion Tier 2"
          data-balloon-formula="(Support Seconds / Total Cycle Seconds) × 100"
          data-balloon-desc="Essential auxiliary motions such as tool pickup, fixture clamping, and part positioning that enable transformation."
        >
          <span className="metric-title">VA Support</span>
          <span className="metric-val mono" style={{ color: '#60a5fa' }}>{workStudyData?.breakdown?.va_support_share || 0}%</span>
          <span className="metric-sub">Handling & staging</span>
        </div>
        <div
          className="metric-box"
          data-balloon-title="Non-Value-Added (NVA) Waste"
          data-balloon-category="Motion Tier 4 (Muda)"
          data-balloon-formula="(NVA Seconds / Total Cycle Seconds) × 100"
          data-balloon-benchmark="Target: ≤ 10.0%"
          data-balloon-desc="Pure waste motions (walking, searching for parts, untangling wires, waiting) that add zero value and should be eliminated via 5S."
        >
          <span className="metric-title">Non-Value-Added (NVA)</span>
          <span className="metric-val mono" style={{ color: '#ef4444' }}>{workStudyData?.breakdown?.nva_waste_share || 58.9}%</span>
          <span className="metric-sub">Walking & searching waste</span>
        </div>
        <div
          className="metric-box"
          data-balloon-title="Total Operator Travel Distance"
          data-balloon-category="Spaghetti Diagram"
          data-balloon-formula="∑ (Meters Walked per Cycle)"
          data-balloon-benchmark="Target: < 5.0 m per cycle"
          data-balloon-desc="Cumulative walking distance per unit produced. High values reveal poor workstation ergonomics and layout disconnects."
        >
          <span className="metric-title">Total Walking Distance</span>
          <span className="metric-val mono" style={{ color: '#fbbf24' }}>{workStudyData?.breakdown?.total_distance_m || 12} m</span>
          <span className="metric-sub">Per Production Cycle</span>
        </div>
      </div>

      {(() => {
        const processed = getProcessedTableData(workStudyData?.studies, 'work_studies');
        return (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0 }}>Observed Motion Elements</h3>
              <TableSearchBox searches={tableSearches} setSearches={setTableSearches}
                tableKey="work_studies"
                placeholder="Search element, station, class..."
                totalCount={workStudyData?.studies?.length || 0}
                filteredCount={processed.length}
              />
            </div>
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Study ID</th>
                    <th>Station</th>
                    <th>Work Element</th>
                    <th>Observed Time</th>
                    <th>Walking Dist</th>
                    <th>Classification</th>
                    <th>Total Cycle Time</th>
                    <th>Potential Waste?</th>
                  </tr>
                </thead>
                <tbody>
                  {processed.length > 0 ? (
                    processed.map((s: any) => (
                      <tr key={s.id}>
                        <td className="mono">{s.study_id}</td>
                        <td>{s.workstation}</td>
                        <td style={{ fontWeight: '600' }}>{s.work_element}</td>
                        <td className="mono">{s.observed_time_sec}s</td>
                        <td className="mono">{s.distance_m}m</td>
                        <td>
                          <span className={`badge ${s.classification.includes('Non-value') ? 'badge-danger' : 'badge-success'}`}>
                            {s.classification}
                          </span>
                        </td>
                        <td className="mono">{s.total_time_per_cycle_sec}s</td>
                        <td>
                          <span className={`badge ${s.potential_waste_flag === 'Yes' ? 'badge-danger' : 'badge-success'}`}>
                            {s.potential_waste_flag}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        {tableSearches['work_studies'] ? `No motion elements matching "${tableSearches['work_studies']}" found.` : 'No work study observations logged.'}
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
