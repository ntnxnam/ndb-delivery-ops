// Extracted from server/services/kpiService.js:10-57 + server/services/kpiPulseService.js:27-35 for D41 shared parity
/**
 * kpiJqlService — pure JQL builders for KPI pages (D1, D41).
 *
 * Canonical source for resolveKpiJql, buildKpiCombinedJql, buildReleaseKpiCombinedJql,
 * buildReleaseKpiResolutionJql (4 buckets), deriveDeferredLabel, appendDeferredExclusion,
 * wrapBase, andJql, statusChangedDuring.
 * Pure functions only — no axios, no shared/connectors import.
 * Team scope via ProductService.getBaseFilter(productId) (D1).
 * No customfield_* literals — via ProductService custom fields / jiraFieldsConfig.json.
 */

import type { ProductService } from './productService.js';

// ---------------------------------------------------------------------------
// Pure helpers — extracted from kpiPulseService.js:27-35
// ---------------------------------------------------------------------------

export function wrapBase(baseJql: string): string {
  const base = String(baseJql || '').trim();
  if (!base) throw new Error('baseJql is required for wrapBase');
  return `(${base})`;
}

export function andJql(...parts: (string | null | undefined | false)[]): string {
  return parts.filter(Boolean).join(' AND ') as string;
}

/** Alias for callers using andParts naming (oncall/cfdcfi compat). */
export const andParts = andJql;

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function statusChangedDuring(base: string, statusName: string, fromIso: string, toIsoInclusive: string): string {
  const before = addDaysIso(toIsoInclusive, 1);
  return andJql(base, `status changed to "${statusName}" after "${fromIso}" before "${before}"`);
}

// ---------------------------------------------------------------------------
// TIMEFRAMES + computePulseWindow — parity with oncallDashboardV2.computePulseWindow
// Used for windowOverride → buildPulse (Overall → null → default 2Q fallback)
// ---------------------------------------------------------------------------

export const TIMEFRAMES = {
  '7d': 7,
  '15d': 15,
  '1M': 30,
  '1Q': 90,
  '2Q': 180,
  '1Y': 365,
  '18M': 540,
  Overall: null,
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

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Derive pulse windowOverride { start, end, label } from timeframe pill.
 * Mirrors oncallDashboardV2.computePulseWindow — Overall → null → default 2Q.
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
// Deferred label helpers — extracted from kpiService.js
// ---------------------------------------------------------------------------

export function deriveDeferredLabel(releaseVersion: string): string {
  return `${(releaseVersion || '').toLowerCase()}-deferred`;
}

export function appendDeferredExclusion(jql: string, releaseVersion: string): string {
  const label = deriveDeferredLabel(releaseVersion);
  return `${jql} AND (labels is EMPTY OR labels != "${label}")`;
}

// ---------------------------------------------------------------------------
// Filter resolution — mirrors kpiService.resolveKpiJql:10-57
// Pure JQL branch returns synchronously; filter= branches delegate to injected fetcher.
// No axios here — caller injects a JiraFilterClient that wraps the transport.
// ---------------------------------------------------------------------------

export interface JiraFilterClient {
  /** GET /rest/api/2/filter/{id} -> { jql?: string } */
  getFilterById(id: string): Promise<{ jql?: string } | null>;
  /** GET /rest/api/2/filter/search?filterName=… -> filter list */
  searchFilters(filterName: string): Promise<Array<{ id: string; name: string; jql?: string }>>;
  /** GET /rest/api/2/filter/favourite -> favourites */
  getFavouriteFilters(): Promise<Array<{ name: string; jql?: string }>>;
}

// TODO: migrate kpiConfig.json type= → issuetype (7 hits, normalized at runtime)
// NOTE: admin-config-preview kept as read branch inside release-gate-ops (dual read+mutate note); no npm run check:manifest exists, so note suffices — if strict guard added, split to skills/admin-config-preview/SKILL.md (toolClass: read, owner: rm-specialist, capabilityType: deterministic)
function normalizeTypeField(jql: string): string {
  return jql.replace(/\btype\s*=/gi, 'issuetype=');
}

/**
 * Resolve a KPI baseQuery to executable JQL.
 * - Plain JQL (no filter= prefix) → returned as-is with type→issuetype normalization.
 * - filter=123 (numeric) → fetch via getFilterById.
 * - filter=Name → search by name, falling back to favourites; on 404 also tries favourites.
 * Preserves favourite+search 404 fallback from kpiService.js:49-53.
 */
export async function resolveKpiJql(
  baseQuery: string | null | undefined,
  filterClient?: JiraFilterClient | null,
): Promise<string | null> {
  const trimmed = (baseQuery || '').trim();
  if (!trimmed) return null;
  const filterMatch = trimmed.match(/^filter\s*=\s*(.+)$/i);
  if (!filterMatch) {
    return normalizeTypeField(trimmed);
  }
  const filterVal = (filterMatch[1] || '').trim();
  if (!filterClient) return trimmed;

  if (/^\d+$/.test(filterVal)) {
    try {
      const res = await filterClient.getFilterById(filterVal);
      if (res && res.jql) return res.jql;
    } catch {
      // fall through to raw
    }
    return trimmed;
  }

  const tryFavouriteOnly = async (): Promise<string | null> => {
    try {
      const favList = await filterClient.getFavouriteFilters();
      const fromFav = (favList || []).find((f) => f.name && String(f.name).trim() === filterVal);
      return fromFav && fromFav.jql ? fromFav.jql : null;
    } catch {
      return null;
    }
  };

  try {
    const filters = await filterClient.searchFilters(filterVal);
    const list = Array.isArray(filters) ? filters : [];
    const byName = list.find((f) => f.name && String(f.name).trim() === filterVal);
    if (byName && byName.jql) return byName.jql;
    const byId = list.find((f) => String(f.id) === filterVal);
    if (byId && byId.jql) return byId.jql;
    const byNameCi = list.find((f) => f.name && String(f.name).trim().toLowerCase() === filterVal.toLowerCase());
    if (byNameCi && byNameCi.jql) return byNameCi.jql;
    const fromFavJql = await tryFavouriteOnly();
    if (fromFavJql) return fromFavJql;
  } catch (e: unknown) {
    const status = (e as { response?: { status?: number } })?.response?.status ?? (e as { status?: number })?.status;
    if (status === 404) {
      const fromFavJql = await tryFavouriteOnly();
      if (fromFavJql) return fromFavJql;
    }
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// Team-scoped KPI JQL — uses ProductService.getBaseFilter(productId) per D1
// ---------------------------------------------------------------------------

export async function buildKpiCombinedJql(
  productId: string,
  kpiBaseQuery: string,
  productService: Pick<ProductService, 'getBaseFilter'>,
  filterClient?: JiraFilterClient | null,
): Promise<string | null> {
  const kpiJql = await resolveKpiJql(kpiBaseQuery, filterClient ?? null);
  if (!kpiJql) return null;
  let teamBaseFilter: string | null = null;
  try {
    teamBaseFilter = productService.getBaseFilter(productId);
  } catch {
    teamBaseFilter = null;
  }
  if (!teamBaseFilter) return kpiJql;
  return `(${teamBaseFilter}) AND (${kpiJql})`;
}

// Release base filter callback — keeps this module config-free (caller supplies jiraRouteHelpers-equivalent).
export type ReleaseBaseFilterFn = (releaseVersion: string, productId: string | null) => string | null;

/**
 * Build release-scoped KPI JQL: <releaseBaseFilter> AND <kpiPart> AND status != Closed.
 * When no release filter, resolves the saved filter to JQL and returns bare.
 */
export async function buildReleaseKpiCombinedJql(
  releaseVersion: string,
  kpiBaseQuery: string,
  getReleaseBaseFilter: ReleaseBaseFilterFn,
  productId: string | null = null,
  filterClient?: JiraFilterClient | null,
): Promise<string | null> {
  const trimmedKpi = (kpiBaseQuery || '').trim();
  if (!trimmedKpi) return null;
  const releaseBaseFilter = getReleaseBaseFilter(releaseVersion, productId);
  if (!releaseBaseFilter) {
    return resolveKpiJql(kpiBaseQuery, filterClient ?? null);
  }
  const kpiPart = /^filter\s*=\s*.+$/i.test(trimmedKpi) ? trimmedKpi : `(${trimmedKpi.replace(/\btype\s*=/gi, 'issuetype=')})`;
  return `${releaseBaseFilter.trim()} and ${kpiPart} and status != Closed`;
}

/**
 * Build release-scoped KPI JQL split by resolution bucket.
 * Four buckets: closed / resolved / others / open (plus total = base).
 * Preserves jqlExtra wrapping: (base) AND (jqlExtra) before bucket clause.
 */
export async function buildReleaseKpiResolutionJql(
  releaseVersion: string,
  kpiBaseQuery: string,
  bucket: 'total' | 'closed' | 'resolved' | 'others' | 'open' | string,
  getReleaseBaseFilter: ReleaseBaseFilterFn,
  productId: string | null = null,
  jqlExtra: string | null = null,
  filterClient?: JiraFilterClient | null,
): Promise<string | null> {
  const trimmedKpi = (kpiBaseQuery || '').trim();
  if (!trimmedKpi) return null;
  const releaseBaseFilter = getReleaseBaseFilter(releaseVersion, productId);

  let base: string;
  if (releaseBaseFilter) {
    const kpiPart = /^filter\s*=\s*.+$/i.test(trimmedKpi) ? trimmedKpi : `(${trimmedKpi.replace(/\btype\s*=/gi, 'issuetype=')})`;
    base = `${releaseBaseFilter.trim()} and ${kpiPart}`;
  } else {
    const resolved = await resolveKpiJql(kpiBaseQuery, filterClient ?? null);
    if (!resolved) return null;
    base = `(${resolved})`;
  }

  const extra = (jqlExtra || '').trim();
  if (extra) {
    base = `(${base}) AND (${extra})`;
  }

  if (bucket === 'closed') return `${base} and status = Closed and resolution in (Fixed, Done, Resolved, Complete, Approved)`;
  if (bucket === 'resolved') return `${base} and status = Resolved and resolution is not EMPTY`;
  if (bucket === 'others') return `${base} and resolution in ("Cannot Reproduce", Duplicate, "Won't Fix", Invalid)`;
  if (bucket === 'open') return `${base} and status not in (Resolved, Closed)`;
  return base;
}

// ---------------------------------------------------------------------------
// Component-scoped KPI JQL — browser-safe SoT in componentReportDerive
// Re-export + productService-aware wrapper for labelPrefix (*-deferred)
// ---------------------------------------------------------------------------

export {
  buildComponentKpiJql,
  buildComponentKpiJqlAsync,
  resolveComponentOwner,
  deriveComponentHealth,
  deriveComponentProjectBreakdown,
  classifyIssueType as classifyComponentIssueType,
  hasMismatch as hasComponentMismatch,
} from '../domain/componentReportDerive.js';

/**
 * Product-aware component KPI JQL: resolves product labelPrefix (*-deferred) + filter.
 * Uses resolveKpiJql + productService.getLabelPrefix for release-agnostic deferred chip.
 */
export async function buildComponentKpiJqlForProduct(
  params: {
    component: string;
    kpiBaseQuery: string | null | undefined;
    productId: string;
    fixVersionScope?: string | null;
    teamBaseFilter?: string | null;
    deferredLabels?: string[] | null;
  },
  productService: Pick<ProductService, 'getBaseFilter' | 'getLabelPrefix'>,
  filterClient?: JiraFilterClient | null,
): Promise<string | null> {
  const { component, kpiBaseQuery, productId, fixVersionScope, teamBaseFilter, deferredLabels } = params;
  let teamFilter = teamBaseFilter ?? null;
  if (!teamFilter) {
    try {
      teamFilter = productService.getBaseFilter(productId);
    } catch {
      teamFilter = null;
    }
  }
  let labelPrefix: string | null = null;
  try {
    labelPrefix = productService.getLabelPrefix(productId);
  } catch {
    labelPrefix = null;
  }
  let resolved = kpiBaseQuery ?? null;
  if (resolved) {
    resolved = await resolveKpiJql(resolved, filterClient ?? null);
  }
  const esc = String(component || '').replace(/"/g, '\\"');
  const componentClause = `(component = "${esc}" OR "Primary Component" = "${esc}")`;
  let kpiClause: string | null = null;
  const raw = String(resolved || '').trim();
  if (raw) {
    const low = raw.toLowerCase();
    if (low === 'deferred' || low === '*_deferred' || low === '*-deferred') {
      if (Array.isArray(deferredLabels)) {
        if (deferredLabels.length > 0) {
          const quoted = deferredLabels.map((l) => `"${String(l).replace(/"/g, '\\"')}"`).join(',');
          kpiClause = `labels in (${quoted})`;
        } else {
          kpiClause = `labels = "__no_deferred_labels__"`;
        }
      } else {
        const prefix = labelPrefix ? String(labelPrefix).trim().replace(/-+$/, '') : null;
        kpiClause = prefix ? `labels = "${prefix}-deferred"` : `labels ~ "*-deferred"`;
      }
    } else {
      kpiClause = `(${raw.replace(/\btype\s*=/gi, 'issuetype=')})`;
    }
  }
  const parts: string[] = [componentClause];
  if (teamFilter && String(teamFilter).trim()) parts.push(`(${String(teamFilter).trim()})`);
  if (kpiClause) parts.push(kpiClause);
  if (fixVersionScope && String(fixVersionScope).trim()) parts.push(`(${String(fixVersionScope).trim()})`);
  return parts.join(' AND ');
}
