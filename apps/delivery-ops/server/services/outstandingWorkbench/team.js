/**
 * Outstanding workbench — team resolution + recipients.
 */
const fs = require('fs');
const { getJiraBaseUrl } = require('../../utils/getJiraBaseUrl');
const { getTeamById, loadTeamBoardConfig, normalizeTeamId } = require('../../utils/teamConfig');
const {
  CC_CONFIG_PATH,
  RELEASE_EMAIL_CONFIG_PATH,
  DEFAULT_LEADERSHIP_CC,
  DEFAULT_REPORT_TO,
} = require('./constants');

function _companionDisciplineKeysForTeam(team) {
  const pid = String(team?.id || '').trim();
  if (pid) {
    try {
      const { getCompanionDisciplineKeys } = require('../../utils/releaseProjectsConfig');
      const keys = getCompanionDisciplineKeys(pid);
      if (Array.isArray(keys) && keys.length) return keys;
    } catch {}
  }
  if (Array.isArray(team?.companionDisciplines)) {
    return team.companionDisciplines
      .map((d) => String(d.projectKey || d).trim().toUpperCase())
      .filter(Boolean);
  }
  return [];
}

function _byProjectExcludeKeysForTeam(team) {
  const pid = String(team?.id || '').trim();
  if (pid) {
    try {
      const { getFeatureProjectExcludeKeys } = require('../../utils/releaseProjectsConfig');
      return getFeatureProjectExcludeKeys(pid);
    } catch {}
  }
  const feat = String(team?.featureProjectKey || '').trim().toUpperCase();
  return feat ? [feat] : [];
}

function companionProjectKeys(team) {
  const keys = _companionDisciplineKeysForTeam(team);
  return [...new Set(keys.map((k) => String(k).trim().toUpperCase()).filter(Boolean))];
}

function resolveTeam(teamId) {
  const board = loadTeamBoardConfig();
  const requested = normalizeTeamId(teamId) || normalizeTeamId(board.defaultTeamId) || 'ndb';
  const team = getTeamById(requested) || getTeamById(board.defaultTeamId);
  let projectKey;
  const pid = (team && team.id) || requested;
  try {
    const { getDefaultReleaseProject } = require('../../utils/releaseProjectsConfig');
    projectKey = getDefaultReleaseProject(pid);
  } catch (e) {
    if (
      e.message &&
      (e.message.includes('releaseProjects') ||
        e.message.includes('productId') ||
        e.message.includes('ProductService'))
    ) {
      const err = new Error(e.message);
      err.statusCode = 400;
      err.code = 'TEAM_CONFIG_MISSING';
      err.field = 'releaseProjects.primary';
      throw err;
    }
    projectKey = team?.projectKey || null;
  }
  if (!projectKey) {
    const err = new Error(
      `ProductService: product '${pid}' has no releaseProjects.primary configured. Set releaseProjects.primary for ${pid} in Admin`
    );
    err.statusCode = 400;
    err.code = 'TEAM_CONFIG_MISSING';
    err.field = 'releaseProjects.primary';
    throw err;
  }
  return {
    teamId: (team && team.id) || requested,
    team,
    projectKey,
    jiraBaseUrl: process.env.JIRA_BASE_URL || getJiraBaseUrl(),
    companionProjects: companionProjectKeys(team),
    byProjectExclude: _byProjectExcludeKeysForTeam(team),
  };
}

function loadCcConfig() {
  try {
    return JSON.parse(fs.readFileSync(CC_CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function loadReleaseGateEntry(release) {
  try {
    const cfg = JSON.parse(fs.readFileSync(RELEASE_EMAIL_CONFIG_PATH, 'utf8'));
    return cfg.releaseGateDates?.[release] || null;
  } catch {
    return null;
  }
}

function toEmail(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (s.includes('@')) return s.toLowerCase();
  return `${s}@nutanix.com`.toLowerCase();
}

function uniqEmails(list) {
  return [...new Set((list || []).map(toEmail).filter(Boolean))];
}

function leadershipCc(teamId) {
  try { const { getMustFixLeadershipCC } = require('../../utils/teamConfig'); const arr = getMustFixLeadershipCC(teamId||'ndb'); if (Array.isArray(arr) && arr.length) return uniqEmails(arr); } catch {}
  const cfg = loadCcConfig();
  if (Array.isArray(cfg.mustFixLeadershipCC) && cfg.mustFixLeadershipCC.length) {
    return uniqEmails(cfg.mustFixLeadershipCC);
  }
  return uniqEmails(DEFAULT_LEADERSHIP_CC);
}

function currentReleaseDriCc(release, teamId) {
  if (!release) return [];
  const gate = loadReleaseGateEntry(release);
  try { const { getVersionDRIs } = require('../../utils/teamConfig'); const m=getVersionDRIs(teamId||'ndb'); if(m && Array.isArray(m[release]) && m[release].length) return uniqEmails([...(Array.isArray(gate?.devDRIs) ? gate.devDRIs : []), ...(Array.isArray(gate?.qaDRIs) ? gate.qaDRIs : []), ...m[release]]); } catch {}
  const cfg = loadCcConfig();
  return uniqEmails([
    ...(Array.isArray(gate?.devDRIs) ? gate.devDRIs : []),
    ...(Array.isArray(gate?.qaDRIs) ? gate.qaDRIs : []),
    ...(Array.isArray(cfg.versionDRIs?.[release]) ? cfg.versionDRIs[release] : []),
  ]);
}

function defaultRecipients(release, teamId) {
  return {
    to: [DEFAULT_REPORT_TO],
    cc: uniqEmails([...currentReleaseDriCc(release, teamId), ...leadershipCc(teamId)]),
  };
}

module.exports = {
  companionProjectKeys,
  resolveTeam,
  loadCcConfig,
  loadReleaseGateEntry,
  toEmail,
  uniqEmails,
  leadershipCc,
  currentReleaseDriCc,
  defaultRecipients,
};
