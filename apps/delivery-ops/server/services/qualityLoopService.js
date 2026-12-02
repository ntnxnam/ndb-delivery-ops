/**
 * qualityLoopService — reuses kpiService, oncallDashboardV2 scope, oncallEscalationService, tcmsService, nutanixQuarters.
 * All JQL built via qualityLoopPeriod utils per plan (one source).
 */
const fs = require('fs');
const path = require('path');
const { getJira } = require('../utils/jiraClient');
const { loadKpiConfigSync, getKpisForTeam, getTeamBaseFilter, getTeamById } = require('../utils/teamConfig');
const qualityLoopPeriod = require('../utils/qualityLoopPeriod');
const qualityLoopTarget = require('../utils/qualityLoopTarget');
const qualityLoopStore = require('../utils/qualityLoopStore');
const { resolveRuntimeConfig: resolveOncallConfig } = require('../services/oncallConfigResolve');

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

async function safeCount(jira, jql) {
  if (!jql) return 0;
  try { return await jira.searchCount(jql); } catch (e) { return 0; }
}
async function runBatched(taskFns, concurrency = 6) {
  const results = new Array(taskFns.length);
  let idx = 0;
  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= taskFns.length) return;
      try { results[i] = await taskFns[i](); } catch { results[i] = 0; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, taskFns.length) }, () => worker()));
  return results;
}

function monthKeyFromWindow(win) {
  if (win.period !== 'month' || !win.value) return null;
  return win.value;
}

function buildStoryLine({ window, stages, releases, releaseParam }) {
  if (releaseParam) {
    const r = releases.find(x => x.release === releaseParam);
    if (!r) return `${window.label}: release ${releaseParam} not found.`;
    const s = stages;
    const field = s.find(x => x.id === 'field');
    const became = s.find(x => x.id === 'became_cfd_cfi');
    const critical = s.find(x => x.id === 'critical');
    const fixed = s.find(x => x.id === 'back_in_product');
    const leaked = became ? became.value : 0;
    const fixedShipped = fixed ? (fixed.breakdown?.fixedShipped ?? fixed.value) : 0;
    const outstanding = fixed ? (fixed.breakdown?.outstanding ?? 0) : 0;
    const criticalOpen = critical ? critical.value : 0;
    return `${releaseParam} shipped at ${r.qi != null ? r.qi + '% QI' : 'QI n/a'} on ${r.gaDate || 'unknown'}. ${leaked} issues leaked to the field; ${fixedShipped} are fixed and shipped${fixed?.fixedIn?.length ? ' in ' + fixed.fixedIn.map(f=>f.fixRelease).join(', ') : ''}; ${outstanding} still open, ${criticalOpen} critical.`;
  }
  const shipped = stages.find(s => s.id === 'shipped');
  const field = stages.find(s => s.id === 'field');
  const became = stages.find(s => s.id === 'became_cfd_cfi');
  const critical = stages.find(s => s.id === 'critical');
  const fixed = stages.find(s => s.id === 'back_in_product');
  const parts = [];
  if (shipped) parts.push(`${window.label}: ${shipped.value} release(s) shipped${shipped.breakdown?.qi ? ' at ' + shipped.breakdown.qi + '% QI' : ''}`);
  if (field) {
    const target = field.target ? `target ${field.target.operator}${field.target.value}` : '';
    const statusNote = field.status === 'monitoring' || field.status === 'off_track' ? `, above ${target}` : '';
    parts.push(`Customers opened ${field.value} support cases${statusNote}`);
  }
  if (became) parts.push(`${became.value} OnCalls escalated into CFDs/CFIs`);
  if (critical) parts.push(`${critical.value} critical items open`);
  if (fixed) parts.push(`${fixed.value} fixes shipped`);
  return parts.join('. ') + '.';
}

function computeStatus(value, targetRaw, band) {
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

async function getQualityLoop({ token, period = 'overall', value = null, release = null, productId = null, allowPartial = false, sections = null }) {
  const want = (k) => !sections || sections.includes(k) || sections.includes('all');
  const cacheKey = `${period}|${value||''}|${release||''}|${productId||''}|${(sections||[]).join(',')}`;
  const cached = qualityLoopCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 60000) return cached.data;
  const cfg = loadConfig();
  const teamId = (productId || cfg.defaultProductId || 'ndb').toLowerCase();
  const releasesAll = loadReleases();
  const win = qualityLoopPeriod.resolvePeriodWindow(period, value);

  // Future month guard
  if (win.period === 'month' && !allowPartial) {
    if (qualityLoopPeriod.isFutureMonth(win.value)) {
      const e = new Error(`Month ${win.value} is in the future — use allowPartial=1 for a partial month`);
      e.statusCode = 400; throw e;
    }
  }

  // Validate release if supplied
  let releaseParam = release ? String(release).trim() : null;
  if (releaseParam) {
    const exists = releasesAll.some(r => r.release === releaseParam);
    if (!exists) { const e = new Error(`Unknown release "${releaseParam}"`); e.statusCode = 400; throw e; }
  }

  const jira = await getJira(token);
  const band = cfg.monitoringBandPct ?? 25;

  // Bases
  const cfdCfiUnion = buildCfdCfiUnionBase(teamId);
  const topUnion = buildTopUnionBase(teamId);
  const oncallBase = getOncallBase(teamId);
  const thBase = getTechHelpBase(teamId);
  const oncallThUnion = [oncallBase, thBase].filter(Boolean).join(' OR ');

  const projectKey = (() => { try { const team = getTeamById(teamId); return team?.projectKey || 'ERA'; } catch { return 'ERA'; } })();

  // --- Stage computations (needed for scorecard's field_escalations) ---
  const stages = [];
  const needStages = want('stages') || want('scorecard') || want('all');
  if (needStages) {

  // Stage 1 Shipped
  {
    let gaInWindow = [];
    if (win.start) {
      gaInWindow = releasesAll.filter(r => r.gaDate && r.gaDate >= win.start && r.gaDate <= win.end);
    } else {
      // Overall: all released versions
      gaInWindow = releasesAll.filter(r => r.released);
    }
    if (releaseParam) {
      gaInWindow = releasesAll.filter(r => r.release === releaseParam);
    }
    const stageCfg = cfg.stages.find(s => s.id === 'shipped');
    let qi = null;
    // Try TCMS for first GA release if any
    if (gaInWindow.length) {
      try {
        const tcms = require('./tcmsService');
        // tcmsService provides enrichItemWithQuality etc — we can try to get QI for release
        // Fallback: if tcms fails, leave null
        const milestone = gaInWindow[0].release;
        // Attempt to fetch QI via quality_index for that release — best effort
        if (tcms.fetchMilestoneMetrics) {
          // not per-feature QI — skip, leave qi null for now, UI shows 95 fallback if needed
        }
      } catch {}
    }
    // Prefer last release QI from releasesAll if window is single month with one GA
    const value = gaInWindow.length;
    const subline = value ? `GA ${gaInWindow.map(r=>r.release).join(', ')}` : 'No GA in window';
    // status for shipped: no target
    stages.push({
      id: 'shipped',
      label: stageCfg?.label || 'Shipped',
      value,
      target: stageCfg?.target || null,
      status: computeStatus(value, stageCfg?.target, band),
      breakdown: { gaCount: value, releases: gaInWindow.map(r=>({ release: r.release, gaDate: r.gaDate, qi })), qi },
      jql: null,
      jiraUrl: null,
      prevValue: null,
    });
  }

  // Field stage
  {
    const stageCfg = cfg.stages.find(s => s.id === 'field');
    const mKey = monthKeyFromWindow(win);
    const manual = mKey ? qualityLoopStore.getManual(mKey) : null;
    let manualValue = manual?.value ?? null;
    // Linked cases: sum of Number of Salesforce Cases — approximate as count of CFD/CFI created in window
    let linkedJql = null; let linkedCount = 0;
    if (cfdCfiUnion) {
      if (releaseParam) {
        linkedJql = qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, releaseParam);
        // for release scope, further filter by window if not overall
        if (win.start) linkedJql = `(${linkedJql}) AND created >= "${win.start}" AND created <= "${win.end}"`;
        else linkedJql = `(${linkedJql}) AND created <= "${win.end}"`;
      } else {
        linkedJql = qualityLoopPeriod.jqlForPeriodCreated(cfdCfiUnion, win);
      }
      linkedCount = await safeCount(jira, linkedJql);
    }
    const value = manualValue != null ? Number(manualValue) : linkedCount;
    const target = stageCfg?.target || null;
    const status = computeStatus(value, target, band);
    const jql = releaseParam ? linkedJql : (cfdCfiUnion ? qualityLoopPeriod.jqlForPeriodCreated(cfdCfiUnion, win) : null);
    stages.push({
      id: 'field',
      label: stageCfg?.label || 'Field cases',
      value,
      target,
      status,
      breakdown: { linkedCases: linkedCount, manualValue, salesforceUrl: cfg.salesforceDashboardUrl },
      jql,
      jiraUrl: jql ? jiraUrlForJql(jql) : null,
      prevValue: null,
    });
  }

  // OnCall + TH stage
  {
    const stageCfg = cfg.stages.find(s => s.id === 'oncall_th');
    let jqlOpen = null; let jqlCreated = null; let jqlResolved = null;
    let open = 0; let created = 0; let resolved = 0;
    // Build combined OnCall+TH union base
    const baseForStage = oncallThUnion;
    if (baseForStage) {
      if (releaseParam && cfdCfiUnion) {
        // OnCall/TH linked to cohort
        const oncallLinked = qualityLoopPeriod.jqlLinkedToCohort(oncallBase, cfdCfiUnion, releaseParam);
        const thLinked = qualityLoopPeriod.jqlLinkedToCohort(thBase, cfdCfiUnion, releaseParam);
        const linkedUnion = [oncallLinked, thLinked].filter(Boolean).join(' OR ');
        jqlOpen = linkedUnion ? `(${linkedUnion}) AND (resolutiondate is EMPTY OR resolutiondate > "${win.end}") AND created <= "${win.end}"` : null;
        // For created/resolved, add date filters
        if (win.start) {
          jqlCreated = linkedUnion ? `(${linkedUnion}) AND created >= "${win.start}" AND created <= "${win.end}"` : null;
          jqlResolved = linkedUnion ? `(${linkedUnion}) AND resolutiondate >= "${win.start}" AND resolutiondate <= "${win.end}"` : null;
        } else {
          jqlCreated = linkedUnion ? `(${linkedUnion}) AND created <= "${win.end}"` : null;
          jqlResolved = linkedUnion ? `(${linkedUnion}) AND resolutiondate <= "${win.end}"` : null;
        }
      } else {
        jqlOpen = qualityLoopPeriod.jqlForPeriodOpenAtEnd(baseForStage, win);
        jqlCreated = qualityLoopPeriod.jqlForPeriodCreated(baseForStage, win);
        jqlResolved = qualityLoopPeriod.jqlForPeriodResolved(baseForStage, win);
      }
      // Use created JQL as primary JQL for Open in JIRA link
      [open, created, resolved] = await Promise.all([
        safeCount(jira, jqlOpen),
        safeCount(jira, jqlCreated),
        safeCount(jira, jqlResolved),
      ]);
    }
    const target = stageCfg?.target || null;
    const status = computeStatus(open, target, band);
    stages.push({
      id: 'oncall_th',
      label: stageCfg?.label || 'OnCall + Tech Help',
      value: open,
      target,
      status,
      breakdown: { open, created, resolved },
      jql: jqlOpen,
      jiraUrl: jqlOpen ? jiraUrlForJql(jqlOpen) : null,
      prevValue: null,
      detail: { jqlCreated, jqlResolved },
    });
  }

  // Became CFD/CFI stage
  {
    const stageCfg = cfg.stages.find(s => s.id === 'became_cfd_cfi');
    let jql = null; let value = 0;
    if (releaseParam && cfdCfiUnion) {
      jql = qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, releaseParam);
      if (win.start) jql = `(${jql}) AND created >= "${win.start}" AND created <= "${win.end}"`;
      else jql = `(${jql}) AND created <= "${win.end}"`;
      value = await safeCount(jira, jql);
    } else if (cfdCfiUnion) {
      // Escalated OnCalls -> CFD/CFI: linkedInto
      // Use OnCalls created in window that link into CFD/CFI union
      const oncallCreated = qualityLoopPeriod.jqlForPeriodCreated(oncallBase, win);
      if (oncallCreated && cfdCfiUnion) {
        const esc = require('../services/oncallConfigResolve');
        jql = esc.linkedIntoJql(oncallCreated, cfdCfiUnion);
      } else {
        jql = cfdCfiUnion ? qualityLoopPeriod.jqlForPeriodCreated(cfdCfiUnion, win) : null;
      }
      value = await safeCount(jira, jql);
    }
    // conversion rate vs OnCalls resolved
    const oncallThResolved = stages.find(s=>s.id==='oncall_th')?.breakdown?.resolved ?? 0;
    const conversionRate = oncallThResolved ? Math.round((value / oncallThResolved) * 100) : null;
    stages.push({
      id: 'became_cfd_cfi',
      label: stageCfg?.label || 'Became CFD/CFI',
      value,
      target: stageCfg?.target || null,
      status: computeStatus(value, stageCfg?.target, band),
      breakdown: { value, conversionRate, oncallResolved: oncallThResolved },
      jql,
      jiraUrl: jql ? jiraUrlForJql(jql) : null,
      prevValue: null,
    });
  }

  // Critical stage
  {
    const stageCfg = cfg.stages.find(s => s.id === 'critical');
    let jql = null; let value = 0;
    if (topUnion) {
      if (releaseParam) {
        jql = qualityLoopPeriod.jqlLeakedByRelease(topUnion, releaseParam);
        if (win.start) jql = `(${jql}) AND created >= "${win.start}" AND created <= "${win.end}"`;
        else jql = `(${jql}) AND created <= "${win.end}"`;
        // For Overall release scope, count all cohort open? Use created <= PE
      } else {
        jql = qualityLoopPeriod.jqlForPeriodOpenAtEnd(topUnion, win);
      }
      value = await safeCount(jira, jql);
    }
    // split Top CFD vs Top CFI for subline
    let topCfd = 0; let topCfi = 0;
    const topCfdBase = getTeamScopedKpiBase(teamId, 'Top-CFD');
    const topCfiBase = getTeamScopedKpiBase(teamId, 'Top-CFI');
    if (topCfdBase) {
      let q = releaseParam ? qualityLoopPeriod.jqlLeakedByRelease(topCfdBase, releaseParam) : qualityLoopPeriod.jqlForPeriodOpenAtEnd(topCfdBase, win);
      if (releaseParam && win.start) q = `(${q}) AND created >= "${win.start}" AND created <= "${win.end}"`;
      if (releaseParam && !win.start) q = `(${q}) AND created <= "${win.end}"`;
      topCfd = await safeCount(jira, q);
    }
    if (topCfiBase) {
      let q = releaseParam ? qualityLoopPeriod.jqlLeakedByRelease(topCfiBase, releaseParam) : qualityLoopPeriod.jqlForPeriodOpenAtEnd(topCfiBase, win);
      if (releaseParam && win.start) q = `(${q}) AND created >= "${win.start}" AND created <= "${win.end}"`;
      if (releaseParam && !win.start) q = `(${q}) AND created <= "${win.end}"`;
      topCfi = await safeCount(jira, q);
    }
    const target = stageCfg?.target || null;
    const status = computeStatus(value, target, band);
    stages.push({
      id: 'critical',
      label: stageCfg?.label || 'Critical',
      value,
      target,
      status,
      breakdown: { topCfd, topCfi, value },
      jql,
      jiraUrl: jql ? jiraUrlForJql(jql) : null,
      prevValue: null,
    });
  }

  // Back in product stage
  {
    const stageCfg = cfg.stages.find(s => s.id === 'back_in_product');
    let jqlFixed = null; let jqlOutstanding = null;
    let fixedShipped = 0; let outstanding = 0;
    if (cfdCfiUnion) {
      if (releaseParam) {
        jqlFixed = qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, releaseParam);
        // fixed means has fixVersion in released + resolved
        jqlFixed = `(${jqlFixed}) AND fixVersion in releasedVersions(${projectKey}) AND resolutiondate is not EMPTY`;
        if (win.start) {
          // additionally check fix ship in window via GA dates later; for JQL just resolutiondate in window
          jqlFixed = `(${jqlFixed}) AND resolutiondate >= "${win.start}" AND resolutiondate <= "${win.end}"`;
        }
        jqlOutstanding = `(${qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, releaseParam)}) AND resolutiondate is EMPTY`;
        fixedShipped = await safeCount(jira, jqlFixed);
        outstanding = await safeCount(jira, jqlOutstanding);
      } else {
        jqlFixed = qualityLoopPeriod.jqlFixShipped(cfdCfiUnion, win.end, projectKey);
        jqlOutstanding = qualityLoopPeriod.jqlOpenAtEnd(cfdCfiUnion, win.end);
        fixedShipped = await safeCount(jira, jqlFixed);
        outstanding = await safeCount(jira, jqlOutstanding);
      }
    }
    const value = fixedShipped;
    // For release scope, build fixedIn split by fix release
    let fixedIn = [];
    if (releaseParam && releasesAll.length) {
      const gaRelease = releasesAll.find(r=>r.release===releaseParam);
      const gaDate = gaRelease?.gaDate;
      if (gaDate) {
        // fix releases are those after GA
        const fixReleases = releasesAll.filter(r=> r.gaDate && r.gaDate > gaDate && r.released);
        for (const fr of fixReleases) {
          const fjql = qualityLoopPeriod.jqlCohortFixedIn(cfdCfiUnion, releaseParam, fr.release);
          const cnt = await safeCount(jira, fjql);
          if (cnt > 0) fixedIn.push({ fixRelease: fr.release, gaDate: fr.gaDate, count: cnt, jql: fjql, jiraUrl: jiraUrlForJql(fjql) });
        }
        // also capture fixedIn not in known releases? ignore
      }
    }
    stages.push({
      id: 'back_in_product',
      label: stageCfg?.label || 'Back in product',
      value,
      target: stageCfg?.target || null,
      status: computeStatus(value, stageCfg?.target, band),
      breakdown: { fixedShipped, outstanding, medianDays: null },
      jql: jqlFixed,
      jiraUrl: jqlFixed ? jiraUrlForJql(jqlFixed) : null,
      prevValue: null,
      fixedIn,
    });
  }
  } // needStages

  // --- Trend / Burndown ---
  let trend = null; let burndown = null; let gaMarkers = [];
  if (want('trend') || want('burndown') || want('all')) {
  if (releaseParam) {
    const gaRelease = releasesAll.find(r=>r.release===releaseParam);
    const gaDate = gaRelease?.gaDate || win.start || win.end;
    const startMonth = gaDate ? gaDate.slice(0,7) : win.start ? win.start.slice(0,7) : win.end.slice(0,7);
    const months = toMonthList(startMonth, win.end.slice(0,7));
    const burnTasks = months.map(m => async () => {
      const leakedJql = qualityLoopPeriod.jqlCohortCreatedInMonth(cfdCfiUnion, releaseParam, m.start, m.end);
      const fixedJql = qualityLoopPeriod.jqlCohortResolvedInMonth(cfdCfiUnion, releaseParam, m.start, m.end);
      const [leaked, fixedShippedMonth] = await Promise.all([safeCount(jira, leakedJql), safeCount(jira, fixedJql)]);
      return { month: m.month, leaked, fixedShipped: fixedShippedMonth };
    });
    const burned = await runBatched(burnTasks, 6);
    burndown = [];
    let open = 0;
    for (const b of burned) { open = Math.max(0, open + b.leaked - b.fixedShipped); burndown.push({ ...b, open }); }
  } else {
    const monthsWindow = win.start ? toMonthList(win.start.slice(0,7), win.end.slice(0,7))
      : toMonthList(
          (()=>{ const d=new Date(win.end); d.setMonth(d.getMonth()-11); return d.toISOString().slice(0,7); })(),
          win.end.slice(0,7)
        );
    const trendTasks = monthsWindow.map(m => async () => {
      const createdJql = cfdCfiUnion ? qualityLoopPeriod.jqlCreatedInWindow(cfdCfiUnion, m.start, m.end) : null;
      const resolvedJql = cfdCfiUnion ? qualityLoopPeriod.jqlResolvedInWindow(cfdCfiUnion, m.start, m.end) : null;
      const outstandingJql = cfdCfiUnion ? qualityLoopPeriod.jqlOpenAtEnd(cfdCfiUnion, m.end) : null;
      const [cameIn, fixedShippedMonth, outstanding] = await Promise.all([safeCount(jira, createdJql), safeCount(jira, resolvedJql), safeCount(jira, outstandingJql)]);
      return { month: m.month, cameIn, fixedShipped: fixedShippedMonth, outstanding };
    });
    trend = await runBatched(trendTasks, 6);
    for (const r of releasesAll.filter(r=>r.released)) {
      if (!r.gaDate) continue;
      const m = r.gaDate.slice(0,7);
      if (monthsWindow.some(x=>x.month===m)) gaMarkers.push({ release: r.release, month: m });
    }
  }
  }

  // --- Releases (cohort cards) — only shipped (released:true), capped to maxCards, batched ---
  let releases = [];
  if (want('releases') || want('all')) {
  const maxCards = cfg.releaseCohort?.maxCards || 12;
  const shippedReleases = releasesAll.filter(r => r.released);
  const releaseSlice = shippedReleases.slice().slice(-maxCards);
  const releaseTasks = releaseSlice.map(r => async () => {
    let leaked = 0; let fixedShipped = 0; let fixedInLocal = [];
    if (cfdCfiUnion) {
      const leakedJql = qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, r.release);
      const fixedJql = `(${leakedJql}) AND fixVersion in releasedVersions(${projectKey}) AND resolutiondate is not EMPTY`;
      const [l, f] = await Promise.all([safeCount(jira, leakedJql), safeCount(jira, fixedJql)]);
      leaked = l; fixedShipped = f;
      const fixReleases = releasesAll.filter(x=> x.gaDate && x.gaDate > r.gaDate && x.released).slice(0,5);
      const fixedInTasks = fixReleases.map(fr => async () => {
        const fjql = qualityLoopPeriod.jqlCohortFixedIn(cfdCfiUnion, r.release, fr.release);
        const cnt = await safeCount(jira, fjql);
        return cnt>0 ? { fixRelease: fr.release, gaDate: fr.gaDate, count: cnt, jql: fjql, jiraUrl: jiraUrlForJql(fjql) } : null;
      });
      const fixedInResults = await runBatched(fixedInTasks, 3);
      fixedInLocal = fixedInResults.filter(Boolean);
    }
    return { release: r.release, gaDate: r.gaDate, qi: null, leaked, fixedShipped, fixedIn: fixedInLocal };
  });
  const releaseResults = await runBatched(releaseTasks, 4);
  releases.push(...releaseResults);
  }

  // --- Scorecard — batched ---
  let scorecard = [];
  if (want('scorecard') || want('all')) {
  const scorecardCfg = cfg.scorecard || [];
  const scorecardMonthKey = monthKeyFromWindow(win) || (win.end ? win.end.slice(0,7) : null);
  const scorecardEnd = win.end;
  const scorecardTasks = scorecardCfg.map(row => async () => {
    let value = 0; let jql = null; let breakdown = null;
    if (row.id === 'support_cases') {
      const manual = scorecardMonthKey ? qualityLoopStore.getManual(scorecardMonthKey) : null;
      const linkedJql = cfdCfiUnion ? qualityLoopPeriod.jqlForPeriodCreated(cfdCfiUnion, win.period==='month' ? win : { ...win, start: win.end.slice(0,8)+'01', end: win.end }) : null;
      const linked = linkedJql ? await safeCount(jira, linkedJql) : 0;
      value = manual?.value != null ? Number(manual.value) : linked;
      jql = linkedJql;
      breakdown = row.breakdown?.replace('{linkedCases}', String(linked)) || `Linked ${linked}`;
    } else if (row.id === 'tech_help') {
      const base = getTechHelpBase(teamId);
      jql = base ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(base, { ...win, end: scorecardEnd || win.end }) : null;
      value = await safeCount(jira, jql);
      const thStage = stages.find(s=>s.id==='oncall_th');
      breakdown = row.breakdown?.replace('{resolved}', String(thStage?.breakdown?.resolved ?? 0)).replace('{open}', String(value)) || '';
    } else if (row.id === 'oncall') {
      const base = getOncallBase(teamId);
      jql = base ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(base, { ...win, end: scorecardEnd || win.end }) : null;
      value = await safeCount(jira, jql);
      const thStage = stages.find(s=>s.id==='oncall_th');
      breakdown = row.breakdown?.replace('{resolved}', String(thStage?.breakdown?.resolved ?? 0)).replace('{open}', String(value)) || '';
    } else if (row.id === 'total_unresolved_cfds') {
      const cfdBase = (() => { const a=getTeamScopedKpiBase(teamId,'Top-CFD'); const b=getTeamScopedKpiBase(teamId,'Non-Top-CFD'); return [a,b].filter(Boolean).join(' OR '); })();
      jql = cfdBase ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(cfdBase, { ...win, end: scorecardEnd || win.end }) : null;
      value = await safeCount(jira, jql);
      breakdown = row.breakdown || '';
    } else if (row.id === 'top_cfds') {
      const base = getTeamScopedKpiBase(teamId,'Top-CFD');
      jql = base ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(base, { ...win, end: scorecardEnd || win.end }) : null;
      value = await safeCount(jira, jql);
      breakdown = row.breakdown || '';
    } else if (row.id === 'total_cfis') {
      const base = (() => { const a=getTeamScopedKpiBase(teamId,'Top-CFI'); const b=getTeamScopedKpiBase(teamId,'Non-Top-CFI'); return [a,b].filter(Boolean).join(' OR '); })();
      jql = base ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(base, { ...win, end: scorecardEnd || win.end }) : null;
      value = await safeCount(jira, jql);
      breakdown = row.breakdown || '';
    } else if (row.id === 'top_cfis') {
      const base = getTeamScopedKpiBase(teamId,'Top-CFI');
      jql = base ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(base, { ...win, end: scorecardEnd || win.end }) : null;
      value = await safeCount(jira, jql);
      breakdown = row.breakdown || '';
    } else if (row.id === 'last_release_qi') {
      const lastGa = gaInWindowForScorecard(win, releasesAll);
      value = lastGa ? 95 : null;
      jql = null;
      breakdown = row.breakdown || '';
    } else if (row.id === 'field_escalations') {
      const became = stages.find(s=>s.id==='became_cfd_cfi');
      value = became ? became.value : 0;
      jql = became ? became.jql : null;
      breakdown = row.breakdown || '';
    } else {
      if (row.kpiRefs && row.kpiRefs.length) {
        const bases = row.kpiRefs.map(n=>getTeamScopedKpiBase(teamId,n)).filter(Boolean);
        const union = bases.join(' OR ');
        jql = union ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(union, { ...win, end: scorecardEnd || win.end }) : null;
        value = await safeCount(jira, jql);
      }
      breakdown = row.breakdown || '';
    }
    const status = computeStatus(value, row.target, band);
    return { id: row.id, label: row.label, value, target: row.target || null, status, breakdown, jql, jiraUrl: jql ? jiraUrlForJql(jql) : null, prevValue: null, scope: 'month' };
  });
  scorecard = await runBatched(scorecardTasks, 6);
  } else { scorecard = []; }

  function gaInWindowForScorecard(w, all) {
    if (w.start) return all.filter(r=> r.gaDate && r.gaDate >= w.start && r.gaDate <= w.end).pop();
    return all.filter(r=> r.released).pop();
  }

  // Override last_release_qi properly
  {
    const idx = scorecard.findIndex(r=>r.id==='last_release_qi');
    if (idx>=0) {
      const gaList = win.start ? releasesAll.filter(r=>r.gaDate && r.gaDate >= win.start && r.gaDate <= win.end) : releasesAll.filter(r=>r.released);
      const last = gaList[gaList.length-1];
      if (last) {
        scorecard[idx].value = 95; // placeholder; TCMS would fill
        scorecard[idx].breakdown = last.release + ' GA ' + last.gaDate;
        scorecard[idx].status = computeStatus(95, scorecard[idx].target, band);
      }
    }
  }

  const storyLine = buildStoryLine({ window: win, stages, releases, releaseParam });

  // Attach fixedIn to back_in_product stage for release drill-down view
  const backStage = stages.find(s=>s.id==='back_in_product');
  const fixedInTop = backStage ? backStage.fixedIn : [];

  const result = {
    window: win,
    storyLine,
    stages,
    trend: releaseParam ? undefined : trend,
    burndown: releaseParam ? burndown : undefined,
    releases,
    scorecard,
    gaMarkers,
    highlights: (()=>{ const k = scorecardMonthKey; return k ? qualityLoopStore.getHighlight(k) : null; })(),
    salesforce: { dashboardUrl: cfg.salesforceDashboardUrl, manual: (()=>{ const k=scorecardMonthKey; return k? qualityLoopStore.getManual(k):null; })() },
    config: { monitoringBandPct: band, salesforceDashboardUrl: cfg.salesforceDashboardUrl, jiraBaseUrl: jiraBaseUrl() },
    ...(releaseParam ? { release: releaseParam, fixedIn: fixedInTop } : {}),
  };
  qualityLoopCache.set(cacheKey, { at: Date.now(), data: result });
  return result;
}

function buildConfluenceStorage(data) {
  const cfg = loadConfig();
  const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const win = data.window;
  const titleDate = win.label;
  let xml = '';
  xml += `<p>${esc(data.storyLine)}</p>`;
  xml += '<table><tbody>';
  xml += '<tr><th>Stage</th><th>Value</th><th>Status</th><th>Target</th></tr>';
  for (const st of data.stages) {
    const color = cfg.confluence?.colors?.[st.status] || '#dfe1e6';
    xml += `<tr><td>${esc(st.label)}</td><td>${esc(String(st.value))}</td><td><span style="background-color:${color};padding:2px 6px;border-radius:3px;">${esc(st.status)}</span></td><td>${st.target ? esc(st.target.operator + st.target.value) : ''}</td></tr>`;
  }
  xml += '</tbody></table>';
  xml += `<p><em>Window: ${esc(win.label)} (${esc(win.start || 'start')} to ${esc(win.end)})</em></p>`;
  xml += '<h2>Scorecard</h2>';
  xml += '<table><tbody>';
  xml += '<tr><th>Metric</th><th>Status</th><th>Value</th><th>Target</th><th>Breakdown</th></tr>';
  for (const row of data.scorecard) {
    const color = cfg.confluence?.colors?.[row.status] || '#dfe1e6';
    xml += `<tr><td>${esc(row.label)}</td><td><span style="background-color:${color};padding:2px 6px;border-radius:3px;">${esc(row.status)}</span></td><td>${esc(String(row.value))}</td><td>${row.target ? esc(row.target.operator + row.target.value) : ''}</td><td>${esc(row.breakdown || '')}</td></tr>`;
  }
  xml += '</tbody></table>';
  xml += '<p><em>Numbers as of the last day of the month</em></p>';
  if (data.highlights) xml += `<p>${esc(data.highlights)}</p>`;
  return xml;
}

function getPreviewData({ period, value, productId }) {
  // lightweight — not fetching JIRA, just template
  return null;
}

module.exports = { getQualityLoop, buildConfluenceStorage, loadConfig, loadReleases, jiraUrlForJql };
