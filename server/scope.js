





const db = require('./db');

const FLOOR = ['Machine Operator', 'Maintenance Technician', 'Supervisor'];
const isAll = v => v === undefined || v === null || /^all\b/i.test(String(v).trim()) || String(v).trim() === '';
const lineKey = v => String(v || '').split(' - ')[0].trim().toLowerCase();

function lineHit(a, b) {
  if (!a || !b) return false;
  const A = String(a).trim().toLowerCase(), B = String(b).trim().toLowerCase();
  return A === B || lineKey(a) === lineKey(b);
}
function textHasLine(text, line) {
  if (!text || !line) return false;
  const k = lineKey(line).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^a-z0-9])' + k + '(?![0-9])', 'i').test(String(text));
}
function list(v) {
  if (v === undefined || v === null || v === '') return null;
  const arr = (Array.isArray(v) ? v : String(v).split(',')).map(x => String(x).trim()).filter(Boolean);
  if (!arr.length || arr.some(isAll)) return null;
  return Array.from(new Set(arr));
}
function parseJsonList(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') { try { const j = JSON.parse(v); return Array.isArray(j) ? j : j === null ? [] : [v]; } catch (e) { return [v]; } }
  return [];
}
function masterLines() {
  try { return db.prepare('SELECT DISTINCT site_name, name FROM master_lines WHERE active = 1').all(); } catch (e) { return []; }
}
function masterProducts() {
  try { return db.prepare('SELECT DISTINCT line_name, name FROM master_products WHERE active = 1').all(); } catch (e) { return []; }
}





const MANAGERS = ['Plant Manager', 'Continuous Improvement Lead'];
function assignmentOf(user, opts) {
  const limited = user && (FLOOR.includes(user.role) || (opts && opts.managers && MANAGERS.includes(user.role)));
  if (!limited) return { sites: null, lines: null, products: null, floor: false };
  const plants = parseJsonList(user.plants).filter(Boolean);
  const sites = (plants.length ? plants : (user.site ? [user.site] : [])).filter(x => !isAll(x));
  const lines = parseJsonList(user.lines).filter(Boolean);
  const products = parseJsonList(user.products).filter(Boolean);
  return {
    floor: true,
    sites: sites.length && !plants.some(isAll) ? sites : null,
    lines: lines.length && !lines.some(isAll) ? lines : null,
    products: products.length && !products.some(isAll) ? products : null
  };
}


function selectionOf(req) {
  const q = Object.assign({}, req.query || {}, (req.body && typeof req.body.scope === 'object' && req.body.scope) || {});
  return {
    sites: list(q.sites !== undefined ? q.sites : q.site),
    lines: list(q.lines !== undefined ? q.lines : q.line),
    products: list(q.products !== undefined ? q.products : q.product)
  };
}


function scopeOf(req, opts) {
  const user = req.user;
  const A = assignmentOf(user, opts);
  const S = selectionOf(req);
  if (A.floor) {
    const bad = [];
    const mlines = masterLines();
    if (S.sites && A.sites) S.sites.forEach(s => { if (!A.sites.includes(s)) bad.push(s); });
    if (S.lines) S.lines.forEach(l => {
      if (A.lines) { if (!A.lines.some(a => lineHit(a, l))) bad.push(l); }
      else if (A.sites) { const ok = mlines.some(m => A.sites.includes(m.site_name) && lineHit(m.name, l)); if (!ok && mlines.some(m => lineHit(m.name, l))) bad.push(l); }
    });
    if (S.products && A.products) S.products.forEach(p => { if (!A.products.includes(p)) bad.push(p); });
    if (bad.length) return { error: 'Forbidden: outside your assignment: ' + bad.join(', '), outside: bad };
  }
  const sc = {
    floor: A.floor,
    role: user && user.role,
    sites: S.sites || A.sites,
    lines: S.lines || A.lines,
    products: S.products || A.products
  };

  if (sc.sites && !sc.lines) {
    const ml = masterLines().filter(m => sc.sites.includes(m.site_name)).map(m => m.name);
    sc.siteLines = ml;
  } else if (sc.sites && sc.lines) {

    const ml = masterLines();
    sc.lines = sc.lines.filter(l => { const m = ml.filter(x => lineHit(x.name, l)); return !m.length || m.some(x => sc.sites.includes(x.site_name)); });
    if (!sc.lines.length) sc.lines = ['__none__'];
  }
  sc.all = !sc.sites && !sc.lines && !sc.products;
  return sc;
}

const lit = v => "'" + String(v).replace(/'/g, "''") + "'";
const TABLES = {
  production_logs: { line: 'line', product: 'product', site: 'site' },
  downtime_events: { line: 'line', site: 'site', product: 'product' },
  andons: { line: 'line', site: 'site' },
  events: { line: 'line', site: 'site', product: 'product_sku' },
  quality_defects: { line: 'line', product: 'product', site: 'site' },
  changeover_studies: { lineText: 'line_machine', productAny: ['from_product', 'to_product'], site: 'site' },
  tpm_orders: { lineText: 'line_machine', site: 'site' },
  kaizen_and_5s: { lineText: 'area_zone' },
  work_studies: { lineText: 'workstation', product: 'job_product', lineOrProduct: true },
  standard_work_instructions: { line: 'line', product: 'product', site: 'site', wild: true },
  sop_compliance_logs: { line: 'line', product: 'product', site: 'site', wild: true },
  concerns: { line: 'line', product: 'product', site: 'site' }
};

function distinct(table, col) {
  try { return db.prepare(`SELECT DISTINCT ${col} AS v FROM ${table} WHERE ${col} IS NOT NULL AND ${col} != ''`).all().map(r => r.v); } catch (e) { return []; }
}
const wildOr = (col, on) => (on ? ` OR ${col} IS NULL OR ${col} = '' OR ${col} LIKE 'All%'` : '');


function whereFor(sc, table) {
  const t = TABLES[table];
  if (!t || sc.all) return '';
  const parts = [];
  const lines = sc.lines || sc.siteLines || null;
  let lineCond = null, prodCond = null;
  if (lines) {
    if (t.line) {
      const vals = distinct(table, t.line).filter(v => lines.some(l => lineHit(v, l)) || (t.wild && isAll(v)));
      lineCond = '(' + (vals.length ? `${t.line} IN (${vals.map(lit).join(',')})` : '0') + wildOr(t.line, t.wild) + ')';
    } else if (t.lineText) {
      const vals = distinct(table, t.lineText).filter(v => lines.some(l => textHasLine(v, l)));
      lineCond = vals.length ? `${t.lineText} IN (${vals.map(lit).join(',')})` : '0';
    }
  }
  if (sc.products) {
    if (t.product) prodCond = `(${t.product} IN (${sc.products.map(lit).join(',')})` + (t.lineOrProduct ? '' : ` OR ${t.product} IS NULL OR ${t.product} = '' OR ${t.product} LIKE 'All%'`) + ')';
    else if (t.productAny) prodCond = '(' + t.productAny.map(c => `${c} IN (${sc.products.map(lit).join(',')})`).join(' OR ') + ` OR (${t.productAny.map(c => `COALESCE(${c}, '') = ''`).join(' AND ')}))`;
  }
  if (t.lineOrProduct && lineCond && prodCond) parts.push(`(${lineCond} OR ${prodCond})`);
  else { if (lineCond) parts.push(lineCond); if (prodCond) parts.push(prodCond); }
  if (sc.sites && t.site) parts.push(`(${t.site} IN (${sc.sites.map(lit).join(',')}) OR ${t.site} IS NULL OR ${t.site} = ''${t.wild ? ` OR ${t.site} LIKE 'All%'` : ''})`);
  return parts.join(' AND ');
}

const KW = new Set(['WHERE', 'GROUP', 'ORDER', 'LIMIT', 'JOIN', 'LEFT', 'INNER', 'ON', 'UNION', 'HAVING', 'AS', 'CROSS', 'OUTER', 'NATURAL']);

function scopedReader(sc) {
  const cache = {};
  const w = t => (cache[t] !== undefined ? cache[t] : (cache[t] = whereFor(sc, t)));
  const re = new RegExp('\\b(FROM|JOIN)\\s+(' + Object.keys(TABLES).join('|') + ')\\b(\\s+(?:AS\\s+)?([A-Za-z_][A-Za-z0-9_]*))?', 'gi');
  const rewrite = sql => {
    if (!/^\s*(SELECT|WITH)\b/i.test(sql)) return sql;
    return sql.replace(re, (m, kw, table, aliasPart, alias) => {
      const cond = w(table.toLowerCase());
      if (!cond) return m;
      const hasAlias = alias && !KW.has(alias.toUpperCase());
      const name = hasAlias ? alias : table;
      return `${kw} (SELECT * FROM ${table} WHERE ${cond}) AS ${name}` + (aliasPart && !hasAlias ? aliasPart : '');
    });
  };
  return { prepare: sql => db.prepare(rewrite(sql)), rewrite, scope: sc };
}


function scopedDb(req, res, opts) {
  const sc = scopeOf(req, opts);
  if (sc.error) { res.status(403).json({ error: sc.error, outside: sc.outside }); return null; }
  return scopedReader(sc);
}


function inAssignment(user, row, opts) {
  const A = assignmentOf(user, opts);
  if (!A.floor) return true;
  if (A.sites && row.site && !isAll(row.site) && !A.sites.includes(row.site)) return false;
  if (A.lines && row.line && !isAll(row.line) && !A.lines.some(a => lineHit(a, row.line))) return false;
  if (A.products && row.product && !isAll(row.product) && !A.products.includes(row.product)) return false;
  return true;
}


const COMMON_PLANT_WORDS = new Set(('reject rejected accept accepted andon andons open closed close resolve resolved raise raised waiting wait '
  + 'today yesterday week month shift shifts quality waste scrap rework defect defects downtime stop stops start check checks clean '
  + 'line lines plant plants product products report reports issue issues delay delays safety setup change done missed pending '
  + 'status review hold release order orders count total good output time first last next team area zone main north south east west '
  + 'central assembly stamping paint coating press testing packing store stores spare spares').split(/\s+/));

function outsideMentions(user, text, opts) {
  const A = assignmentOf(user, opts);
  if (!A.floor) return [];
  const t = String(text || '').toLowerCase();
  const out = [];
  let sites = [];
  try { sites = db.prepare('SELECT DISTINCT name FROM master_sites WHERE active = 1').all().map(r => r.name); } catch (e) {  }
  for (const s of sites) {
    const short = s.split(' - ');


    const hit = t.includes(s.toLowerCase()) || short.some(x => x.length > 3 && !COMMON_PLANT_WORDS.has(x.toLowerCase().trim()) && new RegExp('\\b' + x.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t));
    if (hit && A.sites && !A.sites.includes(s)) out.push(s);
  }
  const allowedLines = A.lines ? masterLines().filter(m => A.lines.some(a => lineHit(a, m.name))) : masterLines().filter(m => !A.sites || A.sites.includes(m.site_name));
  for (const m of masterLines()) {
    if (textHasLine(t, m.name) && !allowedLines.some(x => lineHit(x.name, m.name))) out.push(m.name);
  }
  return Array.from(new Set(out.concat(productMentionsOutside(A, text))));
}


function namedMasterLines(text) {
  const seen = new Set(), out = [];
  for (const m of masterLines()) { const k = lineKey(m.name); if (!seen.has(k) && textHasLine(text, m.name)) { seen.add(k); out.push(m.name); } }
  return out;
}



function widenedReader(user, sc, text, opts) {
  if (!sc || sc.all || sc.error) return null;
  const cur = sc.lines || sc.siteLines || null;
  if (!cur) return null;
  const A = assignmentOf(user, opts);
  const named = namedMasterLines(String(text || '').toLowerCase()).filter(n => !A.floor || !A.lines || A.lines.some(a => lineHit(a, n)));
  if (!named.length || !named.some(n => !cur.some(c => lineHit(c, n)))) return null;
  const sc2 = { floor: sc.floor, role: sc.role, sites: A.sites || null, lines: named, products: A.products || null };
  sc2.all = false;
  return { reader: scopedReader(sc2), lines: named };
}



function unknownLineMentions(text) {
  const ml = masterLines();
  if (!ml.length) return [];
  const known = new Set(ml.map(m => lineKey(m.name)));
  const out = [];





  const unit = /^\s*(?:seconds?|secs?|s|minutes?|mins?|hours?|hrs?|h|days?|weeks?|months?|shifts?)\b/i;
  for (const m of String(text || '').matchAll(/\bline\s*(\d+[a-z]?)\b/gi)) {
    if (unit.test(String(text).slice(m.index + m[0].length)) || /^\d+[smhdw]$/i.test(m[1])) continue;
    const k = 'line ' + m[1].toLowerCase();
    if (!known.has(k) && !out.includes(k)) out.push(k);
  }
  return out;
}





function productMentionsOutside(A, text, opts) {
  const t = String(text || '').toLowerCase();
  const out = [];
  const allowedLines = A.lines ? masterLines().filter(m => A.lines.some(a => lineHit(a, m.name))) : masterLines().filter(m => !A.sites || A.sites.includes(m.site_name));
  const esc = x => x.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const products = masterProducts();
  const byName = new Map();
  for (const p of products) { if (!byName.has(p.name)) byName.set(p.name, []); byName.get(p.name).push(p.line_name); }
  const mlines = masterLines();


  const byRows = opts && typeof opts.inByRows === 'function' ? opts.inByRows : null;
  const productInScope = name => {
    if (A.products) return A.products.includes(name);
    if (!A.lines && !A.sites) return true;
    if (byRows) return byRows(name);
    return (byName.get(name) || []).some(ln => !ln || isAll(ln) || !mlines.some(m => lineHit(m.name, ln)) || allowedLines.some(x => lineHit(x.name, ln)));
  };
  for (const name of byName.keys()) {
    if (new RegExp('\\b' + esc(name) + '\\b').test(t) && !productInScope(name)) out.push(name);
  }


  const prefixes = new Map();
  for (const name of byName.keys()) {
    const m = /^([A-Za-z]{2,}-)[A-Za-z0-9-]*\d/.exec(name);
    if (m) { const k = m[1].toLowerCase(); prefixes.set(k, (prefixes.get(k) !== false) && name === name.toUpperCase()); }
  }
  if (prefixes.size) {
    const known = new Set(Array.from(byName.keys()).map(n => n.toLowerCase()));
    const raw = String(text || '');
    const re = /(^|[^A-Za-z0-9-])([A-Za-z]{2,}-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(?![A-Za-z0-9-])/g;
    let m;
    while ((m = re.exec(raw))) {
      const tok = m[2], low = tok.toLowerCase();
      if (!/\d/.test(tok) || known.has(low)) continue;
      const pre = Array.from(prefixes.keys()).find(k => low.startsWith(k));
      if (pre === undefined) continue;
      out.push(prefixes.get(pre) ? tok.toUpperCase() : tok);
    }
  }





  const seen = new Set(out.map(x => x.toLowerCase()));
  for (const tok of genericProductCodes(text, byName, productInScope)) if (!seen.has(tok.toLowerCase())) { seen.add(tok.toLowerCase()); out.push(tok); }
  return Array.from(new Set(out));
}

const OTHER_ID_PREFIXES = ['SOP', 'ANDON', 'AND', 'TPM', 'EVT', 'CO', 'WO', 'DEF', 'KZ', 'LOG', 'MS', 'REG', 'DS', 'ISO', 'LINE', 'PLANT'];
function otherIdPrefixes() {
  const set = new Set(OTHER_ID_PREFIXES);
  const cols = [['andons', 'andon_id'], ['tpm_orders', 'order_id'], ['events', 'event_id'], ['changeover_studies', 'changeover_id'],
    ['standard_work_instructions', 'sop_id'], ['sop_compliance_logs', 'log_id'], ['production_logs', 'work_order'], ['quality_defects', 'defect_id'], ['work_studies', 'study_id']];
  for (const [t, c] of cols) {
    try {
      for (const r of db.prepare(`SELECT DISTINCT substr(${c}, 1, instr(${c}, '-') - 1) AS p FROM ${t} WHERE instr(COALESCE(${c}, ''), '-') > 1`).all()) {
        if (r.p) set.add(String(r.p).toUpperCase());
      }
    } catch (e) {  }
  }
  return set;
}

function inRecordTitle(tok) {
  const t = String(tok).toUpperCase();
  for (const [tb, c] of [['standard_work_instructions', 'title'], ['kaizen_and_5s', 'title'], ['tpm_orders', 'step_name']]) {
    try { if (db.prepare(`SELECT 1 FROM ${tb} WHERE instr(UPPER(COALESCE(${c}, '')), ?) > 0 LIMIT 1`).get(t)) return true; } catch (e) {  }
  }
  return false;
}

const ENTITY_BEFORE_RX = /\b(andons?|alarms?|orders?|sops?|procedures?|events?|tickets?|tests?|sheets?|steps?|lines?|plants?|sites?|defects?|changeovers?|kaizens?|ideas?|logs?|stud(y|ies)|work orders?|versions?)\s*[:#]?\s*$/i;
const PRODUCT_CUE_RX = /\b(?:product|sku|item code|article)\b\s*(?:code\b|no\.|number\b)?\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9_.-]*[A-Za-z0-9])/gi;

const CUE_STOP = new Set(['ID', 'OEE', 'KPI', 'KPIS', 'SKU', 'QC', 'TPM', 'SMED', 'SOP', 'SOPS', 'AI', 'MTBF', 'MTTR', 'MTTA', 'FTR', 'WIP', 'UI', 'API', 'OK']);
function genericProductCodes(text, byName, productInScope) {
  const raw = String(text || '');
  const known = new Set(Array.from(byName.keys()).map(n => n.toLowerCase()));

  const aliases = new Map();
  try {
    for (const r of db.prepare("SELECT DISTINCT sku, name FROM master_products WHERE active = 1 AND COALESCE(sku, '') != ''").all()) {
      const k = String(r.sku).toLowerCase(); if (!aliases.has(k)) aliases.set(k, []); aliases.get(k).push(r.name);
    }
  } catch (e) {  }
  const found = [];

  const isKnown = tok => {
    const low = tok.toLowerCase();
    if (known.has(low)) return true;
    if (!aliases.has(low)) return false;
    if (!aliases.get(low).some(n => productInScope(n))) found.push(tok);
    return true;
  };
  const hasL = s => /[A-Za-z]/.test(s), hasD = s => /\d/.test(s);
  let other = null;
  const otherPrefix = tok => { if (!other) other = otherIdPrefixes(); return other.has(tok.split('-')[0].toUpperCase()) || inRecordTitle(tok); };


  const re = /(^|[^A-Za-z0-9_.-])([A-Za-z0-9]+(?:-[A-Za-z0-9]+)+)(?![A-Za-z0-9_-])/g;
  let m;
  while ((m = re.exec(raw))) {
    const tok = m[2];
    if (!hasL(tok) || !hasD(tok) || (tok !== tok.toUpperCase() && tok.split('-').length < 3) || isKnown(tok)) continue;
    if (otherPrefix(tok) || ENTITY_BEFORE_RX.test(raw.slice(0, m.index + m[1].length))) continue;
    found.push(tok);
  }

  PRODUCT_CUE_RX.lastIndex = 0;
  while ((m = PRODUCT_CUE_RX.exec(raw))) {
    const tok = m[1];
    if (isKnown(tok) || !hasL(tok) || CUE_STOP.has(tok.toUpperCase())) continue;
    if (!hasD(tok) && tok !== tok.toUpperCase()) continue;
    found.push(tok);
  }
  return found;
}






function selectionProductMentions(user, sc, text) {
  if (!user) return [];
  sc = sc || {};
  const rec = v => { const l = parseJsonList(v).filter(Boolean); return l.length && !l.some(isAll) ? l : null; };
  const recSites = rec(user.plants), recLines = rec(user.lines), recProducts = rec(user.products);
  const both = (sel, recd, eq) => {
    if (sel && recd) { const k = sel.filter(x => recd.some(r => eq(r, x))); return k.length ? k : ['__none__']; }
    return sel || recd || null;
  };
  const A = {
    sites: both(sc.sites || null, recSites, (a, b) => a === b),
    lines: both(sc.lines || (sc.siteLines && sc.siteLines.length ? sc.siteLines : null), recLines, lineHit),
    products: both(sc.products || null, recProducts, (a, b) => a === b)
  };







  const plantsOnly = !A.products && !sc.lines && A.sites;
  const inByRows = !plantsOnly ? null : name => {
    const sites = A.sites.map(lit).join(',');
    return ['production_logs', 'quality_defects', 'downtime_events'].some(t => {
      const w = whereFor(sc, t);
      try {
        return !!db.prepare(`SELECT 1 FROM ${t} WHERE product = ?${w ? ` AND ${w}` : ''} AND (site IN (${sites}) OR site IS NULL OR site = '') LIMIT 1`).get(name);
      } catch (e) { return false; }
    });
  };
  return productMentionsOutside(A, text, { inByRows });
}

module.exports = { FLOOR, MANAGERS, isAll, lineHit, textHasLine, assignmentOf, selectionOf, scopeOf, whereFor, scopedReader, scopedDb, inAssignment, outsideMentions, namedMasterLines, widenedReader, unknownLineMentions, selectionProductMentions };
