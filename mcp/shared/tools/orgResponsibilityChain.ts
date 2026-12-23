/**
 * Tool: get_org_responsibility_chain
 *
 * Returns full org responsibility chain for a component owner until dev owner's director/VP.
 * Product-agnostic: walks teamBoardConfig leadership + ndbLeaderOrgConfig leaders fallback for NDB.
 * Uses shared/src/services/orgResponsibilityService (SoT).
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getOrgResponsibilityChain } from '@portfolio-delivery-ops/shared';
import { getProductService } from '@portfolio-delivery-ops/shared';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function defaultTeamBoardPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // mcp/shared/tools -> mcp/shared -> mcp -> monorepo -> apps/delivery-ops/server/config
  const sharedRoot = resolve(here, '..', '..'); // mcp/shared/tools -> mcp/shared
  const monorepoRoot = resolve(sharedRoot, '..', '..'); // mcp/shared -> monorepo (via mcp)
  // Try monorepo route
  const candidates = [
    join(monorepoRoot, 'apps', 'delivery-ops', 'server', 'config', 'teamBoardConfig.json'),
    join(process.cwd(), 'apps', 'delivery-ops', 'server', 'config', 'teamBoardConfig.json'),
  ];
  for (const p of candidates) if (existsSync(p)) return p;
  return candidates[0]!;
}

function defaultNdbLeaderOrgPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const sharedRoot = resolve(here, '..', '..');
  const monorepoRoot = resolve(sharedRoot, '..', '..');
  const candidates = [
    join(monorepoRoot, 'apps', 'delivery-ops', 'server', 'config', 'ndbLeaderOrgConfig.json'),
    join(process.cwd(), 'apps', 'delivery-ops', 'server', 'config', 'ndbLeaderOrgConfig.json'),
  ];
  for (const p of candidates) if (existsSync(p)) return p;
  return candidates[1]!;
}

function loadJsonSafe(p: string): unknown | null {
  try {
    if (!existsSync(p)) return null;
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

const inputSchema = {
  component: z.string().optional().describe('Component name e.g. NDB-Backup-Restore, NDB. Exact/regex/ci matched via componentOwnership'),
  ownerDisplayName: z.string().optional().describe('Owner displayName fallback e.g. Suseendran Babu N, Akshay Chandak'),
  ownerHandle: z.string().optional().describe('Owner handle/JIRA username e.g. akshay, suseendran.babu'),
  team: z.string().optional().default('ndb').describe('Team/product id e.g. ndb, prism-infra. Defaults to ndb'),
};

export function registerOrgResponsibilityChain(server: McpServer): void {
  server.registerTool(
    'get_org_responsibility_chain',
    {
      title: 'Get Org Responsibility Chain',
      description: 'Full org responsibility chain for a component owner until director/VP. Resolves owner via componentReportDerive (componentOwnership or JIRA lead) then walks leadership trees (teamBoardConfig + ndbLeaderOrgConfig). Use when user asks who owns a component, escalation path, or Owner → Director → Exec with citations.',
      inputSchema,
      annotations: { title: 'Org Responsibility Chain', readOnlyHint: true, idempotentHint: true },
    },
    async ({ component, ownerDisplayName, ownerHandle, team = 'ndb' }) => {
      try {
        if (!component && !ownerDisplayName && !ownerHandle) {
          return { content: [{ type: 'text', text: 'Missing input: provide component or ownerDisplayName or ownerHandle' }], isError: true };
        }
        const teamId = String(team || 'ndb').trim().toLowerCase() || 'ndb';

        // Load team leadership + componentOwnership via ProductService or direct JSON
        let teamLeadership: unknown = null;
        let componentOwnership: Record<string, { owner: string; ownerDisplayName?: string } | string> | null = null;
        let ndbLeaderOrg: unknown = null;

        try {
          const ps = getProductService();
          const prod = ps.getProduct(teamId);
          const rawTeam = prod as unknown as Record<string, unknown>;
          teamLeadership = rawTeam.leadership || null;
          componentOwnership = (rawTeam.componentOwnership as Record<string, { owner: string; ownerDisplayName?: string } | string>) || {};
        } catch {
          // fallback to direct file
          const tb = loadJsonSafe(defaultTeamBoardPath()) as Record<string, unknown> | null;
          const teams = Array.isArray((tb as Record<string, unknown>)?.teams) ? ((tb as Record<string, unknown>).teams as Array<Record<string, unknown>>) : [];
          const t = teams.find((x) => String(x.id || '').toLowerCase() === teamId);
          if (t) {
            teamLeadership = (t.leadership as unknown) || null;
            componentOwnership = (t.componentOwnership as Record<string, { owner: string; ownerDisplayName?: string } | string>) || {};
          }
        }

        // per-team leaderOrg first, fallback to file for NDB (A26)
        try {
          const ps2 = getProductService();
          const prod2 = (ps2 as unknown as { getLeaderOrg?: (id:string)=>unknown }).getLeaderOrg?.(teamId);
          if (prod2 && typeof prod2 === 'object') ndbLeaderOrg = prod2;
        } catch {}
        if (!ndbLeaderOrg && teamId === 'ndb') ndbLeaderOrg = loadJsonSafe(defaultNdbLeaderOrgPath());

        const result = getOrgResponsibilityChain({
          component: component || null,
          ownerDisplayName: ownerDisplayName || null,
          ownerHandle: ownerHandle || null,
          teamId,
          componentOwnership,
          teamLeadership,
          ndbLeaderOrg,
        });

        const mdLines: string[] = [];
        mdLines.push(`# Org Responsibility Chain — ${result.component || result.owner.displayName} (team: ${teamId})`);
        mdLines.push('');
        mdLines.push(`**Owner:** ${result.owner.displayName}${result.owner.handle ? ` (${result.owner.handle})` : ''} — source: ${result.owner.source} — cite: \`${result.owner.cite}\``);
        mdLines.push('');
        mdLines.push('| Level | Display Name | Role | Handle | Cite |');
        mdLines.push('|---|---|---|---|---|');
        for (const e of result.chain) {
          mdLines.push(`| ${e.level} | ${e.displayName} | ${e.role || ''} | ${e.handle || ''} | \`${e.cite}\` |`);
        }
        mdLines.push('');
        mdLines.push(`Leadership source: ${result.leadershipSource}`);

        return {
          content: [{ type: 'text', text: mdLines.join('\n') }],
          structuredContent: result as unknown as Record<string, unknown>,
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        return { content: [{ type: 'text', text: `Failed to get org chain: ${msg}` }], isError: true };
      }
    },
  );
}
