// STUB (do not edit): provided outside this package. Any member is a no-op; see CONTRACT.md.
const any = new Proxy(function () {}, { get: (t, k) => (k === 'then' || typeof k === 'symbol' ? undefined : any), apply: () => undefined, construct: () => ({}) });
module.exports = any;
