


const WORDS: Record<string, number> = { critical: 1, high: 2, medium: 3, low: 4 };


export function priorityLevel(p: unknown): number | null {
  const s = String(p == null ? '' : p).trim();
  const m = /^P([1-4])(?:\s*-.*)?$/i.exec(s);
  if (m) return Number(m[1]);
  return WORDS[s.toLowerCase()] || null;
}


export function isCriticalOrHigh(p: unknown): boolean {
  const l = priorityLevel(p);
  return l === 1 || l === 2;
}


export function priorityBadgeClass(p: unknown): string {
  const l = priorityLevel(p);
  return l === 1 ? 'badge-danger' : l === 2 ? 'badge-warning' : 'badge-info';
}
