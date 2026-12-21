const express = require('express');
const { validateJiraTokenMiddleware } = require('../middleware/auth/jira');
const { checkFeatureAccess, checkTeamManagementAdmin } = require('../services/authService');
const teamOrgService = require('../services/teamOrgService');
const { loadTeamBoardConfig } = require('../utils/teamConfig');

const router = express.Router();

function getValidatedUsername(req) {
  if (req.username) return String(req.username).trim().toLowerCase();
  if (req.jiraUser && (req.jiraUser.emailAddress || req.jiraUser.email)) return String(req.jiraUser.emailAddress || req.jiraUser.email).split('@')[0].trim().toLowerCase();
  if (req.jiraUser && req.jiraUser.name) return String(req.jiraUser.name).trim().toLowerCase();
  return '';
}
function requireSuperAdmin(req, res, next) {
  const username = getValidatedUsername(req);
  const { authorized, error } = checkFeatureAccess(username, 'config');
  if (!authorized) return res.status(403).json({ success: false, error: 'Super admin access required', message: error });
  next();
}

function requireTeamAdmin(req, res, next) {
  const username = getValidatedUsername(req);
  const teamId = req.params.teamId || (req.body || {}).teamId || req.query.teamId || req.query.productId || '';
  const { authorized, error } = checkFeatureAccess(username, 'teamAdmin', { teamId });
  if (!authorized) return res.status(403).json({ success: false, error: 'Team admin access required', message: error });
  next();
}

function sendError(res, error, fallback) {
  const status = error.statusCode || error.response?.status || 500;
  return res.status(status).json({ success: false, error: error.publicError || fallback, message: error.message });
}

// Authenticated: any user can view — validated identity only
function requireAuth(req, res, next) {
  const username = getValidatedUsername(req);
  if (!username) return res.status(401).json({ success: false, error: 'Authentication required' });
  next();
}

router.get('/teams-overview', validateJiraTokenMiddleware, requireAuth, (req, res) => {
  try {
    const username = getValidatedUsername(req);
    const config = loadTeamBoardConfig();
    const teams = (config.teams || []).map((t) => ({
      id: t.id, name: t.name, projectKey: t.projectKey, boardId: t.boardId,
      sprintCalendar: t.sprintCalendar, canEdit: checkTeamManagementAdmin(username, t.id),
    }));
    return res.json({ success: true, teams });
  } catch (error) { return sendError(res, error, 'Failed to load teams'); }
});

router.get('/team-org', validateJiraTokenMiddleware, requireAuth, (req, res) => {
  try {
    const { productId } = req.query;
    if (!productId) return res.status(400).json({ success: false, error: 'productId is required' });
    return res.json({ success: true, org: teamOrgService.getOrg(productId) });
  } catch (error) { return sendError(res, error, 'Failed to load org'); }
});

router.get('/admin/team-org', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    const { productId } = req.query;
    if (!productId) return res.status(400).json({ success: false, error: 'productId is required' });
    return res.json({ success: true, org: teamOrgService.getOrg(productId) });
  } catch (error) { return sendError(res, error, 'Failed to load org'); }
});

router.put('/admin/team-org', validateJiraTokenMiddleware, requireTeamAdmin, (req, res) => {
  try {
    const productId = req.query.productId || req.body.productId;
    if (!productId) return res.status(400).json({ success: false, error: 'productId is required' });
    const username = getValidatedUsername(req);
    const org = teamOrgService.saveOrg(productId, req.body || {}, username);
    return res.json({ success: true, org });
  } catch (error) { return sendError(res, error, 'Failed to save org'); }
});

module.exports = router;
