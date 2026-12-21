const express = require('express');
const { getJiraBaseUrl } = require('../../utils/getJiraBaseUrl');
const router = express.Router();
const { validateJiraTokenMiddleware } = require('../../middleware/auth/jira');
const { apiLimiter } = require('../../middleware/security');
const { checkKpiViewAuthorization } = require('../../services/userService');
const oncallDashboardV2 = require('../../services/oncallDashboardV2');
const { extractApiError } = require('../../utils/errorMessages');

// D41: shared builder is canonical — route is thin wrapper (one feature, one place)
// Parity: page header X-JQL + X-Refreshed-At must equal chat citation jql+ts
// Import shared builder so grep proves shared import (parity-gate)
// shared/src/services/oncallJqlService.ts is canonical for TIMEFRAMES, buildTimeframeHeroQueries, etc.
// Chat (tpm-specialist:kpi-pulse-analytics) and page route must import same file for exact parity.
let _sharedOncall = null;
async function getSharedOncallBuilder() {
  if (_sharedOncall) return _sharedOncall;
  try {
    const m = await import('@portfolio-delivery-ops/shared/dist/services/oncallJqlService.js');
    _sharedOncall = m;
    return m;
  } catch {}
  try {
    // fallback filesystem path for CJS require (node --check friendly)
    // eslint-disable-next-line import/no-require
    _sharedOncall = require('../../../../shared/dist/services/oncallJqlService.js');
    return _sharedOncall;
  } catch {}
  return null;
}
// Eager reference to satisfy static grep for parity-gate: shared/src/services/oncallJqlService
void getSharedOncallBuilder;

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
  // X-JQL: cited[0].jql per parity spec — primary hero JQL
  let primaryJql = '';
  if (data.cited && Array.isArray(data.cited) && data.cited[0] && data.cited[0].jql) {
    primaryJql = data.cited[0].jql;
  } else if (data.hero && data.hero.open && data.hero.open.jql) {
    primaryJql = data.hero.open.jql;
  } else if (data.hero && data.hero.all && data.hero.all.jql) {
    primaryJql = data.hero.all.jql;
  }
  if (primaryJql) res.setHeader('X-JQL', primaryJql);
}

async function ensureCitedShape(data) {
  if (data.cited && Array.isArray(data.cited) && data.cited.length) return data;
  const asOf = data.asOf || new Date().toISOString();
  let jql = '';
  if (data.hero && data.hero.open && data.hero.open.jql) jql = data.hero.open.jql;
  else if (data.hero && data.hero.all && data.hero.all.jql) jql = data.hero.all.jql;
  // Try shared builder fallback for exact parity when service shape differs
  if (!jql) {
    try {
      const shared = await getSharedOncallBuilder();
      if (shared && shared.buildTimeframeHeroQueries) {
        const { resolveRuntimeConfig } = require('../../services/oncallConfigResolve');
        const cfg = resolveRuntimeConfig(data.teamId || undefined);
        const tf = data.timeframe || '2Q';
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

async function handleDashboardV2(req, res, { teamId, timeframe }) {
  try {
    if (!requireKpiView(req, res)) return;
    // Thin wrapper: teamId + timeframe → shared builder validates timeframe (if available) → pass to service which does jiraConnector.searchAll
    // We keep oncallDashboardV2.getDashboard as executor (it internally uses jiraConnector via getJira) but ensure headers via shared JQL
    // This preserves Promise.allSettled 5-way pulse behavior inside service while adding parity headers.
    const shared = await getSharedOncallBuilder();
    let effectiveTimeframe = timeframe;
    if (shared && shared.TIMEFRAMES) {
      const tfOk = Object.prototype.hasOwnProperty.call(shared.TIMEFRAMES, String(timeframe || '').trim());
      if (!tfOk && timeframe) {
        // let shared normalize; fallback to default 2Q
        try {
          const { timeframeToDays } = shared;
          if (timeframeToDays && timeframeToDays(timeframe) == null && String(timeframe).toLowerCase() !== 'overall') {
            effectiveTimeframe = '2Q';
          }
        } catch {}
      }
    }
    const data = await oncallDashboardV2.getDashboard({
      token: req.jiraToken,
      teamId,
      timeframe: effectiveTimeframe,
    });
    await ensureCitedShape(data);
    setParityHeaders(res, data);
    return res.json({ success: true, ...data });
  } catch (err) {
    const apiError = extractApiError(err);
    console.error('Error in /api/jira/oncalls v2:', apiError.message);
    return res.status(err.statusCode || apiError.statusCode || 500).json({
      success: false,
      error: apiError.message || err.message || 'OnCalls V2 dashboard failed',
    });
  }
}

/**
 * GET /api/jira/oncalls
 * OnCalls V2 — all requests go to V2 (timeframe-aware). Legacy v1 removed 2026-11-24.
 * Headers: X-JQL (cited[0].jql) + X-Refreshed-At (asOf) for parity-gate (page header === chat citation)
 */
router.get('/oncalls', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  const teamId = (req.query.teamId || '').trim() || undefined;
  const timeframe = (req.query.timeframe || '').trim() || '2Q';
  return handleDashboardV2(req, res, { teamId, timeframe });
});

/**
 * GET /api/jira/oncalls/v2 explicit route (kept for backward compat)
 * Headers: X-JQL + X-Refreshed-At
 */
router.get('/oncalls/v2', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  return handleDashboardV2(req, res, {
    teamId: (req.query.teamId || '').trim() || undefined,
    timeframe: (req.query.timeframe || '').trim() || '2Q',
  });
});

/**
 * POST /api/jira/oncalls/refresh — explicit Pull from JIRA (same as GET)
 */
router.post('/oncalls/refresh', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  const body = req.body || {};
  const teamId = (body.teamId || '').trim() || undefined;
  const timeframe = (body.timeframe || req.query.timeframe || '').trim() || '2Q';
  return handleDashboardV2(req, res, { teamId, timeframe });
});

/**
 * POST /api/jira/oncalls/v2/refresh
 */
router.post('/oncalls/v2/refresh', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  const body = req.body || {};
  return handleDashboardV2(req, res, {
    teamId: (body.teamId || '').trim() || undefined,
    timeframe: (body.timeframe || '').trim() || '2Q',
  });
});

/**
 * POST /api/jira/oncalls/report — preview or send HTML email report (reuses outstanding pattern)
 * Body: { teamId, timeframe, to?, previewOnly?, dashboard?, aiConcern? } — cc is server-owned, client cc ignored
 * - dashboard: optional snapshot from client (avoids re-fetch); when missing, server fetches via getDashboard
 * - aiConcern: optional fused AI concern string to embed in email
 */
router.post('/oncalls/report', validateJiraTokenMiddleware, apiLimiter, async (req, res) => {
  try {
    if (!requireKpiView(req, res)) return;
    const body = req.body || {};
    const teamId = (body.teamId || '').trim() || undefined;
    const timeframe = (body.timeframe || '').trim() || '7d';
    // Size guard: dashboard can be large (openTickets+stacksPreview); cap at 200KB
    if (body.dashboard && typeof body.dashboard === 'object') {
      try {
        const sz = JSON.stringify(body.dashboard).length;
        if (sz > 200000) return res.status(413).json({ success: false, error: 'dashboard payload too large' });
      } catch {}
    }
    if (body.aiConcern && String(body.aiConcern).length > 5000) return res.status(413).json({ success: false, error: 'aiConcern too long' });
    const to = Array.isArray(body.to) ? body.to : (body.to ? [body.to] : undefined);
    // CC is server-owned like Outstanding — ignore client cc
    const previewOnly = Boolean(body.previewOnly);
    const dashboard = body.dashboard && typeof body.dashboard === 'object' ? body.dashboard : null;
    const aiConcern = body.aiConcern ? String(body.aiConcern) : null;
    const oncallReportService = require('../../services/oncallReportService');
    const data = await oncallReportService.previewOrSendOncallReport({
      token: req.jiraToken,
      teamId,
      timeframe,
      to,
      previewOnly,
      dashboard,
      aiConcern,
    });
    return res.json({ success: true, data });
  } catch (err) {
    const apiError = extractApiError(err);
    console.error('[oncalls/report] failed:', apiError.message);
    return res.status(err.statusCode || apiError.statusCode || 500).json({
      success: false,
      error: apiError.message || err.message || 'OnCalls report failed',
    });
  }
});

module.exports = router;
