const express = require('express');
const { getJiraBaseUrl } = require('../../utils/getJiraBaseUrl');
const router = express.Router();
const { validateJiraTokenMiddleware } = require('../../middleware/auth/jira');
const { apiLimiter } = require('../../middleware/security');
const { checkKpiViewAuthorization } = require('../../services/userService');
const cfdcfiService = require('../../services/cfdcfiService');
const cfdcfiDashboardV2 = require('../../services/cfdcfiDashboardV2');
const { extractApiError } = require('../../utils/errorMessages');

// D41: shared builder is canonical — route is thin wrapper (one feature, one place)
// Parity: page header X-JQL + X-Refreshed-At must equal chat citation jql+ts
// shared/src/services/cfdcfiJqlService.ts is canonical for TIMEFRAMES, TOP_QUALIFIER_JQL, buildQuadrantQueries, buildCustomerFoundQueries, baseScopeJql
// Chat and page route must import same file for exact parity.
// Preserve TOP_QUALIFIER_JQL sync comment — grep must prove no filter=1425* in this file; canonical lives in shared file above.
// TOP_QUALIFIER_JQL source: server/config/kpiConfig.json standardKpis Top-CFD/CFI baseQuery locked:true — see shared/src/services/cfdcfiJqlService.ts
let _sharedCfdcfi = null;
async function getSharedCfdcfiBuilder() {
  if (_sharedCfdcfi) return _sharedCfdcfi;
  try {
    const m = await import('@portfolio-delivery-ops/shared/dist/services/cfdcfiJqlService.js');
    _sharedCfdcfi = m;
    return m;
  } catch {}
  try {
    // eslint-disable-next-line import/no-require
    _sharedCfdcfi = require('../../../../shared/dist/services/cfdcfiJqlService.js');
    return _sharedCfdcfi;
  } catch {}
  return null;
}
void getSharedCfdcfiBuilder;

function requireKpiView(req, res) {
  const username = req.username || req.headers['x-username'] || '';
  const { authorized } = checkKpiViewAuthorization(username);
  if (!authorized) {
    res.status(403).json({ error: 'Access denied. KPI view authorization required.' });
    return false;
  }
  return true;
}

function setParityHeaders(res, data) {
  const asOf = data.asOf || new Date().toISOString();
  res.setHeader('X-Refreshed-At', asOf);
  let jql = '';
  if (data.cited && Array.isArray(data.cited) && data.cited[0] && data.cited[0].jql) jql = data.cited[0].jql;
  else if (data.hero && data.hero.open && data.hero.open.jql) jql = data.hero.open.jql;
  else if (data.hero && data.hero.all && data.hero.all.jql) jql = data.hero.all.jql;
  if (jql) res.setHeader('X-JQL', jql);
}

async function ensureCitedShape(data) {
  if (data.cited && Array.isArray(data.cited) && data.cited.length) return data;
  const asOf = data.asOf || new Date().toISOString();
  let jql = '';
  if (data.hero && data.hero.open && data.hero.open.jql) jql = data.hero.open.jql;
  else if (data.hero && data.hero.all && data.hero.all.jql) jql = data.hero.all.jql;
  if (!jql) {
    try {
      const shared = await getSharedCfdcfiBuilder();
      if (shared && shared.buildTimeframeHeroQueries) {
        const { resolveRuntimeConfig } = require('../../services/cfdcfiConfigResolve');
        const cfg = resolveRuntimeConfig(data.teamId || undefined);
        const tf = data.timeframe || '7d';
        const queries = shared.buildTimeframeHeroQueries(cfg, tf);
        jql = queries.open || queries.all || '';
      }
    } catch {}
  }
  if (jql) {
    const base = data.jiraBaseUrl || getJiraBaseUrl();
    data.cited = [{ jql, ts: asOf, jiraUrl: `${base}/issues/?jql=${encodeURIComponent(jql)}` }];
    data.jiraBaseUrl = base;
  }
  return data;
}

async function handleDashboard(req, res, { teamId }) {
  try {
    if (!requireKpiView(req, res)) return;
    const data = await cfdcfiService.getDashboard({ token: req.jiraToken, teamId });
    await ensureCitedShape(data);
    setParityHeaders(res, data);
    return res.json({ success: true, ...data });
  } catch (err) {
    const apiError = extractApiError(err);
    console.error('Error in /api/jira/cfdcfi:', apiError.message);
    return res.status(err.statusCode || apiError.statusCode || 500).json({ success: false, error: apiError.message || err.message || 'CFD/CFI dashboard failed' });
  }
}

async function handleDashboardV2(req, res, { teamId, timeframe }) {
  try {
    if (!requireKpiView(req, res)) return;
    // Thin wrapper: teamId + timeframe → shared builder validates TIMEFRAMES → pass JQL via cfdcfiDashboardV2 (which uses jiraConnector.searchAll/searchCount)
    const shared = await getSharedCfdcfiBuilder();
    let effectiveTimeframe = timeframe;
    if (shared && shared.TIMEFRAMES) {
      const ok = Object.prototype.hasOwnProperty.call(shared.TIMEFRAMES, String(timeframe || '').trim());
      if (!ok && timeframe) {
        try {
          if (shared.timeframeToDays && shared.timeframeToDays(timeframe) == null && String(timeframe).toLowerCase() !== 'overall') effectiveTimeframe = '7d';
        } catch {}
      }
    }
    const data = await cfdcfiDashboardV2.getDashboard({ token: req.jiraToken, teamId, timeframe: effectiveTimeframe });
    await ensureCitedShape(data);
    setParityHeaders(res, data);
    return res.json({ success: true, ...data });
  } catch (err) {
    const apiError = extractApiError(err);
    console.error('Error in /api/jira/cfdcfi v2:', apiError.message);
    return res.status(err.statusCode || apiError.statusCode || 500).json({ success: false, error: apiError.message || err.message || 'CFD/CFI V2 dashboard failed' });
  }
}

router.get('/cfdcfi', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  const teamId = (req.query.teamId || '').trim() || undefined;
  const timeframe = (req.query.timeframe || '').trim();
  const v2Flag = String(req.query.v2 || '').trim();
  if (timeframe || v2Flag === '1' || v2Flag === 'true') {
    return handleDashboardV2(req, res, { teamId, timeframe: timeframe || '7d' });
  }
  return handleDashboard(req, res, { teamId });
});

router.get('/cfdcfi/v2', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  return handleDashboardV2(req, res, { teamId: (req.query.teamId || '').trim() || undefined, timeframe: (req.query.timeframe || '').trim() || '7d' });
});

router.post('/cfdcfi/refresh', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  const body = req.body || {};
  const teamId = (body.teamId || '').trim() || undefined;
  const timeframe = (body.timeframe || req.query.timeframe || '').trim();
  if (timeframe || String(body.v2 || '').trim() === '1') {
    return handleDashboardV2(req, res, { teamId, timeframe: timeframe || '7d' });
  }
  return handleDashboard(req, res, { teamId });
});

router.post('/cfdcfi/v2/refresh', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  const body = req.body || {};
  return handleDashboardV2(req, res, { teamId: (body.teamId || '').trim() || undefined, timeframe: (body.timeframe || '').trim() || '7d' });
});

module.exports = router;
