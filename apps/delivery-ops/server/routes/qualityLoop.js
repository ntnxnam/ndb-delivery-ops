const express = require('express');
const router = express.Router();
const { apiLimiter } = require('../middleware/security');
const { validateJiraTokenMiddleware, extractToken } = require('../middleware/auth/jira');
const { requireAuth } = require('../middleware/authMiddleware');
const qualityLoopService = require('../services/qualityLoopService');
const qualityLoopStore = require('../utils/qualityLoopStore');
const qualityLoopPeriod = require('../utils/qualityLoopPeriod');

const readAuth = [apiLimiter, validateJiraTokenMiddleware];

function titleForPeriod(period, value) {
  const cfg = qualityLoopService.loadConfig();
  if (period === 'month' && value) {
    const p = qualityLoopPeriod.parseMonthValue(value);
    if (p) {
      const d = new Date(p.start);
      const mo = d.toLocaleString('en-US', { month: 'long' });
      return cfg.confluence.titlePatterns.month.replace('{Month YYYY}', `${mo} ${d.getFullYear()}`);
    }
  }
  if (period === 'quarter' && value) return cfg.confluence.titlePatterns.quarter.replace('{FY Qn}', value.replace('FY','FY '));
  return `Quality Loop - ${value || period}`;
}

// GET /api/quality-loop?period=overall|month|quarter|year&value=&release=&productId=&allowPartial=1&sections=stages,trend,releases,scorecard
router.get('/', readAuth, async (req, res) => {
  try {
    const token = extractToken(req) || req.jiraToken;
    if (!token) return res.status(401).json({ success: false, error: 'JIRA token required' });
    const { period = 'overall', value = null, release = null, productId = null, allowPartial, sections } = req.query;
    const p = String(period || 'overall').toLowerCase();
    if (!['overall','month','quarter','year'].includes(p)) return res.status(400).json({ success: false, error: `Invalid period "${period}"` });
    if ((p === 'month' || p === 'quarter' || p === 'year') && !value) return res.status(400).json({ success: false, error: `period ${p} requires value` });
    if (p === 'overall' && value) return res.status(400).json({ success: false, error: 'Overall does not take value' });
    const secs = sections ? String(sections).split(',').map(s=>s.trim().toLowerCase()).filter(Boolean) : null;
    const data = await qualityLoopService.getQualityLoop({ token, period: p, value, release, productId, allowPartial: allowPartial === '1' || allowPartial === 'true', sections: secs });
    return res.json({ success: true, data });
  } catch (e) {
    const status = e.statusCode || 500;
    return res.status(status).json({ success: false, error: e.message });
  }
});

// PUT /api/quality-loop/manual/:month — manual Support Cases value + highlight persists
router.put('/manual/:month', readAuth, async (req, res) => {
  try {
    const month = String(req.params.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ success: false, error: 'month must be YYYY-MM' });
    const { value, highlight, note } = req.body || {};
    if (value != null && Number.isNaN(Number(value))) return res.status(400).json({ success: false, error: 'value must be numeric' });
    const token = extractToken(req) || req.jiraToken;
    const updatedBy = req.username || req.userEmail || 'unknown';
    let result = null;
    if (value != null) result = qualityLoopStore.setManual(month, { value: Number(value), note, updatedBy, highlight });
    if (highlight != null) qualityLoopStore.setHighlight(month, String(highlight));
    return res.json({ success: true, data: { month, manual: qualityLoopStore.getManual(month), highlight: qualityLoopStore.getHighlight(month) } });
  } catch (e) { return res.status(500).json({ success: false, error: e.message }); }
});

// GET /api/quality-loop/preview?period=month|quarter&value=
router.get('/preview', readAuth, async (req, res) => {
  try {
    const token = extractToken(req) || req.jiraToken;
    if (!token) return res.status(401).json({ success: false, error: 'JIRA token required' });
    const { period, value, release, productId } = req.query;
    if (release) return res.status(400).json({ success: false, error: 'Publish is not available in release scope' });
    if (!period || !value) return res.status(400).json({ success: false, error: 'period and value required' });
    if (!['month','quarter'].includes(String(period))) return res.status(400).json({ success: false, error: 'Publishing is available for a month or a quarter.' });
    const data = await qualityLoopService.getQualityLoop({ token, period, value, productId });
    const storage = qualityLoopService.buildConfluenceStorage(data);
    const title = titleForPeriod(period, value);
    const cfg = qualityLoopService.loadConfig();
    return res.json({ success: true, data: { title, spaceKey: cfg.confluence.spaceKey, parentPageId: cfg.confluence.parentPageId, parentTitle: cfg.confluence.parentTitle, storage, preview: data } });
  } catch (e) { return res.status(e.statusCode || 500).json({ success: false, error: e.message }); }
});

// POST /api/quality-loop/publish?period=month|quarter&value= — any authenticated user may publish (allowedUsers)
router.post('/publish', readAuth, async (req, res) => {
  try {
    const token = extractToken(req) || req.jiraToken;
    if (!token) return res.status(401).json({ success: false, error: 'JIRA token required' });
    const { period, value, productId } = req.query;
    const { release } = req.query;
    if (release) return res.status(400).json({ success: false, error: 'Publish is not available in release scope' });
    if (!period || !value) return res.status(400).json({ success: false, error: 'period and value required' });
    if (!['month','quarter'].includes(String(period))) return res.status(400).json({ success: false, error: 'Publishing is available for a month or a quarter.' });
    const data = await qualityLoopService.getQualityLoop({ token, period, value, productId });
    const storage = qualityLoopService.buildConfluenceStorage(data);
    const title = titleForPeriod(period, value);
    const cfg = qualityLoopService.loadConfig();

    // Confluence write
    let shared;
    try { shared = await import('@portfolio-delivery-ops/shared'); } catch (e) { return res.status(500).json({ success: false, error: 'Shared package not available: ' + e.message }); }
    const { loadEnv, ConfluenceConnector } = shared;
    const baseEnv = loadEnv({ requirePat: false });
    const confluencePat = process.env.CONFLUENCE_PAT || token;
    if (!baseEnv.confluenceBaseUrl && !process.env.CONFLUENCE_BASE_URL) return res.status(500).json({ success: false, error: 'CONFLUENCE_BASE_URL not configured' });
    const env = { ...baseEnv, jiraPat: token, confluencePat, confluenceBaseUrl: process.env.CONFLUENCE_BASE_URL || baseEnv.confluenceBaseUrl };
    const confluence = new ConfluenceConnector(env);
    const existing = await confluence.findChildByTitle(cfg.confluence.parentPageId, title);
    let page;
    if (existing) {
      const cur = await confluence.getPage(existing.id);
      page = await confluence.updatePage({ pageId: existing.id, title, bodyStorage: storage, expectedVersion: cur.version });
    } else {
      page = await confluence.createPage({ spaceKey: cfg.confluence.spaceKey, parentId: cfg.confluence.parentPageId, title, bodyStorage: storage });
    }
    const baseUrl = (env.confluenceBaseUrl || cfg.confluence.baseUrl || '').replace(/\/+$/, '');
    const pageUrl = page?.id ? `${baseUrl}/pages/viewpage.action?pageId=${page.id}` : null;
    return res.json({ success: true, data: { pageId: page?.id, title: page?.title || title, url: pageUrl, updated: !!existing } });
  } catch (e) {
    const status = e.statusCode || 500;
    return res.status(status).json({ success: false, error: e.message, details: e.details || null });
  }
});

module.exports = router;
