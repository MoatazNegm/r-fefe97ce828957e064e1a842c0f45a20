


export const lossTxt = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? `-$${v.toLocaleString()} Loss` : 'Loss n/a');
export const fmtNum = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString() : 'n/a');

export const qualityMoney = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? '$' + v.toLocaleString() : '…');

export const pctNA = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? (v * 100).toFixed(1) + '%' : 'not available');
export const pv2 = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) + '%' : 'not available');
export const pv = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v + '%' : 'not available');


export const isNum = (v: any) => typeof v === 'number' && Number.isFinite(v);
export const hrs2 = (v: any) => (isNum(v) ? v.toFixed(2) : '0.00') + 'h';
export const minsOf = (v: any) => (isNum(v) ? Math.round(v * 60) + ' min' : '');
export const hrsNA = (v: any, neg = false) => (isNum(v) ? (neg && v !== 0 ? '-' : '') + hrs2(v) : 'not available');


export const pctOf = (num: any, den: any) => (isNum(Number(num)) && Number(den) > 0 ? ((Number(num) / Number(den)) * 100).toFixed(1) + '%' : 'not available');
export const pctIf = (pct: any, den: any) => (isNum(Number(pct)) && pct !== null && pct !== '' && Number(den) > 0 ? pct + '%' : 'not available');
export const barPct = (pct: any) => (isNum(Number(pct)) && pct !== null ? Math.max(0, Math.min(100, Number(pct))) : 0);
export const HrsMin = ({ v }: { v: any }) => (isNum(v) ? <span data-testid="wf-minutes" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>{' (' + minsOf(v) + ')'}</span> : null);


export function plantHm(ms: number, tz?: string): string {
  const d = new Date(ms);
  if (tz) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d); } catch (_) {  } }
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
