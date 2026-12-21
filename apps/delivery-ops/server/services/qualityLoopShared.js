/**
 * Shared helpers for the Release Quality (quality loop) service: config, release list,
 * KPI-scoped JQL bases, null-safe JIRA counting, batching, status.
 */
const fs = require('fs');
const { getJiraBaseUrl } = require('../utils/getJiraBaseUrl');
const path = require('path');
const { loadKpiConfigSync, getKpisForTeam, getTeamBaseFilter } = require('../utils/teamConfig');
const qualityLoopTarget = require('../utils/qualityLoopTarget');
const { resolveRuntimeConfig: resolveOncallConfig } = require('./oncallConfigResolve');
const CONFIG_PATH = path.join(__dirname, '..', 'config', 'qualityLoopConfig.json');
let cfgCache = null; let cfgMtime = -1;
const qualityLoopCache = new Map(); // key -> { at, data } ttl 60s
function loadConfig() {
  try {
    const mtime = fs.statSync(CONFIG_PATH).mtimeMs;
    if (cfgCache && cfgMtime === mtime) return cfgCache;
    cfgCache = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    cfgMtime = mtime;
    return cfgCache;
  } catch (e) {
    if (cfgCache) return cfgCache;
    throw new Error(`Failed to load qualityLoopConfig: ${e.message}`);
  }
}

const { RELEASE_VERSIONS_EMAIL_CONFIG_PATH: RELEASE_CFG_PATH } = require('../utils/teamConfig');
function loadReleases() {
  try {
    if (!fs.existsSync(RELEASE_CFG_PATH)) return [];
    const raw = JSON.parse(fs.readFileSync(RELEASE_CFG_PATH, 'utf8'));
    const map = raw.releaseGateDates || {};
    const list = [];
    for (const [name, v] of Object.entries(map)) {
      if (!name || !v) continue;
      // find GA date — prefer solid GA, else any GA
      let gaDate = null;
      const gaKeys = Object.keys(v).filter(k => /^ga\d*$/i.test(k));
      // pick last solid GA, else last GA
      let last = null; let lastSolid = null;
      for (const k of gaKeys) {
        const g = v[k];
        if (g && g.date) { last = g.date; if (g.style === 'solid') lastSolid = g.date; }
      }
      gaDate = lastSolid || last;
      const released = v.released === true;
      if (gaDate) list.push({ release: name, gaDate, released });
    }
    list.sort((a, b) => a.gaDate.localeCompare(b.gaDate));
    return list;
  } catch { return []; }
}

function jiraBaseUrl() {
  const cfg = loadConfig();
  return cfg.jiraBaseUrl || getJiraBaseUrl();
}
function jiraUrlForJql(jql) {
  return `${jiraBaseUrl()}/issues/?jql=${encodeURIComponent(jql)}`;
}

function getTeamScopedKpiBase(teamId, kpiName) {
  const kpiTeams = loadKpiConfigSync();
  const { kpis } = getKpisForTeam(kpiTeams, teamId);
  const kpi = (kpis || []).find(k => String(k.name).toLowerCase() === String(kpiName).toLowerCase());
  if (!kpi) return null;
  const base = String(kpi.baseQuery || '').trim();
  if (!base) return null;
  // Post-release KPIs (CFDs/CFIs) are global SF-case scoped — teamBaseFilter's assignee branch drops ENG tickets without NDB ownership. Use baseQuery alone for those.
  const isPostRelease = String(kpi.lifecyclePhase || '').toLowerCase() === 'postrelease';
  if (isPostRelease) return `(${base})`;
  const teamFilter = getTeamBaseFilter(teamId);
  if (teamFilter) return `(${teamFilter}) AND (${base})`;
  return `(${base})`;
}

function getRawKpiBaseQuery(teamId, kpiName) {
  try {
    const kpiTeams = loadKpiConfigSync();
    const { kpis } = getKpisForTeam(kpiTeams, teamId);
    const k = (kpis || []).find(x => String(x.name).toLowerCase() === String(kpiName).toLowerCase());
    return k ? String(k.baseQuery || '').trim() : null;
  } catch { return null; }
}

function tryClubCfdCfiRaw() {
  // D1 product-agnostic: detect the NDB CFD/CFI tautology pattern where
  // Top-CFD/CFI = SF>=1 AND issuetype=Bug/Improvement AND (TopCriteria)
  // Non-Top-CFD/CFI = SF>=1 AND issuetype=Bug/Improvement AND NOT(TopCriteria)
  // so Top OR NOT Top = tautology, clubbed = SF>=1 AND issuetype in (Bug, Improvement)
  // Never invent baseQuery — derive SF clause and issuetypes from kpiConfig.
  return null; // placeholder — filled per-team below
}

function buildCfdCfiUnionBase(teamId) {
  // Attempt product-agnostic clubbing: extract raw queries and check tautology
  const rawCfd = getRawKpiBaseQuery(teamId, 'Top-CFD');
  const rawNonCfd = getRawKpiBaseQuery(teamId, 'Non-Top-CFD');
  const rawCfi = getRawKpiBaseQuery(teamId, 'Top-CFI');
  const rawNonCfi = getRawKpiBaseQuery(teamId, 'Non-Top-CFI');
  if (rawCfd && rawNonCfd && rawCfi && rawNonCfi) {
    // Check all share same SF prefix and differ only by issuetype + Top vs NOT Top
    const hasSf = rawCfd.includes('"Number of Salesforce Cases"') && rawCfi.includes('"Number of Salesforce Cases"');
    const hasBugAndImp = /issuetype\s*=\s*Bug/i.test(rawCfd) && /issuetype\s*=\s*Improvement/i.test(rawCfi);
    const hasTopTautology = rawCfd.includes('AND (priority') && rawNonCfd.includes('AND NOT (priority');
    if (hasSf && hasBugAndImp && hasTopTautology) {
      // Derive SF clause as prefix before first " AND issuetype"
      const sfClause = rawCfd.split(/\s+AND\s+issuetype\s*=/i)[0].trim();
      // isPostRelease => no team filter
      const cfdKpiTeams = loadKpiConfigSync();
      const { kpis: cfdKpis } = getKpisForTeam(cfdKpiTeams, teamId);
      const cfdKpi = (cfdKpis || []).find(k => String(k.name).toLowerCase() === 'top-cfd');
      const isPostRelease = String(cfdKpi?.lifecyclePhase || '').toLowerCase() === 'postrelease';
      // Collect issuetypes present
      const types = new Set();
      for (const raw of [rawCfd, rawNonCfd, rawCfi, rawNonCfi]) {
        const m = raw.match(/issuetype\s*=\s*(\w+)/i);
        if (m) types.add(m[1]);
      }
      if (types.size) {
        const typeList = [...types].join(', ');
        const base = `(${sfClause} AND issuetype in (${typeList}))`;
        if (isPostRelease) return base;
        const tf = getTeamBaseFilter(teamId);
        if (tf) return `(${tf}) AND ${base}`;
        return base;
      }
    }
  }
  // Fallback: original OR join (preserves any future product shape)
  const cfd = getTeamScopedKpiBase(teamId, 'Top-CFD');
  const nonCfd = getTeamScopedKpiBase(teamId, 'Non-Top-CFD');
  const cfi = getTeamScopedKpiBase(teamId, 'Top-CFI');
  const nonCfi = getTeamScopedKpiBase(teamId, 'Non-Top-CFI');
  const parts = [cfd, nonCfd, cfi, nonCfi].filter(Boolean);
  if (!parts.length) return null;
  return parts.join(' OR ');
}
function buildTopUnionBase(teamId) {
  const rawTopCfd = getRawKpiBaseQuery(teamId, 'Top-CFD');
  const rawTopCfi = getRawKpiBaseQuery(teamId, 'Top-CFI');
  if (rawTopCfd && rawTopCfi) {
    const hasSf = rawTopCfd.includes('"Number of Salesforce Cases"') && rawTopCfi.includes('"Number of Salesforce Cases"');
    const hasTop = rawTopCfd.includes('AND (priority') && rawTopCfi.includes('AND (priority');
    if (hasSf && hasTop) {
      const sfClause = rawTopCfd.split(/\s+AND\s+issuetype\s*=/i)[0].trim();
      // Extract TopCriteria as suffix after issuetype clause
      const extractSuffix = (raw) => {
        const m = raw.match(/issuetype\s*=\s*\w+\s+AND\s+(\([\s\S]*\))/);
        return m ? m[1].trim() : null;
      };
      const suffix = extractSuffix(rawTopCfd);
      // Verify both share same suffix (issuetype is the only difference)
      const suffixCfi = extractSuffix(rawTopCfi);
      if (suffix && suffixCfi && suffix === suffixCfi) {
        const types = new Set();
        for (const raw of [rawTopCfd, rawTopCfi]) {
          const m = raw.match(/issuetype\s*=\s*(\w+)/i);
          if (m) types.add(m[1]);
        }
        const typeList = [...types].join(', ');
        const kpiTeams = loadKpiConfigSync();
        const { kpis } = getKpisForTeam(kpiTeams, teamId);
        const kpi = (kpis || []).find(k => String(k.name).toLowerCase() === 'top-cfd');
        const isPostRelease = String(kpi?.lifecyclePhase || '').toLowerCase() === 'postrelease';
        const base = `(${sfClause} AND issuetype in (${typeList}) AND ${suffix})`;
        if (isPostRelease) return base;
        const tf = getTeamBaseFilter(teamId);
        if (tf) return `(${tf}) AND ${base}`;
        return base;
      }
    }
  }
  const topCfd = getTeamScopedKpiBase(teamId, 'Top-CFD');
  const topCfi = getTeamScopedKpiBase(teamId, 'Top-CFI');
  const parts = [topCfd, topCfi].filter(Boolean);
  if (!parts.length) return null;
  return parts.join(' OR ');
}
function getOncallBase(teamId) {
  try {
    const cfg = resolveOncallConfig(teamId);
    const base = require('../services/oncallConfigResolve').baseJql(cfg);
    return base;
  } catch { return getTeamScopedKpiBase(teamId, 'OnCalls') || 'project = ONCALL'; }
}
function getOncallThUnionBase(teamId) {
  const oc = getOncallBase(teamId);
  const th = getTechHelpBase(teamId);
  const parts = [oc, th].filter(Boolean);
  if (!parts.length) return null;
  if (parts.length === 1) return parts[0];
  // Club projects where possible: OnCall project ONCALL + TH/TechHelp are distinct, but
  // wrapping OR as single base lets date boundaries stay top-level: ((OC) OR (TH)) AND dates
  return `(${parts.join(' OR ')})`;
}

function getTechHelpBase(teamId) {
  const cfg = loadConfig();
  const projs = (cfg.stages.find(s => s.id === 'oncall_th')?.techHelpProjects) || ['TH','TechHelp'];
  const projJql = `project in (${projs.join(', ')})`;
  const baseFilter = getTeamBaseFilter(teamId);
  // For TH, scope lightly — if baseFilter exists, try to AND it, but preserve project clause
  if (baseFilter) return `(${projJql}) AND (${baseFilter})`;
  return `(${projJql})`;
}

// null = query failed; callers must render it as unavailable, never as 0.
async function safeCount(jira, jql) {
  if (!jql) return null;
  try { return await jira.searchCount(jql); } catch (e) {
    console.warn('[qualityLoop] count failed:', e.message);
    return null;
  }
}
async function safeSumField(jira, jql, fieldId) {
  if (!jql || !fieldId) return null;
  try {
    // Paginate to fix CY 2026 500: JIRA caps maxResults; page through all results
    // using searchAll pageSize=500 and accumulate sum, so 200 is correct not 500 truncated.
    const PAGE = 500;
    let startAt = 0;
    let total = 0;
    let sum = 0;
    while (true) {
      // Prefer jira.searchAll pagination via startAt if connector supports it;
      // fallback: single call with large maxIssues
      let page = null;
      if (typeof jira.searchAll === 'function') {
        // Try paginated path: searchAll with paging params via underlying get
        try {
          const resp = await jira.get('/rest/api/2/search', { params: { jql, fields: fieldId, maxResults: PAGE, startAt } });
          const issues = resp.data?.issues || [];
          const pageTotal = resp.data?.total ?? issues.length;
          if (startAt === 0) total = pageTotal;
          sum += issues.reduce((acc, i) => acc + (Number(i.fields?.[fieldId]) || 0), 0);
          if (!issues.length || issues.length < PAGE || startAt + issues.length >= pageTotal) break;
          startAt += issues.length;
          continue;
        } catch (_) {
          // Fallback to searchAll single shot
        }
      }
      const issues = await jira.searchAll(jql, fieldId, { maxIssues: 100000 });
      return issues.reduce((acc, i) => acc + (Number(i.fields?.[fieldId]) || 0), 0);
    }
    return sum;
  } catch (e) {
    console.warn('[qualityLoop] sum failed:', e.message);
    return null;
  }
}
const sub = (a, b) => (a == null || b == null ? null : a - b);
async function runBatched(taskFns, concurrency = 6) {
  const results = new Array(taskFns.length);
  let idx = 0;
  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= taskFns.length) return;
      try { results[i] = await taskFns[i](); } catch { results[i] = null; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, taskFns.length) }, () => worker()));
  return results;
}

function monthKeyFromWindow(win) {
  if (win.period !== 'month' || !win.value) return null;
  return win.value;
}

function computeStatus(value, targetRaw, band) {
  if (value == null) return 'unavailable';
  const t = qualityLoopTarget.parseTarget(targetRaw);
  return qualityLoopTarget.getTargetStatus(value, t, band);
}

function toMonthList(fromIso, toIso) {
  const months = [];
  const [fy, fm] = fromIso.split('-').map(Number);
  const [ty, tm] = toIso.split('-').map(Number);
  let y = fy; let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    const key = `${y}-${String(m).padStart(2,'0')}`;
    const start = `${key}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const end = `${key}-${String(lastDay).padStart(2,'0')}`;
    months.push({ month: key, start, end });
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return months;
}

module.exports = {
  loadConfig, loadReleases, jiraBaseUrl, jiraUrlForJql,
  getTeamScopedKpiBase, buildCfdCfiUnionBase, buildTopUnionBase, getOncallBase, getTechHelpBase, getOncallThUnionBase,
  safeCount, safeSumField, sub, runBatched, monthKeyFromWindow, computeStatus, toMonthList,
  qualityLoopCache,
};
