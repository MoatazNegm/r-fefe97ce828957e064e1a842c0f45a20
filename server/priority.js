



const WORDS = { critical: 1, high: 2, medium: 3, low: 4 };
const LABELS = { 1: 'Critical', 2: 'High', 3: 'Medium', 4: 'Low' };


function priorityLevel(p) {
  const s = String(p == null ? '' : p).trim();
  const m = /^P([1-4])(?:\s*-.*)?$/i.exec(s);
  if (m) return Number(m[1]);
  const w = WORDS[s.toLowerCase()];
  return w || null;
}


function isCriticalOrHigh(p) {
  const l = priorityLevel(p);
  return l === 1 || l === 2;
}


function priorityHasLabel(p) {
  const s = String(p == null ? '' : p).trim();
  return /^P[1-4]\s*-/i.test(s) || !!WORDS[s.toLowerCase()];
}

module.exports = { priorityLevel, isCriticalOrHigh, priorityHasLabel, PRIORITY_LABELS: LABELS };
