/**
 * Tool: render_dense_release_email
 *
 * Compact dense release status email (Lighthouse §7) — single table with columns:
 * Ticket/Summary | Status | Remaining gates | Outstanding | Risk/Recovery | AI assessment
 * Gate notation via computeGateMovement (3m / +3w / 5w), Outstanding via breakdownDataMap,
 * Risk/Recovery via RI/RA/PTG/SU compact legend. Email-compatible 640px centered inner table.
 * No LLM inside; caller must supply aiSummary from release-health-briefing prompt.
 * AI assessment column is placeholder "—" unless aiAssessments map provided (second agent will fill).
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildDenseReleaseEmailHtml } from '@portfolio-delivery-ops/shared';

const inputSchema = {
  version: z.string().describe('Release fixVersion, e.g. "NDB-3.0"'),
  aiSummary: z.string().describe('LLM executive summary markdown (3 sections) from release-health-briefing.md; pass null for fallback banner'),
  intelligence: z.object({
    totalFeatures: z.number(),
    selfReportedRisk: z.object({ green: z.number(), yellow: z.number(), red: z.number(), notSet: z.number() }),
    dateMetrics: z.record(z.string(), z.string().nullable()).optional(),
  }).passthrough().describe('From buildReleaseIntelligence / assembleReleaseIntelligence (totalFeatures + selfReportedRisk + dateMetrics)'),
  items: z.array(z.record(z.string(), z.unknown())).describe('Commit items array (raw JIRA issues with fields.key/summary/status/priority + customfield_*); length should equal intelligence.totalFeatures per minimal-architecture'),
  checkpointHistory: z.record(z.string(), z.unknown()).optional().describe('checkpointHistory by key for moved-N + weeks (computeGateMovement) — optional'),
  breakdownDataMap: z.record(z.string(), z.unknown()).optional().describe('breakdownDataMap by key for Outstanding total + Open/IP/Review/Blocked breakdown — optional'),
  ganttConfig: z.record(z.string(), z.unknown()).optional().describe('ganttConfig / releaseVersionsEmailConfig gate boundaries — optional, currently informational'),
  aiAssessments: z.record(z.string(), z.string()).optional().describe('Per-project AI assessment strings by key — optional placeholder "—" when absent (second agent fills)'),
};

export function registerRenderDenseReleaseEmail(server: McpServer): void {
  server.registerTool(
    'render_dense_release_email',
    {
      title: 'Render Dense Release Email',
      description: 'Compact dense release status email (Lighthouse §7): one row per project, single table Ticket/Summary | Status | Remaining gates | Outstanding | Risk/Recovery | AI assessment. Gate notation PG 15 Apr · 3m / +3w / 5w via computeGateMovement, Outstanding via breakdownDataMap, Risk/Recovery RI/RA/PTG/SU legend. Feed intelligence+items from get_release_status + aiSummary from briefing + checkpointHistory/breakdownDataMap/ganttConfig. AI assessment column placeholder "—" unless aiAssessments provided.',
      inputSchema,
      annotations: { title: 'Dense Release Email', readOnlyHint: true, idempotentHint: true },
    },
    async ({ version, aiSummary, intelligence, items, checkpointHistory, breakdownDataMap, ganttConfig, aiAssessments }) => {
      try {
        const html = buildDenseReleaseEmailHtml({
          version,
          intelligence: intelligence as Parameters<typeof buildDenseReleaseEmailHtml>[0]['intelligence'],
          items: items as Parameters<typeof buildDenseReleaseEmailHtml>[0]['items'],
          aiSummary: aiSummary ?? null,
          checkpointHistory: (checkpointHistory ?? null) as Parameters<typeof buildDenseReleaseEmailHtml>[0]['checkpointHistory'],
          breakdownDataMap: (breakdownDataMap ?? null) as Parameters<typeof buildDenseReleaseEmailHtml>[0]['breakdownDataMap'],
          ganttConfig: (ganttConfig ?? null) as Parameters<typeof buildDenseReleaseEmailHtml>[0]['ganttConfig'],
          aiAssessments: (aiAssessments ?? null) as Parameters<typeof buildDenseReleaseEmailHtml>[0]['aiAssessments'],
        });
        return { content: [{ type: 'text', text: html }], structuredContent: { version, htmlLength: html.length, totalFeatures: intelligence.totalFeatures } };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        return { content: [{ type: 'text', text: `Render failed: ${msg}` }], isError: true };
      }
    }
  );
}
