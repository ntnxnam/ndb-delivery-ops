const fs = require('fs');
const path = require('path');
const { getJiraBaseUrl } = require('../../utils/getJiraBaseUrl');
const { getJira } = require('../../utils/jiraClient');
const {
  getTeamById,
  loadTeamBoardConfig,
  normalizeTeamId,
  loadKpiConfigSync,
  getKpisForTeam,
} = require('../../utils/teamConfig');
const { getFieldId, getLabelPattern, getLabelJql } = require('../../utils/jiraFieldsConfig');
const { extractTextFieldValue } = require('../../utils/adfText');
const { getReleaseBaseFilter } = require('../../utils/jiraRouteHelpers');
const { mapExtraTicketFields, withExtraTicketFields } = require('../../utils/ticketRowFields');

const { RELEASE_VERSIONS_CC_CONFIG_PATH: CC_CONFIG_PATH, RELEASE_VERSIONS_EMAIL_CONFIG_PATH } = require('../../utils/teamConfig');
const CONFIG_PATH = path.join(__dirname, '../../config/releaseOutstandingWorkConfig.json');
const RELEASE_EMAIL_CONFIG_PATH = path.join(__dirname, '../../config/releaseVersionsEmailConfig.json');
const DEFERRAL_JUSTIFICATION_FIELD = getFieldId('deferralJustification') || getFieldId('deferralJustification');
const ASSIGNEE_MANAGER_FIELD = getFieldId('assigneeManager') || getFieldId('assigneeManager');
const QA_CONTACT_FIELD = getFieldId('qaContact') || getFieldId('qaContact');
const FIELDS = withExtraTicketFields([
  'summary',
  'status',
  'issuetype',
  'priority',
  'fixVersions',
  'versions',
  'labels',
  'assignee',
  ASSIGNEE_MANAGER_FIELD,
  QA_CONTACT_FIELD,
  'created',
  'updated',
  DEFERRAL_JUSTIFICATION_FIELD,
].join(','));

function versionNames(field) {
  return Array.isArray(field) ? field.map((v) => v?.name).filter(Boolean) : [];
}

function quote(v) {
  return `"${String(v).replace(/"/g, '\\"')}"`;
}

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

function loadCcConfig(teamId) {
  try { const { getReleaseEmailCC } = require('../../utils/teamConfig'); const c=getReleaseEmailCC(teamId||'ndb'); if(c && (c.defaultCC?.length || c.mustFixLeadershipCC?.length || Object.keys(c.versionDRIs||{}).length)) return c; } catch {}
  try {
    return JSON.parse(fs.readFileSync(CC_CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function loadReleaseGateEntry(release) {
  try {
    const raw = fs.readFileSync(RELEASE_EMAIL_CONFIG_PATH, 'utf8');
    const emailConfig = raw && raw.trim() ? JSON.parse(raw) : {};
    return emailConfig.releaseGateDates?.[release] || null;
  } catch {
    return null;
  }
}

function resolveTeam(teamId) {
  const board = loadTeamBoardConfig();
  const requested = normalizeTeamId(teamId) || normalizeTeamId(board.defaultTeamId) || 'ndb';
  const team = getTeamById(requested) || getTeamById(board.defaultTeamId);
  const pid = (team && team.id) || requested;
  let projectKey;
  try {
    const { getDefaultReleaseProject } = require('../../utils/releaseProjectsConfig');
    projectKey = getDefaultReleaseProject(pid);
  } catch (e) {
    if (e.message && (e.message.includes('releaseProjects') || e.message.includes('ProductService') || e.message.includes('productId'))) {
      const err = new Error(e.message); err.statusCode = 400; err.code = 'TEAM_CONFIG_MISSING'; err.field = 'releaseProjects.primary'; throw err;
    }
    projectKey = team?.projectKey || null;
  }
  if (!projectKey) { const err = new Error(`Set releaseProjects.primary for ${pid} in Admin`); err.statusCode = 400; err.code = 'TEAM_CONFIG_MISSING'; err.field = 'releaseProjects.primary'; throw err; }
  return {
    teamId: (team && team.id) || requested,
    projectKey,
    jiraBaseUrl: process.env.JIRA_BASE_URL || getJiraBaseUrl(),
  };
}

async function listProjectVersions(jira, projectKey) {
  if (!projectKey) return [];
  const res = await jira.get(`/rest/api/2/project/${encodeURIComponent(projectKey)}/versions`);
  const list = Array.isArray(res.data) ? res.data : [];
  return list
    .filter((v) => v && !v.archived)
    .map((v) => ({ name: v.name, released: !!v.released, releaseDate: v.releaseDate || null }));
}

module.exports = {
  fs,
  path,
  getJira,
  getJiraBaseUrl,
  getTeamById,
  loadTeamBoardConfig,
  normalizeTeamId,
  loadKpiConfigSync,
  getKpisForTeam,
  getFieldId,
  getLabelPattern,
  getLabelJql,
  extractTextFieldValue,
  getReleaseBaseFilter,
  mapExtraTicketFields,
  withExtraTicketFields,
  CC_CONFIG_PATH,
  CONFIG_PATH,
  RELEASE_EMAIL_CONFIG_PATH,
  DEFERRAL_JUSTIFICATION_FIELD,
  ASSIGNEE_MANAGER_FIELD,
  QA_CONTACT_FIELD,
  FIELDS,
  versionNames,
  quote,
  loadConfig,
  loadCcConfig,
  loadReleaseGateEntry,
  resolveTeam,
  listProjectVersions,
};
