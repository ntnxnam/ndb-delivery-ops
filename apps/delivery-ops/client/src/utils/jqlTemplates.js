/**
 * Generates the chain of 5 JIRA saved filter definitions for a release version.
 *
 * The filters form a dependency chain (1 is the leaf, 5 is the root):
 *   1 -> 2 -> 3 -> 4 -> 5
 *
 * Keep in sync with server/utils/jqlTemplates.js - both must produce the same
 * filter names and JQL for a given { version, excludeVersion } input.
 *
 * @param {string} version - e.g. "NDB-2.12"
 * @param {string} excludeVersion - future version to exclude from the root filter, e.g. "NDB-2.13"
 * @returns {Array<{order: number, name: string, jql: string, dependsOn: string[]}>}
 */
function q(v) {
  return `"${String(v).replace(/"/g, '\\"')}"`;
}
function slug(v) {
  return String(v).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export function generateFilterChain(version, excludeVersion) {
  const v = version.trim();
  const vExclude = (excludeVersion || '').trim();
  const vs = slug(v);

  const filter1Name = `Get${vs}FeaturesAndInitiatives`;
  const filter2Name = `Get${vs}EpicsOfFeaturesAndInitiatives`;
  const filter3Name = `Get${vs}IssuesInEpics`;
  const filter4Name = `Get${vs}ChildIssues`;
  const filter5Name = `${v}-All`;

  const excludeClause = vExclude
    ? `fixVersion not in ("Era Future", ${q(vExclude)})`
    : `fixVersion not in ("Era Future")`;

  return [
    {
      order: 1,
      name: filter1Name,
      jql: `type in (Initiative, Feature) AND fixVersion in (${q(v)})`,
      dependsOn: [],
    },
    {
      order: 2,
      name: filter2Name,
      jql: `issueFunction in portfolioChildrenOf("filter = ${filter1Name}") AND issuetype = Epic`,
      dependsOn: [filter1Name],
    },
    {
      order: 3,
      name: filter3Name,
      jql: `issueFunction in issuesInEpics("filter = ${filter2Name}")`,
      dependsOn: [filter2Name],
    },
    {
      order: 4,
      name: filter4Name,
      jql: [
        `filter = ${filter2Name}`,
        `OR filter = ${filter3Name}`,
        `OR issueFunction in subtasksOf("filter = ${filter3Name}")`,
        `OR issueFunction in subtasksOf("filter = ${filter2Name}")`,
      ].join(' '),
      dependsOn: [filter2Name, filter3Name],
    },
    {
      order: 5,
      name: filter5Name,
      jql: `((fixVersion in (${q(v)}) OR affectedVersion in (${q(v)})) AND ${excludeClause}) OR filter in (${filter4Name}) OR issueFunction in portfolioChildrenOf("fixVersion=${q(v)} and type=Epic and \\"Parent Link\\" IS EMPTY") OR (fixVersion = ${q(v)} and type=Epic and "Parent Link" is EMPTY) AND status != Cancelled`,
      dependsOn: [filter4Name],
    },
  ];
}

/**
 * Per-product release projects — derive from selectedTeam.releaseProjects.
 * selectedTeam is the product's team entry from teamBoardConfig.json.
 * Throws if missing (no NDB fallback).
 */
export function getReleaseProjectsFromTeam(selectedTeam) {
  if (!selectedTeam || !selectedTeam.releaseProjects || !selectedTeam.releaseProjects.primary) {
    const pid = selectedTeam?.id || 'unknown';
    throw new Error(`getReleaseProjects: team '${pid}' has no releaseProjects.primary — configure teams[].releaseProjects in teamBoardConfig.json`);
  }
  const primary = String(selectedTeam.releaseProjects.primary).trim().toUpperCase();
  const companions = Array.isArray(selectedTeam.releaseProjects.companions)
    ? selectedTeam.releaseProjects.companions.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
    : [];
  const seen = new Set();
  const out = [];
  for (const k of [primary, ...companions]) {
    if (!seen.has(k)) { seen.add(k); out.push(k); }
  }
  return out;
}

export function releaseProjectsForTeam(selectedTeam) {
  if (!selectedTeam) return [];
  // Back-compat: if passed a string projectKey, throw ясно — caller must pass team object
  if (typeof selectedTeam === 'string') {
    throw new Error('releaseProjectsForTeam(team) now requires selectedTeam object with releaseProjects, not projectKey string');
  }
  return getReleaseProjectsFromTeam(selectedTeam);
}

export const RELEASE_PROJECTS = undefined;

/**
 * Validates that a version name is non-empty.
 * @param {string} version
 * @returns {boolean}
 */
export function isValidVersionName(version) {
  return (version || '').trim().length > 0;
}
