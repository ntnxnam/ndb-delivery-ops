/**
 * Outstanding workbench — fetch helpers.
 */
const { mapExtraTicketFields } = require('../../utils/ticketRowFields');
const {
  QA_CONTACT_FIELD,
  OUTSTANDING_FIELDS,
  SAMPLE_LIMIT,
  PROJECT_PAGE_SIZE,
  PROJECT_MAX_PAGES,
} = require('./constants');
const { releaseAllClause, deferredLabelVariants, mustFixLabelVariants } = require('./jql');

async function fetchCountOnly(jira, jql) {
  try {
    return { count: Number(await jira.searchCount(jql)) || 0, jql };
  } catch (e) {
    console.warn('[outstanding-workbench] count failed:', e.message, jql.slice(0, 120));
    return { count: 0, jql, error: e.message || 'Search failed' };
  }
}

function projectChipJql(release, projectKey, allClause) {
  const all = allClause || releaseAllClause(release);
  return `project = ${projectKey} AND (${all} OR fixVersion = ${quote(release)}) AND statusCategory != Done`;
}

function quote(v) {
  return `"${String(v).replace(/"/g, '\\"')}"`;
}

function userName(user) {
  if (!user || typeof user !== 'object') return '';
  return String(user.displayName || user.name || user.key || '').trim();
}

function versionNames(list) {
  return Array.isArray(list) ? list.map((v) => v?.name).filter(Boolean) : [];
}

function mapSampleIssue(issue, release) {
  const f = issue.fields || {};
  const labels = Array.isArray(f.labels) ? f.labels.filter(Boolean) : [];
  const fixVersions = versionNames(f.fixVersions);
  const isMustFix = !!release && mustFixLabelVariants(release).some((l) => labels.includes(l));
  const isDeferred = !!release && deferredLabelVariants(release).some((l) => labels.includes(l));
  return {
    key: issue.key,
    summary: f.summary || '',
    status: f.status?.name || '',
    issueType: f.issuetype?.name || '',
    priority: f.priority?.name || '',
    assignee: userName(f.assignee),
    qaContact: userName(f[QA_CONTACT_FIELD]),
    affectedVersions: versionNames(f.versions),
    fixVersions,
    labels,
    isMustFix,
    isDeferred,
    cfdCfiCategory: null,
    updated: f.updated || null,
    ...mapExtraTicketFields(f),
  };
}

async function fetchBucketSample(jira, jql) {
  const res = await jira.get('/rest/api/2/search', {
    params: { jql, fields: OUTSTANDING_FIELDS, maxResults: SAMPLE_LIMIT, startAt: 0 },
  });
  return res.data?.issues || [];
}

async function fetchBucket(jira, jql, release) {
  try {
    const count = Number(await jira.searchCount(jql)) || 0;
    let sample = [];
    let sampleError;
    try {
      sample = (await fetchBucketSample(jira, jql)).map((i) => mapSampleIssue(i, release));
    } catch (e) {
      sampleError = e.message || 'Sample fetch failed';
      console.warn('[outstanding-workbench] sample failed:', sampleError, jql.slice(0, 120));
    }
    return { count, sample, jql, truncated: count > sample.length, ...(sampleError ? { error: sampleError } : {}) };
  } catch (e) {
    console.warn('[outstanding-workbench] bucket failed:', e.message, jql.slice(0, 120));
    return { count: 0, sample: [], jql, error: e.message || 'Search failed', truncated: false };
  }
}

async function fetchOpenByProject(jira, release, primaryProject = null, byProjectExclude = []) {
  const primary = String(primaryProject || '').trim();
  if (!primary) {
    const err = new Error('fetchOpenByProject: primaryProject is required');
    err.statusCode = 400;
    err.code = 'TEAM_CONFIG_MISSING';
    err.field = 'releaseProjects.primary';
    throw err;
  }
  const excludeList = Array.isArray(byProjectExclude) ? byProjectExclude : [];
  const exclude = new Set([primary, ...excludeList]);
  const excludeKeys = [...exclude].filter(Boolean);
  const all = releaseAllClause(release);
  const notHome =
    excludeKeys.length === 1 ? ` AND project != ${excludeKeys[0]}` : ` AND project not in (${excludeKeys.join(', ')})`;
  const jql = `(${all} OR fixVersion = ${quote(release)}) AND statusCategory != Done${notHome}`;
  const rollup = await fetchBucket(jira, jql, release);
  const tallies = new Map();
  let startAt = 0;
  let total = rollup.count;
  let fetched = 0;

  try {
    for (let page = 0; page < PROJECT_MAX_PAGES; page++) {
      if (startAt >= total && page > 0) break;
      const res = await jira.get('/rest/api/2/search', {
        params: { jql, fields: 'project', maxResults: PROJECT_PAGE_SIZE, startAt },
      });
      const issues = res.data?.issues || [];
      total = Number(res.data?.total) || total;
      if (!issues.length) break;
      for (const issue of issues) {
        const p = issue.fields?.project;
        const key = p?.key;
        if (!key || exclude.has(key)) continue;
        const cur = tallies.get(key) || { count: 0, name: p?.name || key };
        cur.count += 1;
        if (p?.name) cur.name = p.name;
        tallies.set(key, cur);
      }
      fetched += issues.length;
      startAt += issues.length;
      if (issues.length < PROJECT_PAGE_SIZE) break;
    }
  } catch (e) {
    console.warn('[outstanding-workbench] project discovery failed:', e.message);
  }

  const truncated = fetched < total;
  const entries = [...tallies.entries()].sort((a, b) => b[1].count - a[1].count);
  const byDiscipline = {};
  await Promise.all(
    entries.map(async ([key, meta]) => {
      const chipJql = projectChipJql(release, key, all);
      let count = meta.count;
      try {
        count = Number(await jira.searchCount(chipJql)) || 0;
      } catch (e) {
        console.warn('[outstanding-workbench] chip count failed:', key, e.message);
        if (truncated) count = meta.count;
      }
      if (count <= 0) return;
      byDiscipline[key] = {
        projectKey: key,
        label: key,
        name: meta.name || key,
        jql: chipJql,
        count,
        sample: [],
        truncated: count > SAMPLE_LIMIT,
      };
    })
  );

  console.info(
    '[outstanding-workbench] by-project chips:',
    Object.keys(byDiscipline).sort().join(', ') || '(none)',
    `rollup=${rollup.count}`
  );

  const chipKeys = Object.keys(byDiscipline);
  await Promise.all(
    chipKeys.map(async (key) => {
      try {
        const sample = (await fetchBucketSample(jira, byDiscipline[key].jql)).map((i) => mapSampleIssue(i, release));
        byDiscipline[key].sample = sample;
        byDiscipline[key].truncated = byDiscipline[key].count > sample.length;
      } catch (e) {
        console.warn('[outstanding-workbench] chip sample failed:', key, e.message);
      }
    })
  );

  return { rollup, byDiscipline };
}

module.exports = {
  fetchCountOnly,
  projectChipJql,
  userName,
  versionNames,
  mapSampleIssue,
  fetchBucketSample,
  fetchBucket,
  fetchOpenByProject,
};
