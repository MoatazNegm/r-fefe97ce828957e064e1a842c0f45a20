// STUB (do not edit): the comment store is another package. Same signatures as INTERFACES.md.
const calls = [];
const fromBody = (body, legacy) => (body && body.comment_data) || (legacy && body && body[legacy] ? { text: body[legacy], source: 'typed' } : null);
function attach(req, record, stage, data, opts) { const text = typeof data === 'string' ? data : data && data.text; if (!text) return null; const row = { record, stage, body: text, data, opts }; calls.push(row); return row; }
module.exports = { calls, fromBody, attach, list: () => [], registerReader: () => {}, register: () => {} };
