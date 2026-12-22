/**
 * Unified authorization middleware.
 * Use after validateJiraTokenMiddleware; reads username from req and checks feature access via authService.
 */

const { checkFeatureAccess } = require('../services/authService');

/**
 * Get username from request — MUST come only from validated Jira token.
 * req.username and req.jiraUser are set by validateJiraTokenMiddleware after
 * calling GET /rest/api/2/myself (cached). Never trust client-supplied
 * x-username / body.username for authz — that's a forgery vector.
 */
function getUsernameFromRequest(req) {
  if (req.username) return req.username;
  // Fallback only from validated jiraUser (email→username), never from headers/body
  if (req.jiraUser) {
    const email = req.jiraUser.emailAddress || req.jiraUser.email || '';
    if (email) return String(email).trim().toLowerCase().split('@')[0];
    if (req.jiraUser.name) return String(req.jiraUser.name).trim().toLowerCase().split('@')[0];
  }
  return null;
}

function getTeamIdFromRequest(req) {
  return (
    req.body?.teamId ||
    req.body?.productId ||
    req.query?.teamId ||
    req.query?.productId ||
    req.headers['x-team-id'] ||
    req.headers['x-product-id'] ||
    null
  );
}

/**
 * Require that the current user has access to the given feature.
 * Must be used after validateJiraTokenMiddleware so req.username can be set.
 *
 * @param {string} feature - One of: releaseVersions, releaseVersionsEmail, sprintReport, kpiView, kpiEdit, kpiAdmin, emailHistory, emailHistoryStrict, genericEmailer, releaseSetup, config, emailSend, aiAccess
 * @param {{ teamId?: string }} options - Optional; teamId for kpiAdmin/team-scoped checks
 * @returns {function} Express middleware
 */
function requireAuth(feature, options = {}) {
  return (req, res, next) => {
    const username = getUsernameFromRequest(req);
    // Auto-resolve teamId for team-scoped features when caller didn't pass explicit options
    const resolvedOptions = { ...options };
    if ((feature === 'emailSend' || feature === 'aiAccess' || feature === 'releaseVersionsEmail') && !resolvedOptions.teamId) {
      const tid = getTeamIdFromRequest(req);
      if (tid) resolvedOptions.teamId = tid;
    }
    const authResult = checkFeatureAccess(username, feature, resolvedOptions);

    if (!authResult.authorized) {
      const status = authResult.error && authResult.error.includes('required') ? 400 : 403;
      return res.status(status).json({ error: authResult.error || 'Access denied.' });
    }

    req.username = authResult.normalizedUsername;
    if (authResult.userEmail) req.userEmail = authResult.userEmail;
    next();
  };
}

function requireEmailSend(req, res, next) {
  // SEC-1: only previewOnly bypasses authz; all sends require validated identity + per-team allowlist
  if (req.previewOnly === true || req.body?.previewOnly === true) return next();
  if (!req.jiraUser || (!req.jiraUser.emailAddress && !req.jiraUser.email)) {
    return res.status(400).json({ success: false, error: 'JIRA user email is required. Unable to extract email from JIRA token validation.' });
  }
  const username = getUsernameFromRequest(req);
  if (!username) {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }
  return requireAuth('emailSend')(req, res, next);
}
function requireAiAccess(req, res, next) {
  if (req.previewOnly === true || req.body?.previewOnly === true) return next();
  if (!req.jiraUser || (!req.jiraUser.emailAddress && !req.jiraUser.email && !req.jiraUser.name)) {
    return res.status(400).json({ success: false, error: 'JIRA user email is required. Unable to extract email from JIRA token validation.' });
  }
  const username = getUsernameFromRequest(req);
  if (!username) {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }
  return requireAuth('aiAccess')(req, res, next);
}

module.exports = {
  requireAuth,
  getUsernameFromRequest,
  getTeamIdFromRequest,
  requireEmailSend,
  requireAiAccess
};
