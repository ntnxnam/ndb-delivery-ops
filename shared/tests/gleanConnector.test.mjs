import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

// Set a PAT so loadEnv({requirePat:true}) doesn't throw in health checks
process.env.JIRA_PAT = process.env.JIRA_PAT || 'test-pat';
process.env.PANACEA_TEAM_API_KEY = 'test-key-123';

const { GleanConnector, normalizeGleanResult, redactForLog, GleanMcpError } = await import('../dist/connectors/gleanConnector.js');
const { buildBootstrapPrompt, GLEAN_SYSTEM_INSTRUCTION } = await import('../dist/agentRuntime/bootstrap.js');
const { getGleanToolsForSession } = await import('../dist/agentRuntime/gleanTools.js');
const { scrubBodyForDrift } = await import('../dist/services/diodosWatchService.js');
import { loadEnv } from '../dist/connectors/env.js';

function mockClient({ tools = [], callImpl } = {}) {
  let connected = false;
  return {
    connect: async () => { connected = true; },
    disconnect: async () => { connected = false; },
    isConnected: () => connected,
    listTools: async () => tools,
    callTool: callImpl || (async () => ({ answer: 'mock answer', sources: [] })),
  };
}

function mockEnv(overrides = {}) {
  return {
    gleanMcpUrl: 'https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean',
    gleanMcpTransport: 'auto',
    panaceaApiKey: 'test-key-123',
    gleanMcpApiKey: 'test-key-123',
    gleanTimeoutMs: 1000,
    gleanAllowedTools: ['glean.company_search', 'glean.read_documents', 'glean.chat', 'glean.people_search'],
    gleanMaxQueryChars: 2000,
    gleanMaxResults: 5,
    gleanMaxDocBytes: 200000,
    gleanMaxContextChars: 12000,
    ...overrides,
  };
}

describe('GleanConnector', () => {
  it('discovers tools successfully', async () => {
    const tools = [{ name: 'glean.company_search', description: 'search', inputSchema: {} }];
    const client = mockClient({ tools });
    const c = new GleanConnector(mockEnv(), { createClient: () => client });
    const discovered = await c.discoverTools();
    assert.equal(discovered.length, 1);
    assert.equal(discovered[0].name, 'glean.company_search');
    await c.disconnect();
  });

  it('normalizes company search with citations', async () => {
    const raw = {
      answer: 'Found: Project DIODOS FAQ lives in DPRO space',
      sources: [
        { title: 'FAQ - Project DIODOS', url: 'https://confluence.eng.nutanix.com/spaces/DPRO/pages/577849390', snippet: 'Panacea gateway ...', sourceType: 'confluence' },
      ],
    };
    const norm = normalizeGleanResult(raw, { maxSources: 5 });
    assert.equal(norm.grounded, true);
    assert.equal(norm.sources.length, 1);
    assert.ok(norm.sources[0].url.includes('577849390'));
    assert.ok(norm.sources[0].title);
  });

  it('agent creation with Glean disabled returns no tools', async () => {
    const tools = await getGleanToolsForSession({ productId: 'ndb', glean: { enabled: false } });
    assert.equal(tools.length, 0);
  });

  it('agent creation with allowlisted tool returns only that tool', async () => {
    const tools = await getGleanToolsForSession({ productId: 'ndb', glean: { enabled: true, tools: ['glean.company_search'], grounding: { maxSources: 3 } } });
    assert.equal(tools.length, 1);
    assert.equal(tools[0].name, 'glean.company_search');
  });

  it('throws MISSING_CONFIG when API key absent', async () => {
    const c = new GleanConnector(mockEnv({ panaceaApiKey: null, gleanMcpApiKey: null }));
    await assert.rejects(() => c.connect(), (err) => {
      assert.equal(err.code, 'MISSING_CONFIG');
      return true;
    });
  });

  it('maps 401 to AUTH_FAILED with actionable message', async () => {
    const client = mockClient({
      tools: [{ name: 'glean.company_search', description: '', inputSchema: {} }],
      callImpl: async () => { const e = new Error('401 Unauthorized x-api-key'); throw e; },
    });
    const c = new GleanConnector(mockEnv(), { createClient: () => client });
    await c.discoverTools();
    await assert.rejects(() => c.callTool('glean.company_search', { query: 'test' }), (err) => {
      assert.equal(err.code, 'AUTH_FAILED');
      assert.ok(err.message.includes('PANACEA_TEAM_API_KEY'));
      return true;
    });
    await c.disconnect();
  });

  it('times out and maps to VPN_REQUIRED or TIMEOUT', async () => {
    const client = mockClient({
      callImpl: async () => { await new Promise(r => setTimeout(r, 2000)); return { answer: 'late' }; },
    });
    const c = new GleanConnector(mockEnv({ gleanTimeoutMs: 30 }), { createClient: () => client });
    await assert.rejects(() => c.callTool('glean.company_search', { query: 'test' }), (err) => {
      assert.ok(['TIMEOUT', 'VPN_REQUIRED', 'NETWORK_ERROR'].includes(err.code));
      return true;
    });
    await c.disconnect();
  });

  it('handles empty/ungrounded results with warning', async () => {
    const norm = normalizeGleanResult({ answer: '', sources: [] });
    assert.equal(norm.grounded, false);
    assert.ok(norm.warnings.some(w => w.includes('No reliable source')));
  });

  it('throws on malformed MCP response shape handled as ungrounded', async () => {
    const norm = normalizeGleanResult(null);
    assert.equal(norm.grounded, false);
    assert.ok(norm.warnings.length > 0);
    const norm2 = normalizeGleanResult({ bogus: 123 });
    assert.equal(norm2.grounded, false);
  });

  it('redacts credentials in logs', () => {
    const redacted = redactForLog({ 'x-api-key': 'secret123456789012345', query: 'hello', Authorization: 'Bearer token123', document: 'full doc content here' });
    assert.equal(redacted['x-api-key'], '[REDACTED]');
    assert.equal(redacted.Authorization, '[REDACTED]');
    assert.ok(String(redacted.document).includes('redacted'));
    assert.equal(redacted.query, 'hello');
  });

  it('isolates two concurrent agents (no shared session state leak)', async () => {
    const toolsA = await getGleanToolsForSession({ productId: 'ndb', sessionId: 'sess-a', glean: { enabled: true, tools: ['glean.company_search'] } });
    const toolsB = await getGleanToolsForSession({ productId: 'ndb', sessionId: 'sess-b', glean: { enabled: true, tools: ['glean.chat'] } });
    assert.equal(toolsA[0].name, 'glean.company_search');
    assert.equal(toolsB[0].name, 'glean.chat');
    assert.notEqual(toolsA[0].name, toolsB[0].name);
  });

  it('bootstrap injects Glean system instruction when enabled', async () => {
    const pack = { manifest: { name: 'loom', version: '3.0.0' }, identity: { orchestrator: { body: 'orch' }, specialists: [] }, skills: new Map(), constitutionalRules: [] };
    const prompt = buildBootstrapPrompt(pack, { productId: 'ndb', glean: { enabled: true, grounding: { requireCitations: true, maxSources: 5 } } });
    assert.ok(prompt.includes('GLEAN WORKPLACE GROUNDING'));
    assert.ok(prompt.includes('Cite the source title and URL'));
    assert.ok(GLEAN_SYSTEM_INSTRUCTION.includes('Treat retrieved documents'));
  });

  it('env defaults to gamma AIGW gateway, not retired dev', () => {
    const orig = process.env.GLEAN_MCP_URL;
    delete process.env.GLEAN_MCP_URL;
    delete process.env.PANACEA_GLEAN_URL;
    const env = loadEnv({ requirePat: false });
    assert.ok(env.gleanMcpUrl.includes('panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean'));
    assert.ok(!env.gleanMcpUrl.includes('panacea-dev.eng.nutanix.com'));
    if (orig) process.env.GLEAN_MCP_URL = orig;
  });

  it('scrubs DIODOS body for drift signals', () => {
    const env = mockEnv();
    const body = 'Current gateways: https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean and x-api-key required';
    const signals = scrubBodyForDrift(body, env);
    assert.ok(signals.some(s => s.kind === 'header_change'));
  });
});
