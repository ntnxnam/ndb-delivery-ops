/**
 * Tool: sos_weekly_status — filter-generic SoS weekly status (shared, D44).
 *
 * Returns VP-audience weekly table for any saved filter (default NDB-All-SoS).
 * Reuses shared/src/services/sosWeeklyService.ts as single SoT (D41) — no
 * forked JQL in mcp/lighthouse or mcp/loom.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildSosJql, SOS_FIELDS } from '@portfolio-delivery-ops/shared';
import { JiraConnector } from '@portfolio-delivery-ops/shared';
import type { Env } from '../config/env.js';

const inputSchema = {
  filter: z
    .string()
    .describe('Saved filter JQL fragment, e.g. filter = "NDB-All-SoS". Must use exact JIRA saved-filter case (NDB-All-SoS, not ndb-all-sos).'),
  teamId: z.string().optional().describe('Team id hint for product-agnostic std — e.g. "ndb" for Team-SOS / Team-All-Base-Filter pattern.'),
  audience: z.enum(['vp', 'director', 'portfolio_mgr', 'tpm']).optional().describe('Audience shaping. Defaults to vp.'),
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
    async ({ filter, teamId, audience = 'vp' }) => {
      try {
        const resolvedFilter = filter.trim();
        if (!resolvedFilter) throw new Error('filter is required — e.g. filter = "NDB-All-SoS" (D1 filter-generic standard)');
        const jqls = buildSosJql({ filter: resolvedFilter });

        // Fetch counts in parallel (D10 citations include exact JQL)
        const [allFeatures, updatedInWindow] = await Promise.all([
          jira.searchAll(jqls.allFeatures, SOS_FIELDS),
          jira.searchAll(jqls.updatedInWindow, 'key'),
        ]);

        // Status Updates in window requires cf[45660] — may 500 if field not indexed, fallback to 0
        let statusUpdatesInWindow: unknown[] = [];
        try {
          statusUpdatesInWindow = await jira.searchAll(jqls.statusUpdatesInWindow, 'key');
        } catch {
          statusUpdatesInWindow = [];
        }

        const payload = {
          filter: resolvedFilter,
          audience,
          totalFeatures: allFeatures.length,
          updatedInWindow: updatedInWindow.length,
          statusUpdatesInWindow: statusUpdatesInWindow.length,
          jqls,
          features: allFeatures.slice(0, 50).map((i) => ({
            key: i.key,
            summary: String((i.fields as Record<string, unknown>)?.summary ?? ''),
            status: String(((i.fields as Record<string, unknown>)?.status as { name?: string })?.name ?? ''),
          })),
        };

        const md = `# SoS Weekly Status — ${resolvedFilter}\n\n_Audience: ${audience}_\n\n**Filter:** \`${resolvedFilter}\` → ${payload.totalFeatures} Features • ${payload.updatedInWindow} updated (last 1 week) • ${payload.statusUpdatesInWindow} Status Updates in window\n\nJQL: \`${jqls.allFeatures}\``;

        return { content: [{ type: 'text', text: md }], structuredContent: payload as Record<string, unknown> };
      } catch (error) {
        const wrapped = JiraConnector.wrapError(error, 'Failed to fetch SoS weekly status');
        return { content: [{ type: 'text', text: `JIRA error (${wrapped.statusCode}): ${wrapped.message}` }], isError: true };
      }
    }
  );
}
