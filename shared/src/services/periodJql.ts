/**
 * periodJql — period windows + JQL builders for Quality Loop.
 * Every query is built here; existing kpiConfig builders untouched.
 * PS/PE are YYYY-MM-DD strings; for Overall PE=today, PS=null.
 */

export type PeriodKind = 'overall' | 'month' | 'quarter' | 'year';

export interface PeriodWindow {
  period: PeriodKind;
  value: string | null;
  start: string | null; // PS inclusive YYYY-MM-DD or null for Overall
  end: string; // PE inclusive YYYY-MM-DD
  label: string;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseMonthValue(value: string): { start: string; end: string; label: string } | null {
  // expect YYYY-MM
  const m = String(value).trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  const start = `${m[1]}-${m[2]}-01`;
  const lastDay = new Date(y, mo, 0).getDate();
  const end = `${m[1]}-${m[2]}-${String(lastDay).padStart(2, '0')}`;
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const label = `${monthNames[mo - 1]} ${y}`;
  return { start, end, label };
}

function fyEndingToStartingYear(fyEnding: number): number {
  // FY27 ending in 2027 => starting 2026 (Aug 2026)
  return fyEnding - 1;
}

function parseFyLabel(value: string): number | null {
  // FY27 or FY2027 or FY27-Q2 etc — extract ending year
  const m = String(value).trim().match(/^FY(\d{2,4})/i);
  if (!m) return null;
  const raw = m[1];
  if (raw.length === 2) return 2000 + Number(raw);
  return Number(raw);
}

function parseQuarterValue(value: string): { fiscalYear: number; quarter: 'Q1'|'Q2'|'Q3'|'Q4'; label: string } | null {
  // FY27-Q2 or FY2027-Q2
  const m = String(value).trim().match(/^FY(\d{2,4})-Q([1-4])$/i);
  if (!m) return null;
  const endingYear = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  const q = `Q${m[2]}` as 'Q1'|'Q2'|'Q3'|'Q4';
  const startingYear = fyEndingToStartingYear(endingYear);
  return { fiscalYear: startingYear, quarter: q, label: `FY${String(endingYear).slice(-2)} ${q}` };
}

function parseYearValue(value: string): { fiscalYear: number; label: string } | null {
  // FY27 or FY2027
  const m = String(value).trim().match(/^FY(\d{2,4})$/i);
  if (!m) return null;
  const endingYear = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  const startingYear = fyEndingToStartingYear(endingYear);
  return { fiscalYear: startingYear, label: `FY${String(endingYear).slice(-2)}` };
}

export function parseCYYearValue(value: string): { year: number; label: string } | null {
  const raw = String(value).trim();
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

export function parseCYQuarterValue(value: string): { year: number; quarter: 'Q1'|'Q2'|'Q3'|'Q4'; label: string } | null {
  const raw = String(value).trim();
  const m = raw.match(/^(?:CY\s*)?(\d{4})-Q([1-4])$/i);
  if (!m) return null;
  const y = Number(m[1]);
  const q = `Q${m[2]}` as 'Q1'|'Q2'|'Q3'|'Q4';
  if (y < 1900 || y > 2100) return null;
  return { year: y, quarter: q, label: `CY ${y} ${q}` };
}

export function getCYQuarterRange(year: number, quarter: string): { startDate: string; endDate: string } | null {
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

// Minimal inline getQuarterRange to avoid cross-runtime CJS import issues
function getQuarterRange(fiscalYear: number, quarter: string): { startDate: string; endDate: string } | null {
  const y = Number(fiscalYear);
  if (Number.isNaN(y) || !quarter) return null;
  switch (String(quarter).toUpperCase()) {
    case 'Q1': return { startDate: `${y}-08-01`, endDate: `${y}-10-31` };
    case 'Q2': return { startDate: `${y}-11-01`, endDate: `${y + 1}-01-31` };
    case 'Q3': return { startDate: `${y + 1}-02-01`, endDate: `${y + 1}-04-30` };
    case 'Q4': return { startDate: `${y + 1}-05-01`, endDate: `${y + 1}-07-31` };
    default: return null;
  }
}

/**
 * Resolve period window. For Overall PE=today, no PS.
 */
export function resolvePeriodWindow(
  period: string,
  value?: string | null,
  asOf: Date = new Date()
): PeriodWindow {
  const p = String(period || 'overall').trim().toLowerCase() as PeriodKind;
  const peToday = toIsoDate(asOf);

  if (p === 'overall') {
    return { period: 'overall', value: null, start: null, end: peToday, label: 'Overall' };
  }

  if (p === 'month') {
    if (!value) throw new Error('month period requires value YYYY-MM');
    const parsed = parseMonthValue(value);
    if (!parsed) throw new Error(`Invalid month value "${value}" — expected YYYY-MM`);
    const today = peToday;
    if (parsed.end > today && value !== toIsoDate(asOf).slice(0, 7)) {
      // allow current month with allowPartial elsewhere; here just compute window
    }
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
      const q1 = getQuarterRange(y.fiscalYear, 'Q1');
      const q4 = getQuarterRange(y.fiscalYear, 'Q4');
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

// ── JQL builders ───────────────────────────────────────────────────────────

function wrapBase(base: string): string {
  const b = String(base || '').trim();
  if (!b) return '';
  // already parenthesised baseQuery from kpiConfig includes parens; ensure wrapping
  if (b.startsWith('(') && b.endsWith(')')) return b;
  return `(${b})`;
}

function quoteDate(d: string): string {
  return `"${d}"`;
}

function escapeJqlString(s: string): string {
  return String(s).replace(/"/g, '\\"');
}

/** Open at end of period: (<base>) AND created <= PE AND (resolutiondate IS EMPTY OR resolutiondate > PE) */
export function jqlOpenAtEnd(base: string, pe: string): string {
  const b = wrapBase(base);
  return `${b} AND created <= ${quoteDate(pe)} AND (resolutiondate is EMPTY OR resolutiondate > ${quoteDate(pe)})`;
}

/** Came in during period: (<base>) AND created >= PS AND created <= PE */
export function jqlCreatedInWindow(base: string, ps: string, pe: string): string {
  const b = wrapBase(base);
  return `${b} AND created >= ${quoteDate(ps)} AND created <= ${quoteDate(pe)}`;
}

/** Resolved during period: (<base>) AND resolutiondate >= PS AND resolutiondate <= PE */
export function jqlResolvedInWindow(base: string, ps: string, pe: string): string {
  const b = wrapBase(base);
  return `${b} AND resolutiondate >= ${quoteDate(ps)} AND resolutiondate <= ${quoteDate(pe)}`;
}

/** Fix shipped (done): (<base>) AND resolutiondate <= PE AND fixVersion in releasedVersions(projectKey) */
export function jqlFixShipped(base: string, pe: string, projectKey: string): string {
  const b = wrapBase(base);
  const pk = String(projectKey || 'ERA').trim();
  return `${b} AND resolutiondate <= ${quoteDate(pe)} AND fixVersion in releasedVersions(${pk})`;
}

/** Leaked by release (cohort): (<base>) AND affectedVersion = "<release>" */
export function jqlLeakedByRelease(base: string, release: string): string {
  const b = wrapBase(base);
  return `${b} AND affectedVersion = "${escapeJqlString(release)}"`;
}

/** Cohort fixed in given release: (<base>) AND affectedVersion="<release>" AND fixVersion="<fixRelease>" AND resolutiondate is not EMPTY */
export function jqlCohortFixedIn(base: string, release: string, fixRelease: string): string {
  const b = wrapBase(base);
  return `${b} AND affectedVersion = "${escapeJqlString(release)}" AND fixVersion = "${escapeJqlString(fixRelease)}" AND resolutiondate is not EMPTY`;
}

/** Cohort burn-down helpers: add cohort clause to created/resolved window */
export function jqlCohortCreatedInMonth(base: string, release: string, ps: string, pe: string): string {
  const b = wrapBase(base);
  return `${b} AND affectedVersion = "${escapeJqlString(release)}" AND created >= ${quoteDate(ps)} AND created <= ${quoteDate(pe)}`;
}
export function jqlCohortResolvedInMonth(base: string, release: string, ps: string, pe: string): string {
  const b = wrapBase(base);
  return `${b} AND affectedVersion = "${escapeJqlString(release)}" AND resolutiondate >= ${quoteDate(ps)} AND resolutiondate <= ${quoteDate(pe)}`;
}

function escapeLinkedIssuesOfInner(jql: string): string {
  return String(jql).replace(/"/g, '\\"');
}

/** OnCall/TH linked to cohort: (<OnCall base>) AND issueFunction in linkedIssuesOf("(<base>) AND affectedVersion="<release>"") */
export function jqlLinkedToCohort(oncallBase: string, cfdBase: string, release: string): string {
  const ob = wrapBase(oncallBase);
  const inner = `${wrapBase(cfdBase)} AND affectedVersion = "${escapeJqlString(release)}"`;
  return `${ob} AND issueFunction in linkedIssuesOf("${escapeLinkedIssuesOfInner(inner)}")`;
}

/** Helper: Overall has no PS — builder chooses correct variant */
export function jqlCreatedOverall(base: string, pe: string): string {
  const b = wrapBase(base);
  return `${b} AND created <= ${quoteDate(pe)}`;
}
export function jqlResolvedOverall(base: string, pe: string): string {
  const b = wrapBase(base);
  return `${b} AND resolutiondate <= ${quoteDate(pe)}`;
}

/** Period-aware wrappers */
export function jqlForPeriodCreated(base: string, win: PeriodWindow): string {
  if (!win.start) return jqlCreatedOverall(base, win.end);
  return jqlCreatedInWindow(base, win.start, win.end);
}
export function jqlForPeriodResolved(base: string, win: PeriodWindow): string {
  if (!win.start) return jqlResolvedOverall(base, win.end);
  return jqlResolvedInWindow(base, win.start, win.end);
}
export function jqlForPeriodOpenAtEnd(base: string, win: PeriodWindow): string {
  return jqlOpenAtEnd(base, win.end);
}

/** Validate month not in future unless allowPartial */
export function isFutureMonth(value: string, asOf: Date = new Date()): boolean {
  const parsed = parseMonthValue(value);
  if (!parsed) return false;
  const today = toIsoDate(asOf);
  // month's first day after today => future
  return parsed.start > today;
}

export function monthEndDate(value: string): string | null {
  const p = parseMonthValue(value);
  return p ? p.end : null;
}
