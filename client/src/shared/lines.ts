

export const lineKeyC = (v: any) => String(v || '').split(' - ')[0].trim().toLowerCase();
export const lineHitC = (a: any, b: any) => !!a && !!b && (String(a).trim().toLowerCase() === String(b).trim().toLowerCase() || lineKeyC(a) === lineKeyC(b));
export const textHasLineC = (t: any, l: any) => !!t && !!l && new RegExp('(^|[^a-z0-9])' + lineKeyC(l).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![0-9])', 'i').test(String(t));
