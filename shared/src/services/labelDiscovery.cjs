/**
 * labelDiscovery — CJS counterpart for server require() (SoT is .ts, keep in sync).
 * Team-scoped deferred label discovery via JIRA labels enumeration.
 */

const path = require('path');
const fs = require('fs');

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function cleanToken(token) {
  return String(token || '').replace(/^Bearer\s+/i, '').trim();
}

function loadTeamBoardConfigSync() {
  try {
    const teamConfig = require('../../../apps/delivery-ops/server/utils/teamConfig');
    if (teamConfig && typeof teamConfig.loadTeamBoardConfig === 'function') {
      return teamConfig.loadTeamBoardConfig();
    }
  } catch {}
  const envPath = process.env.TEAM_BOARD_CONFIG_PATH;
  if (envPath) {
    try {
      return JSON.parse(fs.readFileSync(envPath, 'utf8'));
    } catch {}
  }
  return { teams: [] };
}

function normalizeTeamId(teamId) {
  if (teamId == null || typeof teamId !== 'string') return '';
  return String(teamId).trim().toLowerCase();
}

function getTeamRecord(teamId) {
  const cfg = loadTeamBoardConfigSync();
  const nid = normalizeTeamId(teamId);
  const teams = Array.isArray(cfg.teams) ? cfg.teams : [];
  return teams.find((t) => normalizeTeamId(t.id) === nid) || null;
}

async function getTeamDeferredLabelsCjs(teamId, jiraToken) {
  const tid = String(teamId || '').trim();
  if (!tid) return [];
  const token = cleanToken(jiraToken);
  if (!token) return [];

  const team = getTeamRecord(tid);
  if (!team) return [];
  const baseFilter = team.baseFilter || team.base_jql || team.baseJql || '';
  const labelPrefix = team.labelPrefix || (team.id ? `${team.id}-` : '');
  if (!baseFilter || !String(baseFilter).trim()) return [];
  if (!labelPrefix || !String(labelPrefix).trim()) return [];
  const prefixNoDash = String(labelPrefix).trim().replace(/-+$/, '');
  if (!prefixNoDash) return [];

  const jql = `(${String(baseFilter).trim()}) AND labels is not EMPTY`;

  let searchPages;
  try {
    // server utils path
    ({ searchPages } = require('../../../apps/delivery-ops/server/utils/jiraClient'));
  } catch {
    try {
      ({ searchPages } = require(path.join(__dirname, '..', '..', '..', 'apps', 'delivery-ops', 'server', 'utils', 'jiraClient')));
    } catch {
      return [];
    }
  }

  let issues = [];
  try {
    issues = await searchPages(jiraToken, jql, 'labels', { pageSize: 100, maxTotal: 5000, timeoutMs: 30000 });
  } catch {
    return [];
  }

  const distinct = new Set();
  for (const issue of issues) {
    const labels = issue.fields?.labels || [];
    if (Array.isArray(labels)) {
      for (const l of labels) {
        if (typeof l === 'string' && l.trim()) distinct.add(l.trim());
      }
    }
  }
  const re = new RegExp(`^${escapeRegExp(prefixNoDash)}.*-deferred$`, 'i');
  return [...distinct].filter((l) => re.test(l)).sort((a, b) => a.localeCompare(b));
}

function filterDeferredLabels(allLabels, labelPrefix) {
  const prefixNoDash = String(labelPrefix || '').trim().replace(/-+$/, '');
  if (!prefixNoDash) return [];
  const re = new RegExp(`^${escapeRegExp(prefixNoDash)}.*-deferred$`, 'i');
  return (allLabels || []).filter((l) => typeof l === 'string' && re.test(l.trim())).sort((a, b) => a.localeCompare(b));
}

module.exports = {
  getTeamDeferredLabels: getTeamDeferredLabelsCjs,
  filterDeferredLabels,
};
