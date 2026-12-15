/**
 * sosWeeklyService — SoS weekly status domain service (L2/L3, D41).
 *
 * One service for all filter-generic weekly SoS reports. JQL is built from a
 * saved filter name (e.g. `filter = "NDB-All-SoS"`), not hardcoded NDB strings.
 * Per D1 product-agnostic: filter comes from ProductService.sosBaseFilter or
 * explicit param; per D3 via jiraConnector; per D10 every output cites JQL/keys.
 *
 * Mirrors the 25-row SoS report built 2026-12-15: 482 total SoS issues → 25
 * Features (all open), 22 updated in window, 17 with Status Update in window.
 */

import type { JiraConnector } from '../connectors/jiraConnector.js';
import type { ProductService } from './productService.js';

export interface SosWeeklyParams {
  /** Saved filter JQL fragment, e.g. `filter = "NDB-All-SoS"` or `filter = "NDB-All-Base-Filter"` */
  filter: string;
  /** Rolling window for freshness; defaults to `updated >= -7d` / `cf[45660] >= -7d`. Wired (P4), not dead. */
  windowJql?: string; // e.g. 'updated >= -14d' or 'cf[45660] >= -14d'
  /** ISO date for gate delta math (daysToCC/CG/PG); defaults to today */
  asOfDate?: string; // ISO date for gate delta math
}

export interface SosWeeklyJqlSet {
  allFeatures: string;
  updatedInWindow: string;
  statusUpdatesInWindow: string;
}

/**
 * Build the 3 canonical SoS JQLs for a given filter. Keeps filter-generic
 * standard: Team-SOS / Team-All-Base-Filter all use same shape.
 * windowJql allows custom window (e.g. 14d); asOfDate does not affect JQL.
 */
export function buildSosJql(params: SosWeeklyParams): SosWeeklyJqlSet {
  const filter = params.filter.trim();
  if (!filter) throw new Error('filter is required for SoS JQL (D1)');
  const allFeatures = `${filter} AND issuetype = Feature`;
  // windowJql is an override fragment like "updated >= -14d"; default is last 1 week.
  // For updatedInWindow we use windowJql if provided, else "updated >= -7d".
  const updatedClause = params.windowJql?.trim() || 'updated >= -7d';
  const updatedInWindow = `${allFeatures} AND ${updatedClause}`;
  // Status Update Date is customfield_45660 — use cf[45660] shorthand for fresh window.
  // If caller passed a custom windowJql containing cf[45660], reuse it; else derive: replace leading "updated" with "cf[45660]" or default.
  let statusClause = 'cf[45660] >= -7d';
  if (params.windowJql) {
    const w = params.windowJql.trim();
    if (w.includes('45660') || w.includes('cf[')) statusClause = w;
    else if (w.startsWith('updated')) statusClause = w.replace('updated', 'cf[45660]');
  }
  const statusUpdatesInWindow = `${allFeatures} AND ${statusClause}`;
  return { allFeatures, updatedInWindow, statusUpdatesInWindow };
}

/**
 * Canonical SoS feature fields for VP table (D10). Single source of IDs —
 * mirrors `apps/delivery-ops/server/config/jiraFieldsConfig.json` taxonomy
 * (checkpointDates/statusUpdateDate, content/statusUpdate+executiveStatusUpdate,
 * indicators/riskIndicator+riskAssessment+pathToGreen, checkpointDates/codeComplete+commitGate+promotionGate).
 * Also exposed via ProductService.getCustomFields() — see getSosFieldIds().
 * No new customfield_* may be introduced outside that config (hard line #3).
 */
export const SOS_FIELDS = [
  'summary',
  'status',
  'priority',
  'assignee',
  'fixVersions',
  'updated',
  'customfield_23073', // Status Update — jiraFieldsConfig.fields.content.statusUpdate
  'customfield_45660', // Status Update Date — jiraFieldsConfig.fields.checkpointDates.statusUpdateDate
  'customfield_23560', // Risk Indicator — jiraFieldsConfig.fields.indicators.riskIndicator
  'customfield_47780', // Risk Assessment — jiraFieldsConfig.fields.indicators.riskAssessment
  'customfield_55664', // Path to Green — jiraFieldsConfig.fields.indicators.pathToGreen
  'customfield_11067', // Code Complete — jiraFieldsConfig.fields.checkpointDates.codeComplete
  'customfield_35863', // Commit Gate — jiraFieldsConfig.fields.checkpointDates.commitGate
  'customfield_35864', // Promotion Gate — jiraFieldsConfig.fields.checkpointDates.promotionGate
  'customfield_38460', // Executive Status Update — jiraFieldsConfig.fields.content.executiveStatusUpdate
].join(',');

/** Resolve field IDs via ProductService field map (preferred) or fallback to SOS_FIELDS const. */
export function getSosFieldIds(products?: ProductService, productId?: string): string {
  if (products && productId) {
    try {
      const cf = products.getCustomFields(productId);
      const ids = [
        'summary',
        'status',
        'priority',
        'assignee',
        'fixVersions',
        'updated',
        cf.statusUpdateFieldId,
        cf.statusUpdateDateFieldId,
        cf.riskIndicatorFieldId,
        cf.riskAssessmentFieldId,
        cf.pathToGreenFieldId,
        cf.codeCompleteDateFieldId,
        cf.commitGateDateFieldId,
        cf.promotionGateDateFieldId,
        cf.executiveStatusUpdateFieldId,
      ];
      return ids.join(',');
    } catch {
      // fall through to literal
    }
  }
  return SOS_FIELDS;
}

export interface SosWeeklyServiceOptions {
  jira: JiraConnector;
  products: ProductService;
}

export type SosStaleFlag = 'fresh' | 'touched-no-update' | 'no-touch';

export interface SosFeatureRow {
  key: string;
  summary: string;
  status: string;
  riskIndicator: string;
  riskAssessment: string;
  pathToGreen: string;
  statusUpdate: string;
  statusUpdateDate: string | null;
  executiveStatusUpdate: string;
  codeCompleteDate: string | null;
  commitGateDate: string | null;
  promotionGateDate: string | null;
  updated: string | null;
  daysToCC: number | null;
  daysToCG: number | null;
  daysToPG: number | null;
  staleFlag: SosStaleFlag;
  inWindow: boolean;
  stale: boolean;
  freshnessLabel: string;
  aiVerdict: string;
  jiraUrl: string;
}

export interface SosHealthNarrative {
  headline: string;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  freshCount: number;
  touchedNoUpdateCount: number;
  noTouchCount: number;
  pathToGreenSummary: string[];
  asks: string[];
}

function parseJiraDate(v: unknown): Date | null {
  if (!v || typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function fieldStr(fields: Record<string, unknown>, key: string): string {
  const v = fields[key];
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object' && v !== null && 'value' in (v as Record<string, unknown>)) {
    return String((v as Record<string, unknown>).value ?? '');
  }
  if (typeof v === 'object' && v !== null && 'name' in (v as Record<string, unknown>)) {
    return String((v as Record<string, unknown>).name ?? '');
  }
  return String(v);
}

export class SosWeeklyService {
  private jira: JiraConnector;
  private products: ProductService;

  constructor(opts: SosWeeklyServiceOptions) {
    this.jira = opts.jira;
    this.products = opts.products;
  }

  /** Resolve filter for a team: sosBaseFilter || baseFilter fallback */
  resolveFilter(teamId?: string): string {
    if (teamId) {
      try {
        const team = this.products.getProduct(teamId);
        // team.sosBaseFilter is canonical for SoS; baseFilter is fallback for Team-All-Base-Filter standard
        const raw = team.sosBaseFilter || team.baseFilter;
        if (raw) return raw;
      } catch {
        /* fall through to param */
      }
    }
    throw new Error('filter required: pass teamId with sosBaseFilter/baseFilter or explicit filter param (D1)');
  }

  /** Normalize quoting to JIRA canonical `filter = "NAME"` (with space+quotes) */
  static normalizeFilter(filter: string): string {
    const t = filter.trim();
    // Already quoted: filter = "X" or filter="X"
    const m = t.match(/^filter\s*=\s*"?([^"]+)"?$/i);
    if (m) return `filter = "${m[1].trim()}"`;
    return t;
  }

  async fetchAllFeatures(filter: string) {
    const canonical = SosWeeklyService.normalizeFilter(filter);
    const jql = buildSosJql({ filter: canonical }).allFeatures;
    return this.jira.searchAll(jql, SOS_FIELDS);
  }

  /** Full synthesis for VP table — 9 SoS fields + daysTo + stale + Green→Amber */
  synthesizeRows(
    allFeatures: Array<{ key: string; fields?: Record<string, unknown> }>,
    updatedKeys: Set<string>,
    statusUpdateKeys: Set<string>,
    asOfDateIso?: string,
  ): SosFeatureRow[] {
    const asOf = asOfDateIso ? new Date(asOfDateIso) : new Date();
    const rows: SosFeatureRow[] = allFeatures.map((issue) => {
      const f = (issue.fields ?? {}) as Record<string, unknown>;
      const statusUpdateDate = (f.customfield_45660 as string) ?? null;
      const updated = (f.updated as string) ?? null;
      const ccRaw = (f.customfield_11067 as string) ?? null;
      const cgRaw = (f.customfield_35863 as string) ?? null;
      const pgRaw = (f.customfield_35864 as string) ?? null;
      const riskIndicator = fieldStr(f, 'customfield_23560');
      const riskAssessment = fieldStr(f, 'customfield_47780');
      const pathToGreen = fieldStr(f, 'customfield_55664');

      const daysToCC = (() => {
        const d = parseJiraDate(ccRaw);
        return d ? daysBetween(asOf, d) : null;
      })();
      const daysToCG = (() => {
        const d = parseJiraDate(cgRaw);
        return d ? daysBetween(asOf, d) : null;
      })();
      const daysToPG = (() => {
        const d = parseJiraDate(pgRaw);
        return d ? daysBetween(asOf, d) : null;
      })();

      const inWindow = statusUpdateKeys.has(issue.key);
      const touchedInWindow = updatedKeys.has(issue.key);
      let staleFlag: SosStaleFlag = 'fresh';
      if (!inWindow && touchedInWindow) staleFlag = 'touched-no-update';
      if (!inWindow && !touchedInWindow) staleFlag = 'no-touch';
      const stale = staleFlag !== 'fresh';
      const freshnessLabel =
        staleFlag === 'fresh'
          ? 'fresh'
          : staleFlag === 'touched-no-update'
            ? 'Touched in window but no Status Update'
            : 'No JIRA touch — carried over';

      // Green→Amber: CC overdue but still Green, CG imminent — flag risk
      const normalizedRisk = riskIndicator.toLowerCase();
      const isGreen = normalizedRisk.includes('green');
      const ccOverdue = daysToCC != null && daysToCC < 0;
      const cgImminent = daysToCG != null && daysToCG <= 7;
      let aiVerdict = '';
      if (!riskIndicator) aiVerdict = '⚪ RAG not set';
      else if (normalizedRisk.includes('red')) aiVerdict = '🔴 AI concurs Red';
      else if (normalizedRisk.includes('yellow') || normalizedRisk.includes('amber')) aiVerdict = '🟡 concurs Yellow';
      else if (isGreen && ccOverdue && cgImminent) aiVerdict = '🟠 Green→Amber';
      else if (isGreen) aiVerdict = '🟢 Green credible';
      else aiVerdict = `AI notes ${riskIndicator}`;

      return {
        key: issue.key,
        summary: String(f.summary ?? ''),
        status: String(((f.status as { name?: string })?.name ?? f.status ?? '')),
        riskIndicator,
        riskAssessment,
        pathToGreen,
        statusUpdate: String(f.customfield_23073 ?? ''),
        statusUpdateDate,
        executiveStatusUpdate: String(f.customfield_38460 ?? ''),
        codeCompleteDate: ccRaw,
        commitGateDate: cgRaw,
        promotionGateDate: pgRaw,
        updated,
        daysToCC,
        daysToCG,
        daysToPG,
        staleFlag,
        inWindow,
        stale,
        freshnessLabel,
        aiVerdict,
        jiraUrl: `https://jira.nutanix.com/browse/${issue.key}`,
      };
    });
    return rows;
  }

  buildHealthNarrative(rows: SosFeatureRow[]): SosHealthNarrative {
    const freshCount = rows.filter((r) => r.staleFlag === 'fresh').length;
    const touchedNoUpdateCount = rows.filter((r) => r.staleFlag === 'touched-no-update').length;
    const noTouchCount = rows.filter((r) => r.staleFlag === 'no-touch').length;
    const greenCount = rows.filter((r) => r.riskIndicator.toLowerCase().includes('green')).length;
    const yellowCount = rows.filter((r) => {
      const v = r.riskIndicator.toLowerCase();
      return v.includes('yellow') || v.includes('amber');
    }).length;
    const redCount = rows.filter((r) => r.riskIndicator.toLowerCase().includes('red')).length;
    const pathToGreenSummary = rows
      .filter((r) => r.riskIndicator.toLowerCase().includes('red') || r.riskIndicator.toLowerCase().includes('yellow'))
      .slice(0, 3)
      .map((r) => `${r.key}: ${r.pathToGreen || 'Path to Green not set'}`);
    const overdue = rows.filter((r) => r.daysToCC != null && r.daysToCC < 0);
    const asks: string[] = [];
    if (redCount > 0) asks.push(`${redCount} Red need CG re-baseline`);
    if (overdue.length > 0) asks.push(`${overdue.length} overdue CC — confirm new dates`);
    if (touchedNoUpdateCount + noTouchCount > 0) asks.push(`${touchedNoUpdateCount + noTouchCount} stale — request Status Update refresh`);
    const headline = `**Health:** ${freshCount} fresh · ${touchedNoUpdateCount} touched-no-update · ${noTouchCount} no-touch — ${greenCount} Green / ${yellowCount} Yellow / ${redCount} Red${asks.length ? ' — ' + asks.join('; ') : ''}`;
    return { headline, greenCount, yellowCount, redCount, freshCount, touchedNoUpdateCount, noTouchCount, pathToGreenSummary, asks };
  }
}
