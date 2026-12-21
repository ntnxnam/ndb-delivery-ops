const express = require('express');
const router = express.Router();
const { validateJiraTokenMiddleware } = require('../middleware/auth/jira');
const { getJira } = require('../utils/jiraClient');
const teamJqlConfigService = require('../services/teamJqlConfigService');
const { getUsernameFromRequest } = require('../middleware/authMiddleware');
const { checkFeatureAccess } = require('../services/authService');

function requireTeamAdmin(req, res, next) {
  const username = getUsernameFromRequest(req);
  const teamId = req.params.teamId || req.query.teamId || (req.body && !Array.isArray(req.body) && req.body.teamId) || '';
  const { authorized, error } = checkFeatureAccess(username, 'teamAdmin', { teamId });
  if (!authorized) return res.status(403).json({ success: false, error: 'Team admin access required', message: error || 'You are not an admin for this product.' });
  next();
}
function sendErr(res, err, fallback) {
  const status = err.statusCode || err.response?.status || 500;
  if (status >= 500) console.error(fallback, err.message);
  return res.status(status).json({ success: false, error: err.publicError || fallback, message: err.message });
}

// GET /api/team-jql/:teamId  — list (requires JIRA PAT)
router.get('/:teamId', validateJiraTokenMiddleware, (req, res) => {
  try {
    const data = teamJqlConfigService.listForTeam(req.params.teamId);
    return res.json({ success: true, ...data });
  } catch (e) { return sendErr(res, e, 'Failed to load team JQL configs'); }
});

// PUT /api/team-jql/:teamId  — replace all (teamAdmin, requires PAT)
router.put('/:teamId', validateJiraTokenMiddleware, requireTeamAdmin, (req, res) => {
  try {
    const username = getUsernameFromRequest(req) || req.username || '';
    const payload = Array.isArray(req.body) ? req.body : (req.body.items || req.body.configs || []);
    const data = teamJqlConfigService.saveForTeam(req.params.teamId, payload, username);
    return res.json({ success: true, ...data });
  } catch (e) { return sendErr(res, e, 'Failed to save team JQL configs'); }
});

// POST /api/team-jql/:teamId/test  — test a single JQL via Jira searchCount (requires JIRA token)
router.post('/:teamId/test', validateJiraTokenMiddleware, async (req, res) => {
  try {
    const jql = String(req.body?.jql || '').trim();
    if (!jql) return res.status(400).json({ success: false, error: 'jql is required' });
    const jira = await getJira(req.jiraToken);
    // Use searchCount (maxResults=0) to validate without fetching issues
    const total = await jira.searchCount(jql);
    return res.json({ success: true, valid: true, total, jql });
  } catch (e) {
    const msg = e.response?.data?.errorMessages?.join(', ') || e.message || 'JQL test failed';
    const status = e.response?.status || 400;
    return res.status(status >= 500 ? 400 : status).json({ success: false, valid: false, error: msg, message: msg });
  }
});

module.exports = router;
