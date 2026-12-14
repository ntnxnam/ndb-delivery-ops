const express = require('express');
const router = express.Router();
const { apiLimiter } = require('../middleware/security');
const { validateJiraTokenMiddleware, extractToken } = require('../middleware/auth/jira');
const { requireAuth } = require('../middleware/authMiddleware');
const qualityLoopService = require('../services/qualityLoopService');
const qualityLoopStore = require('../utils/qualityLoopStore');
const qualityLoopPeriod = require('../utils/qualityLoopPeriod');
const { publishPage } = require('../services/qualityLoopConfluence');
const { getDrill } = require('../services/qualityLoopDrill');
const { checkFeatureAccess } = require('../services/authService');

const readAuth = [apiLimiter, validateJiraTokenMiddleware];
const teamIdFor = (req) => String(req.query.productId || qualityLoopService.loadConfig().defaultProductId || 'ndb').toLowerCase();
const teamAdmin = [...readAuth, (req, res, next) => requireAuth('teamAdminStrict', { teamId: teamIdFor(req) })(req, res, next)];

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

// GET /api/quality-loop/drill?target=stage:<id>|scorecard:<id>&period=&value=&release=
router.get('/drill', readAuth, async (req, res) => {
  try {
    const token = extractToken(req) || req.jiraToken;
    const { period = 'overall', value = null, release = null, productId = null, target, limit } = req.query;
    const data = await getDrill({ token, getQualityLoop: qualityLoopService.getQualityLoop, period: String(period).toLowerCase(), value, release, productId, target, limit });
    return res.json({ success: true, data });
  } catch (e) { return res.status(e.statusCode || 500).json({ success: false, error: e.message }); }
});

// GET /api/quality-loop/permissions — whether the caller may publish and edit manual values
router.get('/permissions', readAuth, (req, res) => {
  const access = checkFeatureAccess(req.username, 'teamAdminStrict', { teamId: teamIdFor(req) });
  return res.json({ success: true, data: { canEdit: access.authorized, canPublish: access.authorized } });
});

// PUT /api/quality-loop/manual/:month — manual Support Cases value + highlight persists (team admins)
router.put('/manual/:month', teamAdmin, async (req, res) => {
  try {
    const month = String(req.params.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ success: false, error: 'month must be YYYY-MM' });
    const { value, highlight, note } = req.body || {};
    if (value != null && Number.isNaN(Number(value))) return res.status(400).json({ success: false, error: 'value must be numeric' });
    const updatedBy = req.username || req.userEmail || 'unknown';
    if (value != null) qualityLoopStore.setManual(month, { value: Number(value), note, updatedBy, highlight });
    if (highlight != null) qualityLoopStore.setHighlight(month, String(highlight));
    qualityLoopService.clearCache();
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

// POST /api/quality-loop/publish?period=month|quarter&value= — team admins only
router.post('/publish', teamAdmin, async (req, res) => {
  try {
    const token = extractToken(req) || req.jiraToken;
    if (!token) return res.status(401).json({ success: false, error: 'JIRA token required' });
    const { period, value, productId } = req.query;
    const { release } = req.query;
    if (release) return res.status(400).json({ success: false, error: 'Publish is not available in release scope' });
    if (!period || !value) return res.status(400).json({ success: false, error: 'period and value required' });
    if (!['month','quarter'].includes(String(period))) return res.status(400).json({ success: false, error: 'Publishing is available for a month or a quarter.' });
    const data = await qualityLoopService.getQualityLoop({ token, period, value, productId });
    const result = await publishPage({ title: titleForPeriod(period, value), storage: qualityLoopService.buildConfluenceStorage(data) });
    return res.json({ success: true, data: result });
  } catch (e) {
    const status = e.statusCode || 500;
    return res.status(status).json({ success: false, error: e.message, details: e.details || null });
  }
});

module.exports = router;
