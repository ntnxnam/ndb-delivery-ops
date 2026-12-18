const fs = require('fs');
const path = require('path');
/**
 * POST /api/email/send-dense-release-versions
 * Dense format — matches 2026-03-19 NDB-2.11 .eml: Executive Summary (AI) + Breakdown + Highlights/Lowlights/Visibility Gaps.
 * No PNG. Review-before-send (previewOnly supported). Kept separate from legacy /send-release-versions per user request.
 *
 * IMPORTANT: This route MUST use the passed `aiSummary` from the client (already generated via POST /api/ai/release-summary
 * and held in briefingState='done') and MUST NOT call generateReleaseSummary / POST /api/ai/release-summary internally.
 * Duplicate LLM calls are forbidden — preview must be deterministic and instant. Per-project AI assessments may be fetched
 * separately via POST /api/ai/project-assessments exactly once per version (client single-flight guard).
 */

const { ALLOWED_USERS_PATH } = require('../../utils/teamConfig');
function loadAllowedUsersConfig() { const defaultPath = path.join(__dirname, '../../config/allowedUsers.json'); try { if (ALLOWED_USERS_PATH === defaultPath) { delete require.cache[require.resolve(defaultPath)]; return require(defaultPath); } const raw = fs.readFileSync(ALLOWED_USERS_PATH, 'utf8'); return raw && raw.trim() ? JSON.parse(raw) : {}; } catch (_) { return {}; } }
const allowedUsersConfig = loadAllowedUsersConfig();
const releaseVersionsCCConfig = require('../../config/releaseVersionsCCConfig.json');
const logger = require('../../utils/logger');
const { emailLimiter } = require('../../middleware/security');
const { validateJiraTokenMiddleware } = require('../../middleware/auth/jira');
const { checkReleaseVersionsAuthorization } = require('./middleware');
const { sendEmailDirect, parseEmailRecipients, formatDateForEmail } = require('../../services/emailService');
const { buildDenseReleaseEmailHtml } = require('../../utils/denseReleaseEmailHtml');
const { normalizeToUsername, usernameToEmail } = require('../../services/userService');
const { saveEmailHistory } = require('../../utils/emailHistoryDB');
const { formatDate } = require('../../utils/dateFormatter');
const { getFieldValue } = require('../../utils/jiraFieldsConfig');

function register(router) {
  router.post(
    '/send-dense-release-versions',
    emailLimiter,
    validateJiraTokenMiddleware,
    checkReleaseVersionsAuthorization,
    async (req, res) => {
      const username = req.username || normalizeToUsername(req.userEmail) || 'unknown';
      if (!req.jiraUser || (!req.jiraUser.emailAddress && !req.jiraUser.email)) {
        return res.status(400).json({ success: false, error: 'JIRA user email is required.' });
      }
      const userEmail = req.jiraUser.emailAddress || req.jiraUser.email;
      const userIp = req.ip || req.connection?.remoteAddress || 'unknown';
      const userAgent = req.headers['user-agent'] || 'unknown';
      const emailAccess = (process.env.RELEASE_VERSIONS_EMAIL_ACCESS || 'allowlist').toLowerCase().trim();
      if (emailAccess === 'none') return res.status(403).json({ success: false, error: 'Email sending disabled.' });
      if (emailAccess !== 'all') {
        const senders = (allowedUsersConfig.releaseVersionsEmailSenders || []).map(u => normalizeToUsername(u));
        if (senders.length > 0 && !senders.includes(normalizeToUsername(username))) {
          return res.status(403).json({ success: false, error: 'Not allowed to send release versions emails.' });
        }
      }
      try {
        const previewOnly = !!req.body.previewOnly;
        const { selectedVersion, aiSummary, intelligence, items, emailRecipients } = req.body;
        if (!selectedVersion) return res.status(400).json({ success: false, error: 'No version selected' });
        if (!items || !Array.isArray(items) || items.length === 0) {
          return res.status(400).json({ success: false, error: 'No items provided — load a release first.' });
        }
        if (!intelligence) return res.status(400).json({ success: false, error: 'Missing intelligence — generate AI briefing first (or pass breakdown counts).' });

        // Use passed aiSummary verbatim — never call generateReleaseSummary here (point 5 guard).
        const emailHtml = buildDenseReleaseEmailHtml({
          version: selectedVersion,
          intelligence,
          items,
          aiSummary: aiSummary || null, // null triggers fallback banner in renderer — no LLM regeneration
          checkpointHistory: req.body.checkpointHistory || null,
          breakdownDataMap: req.body.breakdownDataMap || null,
          gateDates: req.body.gateDates || req.body.dateMetrics || null,
          aiAssessments: req.body.aiAssessments || null,
        });
        const dateStr = formatDateForEmail();
        const toEmails = parseEmailRecipients(emailRecipients);
        const recipientEmail = usernameToEmail(req.username || userEmail);
        if (recipientEmail && !toEmails.includes(recipientEmail)) toEmails.push(recipientEmail);
        const toEmailList = toEmails.length > 0 ? toEmails.join(', ') : recipientEmail;
        // Safety: default to ONLY self. Leadership DLs (defaultCC/versionDRIs/manager CCs) only added when explicitly opts in.
        const emailOnlyToSelf = req.body.emailOnlyToSelf !== false; // default true for safety
        const ccEmails = new Set();
        if (!emailOnlyToSelf) {
          (releaseVersionsCCConfig.defaultCC || []).forEach(e => ccEmails.add(e));
          if (selectedVersion && releaseVersionsCCConfig.versionDRIs && releaseVersionsCCConfig.versionDRIs[selectedVersion]) {
            (releaseVersionsCCConfig.versionDRIs[selectedVersion] || []).forEach(dri => {
              const driEmail = usernameToEmail(dri);
              if (driEmail) ccEmails.add(driEmail);
            });
          }
          if (Array.isArray(items)) {
            items.forEach(item => {
              const mgr = getFieldValue(item, 'assigneeManager') || item?.assigneeManagerEmail;
              const mgrEmail = typeof mgr === 'string' ? mgr : mgr?.emailAddress;
              if (mgrEmail && mgrEmail.endsWith('@nutanix.com')) ccEmails.add(mgrEmail.toLowerCase());
            });
          }
        }
        // Always safe to have sender in CC for self-copy, but not leadership when emailOnlyToSelf
        if (emailOnlyToSelf) {
          // no leadership CC — only self already in To
        } else {
          ccEmails.add(recipientEmail);
        }
        const subject = `NDB Release Status Update - ${selectedVersion} - ${dateStr}`;
        const stripHtml = html => (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

        if (previewOnly) {
          return res.json({
            success: true,
            to: toEmailList,
            cc: Array.from(ccEmails).join(', '),
            subject,
            htmlBody: emailHtml,
            textBody: stripHtml(emailHtml),
          });
        }

        logger.audit.action(username, 'DENSE_RELEASE_VERSIONS_EMAIL_SEND_ATTEMPT', `Version: ${selectedVersion}`, {
          selectedVersion, userEmail, ip: userIp, userAgent,
        });
        const mailOptions = { replyTo: userEmail, to: toEmailList, cc: Array.from(ccEmails).join(', '), subject, html: emailHtml };
        logger.email.attempt(userEmail, toEmails.length > 0 ? toEmails : [recipientEmail], subject, null, [selectedVersion], {
          username, cc: Array.from(ccEmails), contentSize: emailHtml.length, mode: 'dense', ip: userIp, userAgent,
        });
        const info = await sendEmailDirect(mailOptions);
        logger.email.sent(userEmail, toEmails.length > 0 ? toEmails : [recipientEmail], Array.from(ccEmails), subject, null, [selectedVersion], {
          username, messageId: info.messageId, contentSize: emailHtml.length, mode: 'dense', ip: userIp, userAgent,
        });
        try {
          const isTest = req.body.isTest || req.query.isTest === 'true' || (process.env.NODE_ENV === 'development' && (subject.toLowerCase().includes('test') || subject.toLowerCase().includes('[test]')));
          await saveEmailHistory({
            username, userEmail,
            to: toEmails.length > 0 ? toEmails : [recipientEmail],
            cc: Array.from(ccEmails),
            subject, jiraKey: null, releaseVersions: [selectedVersion],
            messageId: info.messageId,
            metadata: { contentSize: emailHtml.length, mode: 'dense', ip: userIp, userAgent, isTest },
          });
        } catch (dbError) { console.error('[Email History DB] dense save failed:', dbError); }
        return res.json({ success: true, message: 'Email sent successfully', messageId: info.messageId });
      } catch (error) {
        const toEmails = req.body?.emailRecipients ? req.body.emailRecipients.split(',').map(r => r.trim()).filter(Boolean) : [];
        logger.email.failed(req.userEmail || 'unknown', toEmails.length > 0 ? toEmails : [usernameToEmail(username)], `NDB Release Status Update - ${req.body?.selectedVersion || 'unknown'}`, error, null, [req.body?.selectedVersion || 'unknown'], { username, ip: userIp, userAgent, errorCode: error.code });
        return res.status(500).json({ success: false, error: error.response?.data?.error || error.message || 'Failed to send email', message: error.message });
      }
    }
  );
}

module.exports = { register };
