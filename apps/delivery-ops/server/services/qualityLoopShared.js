/**
 * Shared helpers for the Release Quality (quality loop) service: config, release list,
 * KPI-scoped JQL bases, null-safe JIRA counting, batching, status.
 */
const fs = require('fs');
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

const RELEASE_CFG_PATH = path.join(__dirname, '..', 'config', 'releaseVersionsEmailConfig.json');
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
  return cfg.jiraBaseUrl || 'https://jira.nutanix.com';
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

function buildCfdCfiUnionBase(teamId) {
  const cfd = getTeamScopedKpiBase(teamId, 'Top-CFD');
  const nonCfd = getTeamScopedKpiBase(teamId, 'Non-Top-CFD');
  const cfi = getTeamScopedKpiBase(teamId, 'Top-CFI');
  const nonCfi = getTeamScopedKpiBase(teamId, 'Non-Top-CFI');
  const parts = [cfd, nonCfd, cfi, nonCfi].filter(Boolean);
  if (!parts.length) return null;
  return parts.join(' OR ');
}
function buildTopUnionBase(teamId) {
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
    const issues = await jira.searchAll(jql, fieldId, { maxIssues: 5000 });
    return issues.reduce((acc, i) => acc + (Number(i.fields?.[fieldId]) || 0), 0);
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
  getTeamScopedKpiBase, buildCfdCfiUnionBase, buildTopUnionBase, getOncallBase, getTechHelpBase,
  safeCount, safeSumField, sub, runBatched, monthKeyFromWindow, computeStatus, toMonthList,
  qualityLoopCache,
};
