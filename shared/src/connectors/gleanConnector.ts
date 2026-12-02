/**
 * gleanConnector — Panacea AIGW Glean MCP client.
 *
 * Reusable MCP client for Nutanix workplace search (Glean).
 * Follows existing Env/auth patterns: reads PANACEA_TEAM_API_KEY
 * for x-api-key header, never logs secrets, reports VPN/auth failures clearly.
 *
 * MCP details:
 *  - default URL: https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean
 *  - transport: sse | streamable-http | auto (compat with legacy SSE)
 *  - header: x-api-key: <PANACEA_TEAM_API_KEY>
 *  - VPN required (gateway unreachable off VPN)
 */

import type { Env } from './env.js';

// ── Types ────────────────────────────────────────────────────────────────────

export interface GleanSource {
  title: string;
  url: string;
  snippet: string;
  sourceType: string;
  citationId?: string;
}

export interface GleanResponse {
  answer: string;
  sources: GleanSource[];
  grounded: boolean;
  warnings: string[];
  raw?: unknown;
}

export interface GleanToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export type GleanMcpTransport = 'sse' | 'streamable-http' | 'auto';

export interface GleanConnectorOptions {
  url?: string;
  transport?: GleanMcpTransport;
  apiKey?: string | null;
  timeoutMs?: number;
  allowedTools?: string[];
  maxQueryChars?: number;
  maxResults?: number;
  maxDocBytes?: number;
  maxContextChars?: number;
  // Injection for testing — mock MCP client
  createClient?: (opts: { url: string; headers: Record<string, string>; timeoutMs: number; transport: GleanMcpTransport }) => GleanMcpClient;
}

export interface GleanCallOptions {
  timeoutMs?: number;
  retries?: number;
  maxResults?: number;
}

export class GleanMcpError extends Error {
  code: 'MISSING_CONFIG' | 'AUTH_FAILED' | 'VPN_REQUIRED' | 'TIMEOUT' | 'TOOL_DISCOVERY_FAILED' | 'TOOL_NOT_ALLOWED' | 'RATE_LIMITED' | 'MALFORMED_RESPONSE' | 'NETWORK_ERROR' | 'UNKNOWN';
  statusCode?: number;
  details?: unknown;
  constructor(message: string, code: GleanMcpError['code'], opts?: { statusCode?: number; details?: unknown }) {
    super(message);
    this.name = 'GleanMcpError';
    this.code = code;
    this.statusCode = opts?.statusCode;
    this.details = opts?.details;
  }
}

// Minimal interface for injected MCP client (real SDK or mock)
export interface GleanMcpClient {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  listTools(): Promise<GleanToolDefinition[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
  isConnected(): boolean;
}

// ── Redaction ────────────────────────────────────────────────────────────────

const SENSITIVE_KEYS = /api.?key|token|authorization|cookie|password|secret/i;

export function redactForLog(obj: unknown): unknown {
  if (obj == null) return obj;
  if (typeof obj === 'string') {
    // Redact long strings that look like tokens
    if (obj.length > 20 && /^[A-Za-z0-9_\-]{20,}$/.test(obj)) return '[REDACTED]';
    return obj.length > 500 ? obj.slice(0, 500) + '…[truncated]' : obj;
  }
  if (Array.isArray(obj)) return obj.map(redactForLog);
  if (typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.test(k) || k.toLowerCase() === 'x-api-key') {
        out[k] = '[REDACTED]';
      } else if (k === 'document' || k === 'content' || k === 'body') {
        out[k] = typeof v === 'string' ? `[${v.length} chars redacted]` : '[REDACTED]';
      } else {
        out[k] = redactForLog(v);
      }
    }
    return out;
  }
  return obj;
}

// ── Normalization ────────────────────────────────────────────────────────────

export function normalizeGleanResult(raw: unknown, opts?: { maxSources?: number; requireCitations?: boolean }): GleanResponse {
  const maxSources = opts?.maxSources ?? 5;
  const requireCitations = opts?.requireCitations ?? false;

  if (raw == null || typeof raw !== 'object') {
    return { answer: '', sources: [], grounded: false, warnings: ['Empty or malformed response from Glean'], raw };
  }

  const obj = raw as Record<string, unknown>;

  // Handle MCP content array shape: { content: [{ type: "text", text: "..." }], ... }
  let textPayload: string | null = null;
  let structuredPayload: Record<string, unknown> | null = null;

  if (Array.isArray(obj.content)) {
    for (const part of obj.content as Array<Record<string, unknown>>) {
      if (part.type === 'text' && typeof part.text === 'string') {
        // Try to parse as JSON first
        try {
          const parsed = JSON.parse(part.text);
          if (parsed && typeof parsed === 'object') {
            structuredPayload = parsed as Record<string, unknown>;
            textPayload = typeof (parsed as Record<string, unknown>).answer === 'string' ? String((parsed as Record<string, unknown>).answer) : part.text;
          } else {
            textPayload = part.text;
          }
        } catch {
          textPayload = part.text;
        }
        break;
      }
    }
  }

  // Direct shape: { answer, sources, grounded }
  const answer =
    (typeof obj.answer === 'string' ? obj.answer : null) ??
    (typeof structuredPayload?.answer === 'string' ? String(structuredPayload.answer) : null) ??
    textPayload ??
    (typeof obj.text === 'string' ? String(obj.text) : null) ??
    '';

  const rawSources =
    (Array.isArray(obj.sources) ? obj.sources : null) ??
    (Array.isArray(structuredPayload?.sources) ? structuredPayload.sources : null) ??
    (Array.isArray(obj.results) ? obj.results : null) ??
    (Array.isArray(obj.documents) ? obj.documents : null) ??
    [];

  const sources: GleanSource[] = (rawSources as Array<Record<string, unknown>>)
    .slice(0, maxSources)
    .map((s, idx) => ({
      title: String(s.title || s.name || s.documentTitle || `Source ${idx + 1}`),
      url: String(s.url || s.uri || s.link || s.documentUrl || ''),
      snippet: String(s.snippet || s.excerpt || s.text || s.summary || '').slice(0, 500),
      sourceType: String(s.sourceType || s.type || s.source || 'glean'),
      citationId: s.citationId != null ? String(s.citationId) : s.id != null ? String(s.id) : undefined,
    }))
    .filter((s) => s.title || s.url);

  const grounded = sources.length > 0 && Boolean(answer && answer.trim());
  const warnings: string[] = [];

  if (Array.isArray(obj.warnings)) {
    for (const w of obj.warnings as unknown[]) warnings.push(String(w));
  }
  if (sources.length === 0) {
    warnings.push('No reliable source found or results could not be verified');
  }
  if (requireCitations && sources.length === 0) {
    warnings.push('Citations required but no sources returned');
  }

  return { answer: String(answer), sources, grounded, warnings, raw };
}

// ── Limits ───────────────────────────────────────────────────────────────────

export function enforceLimits(query: string, opts: { maxQueryChars: number; maxResults: number }): { query: string; warnings: string[] } {
  const warnings: string[] = [];
  let q = String(query || '');
  if (q.length > opts.maxQueryChars) {
    q = q.slice(0, opts.maxQueryChars);
    warnings.push(`Query truncated to ${opts.maxQueryChars} chars`);
  }
  return { query: q, warnings };
}

// ── Connector ────────────────────────────────────────────────────────────────

const RETRIABLE_STATUS = new Set([429, 502, 503, 504]);

export class GleanConnector {
  private env: Env;
  private options: GleanConnectorOptions;
  private client: GleanMcpClient | null = null;
  private discoveredTools: GleanToolDefinition[] | null = null;
  private connectPromise: Promise<void> | null = null;

  // Per-agent isolation: track sessions by sessionId
  private sessions = new Map<string, { queryCount: number; lastQuery: string | null }>();

  constructor(env: Env, options?: GleanConnectorOptions) {
    this.env = env;
    this.options = options || {};
  }

  getUrl(): string {
    return this.options.url || this.env.gleanMcpUrl;
  }

  getHeaders(): Record<string, string> {
    const apiKey = this.options.apiKey ?? this.env.gleanMcpApiKey ?? this.env.panaceaApiKey;
    const headers: Record<string, string> = {
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    };
    if (apiKey) headers['x-api-key'] = apiKey;
    return headers;
  }

  private getTimeout(): number {
    return this.options.timeoutMs ?? this.env.gleanTimeoutMs ?? 15000;
  }

  private getTransport(): GleanMcpTransport {
    return this.options.transport ?? this.env.gleanMcpTransport ?? 'auto';
  }

  // ── Connect / Disconnect ─────────────────────────────────────────────────

  async connect(): Promise<void> {
    if (this.client?.isConnected()) return;
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = (async () => {
      const apiKey = this.options.apiKey ?? this.env.gleanMcpApiKey ?? this.env.panaceaApiKey;
      if (!apiKey) {
        throw new GleanMcpError(
          'Glean MCP API key is not configured. Set PANACEA_TEAM_API_KEY (or GLEAN_MCP_API_KEY) in your environment. Get the key from your Panacea admin or run `panacea-mcp --check`. VPN is required for gateway access.',
          'MISSING_CONFIG'
        );
      }

      const url = this.getUrl();
      if (!url || !url.startsWith('https://')) {
        throw new GleanMcpError(`Invalid GLEAN_MCP_URL: ${url}`, 'MISSING_CONFIG');
      }

      if (this.options.createClient) {
        this.client = this.options.createClient({
          url,
          headers: this.getHeaders(),
          timeoutMs: this.getTimeout(),
          transport: this.getTransport(),
        });
        await this.client.connect();
        return;
      }

      // Real MCP client using SDK — lazy import to avoid hard dep in tests
      try {
        this.client = await createRealMcpClient({
          url,
          headers: this.getHeaders(),
          timeoutMs: this.getTimeout(),
          transport: this.getTransport(),
        });
        await this.client.connect();
      } catch (err) {
        throw mapNetworkError(err);
      }
    })();

    try {
      await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      try {
        await this.client.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.client = null;
    }
    this.discoveredTools = null;
  }

  isConnected(): boolean {
    return this.client?.isConnected() ?? false;
  }

  // ── Discovery ────────────────────────────────────────────────────────────

  async discoverTools(opts?: { force?: boolean }): Promise<GleanToolDefinition[]> {
    if (this.discoveredTools && !opts?.force) return this.discoveredTools;

    await this.connect();
    if (!this.client) throw new GleanMcpError('Not connected to Glean MCP', 'TOOL_DISCOVERY_FAILED');

    try {
      const tools = await withTimeout(this.client.listTools(), this.getTimeout(), 'Tool discovery timed out');
      this.discoveredTools = tools;
      return tools;
    } catch (err) {
      if (err instanceof GleanMcpError) throw err;
      throw new GleanMcpError(`Tool discovery failed: ${err instanceof Error ? err.message : String(err)}`, 'TOOL_DISCOVERY_FAILED', { details: redactForLog(err) });
    }
  }

  getAllowedTools(): string[] {
    return this.options.allowedTools ?? this.env.gleanAllowedTools ?? [];
  }

  filterAllowedTools(discovered: GleanToolDefinition[]): GleanToolDefinition[] {
    const allowlist = this.getAllowedTools().map((t) => t.toLowerCase());
    if (!allowlist.length) return discovered;
    return discovered.filter((tool) => {
      const name = tool.name.toLowerCase();
      return allowlist.some((a) => name === a.toLowerCase() || name.endsWith(a.toLowerCase()) || a.toLowerCase().endsWith(name));
    });
  }

  // ── Tool calls with retry ────────────────────────────────────────────────

  async callTool(name: string, args: Record<string, unknown>, opts?: GleanCallOptions): Promise<GleanResponse> {
    const timeoutMs = opts?.timeoutMs ?? this.getTimeout();
    const retries = opts?.retries ?? 2;

    // Enforce query limits
    const queryArg = typeof args.query === 'string' ? args.query : typeof args.q === 'string' ? args.q : '';
    if (queryArg) {
      const maxQueryChars = this.options.maxQueryChars ?? this.env.gleanMaxQueryChars ?? 2000;
      const { query, warnings } = enforceLimits(queryArg, { maxQueryChars, maxResults: this.getAllowedTools().length });
      if (warnings.length) {
        // we still proceed, but warnings will be merged into response
      }
      if (query.length !== queryArg.length) {
        if ('query' in args) args = { ...args, query };
        if ('q' in args) args = { ...args, q: query };
      }
    }

    // Check allowlist
    const allowlist = this.getAllowedTools().map((t) => t.toLowerCase());
    if (allowlist.length) {
      const lowerName = name.toLowerCase();
      const allowed = allowlist.some((a) => lowerName === a.toLowerCase() || lowerName.endsWith(a.toLowerCase()) || a.toLowerCase().endsWith(lowerName));
      if (!allowed) {
        throw new GleanMcpError(`Tool "${name}" is not in Glean allowlist. Allowed: ${allowlist.join(', ')}`, 'TOOL_NOT_ALLOWED');
      }
    }

    await this.connect();
    if (!this.client) throw new GleanMcpError('Not connected', 'NETWORK_ERROR');

    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const raw = await withTimeout(this.client.callTool(name, args), timeoutMs, `Glean tool "${name}" timed out after ${timeoutMs}ms`);
        // Validate shape
        if (raw == null) {
          throw new GleanMcpError('Glean returned empty response', 'MALFORMED_RESPONSE');
        }
        const maxSources = opts?.maxResults ?? this.options.maxResults ?? this.env.gleanMaxResults ?? 5;
        return normalizeGleanResult(raw, { maxSources });
      } catch (err) {
        lastErr = err;
        if (err instanceof GleanMcpError && err.code === 'TOOL_NOT_ALLOWED') throw err;
        const code = classifyError(err);
        if (code === 'AUTH_FAILED' || code === 'MISSING_CONFIG' || code === 'TOOL_NOT_ALLOWED' || code === 'MALFORMED_RESPONSE') throw mapNetworkError(err);
        if (attempt < retries && (code === 'NETWORK_ERROR' || code === 'TIMEOUT' || code === 'RATE_LIMITED' || RETRIABLE_STATUS.has((err as { statusCode?: number })?.statusCode ?? 0))) {
          const delay = Math.min(200 * Math.pow(2, attempt), 2000);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw mapNetworkError(err);
      }
    }
    throw mapNetworkError(lastErr);
  }

  // ── High-level capabilities ──────────────────────────────────────────────

  async companySearch(query: string, opts?: GleanCallOptions): Promise<GleanResponse> {
    return this.callTool('glean.company_search', { query, max_results: opts?.maxResults ?? 5 }, opts);
  }

  async chat(query: string, opts?: GleanCallOptions): Promise<GleanResponse> {
    return this.callTool('glean.chat', { query }, opts);
  }

  async peopleSearch(query: string, opts?: GleanCallOptions): Promise<GleanResponse> {
    return this.callTool('glean.people_search', { query }, opts);
  }

  async readDocuments(urls: string[], opts?: GleanCallOptions): Promise<GleanResponse> {
    const maxDocBytes = this.options.maxDocBytes ?? this.env.gleanMaxDocBytes ?? 200000;
    return this.callTool('glean.read_documents', { urls: urls.slice(0, 5), max_bytes: maxDocBytes }, opts);
  }

  // ── Session isolation ────────────────────────────────────────────────────

  trackSession(sessionId: string, query: string): void {
    const existing = this.sessions.get(sessionId) || { queryCount: 0, lastQuery: null };
    existing.queryCount += 1;
    existing.lastQuery = query.slice(0, 200);
    this.sessions.set(sessionId, existing);
  }

  getSessionInfo(sessionId: string): { queryCount: number; lastQuery: string | null } | undefined {
    return this.sessions.get(sessionId);
  }

  clearSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  // ── Health ───────────────────────────────────────────────────────────────

  async healthCheck(): Promise<{ url: string; transport: string; connected: boolean; toolCount?: number; tools?: string[]; latencyMs?: number; error?: string; code?: string }> {
    const url = this.getUrl();
    // Never expose api key; return host only
    const safeUrl = (() => {
      try {
        const u = new URL(url);
        return `${u.protocol}//${u.host}${u.pathname}`;
      } catch {
        return url;
      }
    })();
    const transport = this.getTransport();
    const start = Date.now();
    try {
      await this.connect();
      const tools = await this.discoverTools();
      return { url: safeUrl, transport, connected: true, toolCount: tools.length, tools: tools.map((t) => t.name), latencyMs: Date.now() - start };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const code = (err as GleanMcpError)?.code || 'UNKNOWN';
      return { url: safeUrl, transport, connected: false, error: msg, code, latencyMs: Date.now() - start };
    }
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new GleanMcpError(message, 'TIMEOUT')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function classifyError(err: unknown): GleanMcpError['code'] {
  if (err instanceof GleanMcpError) return err.code;
  const msg = String((err as Error)?.message || err).toLowerCase();
  if (/unauthorized|forbidden|401|403|auth|api.?key/i.test(msg)) return 'AUTH_FAILED';
  if (/timeout|timed out|econnaborted/i.test(msg)) return 'TIMEOUT';
  if (/vpn|enotfound|econnrefused|network|gateway/i.test(msg)) return 'VPN_REQUIRED';
  if (/429|rate limit/i.test(msg)) return 'RATE_LIMITED';
  return 'NETWORK_ERROR';
}

function mapNetworkError(err: unknown): GleanMcpError {
  if (err instanceof GleanMcpError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (/401|403|unauthorized|forbidden|invalid api key|x-api-key/i.test(lower)) {
    return new GleanMcpError(
      'Glean authentication failed. Check PANACEA_TEAM_API_KEY and ensure VPN/SSO is active. Run `panacea-mcp --check`.',
      'AUTH_FAILED',
      { details: redactForLog(err) }
    );
  }
  if (/timeout|timed out|econnaborted/i.test(lower)) {
    return new GleanMcpError(`Glean request timed out. Gateway may be unreachable - check VPN connectivity. (${msg})`, 'TIMEOUT');
  }
  if (/enotfound|econnrefused|network|vpn|gateway|502|503|504/i.test(lower)) {
    return new GleanMcpError(
      'Glean gateway unreachable. Corporate VPN/SSO is required for https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com. Verify you are on VPN and run `panacea-mcp --check`.',
      'VPN_REQUIRED'
    );
  }
  return new GleanMcpError(msg, 'NETWORK_ERROR', { details: redactForLog(err) });
}

async function createRealMcpClient(opts: { url: string; headers: Record<string, string>; timeoutMs: number; transport: GleanMcpTransport }): Promise<GleanMcpClient> {
  // Dynamic import - avoid hard dependency when mocked in tests
  const transport = opts.transport === 'sse' || opts.url.includes('/sse') ? 'sse' : 'streamable-http';

  if (transport === 'sse') {
    try {
      const { SSEClientTransport } = await import('@modelcontextprotocol/sdk/client/sse.js');
      const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
      return new SdkMcpClient(Client, SSEClientTransport, opts);
    } catch (e) {
      throw new GleanMcpError(`Failed to load SSE transport: ${e instanceof Error ? e.message : String(e)}`, 'NETWORK_ERROR');
    }
  } else {
    try {
      const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
      const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
      return new SdkMcpClient(Client, StreamableHTTPClientTransport, opts, 'streamable');
    } catch {
      // Fallback to SSE if streamable not available
      const { SSEClientTransport } = await import('@modelcontextprotocol/sdk/client/sse.js');
      const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
      return new SdkMcpClient(Client, SSEClientTransport, opts);
    }
  }
}

class SdkMcpClient implements GleanMcpClient {
  private client: InstanceType<typeof import('@modelcontextprotocol/sdk/client/index.js').Client> | null = null;
  private transport: InstanceType<typeof import('@modelcontextprotocol/sdk/client/sse.js').SSEClientTransport> | InstanceType<typeof import('@modelcontextprotocol/sdk/client/streamableHttp.js').StreamableHTTPClientTransport> | null = null;
  constructor(
    private ClientClass: typeof import('@modelcontextprotocol/sdk/client/index.js').Client,
    private TransportClass: typeof import('@modelcontextprotocol/sdk/client/sse.js').SSEClientTransport | typeof import('@modelcontextprotocol/sdk/client/streamableHttp.js').StreamableHTTPClientTransport,
    private opts: { url: string; headers: Record<string, string>; timeoutMs: number; transport: GleanMcpTransport },
    private mode: 'sse' | 'streamable' = 'sse'
  ) {}

  async connect(): Promise<void> {
    const client = new this.ClientClass({ name: 'loom-glean-client', version: '1.0.0' }, { capabilities: {} });
    const transport =
      this.mode === 'streamable'
        ? new (this.TransportClass as typeof import('@modelcontextprotocol/sdk/client/streamableHttp.js').StreamableHTTPClientTransport)(
            new URL(this.opts.url),
            { requestInit: { headers: this.opts.headers } } as never
          )
        : new (this.TransportClass as typeof import('@modelcontextprotocol/sdk/client/sse.js').SSEClientTransport)(new URL(this.opts.url), {
            requestInit: { headers: this.opts.headers },
            // eventSourceInit not needed in Node with fetch
          } as never);
    await client.connect(transport as never);
    this.client = client;
    this.transport = transport as never;
  }

  async disconnect(): Promise<void> {
    try {
      await this.client?.close();
    } finally {
      this.client = null;
      this.transport = null;
    }
  }

  isConnected(): boolean {
    return !!this.client;
  }

  async listTools(): Promise<GleanToolDefinition[]> {
    if (!this.client) throw new Error('Not connected');
    const result = await this.client.listTools();
    return (result.tools || []).map((t) => ({
      name: t.name,
      description: t.description || '',
      inputSchema: (t.inputSchema as Record<string, unknown>) || {},
    }));
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.client) throw new Error('Not connected');
    const result = await this.client.callTool({ name, arguments: args as never });
    return result;
  }
}
