
const R2 = n => Math.round(n * 100) / 100;
const pj = v => { try { const j = JSON.parse(v); return Array.isArray(j) ? j : []; } catch (e) { return []; } };
const pad = n => String(n).padStart(2, '0');
const localDate = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const localHHMM = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const isoNow = () => new Date().toISOString();
const truthy = v => v === true || v === 1 || v === '1' || (typeof v === 'string' && ['true', 'yes'].includes(v.toLowerCase()));
const validBool = v => v === undefined || v === null || v === '' || typeof v === 'boolean' || v === 0 || v === 1 || (typeof v === 'string' && ['true', 'false', 'yes', 'no', '0', '1'].includes(v.toLowerCase()));
const lineMatch = (a, b) => require('../scope').lineHit(a, b);

module.exports = { R2, pj, pad, localDate, localHHMM, isoNow, truthy, validBool, lineMatch };
