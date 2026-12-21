/**
 * Central JIRA base URL resolver — no hardcoded default.
 * Reads from env, then jiraConfig.json, then throws with clear startup error if missing.
 */
function getJiraBaseUrl() {
  const fromEnv = process.env.JIRA_BASE_URL || process.env.JIRA_BASE || '';
  if (fromEnv) return String(fromEnv).replace(/\/+$/, '');
  try {
    const cfg = require('../config/jiraConfig.json');
    if (cfg && cfg.baseUrl) return String(cfg.baseUrl).replace(/\/+$/, '');
  } catch {}
  try {
    const { JIRA_BASE_URL } = require('../config/api');
    if (JIRA_BASE_URL) return String(JIRA_BASE_URL).replace(/\/+$/, '');
  } catch {}
  throw new Error('JIRA base URL not configured — set JIRA_BASE_URL env or server/config/jiraConfig.json baseUrl');
}

module.exports = { getJiraBaseUrl };
