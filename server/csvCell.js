'use strict';





function csvCell(v) {
  const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  const f = /^[ ]*[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s);
  return f || /[",;\n\r\t]/.test(s) ? '"' + (f ? "'" : '') + s.replace(/"/g, '""') + '"' : s;
}
module.exports = { csvCell };
