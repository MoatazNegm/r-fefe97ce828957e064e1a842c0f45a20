// STUB (do not edit): the real store hands `authFetch`, `currentUser` and much more to every page through useApp().
const base: any = { authFetch: (u: string, o?: any) => fetch(u, o), currentUser: { username: 'tester', role: 'Admin', name: 'Tester' } };
const app = new Proxy(base, { get: (t, k: string) => (k in t ? t[k] : () => undefined) });
export const AppContext: any = null;
export function useApp(): any { return app; }
