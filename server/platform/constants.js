


const NOROLE_SYS_MISS_EXCL = "NOT ((operator_id IS NULL OR operator_id = 'SYSTEM') AND sop_id IN (SELECT sop_id FROM standard_work_instructions WHERE COALESCE(assigned_role, '') = ''))";

module.exports = { NOROLE_SYS_MISS_EXCL };
