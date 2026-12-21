/**
 * Unified authorization middleware.
 * Use after validateJiraTokenMiddleware; reads username from req and checks feature access via authService.
 */

const { checkFeatureAccess } = require('../services/authService');

/**
 * Get username from request (prefer validated req.username, then body/headers).
 */
function getUsernameFromRequest(req) {
  return req.username || req.body?.username || req.body?.userEmail || req.headers['x-user-email'] || req.headers['x-username'];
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
  // Preview stays open — single source of truth for preview bypass is req.body.previewOnly / req.previewOnly
  if (req.previewOnly === true || req.body?.previewOnly === true) return next();
  // If JIRA user missing, let downstream handler return 400 (NEG-EMAIL-001) instead of masking with 403
  if (!req.jiraUser || (!req.jiraUser.emailAddress && !req.jiraUser.email)) return next();
  return requireAuth('emailSend')(req, res, next);
}
function requireAiAccess(req, res, next) {
  return requireAuth('aiAccess')(req, res, next);
}

module.exports = {
  requireAuth,
  getUsernameFromRequest,
  getTeamIdFromRequest,
  requireEmailSend,
  requireAiAccess
};
