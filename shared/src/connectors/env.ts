/**
 * Environment + configuration for shared connectors.
 *
 * Shared between mcp/* and apps/delivery-ops/server. Each runtime
 * loads env once and passes the resulting object to connector
 * constructors.
 *
 * Per `no-localhost.mdc`, NO defaults that reference localhost in
 * production code.
 */

export interface Env {
  /** e.g. https://jira.nutanix.com (no trailing slash). Required. */
  jiraBaseUrl: string;
  /**
   * JIRA **Data Center** Personal Access Token.
   * Sent as `Authorization: Bearer`. Not a Cloud API token; not Basic; not OAuth.
   */
  jiraPat: string;
  /** Per-request timeout in milliseconds. Default 30s. */
  jiraTimeoutMs: number;
  /** Optional HTTPS proxy URL for corporate environments. */
  httpsProxy: string | null;
  /** Confluence base URL. Optional until Phase D2 (Confluence connector). */
  confluenceBaseUrl?: string;
  /** Confluence PAT — may reuse the JIRA PAT if Atlassian SSO. */
  confluencePat?: string;
  /** Optional GitHub PAT for api.github.com (Bearer). */
  githubToken?: string;
  /** Default product id when caller omits it (typical: 'ndb'). */
  defaultProductId: string | null;
  /** Glean MCP endpoint — Panacea AIGW gateway. */
  gleanMcpUrl: string;
  /** MCP transport for Glean: sse | streamable-http | auto */
  gleanMcpTransport: 'sse' | 'streamable-http' | 'auto';
  /** Panacea gateway API key for x-api-key header (Glean/Atlassian/Sourcegraph/Slack). */
  panaceaApiKey: string | null;
  /** Glean-specific alias for panaceaApiKey */
  gleanMcpApiKey: string | null;
  /** Timeout for Glean MCP calls */
  gleanTimeoutMs: number;
  /** Allowlist for Glean tools exposed to agents */
  gleanAllowedTools: string[];
  /** Limits for Glean queries */
  gleanMaxQueryChars: number;
  gleanMaxResults: number;
  gleanMaxDocBytes: number;
  gleanMaxContextChars: number;
  /** DIODOS Confluence watch page id */
  diodosPageId: string | null;
}

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_GLEAN_URL = 'https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean';
const DEFAULT_GLEAN_TIMEOUT_MS = 15000;
const DEFAULT_GLEAN_ALLOWED_TOOLS = [
  'glean_search',
  'glean.company_search',
  'glean.chat',
  'glean.people_search',
  'glean.read_document',
  'glean.read_documents',
  'company_search',
  'chat',
  'people_search',
  'read_document',
  'read_documents',
  'search',
];
const LEGACY_GLEAN_URL = 'https://panacea-dev.eng.nutanix.com/mcp/glean';

export interface LoadEnvOptions {
  /**
   * Throw when no JIRA PAT is found in the process environment.
   *
   * Default: `true` (backward compatible with mcp servers and any other
   * batch-process caller where the PAT must be set at boot).
   *
   * HTTP server routes that accept a per-user PAT in the request should
   * pass `false` — they intend to override `jiraPat` after `loadEnv()`
   * returns, and don't want the env-level check to fail when no
   * process-wide PAT exists.
   */
  requirePat?: boolean;
}

export function loadEnv(options?: LoadEnvOptions): Env {
  const requirePat = options?.requirePat ?? true;
  let rawJiraBaseUrl = process.env.JIRA_BASE_URL || process.env.JIRA_BASE || '';
  // Fallback to server/config/jiraConfig.json when running inside delivery-ops
  // (org-wide exempt file, not a hardcoded default). Keeps shared usable standalone
  // (env still required) while allowing server to be config-file-driven.
  if (!rawJiraBaseUrl) {
    // Try delivery-ops org-wide config as fallback (env wins; no hardcoded URL).
    // Works both from src (ts-node) and dist (node) — try cwd-relative then repo-relative.
    const candidates = [
      // when cwd is repo root (normal: npm --workspace …)
      'apps/delivery-ops/server/config/jiraConfig.json',
      // when cwd is apps/delivery-ops/server
      'server/config/jiraConfig.json',
      // when shared is built to dist and caller is server
      '../../apps/delivery-ops/server/config/jiraConfig.json',
    ];
    for (const rel of candidates) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const cfg = require(rel.startsWith('.') ? rel : `${process.cwd()}/${rel}`);
        if (cfg?.baseUrl) { rawJiraBaseUrl = String(cfg.baseUrl); break; }
      } catch {}
      try {
        const fs = require('fs'); const path = require('path');
        const abs = path.isAbsolute(rel) ? rel : path.join(process.cwd(), rel);
        if (fs.existsSync(abs)) {
          const cfg = JSON.parse(fs.readFileSync(abs, 'utf8'));
          if (cfg?.baseUrl) { rawJiraBaseUrl = String(cfg.baseUrl); break; }
        }
      } catch {}
    }
  }
  if (!rawJiraBaseUrl) {
    throw new Error('JIRA_BASE_URL is required — set JIRA_BASE_URL env or jiraConfig.json baseUrl (no hardcoded default)');
  }
  const jiraBaseUrl = rawJiraBaseUrl.replace(/\/+$/, '');
  const jiraPat = process.env.JIRA_PAT || process.env.JIRA_TOKEN || '';
  if (requirePat && !jiraPat) {
    throw new Error(
      'JIRA_PAT (or JIRA_TOKEN) is required. Set it in your environment, ' +
        'or call loadEnv({ requirePat: false }) when overriding per-request.'
    );
  }
  const jiraTimeoutMs = Number(process.env.JIRA_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const httpsProxy =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    null;
  const confluenceBaseUrl = process.env.CONFLUENCE_BASE_URL
    ? process.env.CONFLUENCE_BASE_URL.replace(/\/+$/, '')
    : undefined;
  const confluencePat = process.env.CONFLUENCE_PAT || jiraPat || undefined;
  const githubToken = process.env.GITHUB_TOKEN || undefined;
  const defaultProductId =
    process.env.DEFAULT_PRODUCT_ID ||
    process.env.NDB_DEFAULT_TEAM_ID || // legacy
    null;

  // ── Panacea / Glean MCP ───────────────────────────────────────────────────
  // GLEAN_MCP_URL defaults to current gamma AIGW only when no env value is provided.
  // Legacy panacea-dev URL is auto-migrated with a warning.
  let gleanMcpUrl = (
    process.env.GLEAN_MCP_URL ||
    process.env.PANACEA_GLEAN_URL ||
    process.env.PANACEA_MCP_GLEAN_URL ||
    DEFAULT_GLEAN_URL
  ).replace(/\/+$/, '');
  if (gleanMcpUrl === LEGACY_GLEAN_URL) {
    gleanMcpUrl = DEFAULT_GLEAN_URL;
    if (process.env.NODE_ENV !== 'test') {
      console.warn(`[env] GLEAN_MCP_URL used retired host ${LEGACY_GLEAN_URL} — migrated to ${DEFAULT_GLEAN_URL}`);
    }
  }
  const rawTransport = (process.env.GLEAN_MCP_TRANSPORT || 'auto').toLowerCase().trim();
  const gleanMcpTransport: Env['gleanMcpTransport'] =
    rawTransport === 'sse' ? 'sse'
    : rawTransport === 'streamable-http' || rawTransport === 'http' || rawTransport === 'streamable_http' ? 'streamable-http'
    : 'auto';
  const panaceaApiKey =
    process.env.PANACEA_TEAM_API_KEY ||
    process.env.PANACEA_API_KEY ||
    process.env.GLEAN_MCP_API_KEY ||
    process.env.GLEAN_MCP_AUTH_TOKEN ||
    process.env.GLEAN_API_KEY ||
    null;
  const gleanMcpApiKey =
    process.env.GLEAN_MCP_API_KEY ||
    process.env.GLEAN_MCP_AUTH_TOKEN ||
    panaceaApiKey;

  const gleanTimeoutMs = Number(process.env.GLEAN_MCP_TIMEOUT_MS || process.env.GLEAN_TIMEOUT_MS || DEFAULT_GLEAN_TIMEOUT_MS);
  const gleanAllowedTools = (process.env.GLEAN_ALLOWED_TOOLS || process.env.GLEAN_MCP_ALLOWED_TOOLS || '')
    ? String(process.env.GLEAN_ALLOWED_TOOLS || process.env.GLEAN_MCP_ALLOWED_TOOLS)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : DEFAULT_GLEAN_ALLOWED_TOOLS;
  const gleanMaxQueryChars = Number(process.env.GLEAN_MAX_QUERY_LEN || process.env.GLEAN_MAX_QUERY_CHARS || 2000);
  const gleanMaxResults = Number(process.env.GLEAN_MAX_RESULTS || 10);
  const gleanMaxDocBytes = Number(process.env.GLEAN_MAX_DOC_BYTES || 200000);
  const gleanMaxContextChars = Number(process.env.GLEAN_MAX_CONTEXT_CHARS || 12000);
  const diodosPageId = process.env.DIODOS_PAGE_ID || process.env.CONFLUENCE_DIODOS_PAGE_ID || '577849390';

  return {
    jiraBaseUrl,
    jiraPat,
    jiraTimeoutMs,
    httpsProxy,
    confluenceBaseUrl,
    confluencePat,
    githubToken,
    defaultProductId,
    gleanMcpUrl,
    gleanMcpTransport,
    panaceaApiKey: panaceaApiKey || null,
    gleanMcpApiKey: gleanMcpApiKey || null,
    gleanTimeoutMs,
    gleanAllowedTools,
    gleanMaxQueryChars,
    gleanMaxResults,
    gleanMaxDocBytes,
    gleanMaxContextChars,
    diodosPageId,
  };
}
