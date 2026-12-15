const express = require('express');
const tokenCache = require('../utils/tokenCache');
const { validateJiraTokenMiddleware } = require('../middleware/auth/jira');
const { checkFeatureAccess } = require('../services/authService');
const { getJira } = require('../utils/jiraClient');
const teamAdminService = require('../services/teamAdminService');
const teamInspectService = require('../services/teamInspectService');
const teamFilterNormalizeService = require('../services/teamFilterNormalizeService');
const personLookupService = require('../services/personLookupService');
const componentCoverageService = require('../services/componentCoverageService');

const router = express.Router();

/**
 * Require super admin authorization for all admin endpoints
 */
function requireTeamAdmin(req, res, next) {
  const username = req.username || req.headers['x-username'] || '';
  const teamId = req.params.teamId || (req.body || {}).teamId || req.query.teamId || req.query.productId || '';
  const { authorized, error } = checkFeatureAccess(username, 'teamAdmin', { teamId });
  if (!authorized) return res.status(403).json({ success: false, error: 'Team admin access required', message: error });
  next();
}

function requireSuperAdmin(req, res, next) {
  const username = req.username || req.headers['x-username'] || '';
  const { authorized, error } = checkFeatureAccess(username, 'config');

  if (!authorized) {
    return res.status(403).json({
      success: false,
      error: 'Super admin access required',
      message: error || 'Only super administrators can access team management features.'
    });
  }

  next();
}

function sendError(res, error, fallback) {
  const status = error.statusCode || error.response?.status || 500;
  if (status >= 500) console.error(`${fallback}:`, error.message);
  return res.status(status).json({
    success: false,
    error: error.publicError || fallback,
    message: error.response?.data?.errorMessages?.join(', ') || error.message
  });
}

/**
 * Detect team settings from a base filter: main project, versions,
 * scrum board + sprint calendar, feature components.
 * POST /api/admin/inspect-base-filter
 */
router.post('/inspect-base-filter', requireTeamAdmin, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const { baseFilter, name, boardId } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const detected = await teamInspectService.inspectBaseFilter(jira, {
      baseFilter,
      teamName: name,
      boardId
    });
    return res.json({ success: true, ...detected });
  } catch (error) {
    return sendError(res, error, 'Failed to inspect base filter');
  }
});

/**
 * Versions and scrum boards for the project the admin selected.
 * POST /api/admin/project-scope
 */
router.post('/project-scope', requireTeamAdmin, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const { projectKey, name } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const scope = await teamInspectService.inspectProject(jira, { projectKey, teamName: name });
    return res.json({ success: true, ...scope });
  } catch (error) {
    return sendError(res, error, 'Failed to load project boards');
  }
});

/**
 * Sprint calendar for a specific board (when the detected board is wrong).
 * POST /api/admin/board-calendar
 */
router.post('/board-calendar', requireTeamAdmin, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const { boardId } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const calendar = await teamInspectService.boardCalendar(jira, boardId);
    return res.json({ success: true, ...calendar });
  } catch (error) {
    return sendError(res, error, 'Failed to read board calendar');
  }
});

/**
 * GET /api/admin/teams
 */
router.get('/teams', requireSuperAdmin, (req, res) => {
  try {
    return res.json({ success: true, ...teamAdminService.listTeams() });
  } catch (error) {
    return sendError(res, error, 'Failed to load teams');
  }
});

/**
 * POST /api/admin/teams
 */
router.post('/teams', requireSuperAdmin, (req, res) => {
  try {
    const team = teamAdminService.createTeam(req.body || {});
    return res.json({ success: true, team, message: `Team "${team.name}" created successfully` });
  } catch (error) {
    return sendError(res, error, 'Failed to create team');
  }
});

/**
 * PUT /api/admin/teams/:teamId
 */
router.put('/teams/:teamId', requireTeamAdmin, (req, res) => {
  try {
    const team = teamAdminService.updateTeam(req.params.teamId, req.body || {});
    return res.json({ success: true, team, message: `Team "${team.id}" updated successfully` });
  } catch (error) {
    return sendError(res, error, 'Failed to update team');
  }
});

/**
 * POST /api/admin/test-team-config
 */
router.post('/test-team-config', requireTeamAdmin, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const { teamId, draft } = req.body || {};
    if (!teamId && !draft) return res.status(400).json({ success: false, error: 'teamId is required' });
    const jira = await getJira(req.jiraToken);
    return res.json(await teamAdminService.testTeamConfig(teamId, jira, draft || null));
  } catch (error) {
    return sendError(res, error, 'Failed to test team configuration');
  }
});

router.post('/normalize-base-filter', requireTeamAdmin, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const jira = await getJira(req.jiraToken);
    const out = await teamFilterNormalizeService.normalizeBaseFilter(jira, (req.body || {}).baseFilter);
    return res.json({ success: true, ...out });
  } catch (error) { return sendError(res, error, 'Failed to check base filter'); }
});

/**
 * Resolve a JIRA handle to display name, email, and Org DL.
 * POST /api/admin/resolve-person
 */
router.post('/resolve-person', requireTeamAdmin, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const { jiraHandle, ic } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const person = await personLookupService.resolvePerson(jira, jiraHandle, { ic: Boolean(ic) });
    return res.json({ success: true, person });
  } catch (error) {
    return sendError(res, error, 'Failed to resolve person');
  }
});

/**
 * Warn-only: selected FEAT components vs companion projects.
 * POST /api/admin/component-coverage
 */
router.post('/component-coverage', requireTeamAdmin, validateJiraTokenMiddleware, async (req, res) => {
  try {
    const { teamId, components } = req.body || {};
    if (!teamId) return res.status(400).json({ success: false, error: 'teamId is required' });
    const jira = await getJira(req.jiraToken);
    const result = await componentCoverageService.checkComponentCoverage(jira, { teamId, components });
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error, 'Failed to check component coverage');
  }
});

router.get('/product-admins', requireSuperAdmin, (req, res) => {
  try {
    return res.json({ success: true, productAdminUsers: teamAdminService.getProductAdmins() });
  } catch (error) { return sendError(res, error, 'Failed to load product admins'); }
});

router.put('/product-admins', requireSuperAdmin, (req, res) => {
  try {
    const { teamId, users } = req.body || {};
    const result = teamAdminService.setProductAdmins(teamId, users);
    return res.json({ success: true, ...result });
  } catch (error) { return sendError(res, error, 'Failed to save product admins'); }
});

// Token cache statistics endpoint
router.get('/token-cache-stats', (req, res) => {
  try {
    const stats = tokenCache.getStats();
    res.json({
      success: true,
      data: stats,
      message: `Token cache contains ${stats.active} active entries (${stats.expired} expired)`
    });
  } catch (error) {
    console.error('Error getting token cache stats:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to get token cache statistics',
      message: error.message
    });
  }
});

// Clear token cache endpoint (for debugging/maintenance)
router.post('/clear-token-cache', (req, res) => {
  try {
    tokenCache.clear();
    res.json({
      success: true,
      message: 'Token cache cleared successfully'
    });
  } catch (error) {
    console.error('Error clearing token cache:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to clear token cache',
      message: error.message
    });
  }
});

// JIRA cache statistics endpoint
router.get('/jira-cache-stats', (req, res) => {
  try {
    const { jiraCache } = require('../utils/simpleCache');
    const stats = {
      size: jiraCache.size(),
      ttl: jiraCache.defaultTTL,
      maxSize: 'unlimited' // SimpleCache doesn't have a maxSize limit currently
    };

    res.json({
      success: true,
      data: stats,
      message: `JIRA cache contains ${stats.size} active entries`
    });
  } catch (error) {
    console.error('Error fetching JIRA cache stats:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch JIRA cache stats',
      message: error.message
    });
  }
});

// Clear JIRA cache endpoint (for debugging/maintenance)
router.post('/clear-jira-cache', (req, res) => {
  try {
    const { jiraCache } = require('../utils/simpleCache');
    jiraCache.clear();

    res.json({
      success: true,
      message: 'JIRA cache cleared successfully'
    });
  } catch (error) {
    console.error('Error clearing JIRA cache:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to clear JIRA cache',
      message: error.message
    });
  }
});

module.exports = router;
