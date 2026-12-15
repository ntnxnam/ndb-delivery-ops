/**
 * labelDiscovery — team-scoped deferred label enumeration (D1, D40).
 * Single source for "which labels count as deferred for this team?".
 * Product-agnostic via productService.getLabelPrefix(teamId).
 */

import { getProductService } from './productService.js';
import { JiraConnector } from '../connectors/jiraConnector.js';
import { loadEnv } from '../connectors/env.js';

function escapeRegExp(s: string): string {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanToken(token: string): string {
  return String(token || '').replace(/^Bearer\s+/i, '').trim();
}

/**
 * Fetch distinct labels for a team's issues and filter to deferred pattern.
 * JQL = (teamBaseFilter) AND labels is not EMPTY, fields=labels.
 * Filter: new RegExp(`^${prefix}.*-deferred$`, 'i') where prefix = labelPrefix without trailing dash.
 * Returns sorted distinct labels (e.g. ["ndb-2.11-deferred", ...]).
 */
export async function getTeamDeferredLabels(teamId: string, jiraToken: string): Promise<string[]> {
  const tid = String(teamId || '').trim();
  if (!tid) return [];
  const token = cleanToken(jiraToken);
  if (!token) return [];

  let baseFilter: string | null = null;
  let labelPrefix: string | null = null;
  try {
    const ps = getProductService();
    try {
      baseFilter = ps.getBaseFilter(tid);
    } catch {
      baseFilter = null;
    }
    try {
      labelPrefix = ps.getLabelPrefix(tid);
    } catch {
      labelPrefix = null;
    }
  } catch {
    return [];
  }

  if (!baseFilter || !String(baseFilter).trim()) return [];
  if (!labelPrefix || !String(labelPrefix).trim()) return [];
  const prefixNoDash = String(labelPrefix).trim().replace(/-+$/, '');
  if (!prefixNoDash) return [];

  const jql = `(${String(baseFilter).trim()}) AND labels is not EMPTY`;

  const env = loadEnv({ requirePat: false });
  const connectorEnv = { ...env, jiraPat: token };
  const connector = new JiraConnector(connectorEnv);

  let issues: Array<{ fields?: Record<string, unknown> }> = [];
  try {
    issues = await connector.searchAll(jql, 'labels', {
      pageSize: 100,
      perPageDelayMs: 100,
      maxIssues: 10000,
    });
  } catch {
    return [];
  }

  const distinct = new Set<string>();
  for (const issue of issues) {
    const fields = (issue as { fields?: Record<string, unknown> }).fields || {};
    const labels = (fields as Record<string, unknown>).labels as string[] | undefined;
    if (Array.isArray(labels)) {
      for (const l of labels) {
        if (typeof l === 'string' && l.trim()) distinct.add(l.trim());
      }
    }
  }

  const re = new RegExp(`^${escapeRegExp(prefixNoDash)}.*-deferred$`, 'i');
  return [...distinct].filter((l) => re.test(l)).sort((a, b) => a.localeCompare(b));
}

/**
 * Pure helper — filter a pre-collected label list to the team's deferred pattern.
 * Useful for testing without JIRA round-trip.
 */
export function filterDeferredLabels(allLabels: string[], labelPrefix: string): string[] {
  const prefixNoDash = String(labelPrefix || '').trim().replace(/-+$/, '');
  if (!prefixNoDash) return [];
  const re = new RegExp(`^${escapeRegExp(prefixNoDash)}.*-deferred$`, 'i');
  return (allLabels || []).filter((l) => typeof l === 'string' && re.test(l.trim())).sort((a, b) => a.localeCompare(b));
}
