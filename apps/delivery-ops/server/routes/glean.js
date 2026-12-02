/**
 * Glean / DIODOS routes — health, diagnostics, scrub.
 * Mounted at /api/glean (and /api/diodos alias for watchlist).
 */
const express = require('express');
const router = express.Router();

async function getEnv() {
  const shared = await import('@portfolio-delivery-ops/shared');
  return shared.loadEnv({ requirePat: false });
}

// GET /api/glean/health — no secrets, host-only URL
router.get('/health', async (req, res) => {
  try {
    const shared = await import('@portfolio-delivery-ops/shared');
    const env = await getEnv();
    const connector = new shared.GleanConnector(env);
    const health = await connector.healthCheck();
    return res.json({ ...health, timestamp: new Date().toISOString() });
  } catch (err) {
    return res.status(500).json({ error: err.message, code: err.code || 'UNKNOWN', connected: false });
  }
});

// GET /api/glean/tools — discovery (allowlist-filtered if configured)
router.get('/tools', async (req, res) => {
  try {
    const shared = await import('@portfolio-delivery-ops/shared');
    const env = await getEnv();
    const connector = new shared.GleanConnector(env);
    const tools = await connector.discoverTools();
    const allowed = connector.filterAllowedTools(tools);
    return res.json({ discovered: tools, allowed, count: allowed.length });
  } catch (err) {
    return res.status(502).json({ error: err.message, code: err.code || 'UNKNOWN' });
  }
});

// POST /api/glean/search — proxied company_search for smoke test (no secrets logged)
router.post('/search', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) return res.status(400).json({ error: 'query is required' });
  if (query.length > 2000) return res.status(400).json({ error: 'query exceeds GLEAN_MAX_QUERY_LEN (2000)' });
  try {
    const shared = await import('@portfolio-delivery-ops/shared');
    const env = await getEnv();
    const connector = new shared.GleanConnector(env);
    const result = await connector.companySearch(query);
    return res.json(result);
  } catch (err) {
    const status = err.code === 'AUTH_FAILED' ? 401 : err.code === 'VPN_REQUIRED' ? 502 : err.code === 'TIMEOUT' ? 504 : 502;
    return res.status(status).json({ error: err.message, code: err.code || 'UNKNOWN' });
  }
});

// GET /api/glean/diodos — scrub DIODOS page (requires Confluence PAT)
router.get('/diodos', async (req, res) => {
  try {
    const shared = await import('@portfolio-delivery-ops/shared');
    const env = await getEnv();
    if (!env.confluenceBaseUrl || !env.confluencePat) {
      return res.status(400).json({ error: 'Confluence not configured (CONFLUENCE_BASE_URL/CONFLUENCE_PAT)' });
    }
    const confluence = new shared.ConfluenceConnector(env);
    const svc = new shared.DiodosWatchService(env, confluence);
    const result = await svc.scrub();
    return res.json(result);
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
});

// POST /api/glean/diodos/watch — add to watchlist
router.post('/diodos/watch', async (req, res) => {
  try {
    const shared = await import('@portfolio-delivery-ops/shared');
    const env = await getEnv();
    if (!env.confluenceBaseUrl || !env.confluencePat) {
      return res.status(400).json({ error: 'Confluence not configured' });
    }
    const confluence = new shared.ConfluenceConnector(env);
    const svc = new shared.DiodosWatchService(env, confluence);
    const result = await svc.watch();
    return res.json({ pageId: shared.DIODOS_PAGE_ID, url: shared.DIODOS_PAGE_URL, ...result });
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
});

module.exports = router;
