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
  /** Rolling window for freshness; defaults to last 1 week */
  windowJql?: string; // e.g. 'updated >= -7d' or 'cf[45660] >= -7d'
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
 */
export function buildSosJql(params: SosWeeklyParams): SosWeeklyJqlSet {
  const filter = params.filter.trim();
  if (!filter) throw new Error('filter is required for SoS JQL (D1)');
  const allFeatures = `${filter} AND issuetype = Feature`;
  const updatedInWindow = `${allFeatures} AND updated >= -7d`;
  // Status Update Date is customfield_45660 — use cf[45660] shorthand for fresh window
  const statusUpdatesInWindow = `${allFeatures} AND cf[45660] >= -7d`;
  return { allFeatures, updatedInWindow, statusUpdatesInWindow };
}

export const SOS_FIELDS = [
  'summary', 'status', 'priority', 'assignee', 'fixVersions', 'updated',
  'customfield_23073', // Status Update
  'customfield_45660', // Status Update Date
  'customfield_23560', // Risk Indicator
  'customfield_47780', // Risk Assessment
  'customfield_55664', // Path to Green
  'customfield_11067', // Code Complete
  'customfield_35863', // Commit Gate
  'customfield_35864', // Promotion Gate
  'customfield_38460', // Executive Status Update
].join(',');

export interface SosWeeklyServiceOptions {
  jira: JiraConnector;
  products: ProductService;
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
        const raw = (team as unknown as { sosBaseFilter?: string }).sosBaseFilter || team.baseFilter;
        if (raw) return raw;
      } catch { /* fall through to param */ }
    }
    throw new Error('filter required: pass teamId with sosBaseFilter/baseFilter or explicit filter param (D1)');
  }

  async fetchAllFeatures(filter: string) {
    const jql = buildSosJql({ filter }).allFeatures;
    return this.jira.searchAll(jql, SOS_FIELDS);
  }
}
