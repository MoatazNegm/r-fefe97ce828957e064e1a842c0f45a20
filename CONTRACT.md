# Calls that leave this package
Stubs stand at the real paths (do not edit or return them as changes). Signatures of planned modules: INTERFACES.md.

## `client/src/app/useCommonUi.tsx`  (existing code, unchanged)
- `useCommonUi`: `export function useCommonUi() {`
## `client/src/shared/BusyButton.tsx`  (existing code, unchanged)
- `BusyButton`: `export const BusyButton = forwardRef(function BusyButton(`
- `default`
## `client/src/shared/LoadingSpinner.tsx`  (existing code, unchanged)
- `LoadingSpinner`: `export function LoadingSpinner({ label = 'Loading...' }: { label?: string }) {`
## `client/src/shared/TableSearchBox.tsx`  (existing code, unchanged)
- `TableSearchBox`: `export function TableSearchBox({ tableKey, placeholder = "Search across all fields...", totalCount, filteredCount, searches, setSearches }: {`
## `client/src/shared/csvExport.ts`  (existing code, unchanged)
- `downloadText`: `export function downloadText(name: string, text: string): void {`
- `stampName`: `export function stampName(kind: string, scope: string, tz?: string | null): string {`
- `toCsv`: `export function toCsv(header: string[], rows: unknown[][]): string {`
## `client/src/shared/floorEntryKit.ts`  (existing code, unchanged)
- `AF`: `export type AF = (url: string, init?: RequestInit) => Promise<Response>;`
- `canLogFloor`: `export function canLogFloor(role?: string) { return role === 'Machine Operator' || role === 'Supervisor'; }`
- `card`: `export const card: React.CSSProperties = { border: '1px solid var(--border-color, #334155)', borderRadius: 10, padding: 14, marginBottom: 16, backgrou`
- `errText`: `export async function errText(r: Response): Promise<string> { try { const j = await r.json(); return j.error || j.message || `HTTP ${r.status}`; } cat`
- `grid`: `export const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 10 };`
- `inp`: `export const inp: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid #475569', background: '#0f172a', color: '#e2e8f0', f`
- `lab`: `export const lab: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12, color: '#94a3b8' };`
- `useEntryLists`: `export function useEntryLists(authFetch: AF, on: boolean): Lists {`
## `client/src/shared/i18n.ts`  (existing code, unchanged)
- `translator`: `export const translator = new Translator();`
## `client/src/shared/netHealth.ts`  (existing code, unchanged)
- `useDataTick`: `export const useDataTick = (): number => useSyncExternalStore(subscribeTick, getTick, getTick);`
- `usePoll`: `export function usePoll(fn: () => any, baseMs: number, opts: { hiddenMs?: number | null; enabled?: boolean; runAtStart?: boolean } = {}) {`
## `client/src/shared/panelKit.ts`  (existing code, unchanged)
- `AF`: `export type AF = (url: string, init?: RequestInit) => Promise<Response>;`
- `API`: `export const API = '/api';`
- `card`: `export const card: React.CSSProperties = { border: '1px solid var(--border-color, #334155)', borderRadius: 10, padding: 14, marginBottom: 16, backgrou`
- `errText`: `export async function errText(r: Response): Promise<string> { try { const j = await r.json(); return j.error || j.message || `HTTP ${r.status}`; } cat`
- `hhmm`: `export const hhmm = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toTimeString().slice(0`
- `inp`: `export const inp: React.CSSProperties = { padding: '6px 8px', borderRadius: 6, border: '1px solid #475569', background: '#0f172a', color: '#e2e8f0', f`
- `jsonInit`: `export const jsonInit = (method: string, body?: any): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: body === undefi`
- `td`: `export const td: React.CSSProperties = { padding: '4px 8px', fontSize: 13 };`
- `th`: `export const th: React.CSSProperties = { textAlign: 'left', padding: '4px 8px', fontSize: 12, color: '#94a3b8' };`
## `features/andon/server/index.js`  (existing code, unchanged)
- `calendarDateOf`: `function calendarDateOf(v) {`
- `givenVal`: `const givenVal = v => v !== undefined && v !== null && v !== '';`
## `features/comments/server/comments.js`  (another package, planned: see INTERFACES.md)
## `features/comments/ui/CommentDialog.tsx`  (another package, planned: see INTERFACES.md)
- `askComment`
## `features/comments/ui/CommentField.tsx`  (another package, planned: see INTERFACES.md)
- `default`
## `features/comments/ui/CommentText.tsx`  (another package, planned: see INTERFACES.md)
- `default`
## `features/comments/ui/comment.ts`  (another package, planned: see INTERFACES.md)
- `emptyComment`
- `payload`
- `withText`
## `features/downtime/ui/DowntimeSummaryBar.tsx`  (existing code, unchanged)
- `DowntimeSummaryBar`: `export function DowntimeSummaryBar({ authFetch, scopeQs = '' }: { authFetch: AF; scopeQs?: string }) {`
## `features/five-s/ui/FiveS.tsx`  (existing code, unchanged)
- `PrintScope`: `export function PrintScope({ testid, from, to, label, value, title, where }: { testid: string; from: string; to: string; label: string; value: string;`
## `features/losses/server/msLosses.js`  (existing code, unchanged)
- `lossRows`: `function lossRows(SD, from, to) {`
## `features/site-time/server/msTime.js`  (existing code, unchanged)
- `siteWallShiftMin`: `function siteWallShiftMin(site, ms) {`
## `features/sops/ui/useSopsActions.tsx`  (existing code, unchanged)
- `useSopsActions`: `export function useSopsActions() {`
## `server/msFeatures.js`  (existing code, unchanged)
## `server/msOps.js`  (existing code, unchanged)
