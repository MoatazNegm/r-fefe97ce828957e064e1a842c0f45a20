






function strictNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v === 'string' && v.trim() !== '' && /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v.trim())) return Number(v);
  return NaN;
}
function badText(v, max) { return v !== undefined && v !== null && (typeof v !== 'string' || v.length > (max || 200)); }



function notTextField(body, names, numOk) {
  const b = body && typeof body === 'object' ? body : {};
  for (const n of names) {
    const v = b[n];
    if (v === undefined || v === null || typeof v === 'string') continue;
    if (numOk && typeof v === 'number' && Number.isFinite(v)) continue;
    return n;
  }
  return null;
}
function refuseNotText(res, body, names, numOk) {
  const n = notTextField(body, names, numOk);
  if (!n) return false;
  res.status(400).json({ error: `Validation Error: ${n} must be ${numOk ? 'text or a number' : 'text'}.` });
  return true;
}
const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;

module.exports = { HHMM, badText, refuseNotText, strictNum };
