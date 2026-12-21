/**
 * qualityLoopPeriod — CJS shim for period windows (mirrors shared/src/services/periodJql.ts).
 * Server routes are CJS; shared is ESM. Keep in sync.
 */
const { getQuarterRange: nqRange } = (() => {
  try { return require('./nutanixQuarters'); } catch { return {}; }
})();

function toIsoDate(d) {
  const x = d instanceof Date ? d : new Date(d);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseMonthValue(value) {
  const m = String(value).trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  const start = `${m[1]}-${m[2]}-01`;
  const lastDay = new Date(y, mo, 0).getDate();
  const end = `${m[1]}-${m[2]}-${String(lastDay).padStart(2, '0')}`;
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return { start, end, label: `${monthNames[mo - 1]} ${y}` };
}

function fyEndingToStartingYear(fyEnding) { return fyEnding - 1; }

function parseQuarterValue(value) {
  const m = String(value).trim().match(/^FY(\d{2,4})-Q([1-4])$/i);
  if (!m) return null;
  const endingYear = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  const q = `Q${m[2]}`;
  const startingYear = fyEndingToStartingYear(endingYear);
  return { fiscalYear: startingYear, quarter: q, label: `FY${String(endingYear).slice(-2)} ${q}` };
}
function parseYearValue(value) {
  const m = String(value).trim().match(/^FY(\d{2,4})$/i);
  if (!m) return null;
  const endingYear = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  const startingYear = fyEndingToStartingYear(endingYear);
  return { fiscalYear: startingYear, label: `FY${String(endingYear).slice(-2)}` };
}

function parseCYYearValue(value) {
  const raw = String(value).trim();
  // Supports 2026, CY2026, CY 2026, CY26
  let m = raw.match(/^(?:CY\s*)?(\d{4})$/i);
  if (m) {
    const y = Number(m[1]);
    if (y >= 1900 && y <= 2100) return { year: y, label: `CY ${y}` };
  }
  m = raw.match(/^CY(\d{2})$/i);
  if (m) {
    const y = 2000 + Number(m[1]);
    return { year: y, label: `CY ${y}` };
  }
  return null;
}

function parseCYQuarterValue(value) {
  const raw = String(value).trim();
  // Supports 2026-Q1, CY2026-Q1, CY 2026-Q1 (and bare 2026-Q1 treated as CY)
  const m = raw.match(/^(?:CY\s*)?(\d{4})-Q([1-4])$/i);
  if (!m) return null;
  const y = Number(m[1]);
  const q = `Q${m[2]}`;
  if (y < 1900 || y > 2100) return null;
  return { year: y, quarter: q, label: `CY ${y} ${q}` };
}

function getCYQuarterRange(year, quarter) {
  const y = Number(year);
  if (Number.isNaN(y) || !quarter) return null;
  switch (String(quarter).toUpperCase()) {
    case 'Q1': return { startDate: `${y}-01-01`, endDate: `${y}-03-31` };
    case 'Q2': return { startDate: `${y}-04-01`, endDate: `${y}-06-30` };
    case 'Q3': return { startDate: `${y}-07-01`, endDate: `${y}-09-30` };
    case 'Q4': return { startDate: `${y}-10-01`, endDate: `${y}-12-31` };
    default: return null;
  }
}

function getQuarterRange(fy, q) {
  if (nqRange) {
    const r = nqRange(fy, q);
    if (r) return r;
  }
  const y = Number(fy);
  switch (String(q).toUpperCase()) {
    case 'Q1': return { startDate: `${y}-08-01`, endDate: `${y}-10-31` };
    case 'Q2': return { startDate: `${y}-11-01`, endDate: `${y + 1}-01-31` };
    case 'Q3': return { startDate: `${y + 1}-02-01`, endDate: `${y + 1}-04-30` };
    case 'Q4': return { startDate: `${y + 1}-05-01`, endDate: `${y + 1}-07-31` };
    default: return null;
  }
}

function resolvePeriodWindow(period, value, asOf = new Date()) {
  const p = String(period || 'overall').trim().toLowerCase();
  const peToday = toIsoDate(asOf);
  if (p === 'overall') return { period: 'overall', value: null, start: null, end: peToday, label: 'Overall' };
  if (p === 'month') {
    if (!value) throw new Error('month period requires value YYYY-MM');
    const parsed = parseMonthValue(value);
    if (!parsed) throw new Error(`Invalid month value "${value}" — expected YYYY-MM`);
    return { period: 'month', value: String(value), start: parsed.start, end: parsed.end, label: parsed.label };
  }
  if (p === 'quarter') {
    if (!value) throw new Error('quarter period requires value FYyy-Qn');
    const q = parseQuarterValue(value);
    if (q) {
      const range = getQuarterRange(q.fiscalYear, q.quarter);
      if (!range) throw new Error(`Could not resolve quarter ${value}`);
      return { period: 'quarter', value: String(value), start: range.startDate, end: range.endDate, label: q.label };
    }
    const cyq = parseCYQuarterValue(value);
    if (cyq) {
      const range = getCYQuarterRange(cyq.year, cyq.quarter);
      if (!range) throw new Error(`Could not resolve quarter ${value}`);
      return { period: 'quarter', value: String(value), start: range.startDate, end: range.endDate, label: cyq.label };
    }
    throw new Error(`Invalid quarter value "${value}" — expected FYyy-Qn e.g. FY27-Q2 or CY YYYY-Qn`);
  }
  if (p === 'year') {
    if (!value) throw new Error('year period requires value FYyy');
    const y = parseYearValue(value);
    if (y) {
      const q1 = getQuarterRange(y.fiscalYear, 'Q1'); const q4 = getQuarterRange(y.fiscalYear, 'Q4');
      if (!q1 || !q4) throw new Error(`Could not resolve year ${value}`);
      return { period: 'year', value: String(value), start: q1.startDate, end: q4.endDate, label: y.label };
    }
    const cy = parseCYYearValue(value);
    if (cy) {
      return { period: 'year', value: String(value), start: `${cy.year}-01-01`, end: `${cy.year}-12-31`, label: cy.label };
    }
    throw new Error(`Invalid year value "${value}" — expected FYyy e.g. FY27 or CY YYYY`);
  }
  throw new Error(`Unknown period "${period}" — expected overall|month|quarter|year`);
}

function wrapBase(base) {
  const b = String(base || '').trim();
  if (!b) return '';
  if (b.startsWith('(') && b.endsWith(')')) return b;
  return `(${b})`;
}
function quoteDate(d) { return `"${d}"`; }
function escapeJqlString(s) { return String(s).replace(/"/g, '\\"'); }
function escapeLinkedInner(jql) { return String(jql).replace(/"/g, '\\"'); }

function jqlOpenAtEnd(base, pe) { return `${wrapBase(base)} AND created <= ${quoteDate(pe)} AND (resolutiondate is EMPTY OR resolutiondate > ${quoteDate(pe)})`; }
function jqlCreatedInWindow(base, ps, pe) { return `${wrapBase(base)} AND created >= ${quoteDate(ps)} AND created <= ${quoteDate(pe)}`; }
function jqlResolvedInWindow(base, ps, pe) { return `${wrapBase(base)} AND resolutiondate >= ${quoteDate(ps)} AND resolutiondate <= ${quoteDate(pe)}`; }
function jqlFixShipped(base, pe, projectKey) {
  const pk = String(projectKey || '').trim();
  if (!pk) { const err=new Error('jqlFixShipped: projectKey is required — set releaseProjects.primary for team in Admin'); err.statusCode=400; err.code='TEAM_CONFIG_MISSING'; err.field='releaseProjects.primary'; throw err; }
  return `${wrapBase(base)} AND resolutiondate <= ${quoteDate(pe)} AND fixVersion in releasedVersions(${pk})`;
}
function jqlLeakedByRelease(base, release) { return `${wrapBase(base)} AND affectedVersion = "${escapeJqlString(release)}"`; }
function jqlCohortFixedIn(base, release, fixRelease) { return `${wrapBase(base)} AND affectedVersion = "${escapeJqlString(release)}" AND fixVersion = "${escapeJqlString(fixRelease)}" AND resolutiondate is not EMPTY`; }
function jqlCohortCreatedInMonth(base, release, ps, pe) { return `${wrapBase(base)} AND affectedVersion = "${escapeJqlString(release)}" AND created >= ${quoteDate(ps)} AND created <= ${quoteDate(pe)}`; }
function jqlCohortResolvedInMonth(base, release, ps, pe) { return `${wrapBase(base)} AND affectedVersion = "${escapeJqlString(release)}" AND resolutiondate >= ${quoteDate(ps)} AND resolutiondate <= ${quoteDate(pe)}`; }
function jqlLinkedToCohort(oncallBase, cfdBase, release) { const ob = wrapBase(oncallBase); const inner = `${wrapBase(cfdBase)} AND affectedVersion = "${escapeJqlString(release)}"`; return `${ob} AND issueFunction in linkedIssuesOf("${escapeLinkedInner(inner)}")`; }
function jqlCreatedOverall(base, pe) { return `${wrapBase(base)} AND created <= ${quoteDate(pe)}`; }
function jqlResolvedOverall(base, pe) { return `${wrapBase(base)} AND resolutiondate <= ${quoteDate(pe)}`; }
function jqlForPeriodCreated(base, win) { if (!win.start) return jqlCreatedOverall(base, win.end); return jqlCreatedInWindow(base, win.start, win.end); }
function jqlForPeriodResolved(base, win) { if (!win.start) return jqlResolvedOverall(base, win.end); return jqlResolvedInWindow(base, win.start, win.end); }
function jqlForPeriodOpenAtEnd(base, win) { return jqlOpenAtEnd(base, win.end); }
function isFutureMonth(value, asOf = new Date()) { const p = parseMonthValue(value); if (!p) return false; return p.start > toIsoDate(asOf); }
function monthEndDate(value) { const p = parseMonthValue(value); return p ? p.end : null; }

module.exports = {
  resolvePeriodWindow,
  parseMonthValue,
  parseQuarterValue,
  parseYearValue,
  parseCYYearValue,
  parseCYQuarterValue,
  getQuarterRange,
  getCYQuarterRange,
  jqlOpenAtEnd,
  jqlCreatedInWindow,
  jqlResolvedInWindow,
  jqlFixShipped,
  jqlLeakedByRelease,
  jqlCohortFixedIn,
  jqlCohortCreatedInMonth,
  jqlCohortResolvedInMonth,
  jqlLinkedToCohort,
  jqlCreatedOverall,
  jqlResolvedOverall,
  jqlForPeriodCreated,
  jqlForPeriodResolved,
  jqlForPeriodOpenAtEnd,
  isFutureMonth,
  monthEndDate,
  toIsoDate,
};
