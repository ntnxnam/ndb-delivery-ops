const express = require('express');
const router = express.Router();
const { validateJiraTokenMiddleware } = require('../../middleware/auth/jira');
const { apiLimiter } = require('../../middleware/security');
const { checkKpiViewAuthorization } = require('../../services/userService');
const { runSearchByJql } = require('../../utils/jiraSearchByJql');
const { extractApiError } = require('../../utils/errorMessages');
const kpiService = require('../../services/kpiService');

// D41: shared builder is canonical — route is thin wrapper (one feature, one place)
// shared/src/services/kpiJqlService.ts provides resolveKpiJql, buildKpiCombinedJql, buildReleaseKpiCombinedJql, etc.
// Page and chat share same JQL via this builder; chat citation jql must equal page X-JQL header.
let _sharedKpi = null;
async function getSharedKpiBuilder() {
  if (_sharedKpi) return _sharedKpi;
  try {
    const m = await import('@portfolio-delivery-ops/shared/dist/services/kpiJqlService.js');
    _sharedKpi = m;
    return m;
  } catch {}
  try {
    // eslint-disable-next-line import/no-require
    _sharedKpi = require('../../../../shared/dist/services/kpiJqlService.js');
    return _sharedKpi;
  } catch {}
  return null;
}
void getSharedKpiBuilder;

function makeJiraFilterClient(token) {
  // JiraFilterClient for shared kpiJqlService.resolveKpiJql — uses jiraConnector via getJira (no new axios)
  return {
    async getFilterById(id) {
      const { getJira } = require('../../utils/jiraClient');
      const jira = await getJira(token);
      try {
        const res = await jira.get(`/rest/api/2/filter/${id}`);
        return res.data ? { jql: res.data.jql, id: String(res.data.id), name: res.data.name } : null;
      } catch {
        return null;
      }
    },
    async searchFilters(filterName) {
      const { getJira } = require('../../utils/jiraClient');
      const jira = await getJira(token);
      const url = `/rest/api/2/filter/search?filterName=${encodeURIComponent(filterName)}&maxResults=50`;
      const res = await jira.get(url);
      const data = res.data;
      if (Array.isArray(data?.values)) return data.values;
      if (Array.isArray(data?.results)) return data.results;
      if (Array.isArray(data)) return data;
      return [];
    },
    async getFavouriteFilters() {
      const { getJira } = require('../../utils/jiraClient');
      const jira = await getJira(token);
      const res = await jira.get('/rest/api/2/filter/favourite');
      return Array.isArray(res.data) ? res.data : [];
    },
  };
}

function setParityHeaders(res, combinedJql, asOf) {
  const ts = asOf || new Date().toISOString();
  res.setHeader('X-Refreshed-At', ts);
  if (combinedJql) res.setHeader('X-JQL', combinedJql);
}

router.post('/search-by-jql', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    const { jql, maxResults: requestedMax } = req.body;
    if (!jql || typeof jql !== 'string' || !jql.trim()) {
      return res.status(400).json({ error: 'jql is required and must be a non-empty string' });
    }
    const maxResults = Math.min(Number(requestedMax) || 100, 500);
    const { issues, fieldsWithData } = await runSearchByJql(req.jiraToken, jql, maxResults);
    return res.json({ issues, fieldsWithData });
  } catch (error) {
    const apiError = extractApiError(error);
    console.error('Error in /api/jira/search-by-jql:', apiError.message);
    return res.status(apiError.statusCode || 500).json({
      error: 'JQL search failed',
      message: apiError.message,
      details: apiError.details
    });
  }
});


/**
 * GET /api/jira/kpi/result?teamId&kpiId — thin wrapper via shared kpiJqlService (D41)
 * Sets X-JQL (cited[0].jql) + X-Refreshed-At (asOf) so test can assert page header === chat citation.
 * filter=… path still works via shared resolveKpiJql with injected JiraFilterClient (jiraConnector).
 */
router.get('/kpi/result', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    const username = req.username || req.headers['x-username'] || '';
    const { authorized } = checkKpiViewAuthorization(username);
    if (!authorized) return res.status(403).json({ error: 'Access denied. You are not authorized to view KPI results.' });
    const teamId = (req.query.teamId || '').trim();
    const kpiId = (req.query.kpiId || '').trim();
    if (!teamId || !kpiId) return res.status(400).json({ error: 'teamId and kpiId are required' });

    // Try shared builder path first for parity
    let result = null;
    let usedShared = false;
    try {
      const shared = await getSharedKpiBuilder();
      if (shared && shared.buildKpiCombinedJql) {
        const { getTeamBaseFilter, loadKpiConfigSync, getKpisForTeam } = require('../../utils/teamConfig');
        const teams = loadKpiConfigSync();
        const { kpis, normalizedTeamId } = getKpisForTeam(teams, teamId);
        if (!kpis) {
          return res.status(404).json({ error: 'Team KPIs not found', message: `No KPI config for team "${teamId}".` });
        }
        const kpi = kpis.find((k) => k.id === kpiId);
        if (!kpi) return res.status(404).json({ error: 'KPI not found', message: `KPI "${kpiId}" not found for team "${teamId}".` });
        const baseQuery = (kpi.baseQuery || '').trim();
        if (!baseQuery) return res.status(400).json({ error: 'KPI has no base query' });
        const filterClient = makeJiraFilterClient(req.jiraToken);
        // productService.getBaseFilter(teamId) per D1 — teamBaseFilter via productService not hardcoded
        let productServiceStub = null;
        try {
          const { getProductService } = await import('@portfolio-delivery-ops/shared/dist/services/productService.js');
          productServiceStub = getProductService();
        } catch {
          productServiceStub = { getBaseFilter: (pid) => { try { return getTeamBaseFilter(pid); } catch { return ''; } } };
        }
        const combinedJql = await shared.buildKpiCombinedJql(normalizedTeamId || teamId, baseQuery, productServiceStub, filterClient);
        if (!combinedJql) return res.status(400).json({ error: 'Could not resolve KPI query' });
        // Execute via jiraConnector (no new axios)
        const { getJira } = require('../../utils/jiraClient');
        const jira = await getJira(req.jiraToken);
        let payload;
        if (kpi.displayType === 'list') {
          const r = await jira.get('/rest/api/2/search', { params: { jql: combinedJql, fields: 'key,summary,priority,assignee,status', maxResults: 200 } });
          const issues = (r.data.issues || []).map((iss) => ({ key: iss.key, summary: iss.fields?.summary || '', priority: iss.fields?.priority?.name || '', assignee: iss.fields?.assignee?.displayName || '', status: iss.fields?.status?.name || '' }));
          payload = { issues, total: r.data.total, combinedJql };
        } else {
          const total = await jira.searchCount(combinedJql);
          payload = { total: total || 0, combinedJql };
        }
        const asOf = new Date().toISOString();
        const jiraBaseUrl = (productServiceStub && productServiceStub.getJiraBaseUrl && productServiceStub.getJiraBaseUrl()) || 'https://jira.nutanix.com';
        payload.asOf = asOf;
        payload.jiraBaseUrl = jiraBaseUrl;
        payload.cited = [{ jql: combinedJql, ts: asOf, jiraUrl: `${jiraBaseUrl}/issues/?jql=${encodeURIComponent(combinedJql)}` }];
        setParityHeaders(res, combinedJql, asOf);
        usedShared = true;
        result = payload;
      }
    } catch (e) {
      // fall through to kpiService
      void e;
    }
    if (usedShared && result) return res.json({ success: true, ...result });

    // Fallback: kpiService (keeps filter= fav/search path)
    const fallback = await kpiService.getKpiResult({ token: req.jiraToken, teamId, kpiId });
    if (fallback.error === 'TEAM_KPIS_NOT_FOUND') return res.status(404).json({ error: 'Team KPIs not found', message: `No KPI config for team "${teamId}".` });
    if (fallback.error === 'KPI_NOT_FOUND') return res.status(404).json({ error: 'KPI not found', message: `KPI "${kpiId}" not found for team "${teamId}".` });
    if (fallback.error === 'KPI_NO_BASE_QUERY') return res.status(400).json({ error: 'KPI has no base query' });
    if (fallback.error === 'KPI_JQL_UNRESOLVED') return res.status(400).json({ error: 'Could not resolve KPI query' });
    const cj = fallback.combinedJql || '';
    const asOf = new Date().toISOString();
    if (cj) setParityHeaders(res, cj, asOf);
    if (cj && !fallback.cited) {
      const base = fallback.jiraBaseUrl || 'https://jira.nutanix.com';
      fallback.cited = [{ jql: cj, ts: asOf, jiraUrl: `${base}/issues/?jql=${encodeURIComponent(cj)}` }];
      fallback.asOf = asOf;
      fallback.jiraBaseUrl = base;
    }
    return res.json({ success: true, ...fallback });
  } catch (err) {
    console.error('Error in /api/jira/kpi/result:', err?.response?.data || err.message);
    const statusCode = err.response?.status || 500;
    const message = err.response?.data?.errorMessages?.[0] || err.response?.data?.message || err.message || 'KPI query failed';
    return res.status(statusCode).json({ success: false, error: message });
  }
});

// Alias: GET /api/jira/result?teamId&kpiId (some clients use shorter path)
router.get('/result', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  // Delegate to /kpi/result logic — keep DRY by forwarding
  req.url = req.url.replace('/result', '/kpi/result');
  return router.handle(req, res, () => {});
});

/**
 * Run a KPI query and return either count or list (key, summary, priority, assignee, status)
 * POST /api/jira/kpi-results  body: { teamId, kpiId }
 * Requires KPI tab authorization.
 * Note: parity headers added when possible via shared builder fallback
 */
router.post('/kpi-results', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    const username = req.username || req.headers['x-username'] || '';
    const { authorized } = checkKpiViewAuthorization(username);
    if (!authorized) {
      return res.status(403).json({ error: 'Access denied. You are not authorized to view KPI results.' });
    }
    const { teamId, kpiId } = req.body || {};
    if (!teamId || !kpiId) {
      return res.status(400).json({ error: 'teamId and kpiId are required' });
    }
    const result = await kpiService.getKpiResult({ token: req.jiraToken, teamId, kpiId });
    if (result.error === 'TEAM_KPIS_NOT_FOUND') {
      return res.status(404).json({
        error: 'Team KPIs not found',
        message: `No KPI config for team "${teamId}". Add KPIs in KPI config or choose a team that has KPIs configured.`
      });
    }
    if (result.error === 'KPI_NOT_FOUND') {
      return res.status(404).json({ error: 'KPI not found', message: `KPI "${kpiId}" not found for team "${teamId}".` });
    }
    if (result.error === 'KPI_NO_BASE_QUERY') {
      return res.status(400).json({ error: 'KPI has no base query' });
    }
    if (result.error === 'KPI_JQL_UNRESOLVED') {
      return res.status(400).json({ error: 'Could not resolve KPI query' });
    }
    // Best-effort parity header for POST as well
    if (result.combinedJql) {
      try { res.setHeader('X-JQL', result.combinedJql); } catch {}
      try { res.setHeader('X-Refreshed-At', new Date().toISOString()); } catch {}
    }
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('Error in /api/jira/kpi-results:', err?.response?.data || err.message);
    const statusCode = err.response?.status || 500;
    const message = err.response?.data?.errorMessages?.[0] || err.response?.data?.message || err.message || 'KPI query failed';
    return res.status(statusCode).json({ success: false, error: message });
  }
});

/**
 * Run all KPI queries for a team in one request. One JIRA round-trip per KPI; response keyed by kpiId.
 * POST /api/jira/kpi-results-batch  body: { teamId }
 * Returns { success: true, results: { [kpiId]: { total } | { issues, total } } }
 */

router.post('/kpi-results-batch', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    const username = req.username || req.headers['x-username'] || '';
    const { authorized } = checkKpiViewAuthorization(username);
    if (!authorized) {
      return res.status(403).json({ error: 'Access denied. You are not authorized to view KPI results.' });
    }
    const { teamId } = req.body || {};
    if (!teamId) {
      return res.status(400).json({ error: 'teamId is required' });
    }
    const results = await kpiService.getKpiResultBatch({ token: req.jiraToken, teamId });
    if (Object.keys(results).length === 0) {
      return res.json({ success: true, results: {} });
    }
    return res.json({ success: true, results });
  } catch (err) {
    console.error('Error in /api/jira/kpi-results-batch:', err?.response?.data || err.message);
    const statusCode = err.response?.status || 500;
    const message = err.response?.data?.errorMessages?.[0] || err.response?.data?.message || err.message || 'KPI batch failed';
    return res.status(statusCode).json({ success: false, error: message });
  }
});

/**
 * Run a KPI query scoped by release version (release base filter + KPI filter). Same response shape as kpi-results including combinedJql.
 * POST /api/jira/release-kpi-results  body: { releaseVersion, teamId, kpiId }
 */

router.post('/release-kpi-results', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    const username = req.username || req.headers['x-username'] || '';
    const { authorized } = checkKpiViewAuthorization(username);
    if (!authorized) {
      return res.status(403).json({ error: 'Access denied. You are not authorized to view KPI results.' });
    }
    const { releaseVersion, teamId, kpiId } = req.body || {};
    if (!releaseVersion || !teamId || !kpiId) {
      return res.status(400).json({ error: 'releaseVersion, teamId and kpiId are required' });
    }
    const result = await kpiService.getReleaseKpiResult({ token: req.jiraToken, releaseVersion, teamId, kpiId });
    if (result.error === 'TEAM_KPIS_NOT_FOUND') {
      return res.status(404).json({
        error: 'Team KPIs not found',
        message: `No KPI config for team "${teamId}". Add KPIs in KPI config or choose a team that has KPIs configured.`
      });
    }
    if (result.error === 'KPI_NOT_FOUND') {
      return res.status(404).json({ error: 'KPI not found', message: `KPI "${kpiId}" not found for team "${teamId}".` });
    }
    if (result.error === 'KPI_NO_BASE_QUERY') {
      return res.status(400).json({ error: 'KPI has no base query' });
    }
    if (result.error === 'KPI_JQL_UNRESOLVED') {
      return res.status(400).json({ error: 'Could not resolve release KPI query (check release base filter config)' });
    }
    if (result.combinedJql) {
      try { res.setHeader('X-JQL', result.combinedJql); } catch {}
    }
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('Error in /api/jira/release-kpi-results:', err?.response?.data || err.message);
    const statusCode = err.response?.status || 500;
    const message = err.response?.data?.errorMessages?.[0] || err.response?.data?.message || err.message || 'Release KPI query failed';
    return res.status(statusCode).json({ success: false, error: message });
  }
});

/**
 * Run all KPIs for a team scoped by release version. Same response shape as kpi-results-batch including combinedJql per result.
 * POST /api/jira/release-kpi-results-batch  body: { releaseVersion, teamId }
 */

router.post('/release-kpi-results-batch', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    const username = req.username || req.headers['x-username'] || '';
    const { authorized } = checkKpiViewAuthorization(username);
    if (!authorized) {
      return res.status(403).json({ error: 'Access denied. You are not authorized to view KPI results.' });
    }
    const { releaseVersion, teamId } = req.body || {};
    if (!releaseVersion || !teamId) {
      return res.status(400).json({ error: 'releaseVersion and teamId are required' });
    }
    const results = await kpiService.getReleaseKpiResultBatch({ token: req.jiraToken, releaseVersion, teamId });
    if (Object.keys(results).length === 0) {
      return res.json({ success: true, results: {} });
    }
    return res.json({ success: true, results });
  } catch (err) {
    console.error('Error in /api/jira/release-kpi-results-batch:', err?.response?.data || err.message);
    const statusCode = err.response?.status || 500;
    const message = err.response?.data?.errorMessages?.[0] || err.response?.data?.message || err.message || 'Release KPI batch failed';
    return res.status(statusCode).json({ success: false, error: message });
  }
});


/**
 * Run all team KPIs scoped by release version, split by resolution
 * (total / done / open). Powers the retrospective cross-release comparison.
 * POST /api/jira/release-kpi-breakdown-batch  body: { releaseVersion, teamId, jqlExtra? }
 * Optional jqlExtra is AND-ed onto every bucket (e.g. Assignee Manager scope for leader SoS).
 * Returns { success: true, results: { [kpiId]: { name, total, done, open, links } | { error } } }
 */

router.post('/release-kpi-breakdown-batch', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    const username = req.username || req.headers['x-username'] || '';
    const { authorized } = checkKpiViewAuthorization(username);
    if (!authorized) {
      return res.status(403).json({ error: 'Access denied. You are not authorized to view KPI results.' });
    }
    const { releaseVersion, teamId, jqlExtra } = req.body || {};
    if (!releaseVersion || !teamId) {
      return res.status(400).json({ error: 'releaseVersion and teamId are required' });
    }
    const results = await kpiService.getReleaseKpiResolutionBreakdown({
      token: req.jiraToken,
      releaseVersion,
      teamId,
      jqlExtra: typeof jqlExtra === 'string' ? jqlExtra : null,
    });
    return res.json({ success: true, results });
  } catch (err) {
    console.error('Error in /api/jira/release-kpi-breakdown-batch:', err?.response?.data || err.message);
    const statusCode = err.response?.status || 500;
    const message = err.response?.data?.errorMessages?.[0] || err.response?.data?.message || err.message || 'Release KPI breakdown failed';
    return res.status(statusCode).json({ success: false, error: message });
  }
});

/**
 * Get issue breakdown statistics (optimized for single and bulk requests)  
 * POST /api/jira/issue-breakdown
 */

router.post('/issue-breakdown', validateJiraTokenMiddleware, async (req, res) => {
  try {
    const result = await kpiService.getIssueBreakdown({
      token: req.jiraToken,
      jiraKey: req.body?.jiraKey,
      jiraKeys: req.body?.jiraKeys
    });
    return res.json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      error: statusCode === 500 ? 'Failed to fetch issue breakdown' : error.message,
      message: error.message
    });
  }
});

/**
 * Get checkpoint history for a JIRA issue
 * POST /api/jira/checkpoint-history
 */

module.exports = router;
