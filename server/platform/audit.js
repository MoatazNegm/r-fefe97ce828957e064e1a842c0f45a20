

const db = require('../db');



function logAudit(tableName, recordId, action, changedBy, prevState, newState) {
  try {
    const stmt = db.prepare(`
      INSERT INTO audit_trail (table_name, record_id, action, changed_by, previous_state, new_state)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      tableName,
      String(recordId),
      action,
      changedBy || 'System',
      prevState ? JSON.stringify(prevState) : null,
      newState ? JSON.stringify(newState) : null
    );
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}



function auditSnapshot(row) {
  if (!row || typeof row !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (/password|secret|token|api_?key|hash/i.test(k)) continue;
    out[k] = v;
  }
  return out;
}

module.exports = { auditSnapshot, logAudit };
