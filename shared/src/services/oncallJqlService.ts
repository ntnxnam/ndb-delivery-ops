// Extracted from server/services/oncallDashboardV2.js:27-81 + server/services/oncallConfigResolve.js:55-70 + server/services/oncallDashboardV2.js:194-200 for D41 shared parity
/**
 * oncallJqlService — pure JQL builders for OnCall dashboards (D1, D3, D41).
 *
 * Canonical source for TIMEFRAMES, timeframeClause, buildTimeframeHeroQueries
 * and baseScopeJql clubbing. No axios, no shared/connectors import.
 * Product-agnostic: team scope via ProductService.getBaseFilter(productId)
 * and config-driven custom fields via jiraFieldsConfig.json — no
 * customfield_* literals in this file.
 */

import type { ProductService } from './productService.js';

// ---------------------------------------------------------------------------
// TIMEFRAMES — exact parity with oncallDashboardV2.js:27-36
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
  if (!tf) return TIMEFRAMES['2Q'];
  const key = String(tf).trim();
  if (Object.prototype.hasOwnProperty.call(TIMEFRAMES, key)) {
    return (TIMEFRAMES as Record<string, number | null>)[key] ?? null;
  }
  const upper = key.toUpperCase();
  for (const k of Object.keys(TIMEFRAMES)) {
    if (k.toUpperCase() === upper) return (TIMEFRAMES as Record<string, number | null>)[k] ?? null;
  }
  return TIMEFRAMES['2Q'];
}

/**
 * Build timeframe date clause: field >= -Nd. Overall = null (no date clause).
 * Mirrors oncallDashboardV2.timeframeClause(field, tf).
 */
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
 * Mirrors oncallDashboardV2.computePulseWindow — Overall → null → default 2Q via buildPulse fallback.
 * Used as windowOverride → buildPulse parity (windowOverride → buildPulse).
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

// ---------------------------------------------------------------------------
// Null-safe AND join — andParts skips falsy clauses (D41 shared parity)
// ---------------------------------------------------------------------------

export function andParts(...parts: (string | null | undefined | false)[]): string {
  return parts.filter(Boolean).join(' AND ') as string;
}

// ---------------------------------------------------------------------------
// Team ownership clause — extracted from oncallConfigResolve.js:55-70
// ---------------------------------------------------------------------------

export interface OncallTeamLike {
  components?: string[];
  leader_outlook_dls?: string[];
  leaderOutlookDLs?: string[];
}

function escComponent(c: string): string | null {
  const s = String(c || '').trim();
  if (!s) return null;
  const esc = s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  if (/[,\s"()]/.test(s)) return `"${esc}"`;
  return esc;
}

/**
 * Build OnCall team ownership clause from team.components + leader DLs.
 * Used when baseScopeJql is `project = ONCALL` so the ownership filter
 * scopes without creating an impossible `project=ONCALL AND project in (ERA…)` intersection.
 */
export function buildOncallTeamClause(team: OncallTeamLike | null | undefined): string | null {
  if (!team) return null;
  const parts: string[] = [];
  const comps = Array.isArray(team.components) ? team.components : [];
  const compTokens = comps.map(escComponent).filter(Boolean) as string[];
  if (compTokens.length) parts.push(`component in (${compTokens.join(', ')})`);
  const dlsRaw: string[] = Array.isArray(team.leader_outlook_dls)
    ? team.leader_outlook_dls
    : Array.isArray(team.leaderOutlookDLs)
      ? team.leaderOutlookDLs
      : [];
  const dlTokens = dlsRaw
    .map((d) => String(d || '').trim())
    .filter(Boolean)
    .map((d) => `membersOf("${d.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}")`);
  if (dlTokens.length) parts.push(`assignee in (${dlTokens.join(', ')})`);
  parts.push('issuetype in ("Era Oncall", "ERA Oncall")');
  if (!parts.length) return null;
  return parts.join(' OR ');
}

// ---------------------------------------------------------------------------
// Base scope JQL builder — mirrors oncallConfigResolve.resolveRuntimeConfig:99-112
// Uses ProductService.getBaseFilter(productId) per D1 (no hardcoded project=ONCALL).
// Team config shape is intentionally minimal (OncallTeamLike) to stay product-agnostic.
// ---------------------------------------------------------------------------

export interface OncallScopeOpts {
  productId: string;
  onCallsKpiBaseQuery?: string | null;
  teamConfig?: OncallTeamLike | null;
  productService: Pick<ProductService, 'getBaseFilter'>;
}

export function buildBaseScopeJql(opts: OncallScopeOpts): string {
  let baseScopeJql = String(opts.onCallsKpiBaseQuery || '').trim();
  if (!baseScopeJql) return '';
  // When scope is ONCALL-only, scope via ownership clause (components/DLs) not the full teamBaseFilter intersection.
  const isOncallScope = /^\s*project\s*=\s*ONCALL\s*$/i.test(baseScopeJql);
  if (isOncallScope) {
    const teamClause = buildOncallTeamClause(opts.teamConfig);
    if (teamClause) return `(${baseScopeJql}) AND (${teamClause})`;
    return baseScopeJql;
  }
  try {
    const teamBaseFilter = opts.productService.getBaseFilter(opts.productId);
    if (teamBaseFilter && baseScopeJql) {
      return `(${teamBaseFilter}) AND (${baseScopeJql})`;
    }
  } catch {
    // product not configured — return bare scope
  }
  return baseScopeJql;
}

// ---------------------------------------------------------------------------
// Seed / open / hero helpers — extracted from oncallConfigResolve + oncallDashboardV2
// ---------------------------------------------------------------------------

export interface OncallCfg {
  baseScopeJql: string;
  onCallProject: string;
  agedOpenDays?: number;
  openStatusJql?: string;
  doneStatusJql?: string;
  needInfoStatus?: string;
  waitingForCustomerStatus?: string;
}

function baseJql(cfg: OncallCfg): string {
  const scope = String(cfg.baseScopeJql || '').trim();
  if (scope) return `(${scope})`;
  return `project = ${cfg.onCallProject}`;
}

export function oncallSeedJql(cfg: OncallCfg): string {
  return andParts(baseJql(cfg), `project = ${cfg.onCallProject}`);
}

export function openJql(cfg: OncallCfg): string {
  return andParts(oncallSeedJql(cfg), cfg.openStatusJql || 'statusCategory != Done');
}

export function escapeLinkedIssuesOfInner(jql: string): string {
  return String(jql || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function linkedOutJql(cfg: OncallCfg): string | null {
  const scope = String(cfg.baseScopeJql || '').trim();
  if (!scope) return null;
  return `issueFunction in linkedIssuesOf("${escapeLinkedIssuesOfInner(scope)}")`;
}

export function cell(count: number | null | undefined, jql: string | null | undefined): { count: number; jql: string | null } {
  return { count: count || 0, jql: jql || null };
}

export function buildHeroQueries(cfg: OncallCfg): Record<string, string> {
  const seed = oncallSeedJql(cfg);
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
    createdPrev7d: andParts(seed, 'created >= -14d', 'created < -7d'),
    closedPrev7d: andParts(seed, 'statusCategory = Done', 'resolved >= -14d', 'resolved < -7d'),
  };
}

/**
 * 8-way hero queries with timeframe-aware closedInWindow + workflow buckets.
 * Preserves andParts null-skip: Overall yields no date clause.
 */
export function buildTimeframeHeroQueries(cfg: OncallCfg, timeframe: string): Record<string, string> {
  const base = buildHeroQueries(cfg);
  const seed = oncallSeedJql(cfg);
  const open = openJql(cfg);
  const doneJql = cfg.doneStatusJql || 'statusCategory = Done';
  const clause = timeframeClause('resolved', timeframe);
  const closedInWindow = clause ? andParts(seed, doneJql, clause) : andParts(seed, doneJql);
  const needInfoStatus = cfg.needInfoStatus || 'Need Info';
  const waitingStatus = cfg.waitingForCustomerStatus || 'Waiting for Customer';
  const needInfoOpen = andParts(open, `status = "${needInfoStatus}"`);
  const waitingCustomerOpen = andParts(open, `status = "${waitingStatus}"`);
  return { ...base, closedInWindow, needInfoOpen, waitingCustomerOpen };
}
