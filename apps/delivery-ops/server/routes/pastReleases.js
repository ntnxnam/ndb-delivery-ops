const express = require('express');
const router = express.Router();
const { apiLimiter } = require('../middleware/security');
const { validateJiraTokenMiddleware, extractToken } = require('../middleware/auth/jira');
const pastReleasesService = require('../services/pastReleasesService');

// GET /api/past-releases?period=overall|month|quarter|year&value=&teamId=&productId=
router.get('/', apiLimiter, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const token = extractToken(req) || req.jiraToken;
    if (!token) return res.status(401).json({ success: false, error: 'JIRA token required' });
    const { period = 'overall', value = null, teamId = null, productId = null, refresh } = req.query;
    const pid = teamId || productId || null;
    const doRefresh = String(refresh).toLowerCase() === 'true' || refresh === '1';
    const data = await pastReleasesService.getPastReleases({ token, period, value, teamId: pid, refresh: doRefresh });
    return res.json({ success: true, data });
  } catch (e) {
    const status = e.statusCode || 500;
    return res.status(status).json({ success: false, error: e.message });
  }
});

module.exports = router;
