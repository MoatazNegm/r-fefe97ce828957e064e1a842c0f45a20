


export const HM24: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
export const DT24: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
const ok = (v: any) => { const d = v instanceof Date ? v : new Date(v); return Number.isFinite(d.getTime()) ? d : null; };

export const fmtHM = (v: any): string => { const d = ok(v); return d ? d.toLocaleTimeString([], HM24) : ''; };

export const fmtDT = (v: any): string => { const d = ok(v); return d ? d.toLocaleString([], DT24) : ''; };
