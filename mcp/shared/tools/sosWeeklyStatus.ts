/**
 * Tool: sos_weekly_status — filter-generic SoS weekly status (shared, D44).
 *
 * Returns VP-audience weekly table for any saved filter (default NDB-All-SoS).
 * Reuses shared/src/services/sosWeeklyService.ts as single SoT (D41) — no
 * forked JQL in mcp/lighthouse or mcp/loom.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildSosJql, SOS_FIELDS, SosWeeklyService } from '@portfolio-delivery-ops/shared';
import { JiraConnector } from '@portfolio-delivery-ops/shared';
import { getProductService } from '@portfolio-delivery-ops/shared';
import type { Env } from '../config/env.js';

const inputSchema = {
  filter: z
    .string()
    .optional()
    .describe('Saved filter JQL fragment, e.g. filter = "NDB-All-SoS". Must use exact JIRA saved-filter case (NDB-All-SoS, not ndb-all-sos). If omitted, resolved via teamId.'),
  teamId: z.string().optional().describe('Team id hint for product-agnostic std — e.g. "ndb" for Team-SOS / Team-All-Base-Filter pattern.'),
  audience: z.enum(['vp', 'director', 'portfolio_mgr', 'tpm']).optional().describe('Audience shaping. Defaults to vp.'),
  asOfDate: z.string().optional().describe('ISO date for gate delta math, e.g. 2026-12-15'),
  windowJql: z.string().optional().describe('Custom rolling window clause, e.g. updated >= -14d'),
};

export function registerSosWeeklyStatus(server: McpServer, env: Env): void {
  const jira = new JiraConnector(env);

  server.registerTool(
    'sos_weekly_status',
    {
      title: 'SoS Weekly Status (VP)',
      description:
        'VP weekly status for any Team SoS / Team-All-Base-Filter: total Features, updated in window, Status Updates in window, with gate dates (CC/CG/PG) and RAG. Filter-generic standard — default NDB-All-SoS (25 Features as-of Dec 2026). Use when user asks for weekly status, SoS report, or Team-SOS / Team-All-Base-Filter roll-up.',
      inputSchema,
      annotations: { title: 'SoS Weekly Status', readOnlyHint: true, idempotentHint: true },
    },
    async ({ filter, teamId, audience = 'vp', asOfDate, windowJql }) => {
      try {
        // Wire teamId via ProductService.resolve → sosBaseFilter preferred, baseFilter fallback (D1)
        let resolvedFilter = filter?.trim() ?? '';
        if (!resolvedFilter && teamId) {
          try {
            const products = getProductService();
            const svc = new SosWeeklyService({ jira, products });
            resolvedFilter = svc.resolveFilter(teamId);
          } catch {
            // fall through to error below
          }
        }
        // Normalize quoting to canonical `filter = "NAME"` for citation consistency
        if (resolvedFilter) resolvedFilter = SosWeeklyService.normalizeFilter(resolvedFilter);
        if (!resolvedFilter) throw new Error('filter is required — e.g. filter = "NDB-All-SoS" or pass teamId with sosBaseFilter/baseFilter (D1 filter-generic standard)');
        const jqls = buildSosJql({ filter: resolvedFilter, windowJql, asOfDate });
        const asOf = asOfDate || new Date().toISOString().slice(0, 10);

        // Fetch all + window slices + total count for VP coverage (D10 citations include exact JQL)
        const [allFeatures, updatedInWindow, totalIssues] = await Promise.all([
          jira.searchAll(jqls.allFeatures, SOS_FIELDS),
          jira.searchAll(jqls.updatedInWindow, 'key'),
          // 482 total snapshot via maxResults=0 count (per Exec High 4) — surface totalIssues for L1
          jira.searchCount(jqls.allFeatures.replace(' AND issuetype = Feature', '')).catch(() => 0),
        ]);

        // 0-Features guard — fail fast with actionable error, not empty table
        if (allFeatures.length === 0) {
          const msg = `No Features found for ${resolvedFilter} — check filter name case (NDB-All-SoS is canonical, lowercase 400s) and that the saved filter contains issues. JQL: \`${jqls.allFeatures}\``;
          return { content: [{ type: 'text', text: msg }], isError: true };
        }

        let statusUpdatesInWindow: Array<{ key: string }> = [];
        try {
          const res = await jira.searchAll(jqls.statusUpdatesInWindow, 'key');
          statusUpdatesInWindow = res as Array<{ key: string }>;
        } catch {
          statusUpdatesInWindow = [];
        }

        const updatedKeys = new Set(updatedInWindow.map((i: { key: string }) => i.key));
        const statusKeys = new Set(statusUpdatesInWindow.map((i) => i.key));

        // Delegate synthesis to service (full 9-field VP rows + daysTo + stale flags)
        const products = (() => {
          try {
            return getProductService();
          } catch {
            return undefined;
          }
        })();
        const svc = products ? new SosWeeklyService({ jira, products }) : null;
        const rows = svc
          ? svc.synthesizeRows(allFeatures as Array<{ key: string; fields?: Record<string, unknown> }>, updatedKeys, statusKeys, asOf)
          : allFeatures.slice(0, 50).map((i) => ({
              key: i.key,
              summary: String((i.fields as Record<string, unknown>)?.summary ?? ''),
              status: String(((i.fields as Record<string, unknown>)?.status as { name?: string })?.name ?? ''),
              jiraUrl: `https://jira.nutanix.com/browse/${i.key}`,
            }));

        const health = svc ? svc.buildHealthNarrative(rows as unknown as Parameters<NonNullable<typeof svc>['buildHealthNarrative']>[0]) : null;

        const payload = {
          filter: resolvedFilter,
          audience,
          asOfDate: asOf,
          totalFeatures: allFeatures.length,
          totalIssues,
          updatedInWindow: updatedInWindow.length,
          statusUpdatesInWindow: statusUpdatesInWindow.length,
          jqls,
          features: rows,
          health,
          citations: {
            all: jqls.allFeatures,
            updated: jqls.updatedInWindow,
            statusUpdates: jqls.statusUpdatesInWindow,
          },
          fieldIds: {
            statusUpdate: 'customfield_23073',
            statusUpdateDate: 'customfield_45660',
            riskIndicator: 'customfield_23560',
            riskAssessment: 'customfield_47780',
            pathToGreen: 'customfield_55664',
            codeComplete: 'customfield_11067',
            commitGate: 'customfield_35863',
            promotionGate: 'customfield_35864',
            executiveStatusUpdate: 'customfield_38460',
          },
        };

        // L1 health narrative + markdown table with per-row KEY links and field-ID header (D10/D6 vp)
        const healthLine = health ? health.headline : `**Health:** ${payload.statusUpdatesInWindow} fresh · ${payload.updatedInWindow - payload.statusUpdatesInWindow} touched-no-update · ${payload.totalFeatures - payload.updatedInWindow} no-touch`;
        const pathLines = health?.pathToGreenSummary?.length ? `\nPath to Green: ${health.pathToGreenSummary.join(' | ')}` : '';
        const jqlLinks = `JQL: [all 25](${encodeURI(`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(jqls.allFeatures)}`)}) · [${payload.updatedInWindow} updated](${encodeURI(`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(jqls.updatedInWindow)}`)}) · [${payload.statusUpdatesInWindow} Status Updates](${encodeURI(`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(jqls.statusUpdatesInWindow)}`)})`;
        const fieldHeader = `Fields: Status Update (23073) @45660 · Risk Indicator (23560) · Risk Assessment (47780) · Path to Green (55664) · CC (11067) · CG (35863) · PG (35864) · Executive (38460)`;

        // Build 25-row table rows with citations
        const tableHeader = `| Key | Summary | Risk assessed using AI (VP) — cited |`;
        const tableSep = `|---|---|---|`;
        const tableRows = (rows as Array<Record<string, unknown>>)
          .map((r) => {
            const keyLink = `[${r.key}](${(r.jiraUrl as string) || `https://jira.nutanix.com/browse/${r.key}`})`;
            const summary = String(r.summary ?? '').slice(0, 120);
            const risk = (r as Record<string, unknown>).riskIndicator ? `${(r as Record<string, unknown>).aiVerdict ?? ''} — ${(r as Record<string, unknown>).riskIndicator as string}` : String((r as Record<string, unknown>).status ?? '');
            const riskAssessment = (r.riskAssessment as string) ? ` RA: ${String(r.riskAssessment).slice(0, 80)}` : '';
            const ptg = (r.pathToGreen as string) ? ` PtG: ${String(r.pathToGreen).slice(0, 80)}` : '';
            const freshness = (r.freshnessLabel as string) ? ` _${r.freshnessLabel}_` : '';
            const cc = r.codeCompleteDate ? ` CC ${String(r.codeCompleteDate).slice(0, 10)}${r.daysToCC != null ? ` (${(r.daysToCC as number) > 0 ? '+' : ''}${r.daysToCC}d)` : ''}` : ' CC *not set*';
            const cg = r.commitGateDate ? ` · CG ${String(r.commitGateDate).slice(0, 10)}${r.daysToCG != null ? ` (${(r.daysToCG as number) > 0 ? '+' : ''}${r.daysToCG}d)` : ''}` : ' · CG *not set*';
            const pg = r.promotionGateDate ? ` · PG ${String(r.promotionGateDate).slice(0, 10)}` : '';
            const cites = ` [source: ${r.key}](https://jira.nutanix.com/browse/${r.key})`;
            return `| ${keyLink} | ${summary} | ${risk}${riskAssessment}${ptg} —${cc}${cg}${pg}${freshness}${cites} |`;
          })
          .join('\n');

        const md = `# SoS Weekly Status — ${resolvedFilter}\n\n_Audience: ${audience} · As of: ${asOf} · Window: last 1 week_\n\n${healthLine}${pathLines}\n\n**Filter:** \`${resolvedFilter}\` → ${payload.totalFeatures} Features • ${payload.updatedInWindow} updated (last 1 week) • ${payload.statusUpdatesInWindow} Status Updates in window • ${payload.totalIssues || '—'} total SoS issues\n\n${jqlLinks}\n\n${fieldHeader}\n\n${tableHeader}\n${tableSep}\n${tableRows}\n`;

        return { content: [{ type: 'text', text: md }], structuredContent: payload as unknown as Record<string, unknown> };
      } catch (error) {
        const wrapped = JiraConnector.wrapError(error, 'Failed to fetch SoS weekly status');
        return { content: [{ type: 'text', text: `JIRA error (${wrapped.statusCode}): ${wrapped.message}` }], isError: true };
      }
    }
  );
}
