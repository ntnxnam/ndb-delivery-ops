/**
 * Component Report Service
 * Fetches components + payload and delegates derives to shared/src/domain/componentReportDerive.cjs (SoT).
 * Product-agnostic via teamBoardConfig (labelPrefix/releasePrefix/activeVersionNames).
 */

const { JIRA_API_V2 } = require('../config/api');
const { runSearchByJql } = require('../utils/jiraSearchByJql');
const { getJira, searchPages } = require('../utils/jiraClient');
const { getTeamById, loadTeamBoardConfig } = require('../utils/teamConfig');
const { loadKpiConfigSync, getKpisForTeam } = require('../utils/teamConfig');
const { getDefaultReleaseProject } = require('../utils/releaseProjectsConfig');
const { formatDate } = require('../utils/dateFormatter');
const derive = require('../../../../shared/src/domain/componentReportDerive.cjs');

function getProjectKeyForTeam(teamId) {
  const team = teamId ? getTeamById(teamId) : null;
  if (team && team.projectKey) return String(team.projectKey).trim();
  const cfg = loadTeamBoardConfig();
  const pid = (team && team.id) || (cfg.defaultTeamId) || (cfg.teams && cfg.teams[0] && cfg.teams[0].id) || teamId || 'ndb';
  try {
    return getDefaultReleaseProject(pid);
  } catch (e) {
    const err = new Error(e.message);
    err.statusCode = 400;
    err.code = 'TEAM_CONFIG_MISSING';
    err.field = 'releaseProjects.primary';
    throw err;
  }
}

function getProductMeta(teamId) {
  const team = teamId ? getTeamById(teamId) : null;
  if (!team) {
    const cfg = loadTeamBoardConfig();
    const t = cfg.teams && cfg.teams[0];
    const pid = (t && t.id) || cfg.defaultTeamId || teamId || 'ndb';
    let pk;
    try { pk = getDefaultReleaseProject(pid); } catch (e) { pk = null; if (e.message && e.message.includes('releaseProjects')) { const err = new Error(e.message); err.statusCode = 400; err.code='TEAM_CONFIG_MISSING'; err.field='releaseProjects.primary'; throw err; } }
    return {
      labelPrefix: (t && t.labelPrefix) || (t && t.id ? `${t.id}-` : ''),
      releasePrefix: (t && t.releasePrefix) || (t && t.name ? `${t.name}-` : ''),
      activeVersionNames: (t && t.activeVersionNames) || ['master'],
      baseFilter: (t && (t.baseFilter || t.base_jql)) || '',
      projectKey: pk || (t && t.projectKey) || null,
      leadership: (t && t.leadership) || null,
      componentOwnership: (t && t.componentOwnership) || {},
    };
  }
  let pk;
  try { pk = getDefaultReleaseProject(team.id); } catch (e) {
    if (e.message && (e.message.includes('releaseProjects') || e.message.includes('productId'))) { const err=new Error(e.message); err.statusCode=400; err.code='TEAM_CONFIG_MISSING'; err.field='releaseProjects.primary'; throw err; }
    pk = team.projectKey;
  }
  return {
    labelPrefix: team.labelPrefix || (team.id ? `${team.id}-` : ''),
    releasePrefix: team.releasePrefix || (team.name ? `${team.name}-` : (team.id ? `${team.id}-` : '')),
    activeVersionNames: team.activeVersionNames || ['master'],
    baseFilter: team.baseFilter || team.base_jql || '',
    projectKey: pk || team.projectKey || null,
    leadership: team.leadership || null,
    componentOwnership: team.componentOwnership || {},
  };
}

async function fetchComponentsFromERA(jiraToken, projectKey, teamId) {
  const key = (projectKey || '').trim() || getProjectKeyForTeam(teamId);
  const url = `${JIRA_API_V2.PROJECT(key)}/components`;
  let response;
  try {
    const jira = await getJira(jiraToken);
    response = await jira.get(url, { timeout: 15000 });
  } catch (axiosErr) {
    throw axiosErr;
  }
  const raw = Array.isArray(response.data) ? response.data : [];
  if (raw.length > 0) {
    const s = raw[0];
    console.log('[componentReportService] raw component sample:', JSON.stringify({ name: s.name, lead: s.lead?.displayName || s.lead?.name || null, assigneeType: s.assigneeType, isAssigneeTypeValid: s.isAssigneeTypeValid, description: s.description?.slice(0, 40) || null }));
  }
  const components = raw
    .filter(c => c.archived !== true && c.deleted !== true)
    .map(c => ({ id: c.id, name: c.name, description: c.description || '', lead: c.lead || null, assigneeType: c.assigneeType || null, isAssigneeTypeValid: c.isAssigneeTypeValid, project: c.project || c.projectId || key }))
    .sort((a, b) => a.name.localeCompare(b.name));
  console.log(`[componentReportService] Fetched ${components.length} components for ${key} (lead-enriched)`);
  return { components, count: components.length, projectKey: key, fetchedAt: new Date().toISOString() };
}

function buildComponentPayloadJQL(componentName, teamId) {
  const projectKey = getProjectKeyForTeam(teamId);
  const esc = componentName.replace(/"/g, '\\"');
  const escInner = componentName.replace(/"/g, '\\\\"');
  const compOuter = `(component = "${esc}" OR "Primary Component" = "${esc}")`;
  const compInner = `(component = \\"${escInner}\\" OR \\"Primary Component\\" = \\"${escInner}\\")`;
  return {
    topLevelProjects: `issuetype in (Feature, Initiative) AND ${compOuter} AND status not in (Closed, Cancelled, Done, Resolved)`,
    portfolioChildren: `project = ${projectKey} AND issuefunction in portfolioChildrenOf("issuetype in (Feature, Initiative) AND ${compInner} AND status not in (Closed, Cancelled, Done, Resolved)")`,
    epicChildren: `project = ${projectKey} AND issuetype not in (Feature, Initiative, Epic, X-FEAT, Capability) AND ${compOuter} AND "Epic link" is not EMPTY AND statusCategory != Done`,
    standaloneEpics: `project = ${projectKey} AND issuetype = Epic AND ${compOuter} AND "Parent Link" is EMPTY AND status not in (Closed, Cancelled, Done, Resolved)`,
    standaloneEpicChildren: `project = ${projectKey} AND issueFunction in issuesInEpics("project = ${projectKey} AND issuetype = Epic AND ${compInner} AND \\"Parent Link\\" is EMPTY AND status not in (Closed, Cancelled, Done, Resolved)") AND issuetype not in (Feature, Initiative, Epic, X-FEAT, Capability) AND statusCategory != Done`,
    directTickets: `project = ${projectKey} AND issuetype not in (Feature, Initiative, Epic, X-FEAT, Capability) AND ${compOuter} AND "Epic link" is EMPTY AND statusCategory != Done`,
    staleTopLevel: `issuetype in (Feature, Initiative) AND ${compOuter} AND statusCategory = Done`,
    staleEpics: `project = ${projectKey} AND issuetype = Epic AND ${compOuter} AND "Parent Link" is EMPTY AND statusCategory = Done`,
  };
}

// In-memory cache for component payloads (5 min TTL) — avoids repeated heavy JQL on load
const _payloadCache = new Map(); // key: `${teamId}::${componentName}` -> { payload, cachedAt }
const PAYLOAD_CACHE_TTL_MS = 5 * 60 * 1000;

function _payloadCacheKey(componentName, teamId) {
  return `${String(teamId || 'ndb').toLowerCase()}::${String(componentName).trim()}`;
}

async function safeJqlSearch(jiraToken, jql, maxResults, label) {
  try { return await runSearchByJql(jiraToken, jql, maxResults); } catch (err) { return { issues: [] }; }
}

function withTimeout(promise, ms, label) {
  let t;
  const timeout = new Promise((resolve) => {
    t = setTimeout(() => {
      console.warn(`[componentReportService] timeout ${label} after ${ms}ms — returning partial`);
      resolve({ issues: [], _timeout: true, _label: label });
    }, ms);
  });
  return Promise.race([promise.finally(() => clearTimeout(t)), timeout]);
}

async function fetchComponentPayload(componentName, jiraToken, teamId) {
  const cacheKey = _payloadCacheKey(componentName, teamId);
  const cached = _payloadCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < PAYLOAD_CACHE_TTL_MS) {
    console.log(`[componentReportService] payload cache hit for ${cacheKey} age=${Date.now() - cached.cachedAt}ms`);
    return cached.payload;
  }
  const started = Date.now();
  const q = buildComponentPayloadJQL(componentName, teamId);
  // Reduced limits for heavy JQLs (task 2): portfolioChildren 200→100, epicChildren 500→200, standaloneEpicChildren 500→200
  // Per-query timeout 12s so overall <10s for light components; heavy falls back to partial.
  const PER_QUERY_TIMEOUT_MS = 12000;
  const promises = [
    withTimeout(safeJqlSearch(jiraToken, q.topLevelProjects, 100, 'topLevelProjects'), PER_QUERY_TIMEOUT_MS, 'topLevelProjects'),
    withTimeout(safeJqlSearch(jiraToken, q.portfolioChildren, 100, 'portfolioChildren'), PER_QUERY_TIMEOUT_MS, 'portfolioChildren'),
    withTimeout(safeJqlSearch(jiraToken, q.epicChildren, 200, 'epicChildren'), PER_QUERY_TIMEOUT_MS, 'epicChildren'),
    withTimeout(safeJqlSearch(jiraToken, q.standaloneEpics, 100, 'standaloneEpics'), PER_QUERY_TIMEOUT_MS, 'standaloneEpics'),
    withTimeout(safeJqlSearch(jiraToken, q.standaloneEpicChildren, 200, 'standaloneEpicChildren'), PER_QUERY_TIMEOUT_MS, 'standaloneEpicChildren'),
    withTimeout(safeJqlSearch(jiraToken, q.directTickets, 200, 'directTickets'), PER_QUERY_TIMEOUT_MS, 'directTickets'),
    withTimeout(safeJqlSearch(jiraToken, q.staleTopLevel, 100, 'staleTopLevel'), PER_QUERY_TIMEOUT_MS, 'staleTopLevel'),
    withTimeout(safeJqlSearch(jiraToken, q.staleEpics, 100, 'staleEpics'), PER_QUERY_TIMEOUT_MS, 'staleEpics'),
  ];
  const [r0, r1, r2, r3, r4, r5, r6, r7] = await Promise.all(promises);
  const elapsed = Date.now() - started;
  const timedOut = [r0, r1, r2, r3, r4, r5, r6, r7].filter(r => r && r._timeout).map(r => r._label);
  console.log(`[componentReportService] fetchComponentPayload ${componentName} team=${teamId || 'ndb'} elapsed=${elapsed}ms timeouts=${timedOut.length ? timedOut.join(',') : 'none'} counts=${[r0, r1, r2, r3, r4, r5, r6, r7].map(r => (r?.issues || []).length).join('/')}`);
  const payload = {
    topLevelProjects: r0?.issues || [], portfolioChildren: r1?.issues || [], epicChildren: r2?.issues || [], standaloneEpics: r3?.issues || [], standaloneEpicChildren: r4?.issues || [], directTickets: r5?.issues || [], staleTopLevel: r6?.issues || [], staleEpics: r7?.issues || [],
  };
  // Cache even partial (better than blocking); evict on next TTL
  _payloadCache.set(cacheKey, { payload, cachedAt: Date.now() });
  // simple LRU evict if >100 entries
  if (_payloadCache.size > 100) {
    const firstKey = _payloadCache.keys().next().value;
    _payloadCache.delete(firstKey);
  }
  return payload;
}

function getOutstandingList(payload) {
  return derive.buildOutstandingList(payload);
}

function getProjectBreakdown(payload, teamId) {
  const meta = getProductMeta(teamId);
  const opts = { releasePrefix: meta.releasePrefix, activeVersionNames: meta.activeVersionNames };
  // need getFieldValue helper for derive — require from jiraFieldsConfig
  let getFieldValue;
  try { ({ getFieldValue } = require('../utils/jiraFieldsConfig')); } catch { getFieldValue = undefined; }
  return derive.buildProjectBreakdown(payload, opts, getFieldValue);
}

function getAvailableReleases(payload, teamId) {
  const meta = getProductMeta(teamId);
  return derive.deriveAvailableReleases(payload, { releasePrefix: meta.releasePrefix, activeVersionNames: meta.activeVersionNames });
}

function getHealthForPayload(component, payload) {
  const allIssues = [...(payload.topLevelProjects || []), ...(payload.portfolioChildren || []), ...(payload.epicChildren || []), ...(payload.standaloneEpics || []), ...(payload.standaloneEpicChildren || []), ...(payload.directTickets || [])];
  return derive.deriveComponentHealth({ componentName: component, tickets: allIssues });
}

function resolveOwner(component, jiraLead, teamId) {
  const meta = getProductMeta(teamId);
  return derive.resolveComponentOwner(component, jiraLead, meta.componentOwnership, meta.leadership);
}

async function resolveLeadForComponent({ component, teamId, session, jiraToken }) {
  const team = teamId ? getTeamById(teamId) : null;
  if (!team?.projectKey) return { lead: null, citeLead: null };
  const cached = session?.componentListByProject?.[team.projectKey];
  const cachedEntry = cached?.result?.components?.find((c) => c.name === component) || null;
  if (cachedEntry?.lead) return { lead: cachedEntry.lead, citeLead: 'session.componentListByProject' };
  // Fallback: live fetch when session cache miss (e.g. direct curl without prior /list)
  try {
    const start = Date.now();
    const live = await fetchComponentsFromERA(jiraToken, team.projectKey, teamId);
    const liveEntry = live?.components?.find((c) => c.name === component) || null;
    if (session && !session.componentListByProject) session.componentListByProject = {};
    if (session?.componentListByProject && live) {
      session.componentListByProject[team.projectKey] = { result: live, cachedAt: Date.now() };
    }
    if (liveEntry?.lead) {
      console.log(`[component/health] live fallback for ${component}: lead=${liveEntry.lead.displayName || liveEntry.lead.name} in ${Date.now() - start}ms`);
      return { lead: liveEntry.lead, citeLead: 'fetchComponentsFromERA live fallback' };
    }
  } catch (e) {
    console.warn(`[component/health] live fallback failed for ${component}:`, e.message);
  }
  return { lead: null, citeLead: null };
}

async function fetchComponentVelocity(componentName, jiraToken, weeks = 52, teamId) {
  const projectKey = getProjectKeyForTeam(teamId);
  const esc = componentName.replace(/"/g, '\\"');
  const compFilter = `(component = "${esc}" OR "Primary Component" = "${esc}")`;
  const daysBack = weeks * 7 + 7;
  const jqlBase = `project = ${projectKey} AND ${compFilter}`;
  const [createdFields, resolvedFields] = await Promise.all([
    paginatedJqlFetch(`${jqlBase} AND created >= "-${daysBack}d" ORDER BY created ASC`, 'created', jiraToken),
    paginatedJqlFetch(`${jqlBase} AND resolutiondate >= "-${daysBack}d" ORDER BY resolutiondate ASC`, 'resolutiondate', jiraToken),
  ]);
  const now = new Date(); now.setHours(23, 59, 59, 999);
  const cutoff = new Date(now.getTime() - daysBack * 86400000);
  const weekSlots = [];
  const cursor = getWeekStart(cutoff);
  while (cursor <= now) {
    const weekStart = new Date(cursor);
    const weekEnd = new Date(cursor); weekEnd.setDate(weekEnd.getDate() + 7);
    weekSlots.push({ start: weekStart, end: weekEnd, label: formatWeekLabel(weekStart) });
    cursor.setDate(cursor.getDate() + 7);
  }
  const countByWeek = (fieldsList, fieldName) => weekSlots.map(slot => fieldsList.filter(f => { const v = f[fieldName]; if (!v) return false; const d = new Date(v); return d >= slot.start && d < slot.end; }).length);
  return { weeks: weekSlots.map(w => w.label), created: countByWeek(createdFields, 'created'), resolved: countByWeek(resolvedFields, 'resolutiondate') };
}

async function paginatedJqlFetch(jql, fields, jiraToken, maxIssues = 5000) {
  try {
    const issues = await searchPages(jiraToken, jql, fields, { pageSize: 100, maxTotal: maxIssues, timeoutMs: 30000, delayMs: 0 });
    return issues.map(i => i.fields);
  } catch (err) { return []; }
}
function getWeekStart(date) { const d = new Date(date); const day = d.getDay(); d.setDate(d.getDate() - (day === 0 ? 6 : day - 1)); d.setHours(0, 0, 0, 0); return d; }
function formatWeekLabel(date) { return formatDate(date); }

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getTeamDeferredLabels(teamId, jiraToken) {
  const meta = getProductMeta(teamId);
  const prefix = meta.labelPrefix || '';
  const prefixNoDash = String(prefix).trim().replace(/-+$/, '');
  if (!prefixNoDash) return [];
  const baseFilter = meta.baseFilter || '';
  if (!baseFilter || !String(baseFilter).trim()) return [];
  const clean = String(jiraToken || '').replace(/^Bearer\s+/i, '').trim();
  if (!clean) return [];
  const jql = `(${String(baseFilter).trim()}) AND labels is not EMPTY`;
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

async function getComponentKpiBreakdown({ component, teamId, jiraToken, fixVersionScope }) {
  const meta = getProductMeta(teamId);
  const kpiMap = loadKpiConfigSync();
  const { kpis } = getKpisForTeam(kpiMap, teamId || loadTeamBoardConfig().defaultTeamId);
  const list = Array.isArray(kpis) ? kpis : [];
  const jira = await getJira(jiraToken);
  let deferredLabelsCache = null;
  const results = [];
  for (const kpi of list) {
    const baseQuery = kpi.baseQuery || '';
    const labelPrefix = meta.labelPrefix;
    const isDeferred = String(kpi.name || '').toLowerCase().includes('deferr') || String(baseQuery).toLowerCase().includes('deferred');
    let jql;
    let deferredLabels = null;
    if (isDeferred) {
      if (deferredLabelsCache === null) {
        try {
          deferredLabelsCache = await getTeamDeferredLabels(teamId || loadTeamBoardConfig().defaultTeamId, jiraToken);
        } catch {
          deferredLabelsCache = [];
        }
      }
      deferredLabels = deferredLabelsCache;
      // SoT fallback: labels = "${labelPrefix}-deferred" via derive (fallback "*")
      const _legacyDeferredWildcard = 'labels = "*-deferred"';
      jql = derive.buildComponentKpiJql({
        component,
        kpiBaseQuery: 'deferred',
        teamBaseFilter: isDeferred ? null : meta.baseFilter,
        fixVersionScope: isDeferred ? null : (fixVersionScope || null),
        labelPrefix,
        deferredLabels,
      });
    } else {
      jql = derive.buildComponentKpiJql({
        component,
        kpiBaseQuery: baseQuery,
        teamBaseFilter: meta.baseFilter,
        fixVersionScope: fixVersionScope || null,
        labelPrefix,
      });
    }
    let count = null;
    let error = null;
    if (jql) {
      try { count = await jira.searchCount(jql); } catch (e) { error = e.response?.data?.errorMessages?.join(', ') || e.message; }
    }
    results.push({ id: kpi.id, name: kpi.name, baseQuery, jql, count, error, deferred: isDeferred, deferredLabels, cited: jql ? { jql } : null });
  }
  return { component, teamId: teamId || loadTeamBoardConfig().defaultTeamId, labelPrefix: meta.labelPrefix, releasePrefix: meta.releasePrefix, kpis: results, fetchedAt: new Date().toISOString() };
}

module.exports = {
  fetchComponentsFromERA,
  buildComponentPayloadJQL,
  fetchComponentPayload,
  fetchComponentVelocity,
  getOutstandingList,
  getProjectBreakdown,
  getAvailableReleases,
  getHealthForPayload,
  resolveOwner,
  resolveLeadForComponent,
  getComponentKpiBreakdown,
  getTeamDeferredLabels,
};
