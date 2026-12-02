/**
 * diodosWatchService — keep DIODOS FAQ page in watchlist + scrub for drift.
 *
 * Confluence page: 577849390 — FAQ - Project DIODOS (DPRO space)
 * https://confluence.eng.nutanix.com:8443/spaces/DPRO/pages/577849390/FAQ+-+Project+DIODOS
 *
 * The page is the source of truth for Panacea API/gateway changes (URLs,
 * headers, transports). This service:
 *  - watches the page (so owners get notifications)
 *  - scrubs the page body for API drift signals
 *  - compares declared gateway URLs against current env defaults
 */

import type { ConfluenceConnector } from '../connectors/confluenceConnector.js';
import type { Env } from '../connectors/env.js';

export const DIODOS_PAGE_ID = '577849390';
export const DIODOS_PAGE_URL = 'https://confluence.eng.nutanix.com:8443/spaces/DPRO/pages/577849390/FAQ+-+Project+DIODOS';
export const DIODOS_SPACE = 'DPRO';

export interface DiodosDriftSignal {
  kind: 'url_change' | 'retired_host' | 'new_gateway' | 'header_change' | 'transport_hint' | 'other';
  message: string;
  evidence?: string;
}

export interface DiodosScrubResult {
  pageId: string;
  title: string;
  version: number;
  lastModified: string | null;
  watched: boolean;
  signals: DiodosDriftSignal[];
  summary: string;
}

const KNOWN_RETIRED_HOSTS = ['panacea-dev.eng.nutanix.com'];
const KNOWN_CURRENT_GATEWAYS = [
  'panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean',
  'panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/atlassian',
  'panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/sourcegraph',
  'panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/slack',
];

export function scrubBodyForDrift(body: string, env: Env): DiodosDriftSignal[] {
  const signals: DiodosDriftSignal[] = [];
  const lower = body.toLowerCase();

  // Detect retired hosts mentioned as active
  for (const host of KNOWN_RETIRED_HOSTS) {
    if (lower.includes(host)) {
      // If the page still lists retired host without "retired" nearby, flag it
      const idx = lower.indexOf(host);
      const ctx = lower.slice(Math.max(0, idx - 120), idx + 120);
      if (!ctx.includes('retired') && !ctx.includes('legacy') && !ctx.includes('deprecated')) {
        signals.push({ kind: 'retired_host', message: `Page still references retired host ${host} as if active`, evidence: ctx.slice(0, 200) });
      }
    }
  }

  // Detect current gateways missing
  for (const gw of KNOWN_CURRENT_GATEWAYS) {
    const hostPart = gw.split('/mcp/')[0];
    if (!lower.includes(gw) && !lower.includes(hostPart)) {
      signals.push({ kind: 'new_gateway', message: `Current gateway ${gw} not found on page — page may be stale`, evidence: gw });
    }
  }

  // Detect x-api-key header mentions
  if (lower.includes('x-api-key') || lower.includes('panacea_team_api_key') || lower.includes('panacea_team_api')) {
    signals.push({ kind: 'header_change', message: 'Page mentions x-api-key / PANACEA_TEAM_API_KEY — ensure env.ts allows PANACEA_TEAM_API_KEY', evidence: 'x-api-key' });
  }

  // Transport hints (sse vs streamable-http)
  if (lower.includes('sse') || lower.includes('streamable')) {
    signals.push({ kind: 'transport_hint', message: 'Page discusses transport (SSE/streamable-http) — verify GLEAN_MCP_TRANSPORT handling', evidence: lower.includes('sse') ? 'sse' : 'streamable-http' });
  }

  // Env URL drift
  if (env.gleanMcpUrl && !body.includes(env.gleanMcpUrl) && body.includes('mcp/glean')) {
    signals.push({ kind: 'url_change', message: `Env Glean URL ${env.gleanMcpUrl} not echoed on page — check for drift`, evidence: env.gleanMcpUrl });
  }

  return signals;
}

export class DiodosWatchService {
  constructor(private env: Env, private confluence: ConfluenceConnector) {}

  async watch(): Promise<{ watched: boolean }> {
    return this.confluence.watchPage(DIODOS_PAGE_ID);
  }

  async scrub(): Promise<DiodosScrubResult> {
    let watched = false;
    try {
      const w = await this.confluence.watchPage(DIODOS_PAGE_ID);
      watched = w.watched;
    } catch {
      // watch is best-effort; don't fail scrub
    }

    const page = await this.confluence.getPage(DIODOS_PAGE_ID);
    const meta = await this.confluence.getPageMeta(DIODOS_PAGE_ID).catch(() => ({ lastModified: null }));
    const signals = scrubBodyForDrift(page.bodyStorage || '', this.env);

    const summary =
      signals.length === 0
        ? `DIODOS page v${page.version} — no drift detected`
        : `DIODOS page v${page.version} — ${signals.length} signal(s): ${signals.map((s) => s.kind).join(', ')}`;

    return {
      pageId: page.id,
      title: page.title,
      version: page.version,
      lastModified: (meta as { lastModified?: string | null }).lastModified ?? null,
      watched,
      signals,
      summary,
    };
  }
}
