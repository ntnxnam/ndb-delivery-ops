const { getFieldValue, getJiraBaseUrl, DEPENDENCY_EXTRA_FIELDS, CODE_COMPLETE_FIELD, EPIC_LINK_FIELD, PARENT_LINK_FIELD } = require('./constants');
const { runSearchByJql, getJira } = require('./constants');
const { isoDay } = require('./utils');
const { resolveIssueTimeline, parseSprintFromRaw } = require('./utils');
const { mapIssueLinks, slimAncestor } = require('./linkedHelpers');
const { enrichSpansFromLinksAndProjects, tagSectionEw } = require('./spanEnrich');
const { loadTeamBoardConfig } = require('./constants');

function mapIssue(raw, { direction = null, source = null } = {}, cfg, releaseCtx = {}) {
  const status = raw.status?.name || raw.status || '';
  const issueType = raw.issuetype?.name || raw.issuetype || '';
  const project = raw.project?.key || (raw.key ? String(raw.key).split('-')[0] : '');
  const assignee =
    raw.assignee?.displayName || raw.assignee?.name || raw.assignee?.emailAddress || '';
  const labels = Array.isArray(raw.labels) ? raw.labels : [];
  const components = (raw.components || [])
    .map((c) => (typeof c === 'string' ? c : c?.name))
    .filter(Boolean);
  const fixVersions = (raw.fixVersions || [])
    .map((v) => (typeof v === 'string' ? v : v?.name))
    .filter(Boolean);
  const commit = classifyCommit(raw, cfg.nonCommitFixVersions);
  const sprintHint = parseSprintFromRaw(raw);
  const target = resolveTargetDate(raw, issueType, sprintHint);
  const timeline = resolveIssueTimeline(raw, issueType, releaseCtx, sprintHint);
  const links = mapIssueLinks(raw.issuelinks);
  const hierarchy = extractHierarchyRefs(raw);
  const spanInfo = classifyEwSpan(labels, cfg);
  const operationMode = resolveOperationMode(source);
  return {
    key: raw.key,
    summary: raw.summary || '',
    status,
    issueType,
    project,
    assignee,
    labels,
    components,
    fixVersions,
    span: spanInfo.id,
    spanInfo,
    operationMode,
    direction,
    source,
    commitState: commit.state,
    commitNature: commit.nature,
    commitVia: commit.via,
    commitFixVersions: commit.fixVersions,
    releaseCommit: commit.releaseCommit,
    commitHygiene: commit.hygiene,
    startDate: timeline.startDate,
    endDate: timeline.endDate || target.targetDate,
    barKind: timeline.barKind,
    dateFields: timeline.dateFields,
    targetDate: target.targetDate,
    targetDateSource: target.targetDateSource,
    targetDateLabel: target.targetDateLabel,
    sprintId: target.sprintId,
    sprintName: target.sprintName,
    sprintEndDate: target.sprintEndDate,
    links,
    parentKey: hierarchy.parentKey,
    epicKey: hierarchy.epicKey,
    parentLinkKey: hierarchy.parentLinkKey,
  };
}

/**
 * For work items missing due date: fetch sprint end via Agile API and mark as inferred.
 */
async function enrichIssuesWithSprintEnds(token, sections) {
  const issues = collectSectionIssues(sections);
  const needFetch = issues.filter(
    (iss) =>
      !iss.targetDate &&
      iss.sprintId &&
      !issueTypeFlags(iss.issueType).isPortfolio &&
      !issueTypeFlags(iss.issueType).isEpic
  );
  if (!needFetch.length) return;

  const uniqueIds = [...new Set(needFetch.map((i) => i.sprintId))];
  const sprintCache = new Map();
  let jira;
  try {
    jira = await getJira(token);
  } catch (err) {
    console.warn('[dependencyView] sprint enrich skipped — no JIRA client:', err.message);
    return;
  }

  await Promise.all(
    uniqueIds.map(async (sid) => {
      try {
        const resp = await jira.get(`/rest/agile/1.0/sprint/${sid}`, { timeout: 15000 });
        const data = resp.data || {};
        sprintCache.set(sid, {
          name: data.name || null,
          endDate: isoDay(data.endDate),
          startDate: isoDay(data.startDate),
          state: data.state || null,
        });
      } catch (err) {
        console.warn(`[dependencyView] sprint ${sid} fetch failed:`, err.message || err);
        sprintCache.set(sid, null);
      }
    })
  );

  needFetch.forEach((iss) => {
    const info = sprintCache.get(iss.sprintId);
    if (!info?.endDate) return;
    iss.sprintEndDate = info.endDate;
    iss.sprintName = info.name || iss.sprintName;
    iss.targetDate = info.endDate;
    iss.targetDateSource = 'sprint_end';
    iss.targetDateLabel = 'Sprint end';
    if (!iss.endDate) {
      iss.endDate = info.endDate;
      iss.barKind = 'sprint_inferred';
    }
    if (iss.dateFields) iss.dateFields.sprintEnd = info.endDate;
  });
}

async function searchSection(token, jql, meta, cfg, jiraBaseUrl, releaseCtx = {}) {
  const compact = jql.replace(/\s+/g, ' ').trim();
  let issues = [];
  let error = null;
  try {
    const result = await runSearchByJql(token, compact, 200, {
      extraFields: DEPENDENCY_EXTRA_FIELDS,
    });
    issues = (result.issues || []).map((iss) => mapIssue(iss, meta, cfg, releaseCtx));
  } catch (err) {
    error = err.message || String(err);
    console.warn('[dependencyView] JQL failed:', compact.slice(0, 120), error);
  }
  return {
    jql: compact,
    jiraUrl: jiraSearchUrl(jiraBaseUrl, compact),
    count: issues.length,
    issues,
    ...(error ? { error } : {}),
  };
}

function linkText(link) {
  return `${link?.type || ''} ${link?.typeName || ''}`.toLowerCase();
}

function isDependencyLink(link) {
  const t = linkText(link);
  if (!link?.key) return false;
  if (t.includes('clone') || t.includes('duplicat') || t.includes('relates')) return false;
  return (
    t.includes('block') ||
    t.includes('depend') ||
    t.includes('needed for') ||
    t.includes('has to be done')
  );
}

/**
 * After Q3/Q4, pull (a) our wait-root projects (ERA/FEAT waiting on blockers) and
 * (b) hop-2+ tickets those blockers wait on — so chains like
 * ERA-49565 → FEAT-18273 → FEAT-18696 / ENG-792895 can render.
 * Uses key in (...) only — does not change Q1–Q7.
 */
async function fetchChainContext(token, blockedBySection, blocksSection, cfg, jiraBaseUrl, releaseCtx) {
  const seed = [...(blockedBySection?.issues || []), ...(blocksSection?.issues || [])];
  const have = new Set(seed.map((i) => i.key).filter(Boolean));
  const waiterKeys = new Set();
  const hopKeys = new Set();

  seed.forEach((iss) => {
    (iss.links || []).forEach((link) => {
      if (!isDependencyLink(link) || have.has(link.key)) return;
      const t = linkText(link);
      const pk = issueKeyToProject(link.key) || String(link.project || '').toUpperCase();
      const home = isHomeProject(pk, cfg);
      const outwardBlocks =
        link.direction === 'outward' && t.includes('blocks') && !t.includes('blocked by');
      const inwardBlockedBy =
        link.direction === 'inward' &&
        (t.includes('blocked by') || t.includes('is blocked by'));
      const outwardBlockedBy =
        link.direction === 'outward' &&
        (t.includes('blocked by') || t.includes('is blocked by') || t.includes('depend'));
      const inwardBlocks =
        link.direction === 'inward' && t.includes('blocks') && !t.includes('blocked by');

      // Who waits on this seed ticket (our project roots)
      if ((outwardBlocks || inwardBlockedBy) && home) {
        waiterKeys.add(link.key);
        return;
      }
      // Who this seed ticket waits on (next hop)
      if (outwardBlockedBy || inwardBlocks || (!home && isDependencyLink(link))) {
        hopKeys.add(link.key);
      }
    });
  });

  const need = [...new Set([...waiterKeys, ...hopKeys])].filter((k) => !have.has(k)).slice(0, 120);
  if (!need.length) {
    return {
      waitRoots: { issues: [], count: 0, jql: null, jiraUrl: null },
      blockerHops: { issues: [], count: 0, jql: null, jiraUrl: null },
    };
  }

  const jql = `key in (${need.join(', ')})`;
  const fetched = await searchSection(
    token,
    jql,
    { source: 'chain_context', direction: null },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
  const byKey = new Map((fetched.issues || []).map((i) => [i.key, i]));

  const waitRoots = [...waiterKeys]
    .map((k) => byKey.get(k))
    .filter(Boolean)
    .map((i) => ({ ...i, source: 'wait_root', direction: 'i_wait_on_them' }));
  const blockerHops = [...hopKeys]
    .map((k) => byKey.get(k))
    .filter(Boolean)
    .map((i) => ({ ...i, source: 'blocker_hop', direction: 'i_wait_on_them' }));

  return {
    waitRoots: {
      issues: waitRoots,
      count: waitRoots.length,
      jql: fetched.jql,
      jiraUrl: fetched.jiraUrl,
      ...(fetched.error ? { error: fetched.error } : {}),
    },
    blockerHops: {
      issues: blockerHops,
      count: blockerHops.length,
      jql: fetched.jql,
      jiraUrl: fetched.jiraUrl,
      ...(fetched.error ? { error: fetched.error } : {}),
    },
  };
}

module.exports = {
  mapIssue, enrichIssuesWithSprintEnds, searchSection, linkText, isDependencyLink, fetchChainContext,
};
