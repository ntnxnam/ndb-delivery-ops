/**
 * POST /api/email/send - general email with JIRA content
 * Auth: validateJiraTokenMiddleware (required) — all authenticated users per product AC.
 */

const { emailLimiter } = require('../../middleware/security');
const { validateJiraTokenMiddleware } = require('../../middleware/auth/jira');
const { requireEmailSend } = require('../../middleware/authMiddleware');
const sendEmailHandler = require('./sendEmailHandler');

function register(router) {
  // SEC-1: preview is on /preview (no send auth); /send requires emailSend (admin or team emailSenders)
  router.post('/send', emailLimiter, validateJiraTokenMiddleware, requireEmailSend, sendEmailHandler);
}

module.exports = { register };
