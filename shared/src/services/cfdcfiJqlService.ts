// Extracted from server/services/cfdcfiDashboardV2.js:24-103 + server/services/cfdcfiConfigResolve.js:56-81 for D41 shared parity
/**
 * cfdcfiJqlService — pure JQL builders for CFD/CFI dashboards (D1, D41).
 *
 * Canonical source for TIMEFRAMES, TOP_QUALIFIER_JQL, TOP_QUALIFIER_SUBCLAUSES,
 * buildQuadrantQueries, buildCustomerFoundQueries and baseScopeJql clubbing.
 * No axios, no shared/connectors import.
 *
 * TOP_QUALIFIER_JQL is the D1-locked fragment from server/config/kpiConfig.json
 * standardKpis Top-CFD/CFI baseQuery. Keep literal in sync with kpiConfig;
 * grep must prove no filter=1425* in this file.
 */

import type { ProductService } from './productService.js';

// ---------------------------------------------------------------------------
// TIMEFRAMES — exact parity with cfdcfiDashboardV2.js:24
// ---------------------------------------------------------------------------

export const TIMEFRAMES = {
  '7d': 7,
  '15d': 15,
  '1M': 30,
  '1Q': 90,
  '2Q': 180,
  '1Y': 365,
  '18M': 540,
  'Overall': null,
} as const;

export type TimeframeKey = keyof typeof TIMEFRAMES;

export function timeframeToDays(tf: string | null | undefined): number | null {
  if (!tf) return TIMEFRAMES['7d'];
  const key = String(tf).trim();
  if (Object.prototype.hasOwnProperty.call(TIMEFRAMES, key)) {
    return (TIMEFRAMES as Record<string, number | null>)[key] ?? null;
  }
  const upper = key.toUpperCase();
  for (const k of Object.keys(TIMEFRAMES)) if (k.toUpperCase() === upper) return (TIMEFRAMES as Record<string, number | null>)[k] ?? null;
  return TIMEFRAMES['7d'];
}

export function timeframeClause(field: string, tf: string): string | null {
  const days = timeframeToDays(tf);
  if (days == null) return null;
  const f = String(field || 'resolved').trim() || 'resolved';
  return `${f} >= -${days}d`;
}

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Derive pulse windowOverride { start, end, label } from timeframe pill.
 * Mirrors cfdcfiDashboardV2.computePulseWindow / oncallDashboardV2.computePulseWindow — Overall → null → default 2Q.
 */
export function computePulseWindow(timeframe: string): { start: string; end: string; label: string } | null {
  const days = timeframeToDays(timeframe);
  if (days == null) return null;
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days);
  return {
    start: toIsoDate(start),
    end: toIsoDate(end),
    label: timeframe === 'Overall' ? 'Overall' : `Last ${timeframe}`,
  };
}

export function andParts(...parts: (string | null | undefined | false)[]): string {
  return parts.filter(Boolean).join(' AND ') as string;
}

export function cell(count: number | null | undefined, jql: string | null | undefined): { count: number; jql: string | null } {
  return { count: count || 0, jql: jql || null };
}

export function keysInJql(keys: string[]): string | null {
  const uniq = [...new Set((keys || []).filter(Boolean))];
  if (!uniq.length) return null;
  if (uniq.length === 1) return `key = ${uniq[0]}`;
  return `key in (${uniq.join(',')})`;
}

function escapeLinkedIssuesOfInner(jql: string): string {
  return String(jql || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function linkedOutJql(cfg: { baseScopeJql: string }): string | null {
  const scope = String(cfg.baseScopeJql || '').trim();
  if (!scope) return null;
  return `issueFunction in linkedIssuesOf("${escapeLinkedIssuesOfInner(scope)}")`;
}

// ---------------------------------------------------------------------------
// TOP_QUALIFIER_JQL — D1 company-wide locked Top qualifier fragment.
// Source: server/config/kpiConfig.json standardKpis Top-CFD (kpi_mlt8xtjw_7iu388x4) / Top-CFI (kpi_mlt8xi2n_z3azrksl) — locked:true.
// Keep literal in sync with kpiConfig standardKpis; grep must prove no filter=1425* in V2 service.
// ---------------------------------------------------------------------------

export const TOP_QUALIFIER_JQL =
  '(priority in ("Blocker - P0", "Critical - P1") AND (issueFunction in linkedIssuesOf("Project = ONCALL") OR "Number of Salesforce Cases" >= 5 OR labels in (EELIST, DevEx-Top-Issue, Serviceability-Promoted) OR ("Number of Salesforce Cases" >= 1 AND Impact in ("Unavailability - Permanent", "Data Loss", Corruption))) OR labels in (NPS_Impacting))';

export const TOP_QUALIFIER_SUBCLAUSES: Array<{ key: string; label: string; jql: string }> = [
  { key: 'oncallLinked', label: 'ONCALL-linked', jql: 'issueFunction in linkedIssuesOf("Project = ONCALL")' },
  { key: 'sfCases5', label: 'SF cases \u22655', jql: '"Number of Salesforce Cases" >= 5' },
  { key: 'eelLabels', label: 'EELIST/DevEx/Serviceability', jql: 'labels in (EELIST, DevEx-Top-Issue, Serviceability-Promoted)' },
  { key: 'impact', label: 'Impact (Unavailability/Data Loss/Corruption)', jql: '"Number of Salesforce Cases" >= 1 AND Impact in ("Unavailability - Permanent", "Data Loss", Corruption)' },
  { key: 'nps', label: 'NPS_Impacting', jql: 'labels in (NPS_Impacting)' },
];

// ---------------------------------------------------------------------------
// Base scope JQL — mirrors cfdcfiConfigResolve.resolveRuntimeConfig:56-81
// Clubbing: matched CFD|CFI baseQueries joined via OR, then AND teamBaseFilter.
// Product-agnostic: teamBaseFilter via ProductService.getBaseFilter(productId) (D1).
// ---------------------------------------------------------------------------

export interface CfdcfiBaseScopeOpts {
  productId: string;
  /** Matched CFD|CFI baseQueries (from kpiConfig filtered by kpiNamePattern ~ CFD|CFI). */
  matchedKpiBaseQueries?: string[];
  productService: Pick<ProductService, 'getBaseFilter'>;
  /** Optional fallback when no matched KPIs (e.g. config file override). */
  fallbackBaseScope?: string | null;
}

export function buildBaseScopeJql(opts: CfdcfiBaseScopeOpts): string {
  let baseScopeJql = String(opts.fallbackBaseScope || '').trim();
  if (opts.matchedKpiBaseQueries && opts.matchedKpiBaseQueries.length) {
    baseScopeJql = opts.matchedKpiBaseQueries.map((q) => `(${q})`).join(' OR ');
  }
  if (!baseScopeJql) return '';
  try {
    const teamBaseFilter = opts.productService.getBaseFilter(opts.productId);
    if (teamBaseFilter && baseScopeJql) {
      return `(${teamBaseFilter}) AND (${baseScopeJql})`;
    }
  } catch {
    // unknown product — return unscoped
  }
  return baseScopeJql;
}

// ---------------------------------------------------------------------------
// Seed / hero / timeframe helpers
// ---------------------------------------------------------------------------

export interface CfdcfiCfg {
  baseScopeJql: string;
  agedOpenDays?: number;
  openStatusJql?: string;
  doneStatusJql?: string;
}

export function baseJql(cfg: CfdcfiCfg): string {
  const scope = String(cfg.baseScopeJql || '').trim();
  if (scope) return `(${scope})`;
  return '';
}

export function cfdcfiSeedJql(cfg: CfdcfiCfg): string {
  return baseJql(cfg);
}

export function openJql(cfg: CfdcfiCfg): string {
  return andParts(cfdcfiSeedJql(cfg), cfg.openStatusJql || 'statusCategory != Done');
}

export function buildHeroQueries(cfg: CfdcfiCfg): Record<string, string> {
  const seed = cfdcfiSeedJql(cfg);
  const open = openJql(cfg);
  const aged = cfg.agedOpenDays || 14;
  return {
    all: seed,
    open,
    closed7d: andParts(seed, 'statusCategory = Done', 'resolved >= -7d'),
    created7d: andParts(seed, 'created >= -7d'),
    agedOpen: andParts(open, `created <= -${aged}d`),
    p0Open: andParts(open, 'priority = "Blocker - P0"'),
    p1Open: andParts(open, 'priority = "Critical - P1"'),
    tbv: andParts(seed, 'status = Resolved', 'resolution is not EMPTY'),
    createdPrev7d: andParts(seed, 'created >= -14d', 'created < -7d'),
    closedPrev7d: andParts(seed, 'statusCategory = Done', 'resolved >= -14d', 'resolved < -7d'),
  };
}

export function buildTimeframeHeroQueries(cfg: CfdcfiCfg, timeframe: string): Record<string, string> {
  const base = buildHeroQueries(cfg);
  const seed = cfdcfiSeedJql(cfg);
  const doneJql = cfg.doneStatusJql || 'statusCategory = Done';
  const clause = timeframeClause('resolved', timeframe);
  const closedInWindow = clause ? andParts(seed, doneJql, clause) : andParts(seed, doneJql);
  return { ...base, closedInWindow };
}

// ---------------------------------------------------------------------------
// Quadrant + customer-found breakdowns — preserve NOT (TOP_QUALIFIER_JQL) wrapping
// ---------------------------------------------------------------------------

/**
 * Build 2×2 quadrant JQLs: timeframe × (Top/Non-Top × Bug/Improvement).
 * Each chip = baseScope AND issuetype AND TopQualifier AND timeframe window.
 * Non-Top uses NOT (TOP_QUALIFIER_JQL) wrapping per JQL correctness.
 */
export function buildQuadrantQueries(cfg: CfdcfiCfg, baseScope: string, timeframe: string): Record<string, string> {
  const base = String(baseScope || (cfg && cfg.baseScopeJql) || '').trim();
  if (!base) return {};
  const clause = timeframeClause('created', timeframe);
  const out: Record<string, string> = {};
  out['top-bug'] = andParts(`(${base})`, 'issuetype = Bug', `(${TOP_QUALIFIER_JQL})`, clause);
  out['top-improvement'] = andParts(`(${base})`, 'issuetype = Improvement', `(${TOP_QUALIFIER_JQL})`, clause);
  out['nontop-bug'] = andParts(`(${base})`, 'issuetype = Bug', `NOT (${TOP_QUALIFIER_JQL})`, clause);
  out['nontop-improvement'] = andParts(`(${base})`, 'issuetype = Improvement', `NOT (${TOP_QUALIFIER_JQL})`, clause);
  return out;
}

/**
 * Build customerFound JQLs: (baseScope) AND (TOP sub-clause) AND (openStatusJql) for each of 5 triggers.
 */
export function buildCustomerFoundQueries(cfg: CfdcfiCfg, baseScope: string): Record<string, string> {
  const base = String(baseScope || (cfg && cfg.baseScopeJql) || '').trim();
  const openStatus = String((cfg && cfg.openStatusJql) || 'statusCategory != Done').trim();
  if (!base) return {};
  const out: Record<string, string> = {};
  for (const s of TOP_QUALIFIER_SUBCLAUSES) {
    out[s.key] = andParts(`(${base})`, `(${s.jql})`, `(${openStatus})`);
  }
  return out;
}
