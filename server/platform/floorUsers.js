

const { masterDb } = require('../db');



const SOP_FLOOR_ROLES = ['Machine Operator', 'Maintenance Technician', 'Supervisor'];
const SOP_PROCESS_TYPES = ['standard_work', 'autonomous_maintenance', 'changeover', 'handover', 'tpm', 'safety', 'quality', 'kaizen'];
function sopFloorUsers() {
  const pj = v => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return undefined; } };
  let rows = [];
  try { rows = masterDb.prepare('SELECT username, role, site, plants, lines, products, active FROM users').all(); } catch (e) { rows = []; }

  return rows.filter(u => SOP_FLOOR_ROLES.includes(u.role) && !(u.active === 0 || u.active === '0'))
    .map(u => ({ username: u.username, role: u.role, site: u.site, plants: pj(u.plants), lines: pj(u.lines), products: pj(u.products) }));
}

module.exports = { SOP_FLOOR_ROLES, SOP_PROCESS_TYPES, sopFloorUsers };
