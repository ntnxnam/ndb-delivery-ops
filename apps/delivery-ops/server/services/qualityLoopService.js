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
const qualityLoopCache = new Map(); // key -> { at, data } ttl 5m (was 60s) to survive FY year 33s cold fetch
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
function getReleasePrefix(productId) {
  try {
    const cfg = loadConfig();
    const pid = String(productId || cfg.defaultProductId || 'ndb').toLowerCase();
    const pref = cfg.products?.[pid]?.releasePrefix;
    if (pref) return pref;
    return cfg.products?.ndb?.releasePrefix || 'NDB-';
  } catch { return 'NDB-'; }
}
function loadReleasesSync(productId) {
  try {
    if (!fs.existsSync(RELEASE_CFG_PATH)) return [];
    const raw = JSON.parse(fs.readFileSync(RELEASE_CFG_PATH, 'utf8'));
    const map = raw.releaseGateDates || {};
    const prefix = getReleasePrefix(productId);
    const list = [];
    for (const [name, v] of Object.entries(map)) {
      if (!name || !v) continue;
      if (prefix && !String(name).startsWith(prefix)) continue;
      let gaDate = null;
      const gaKeys = Object.keys(v).filter(k => /^ga\d*$/i.test(k));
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
function loadReleases(productId) { return loadReleasesSync(productId); }
async function loadReleasesFromJira(productId, jira) {
  try {
    if (!jira) return loadReleasesSync(productId);
    const team = getTeamById(productId);
    const projectKey = team?.projectKey || 'ERA';
    const prefix = getReleasePrefix(productId);
    const res = await jira.get(`/rest/api/2/project/${projectKey}/versions`, { timeout: 10000 });
    const vers = res.data || res;
    if (!Array.isArray(vers)) return loadReleasesSync(productId);
    const list = vers.filter(v => v.name && String(v.name).startsWith(prefix) && v.releaseDate).map(v => ({ release: v.name, gaDate: v.releaseDate, released: !!v.released }));
    if (!list.length) return loadReleasesSync(productId);
    list.sort((a,b)=> String(a.gaDate).localeCompare(String(b.gaDate)));
    return list;
  } catch { return loadReleasesSync(productId); }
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
  const teamFilter = getTeamBaseFilter(teamId);
  if (teamFilter) return `(${teamFilter}) AND (${base})`;
  return `(${base})`;
}

function withTeamFilter(jql, teamId) {
  if (!jql) return jql;
  const tf = getTeamBaseFilter(teamId);
  if (!tf) return jql;
  const probe = tf.slice(0, 40);
  if (probe && jql.includes(probe)) return jql;
  return `(${jql}) AND (${tf})`;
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
  // B2 audit: baseJql from oncallConfigResolve may be generic 'project = ONCALL' without team ownership filter,
  // which can yield 0 when ONCALL project scoping is wrong. Fall back to KPI 'OnCalls' team-scoped baseQuery.
  try {
    const cfg = resolveOncallConfig(teamId);
    const base = require('../services/oncallConfigResolve').baseJql(cfg);
    if (base && String(base).trim()) return base;
  } catch {}
  // Fallback to KPI team-scoped base for OnCalls (team filter + KPI baseQuery) — ensures oncall_th not silently 0.
  return getTeamScopedKpiBase(teamId, 'OnCalls') || 'project = ONCALL';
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
  if (shipped) {
    const rels = shipped.breakdown?.releases || [];
    const names = rels.map(r=>r.release).join(', ');
    const qiPart = shipped.breakdown?.qi ? ' at ' + shipped.breakdown.qi + '% QI' : '';
    let shippedPart = `${window.label}: ${shipped.value} release(s) shipped${qiPart}`;
    if (names) shippedPart += shipped.value === 1 ? ` ${names}` : ` — ${names}`;
    parts.push(shippedPart);
  }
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
  let [ty, tm] = toIso.split('-').map(Number);
  // Cap end at today month — FY27 includes Jan-Jul 2027 future, hide future months (2026-12-04 today)
  const todayMonth = new Date().toISOString().slice(0, 7);
  const [todayY, todayM] = todayMonth.split('-').map(Number);
  if (ty > todayY || (ty === todayY && tm > todayM)) {
    ty = todayY; tm = todayM;
  }
  let y = fy; let m = fm;
  if (y > ty || (y === ty && m > tm)) return [];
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
  if (cached && Date.now() - cached.at < 300000) return cached.data;
  const cfg = loadConfig();
  const teamId = (productId || cfg.defaultProductId || 'ndb').toLowerCase();
  const win = qualityLoopPeriod.resolvePeriodWindow(period, value);
  const jiraEarly = await getJira(token).catch(()=>null);
  const releasesAll = jiraEarly ? await loadReleasesFromJira(teamId, jiraEarly) : loadReleasesSync(teamId);
  const sharedQiByRelease = {}; // reuse TCMS QI across shipped stage and releases cards to avoid double fetch
  const teamTcmsCfg = getTeamById(teamId)?.tcms || cfg.tcms || null;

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

  const jira = jiraEarly || await getJira(token);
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

  // Stage 1 Shipped — B1: respect releasePrefix via loadReleases(teamId); Overall counts all NDB* GA <= PE (prefix-aware, not single-release)
  {
    const releasePrefix = cfg.products?.[teamId]?.releasePrefix || cfg.products?.ndb?.releasePrefix || 'NDB-';
    let gaInWindow = [];
    if (releaseParam) {
      gaInWindow = releasesAll.filter(r => r.release === releaseParam);
    } else if (win.start) {
      // Windowed period (month/quarter/year): GA inside window, prefix-filtered (released flag not required — GA date is the signal)
      gaInWindow = releasesAll.filter(r => r.release.startsWith(releasePrefix) && r.gaDate && r.gaDate >= win.start && r.gaDate <= win.end);
    } else {
      // Overall: all shipped NDB* GA up to window end (today) — only released (per plan §6.1 B1)
      gaInWindow = releasesAll.filter(r => r.release.startsWith(releasePrefix) && r.released && r.gaDate && r.gaDate <= win.end);
    }
    const stageCfg = cfg.stages.find(s => s.id === 'shipped');
    if (gaInWindow.length) {
      try {
        const tcms = require('./tcmsService');
        if (tcms.fetchReleaseQI) {
          const toFetch = gaInWindow.filter(r => sharedQiByRelease[r.release] === undefined);
          if (toFetch.length) {
            const settled = await Promise.allSettled(toFetch.map(r => tcms.fetchReleaseQI(r.release, teamTcmsCfg).then(qi => ({ release: r.release, qi }))));
            for (const s of settled) if (s.status === 'fulfilled' && s.value?.qi != null) sharedQiByRelease[s.value.release] = s.value.qi;
            for (const r of toFetch) if (sharedQiByRelease[r.release] === undefined) sharedQiByRelease[r.release] = null;
          }
        }
      } catch {}
    }
    const qiByRelease = sharedQiByRelease;
    const value = gaInWindow.length;
    const subline = value ? `GA ${gaInWindow.map(r=>r.release).join(', ')}` : 'No GA in window';
    const shippedJiraUrl = `${jiraBaseUrl()}/projects/${projectKey}/versions`;
    const qi = gaInWindow.length === 1 ? (qiByRelease[gaInWindow[0].release] ?? null) : null;
    stages.push({
      id: 'shipped',
      label: stageCfg?.label || 'Shipped',
      value,
      target: stageCfg?.target || null,
      status: computeStatus(value, stageCfg?.target, band),
      breakdown: { gaCount: value, releases: gaInWindow.map(r=>({ release: r.release, gaDate: r.gaDate, qi: qiByRelease[r.release] ?? null })), qi, note: 'Source: JIRA versions + TCMS QI' },
      jql: null,
      jiraUrl: shippedJiraUrl,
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
      // B2 — audit suspicious 0: log JQLs for live curl reconciliation when OnCall+TH yields 0 (gated)
      if (open === 0 && created === 0 && process.env.QUALITY_LOOP_AUDIT_LOG === '1') {
        console.log('[qualityLoop:oncall_th audit] teamId=%s oncallBase=%s thBase=%s jqlOpen=%s jqlCreated=%s', teamId, oncallBase, thBase, jqlOpen, jqlCreated);
      }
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
      // Seed choice (downstream vs seed): downstream CFD/CFI that link from OnCalls.
      // Preferred is CFD/CFI created in window AND linkedIssuesOf(OnCalls base) — i.e., wrap CFD/CFI union with linkedFrom OnCalls,
      // rather than OnCalls createdWindow AND linkedIssuesOf(CFD/CFI) which is reversed seed (upstream OnCalls).
      // This captures escalated tickets from the field perspective: CFD/CFI downstream objects whose cause is an OnCall.
      const cfdCfiCreated = qualityLoopPeriod.jqlForPeriodCreated(cfdCfiUnion, win);
      if (cfdCfiCreated && oncallBase) {
        const esc = require('../services/oncallConfigResolve');
        jql = esc.linkedIntoJql(cfdCfiCreated, oncallBase);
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
        jqlFixed = withTeamFilter(jqlFixed, teamId);
        if (win.start) {
          // additionally check fix ship in window via GA dates later; for JQL just resolutiondate in window
          jqlFixed = `(${jqlFixed}) AND resolutiondate >= "${win.start}" AND resolutiondate <= "${win.end}"`;
        }
        jqlOutstanding = `(${qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, releaseParam)}) AND resolutiondate is EMPTY`;
        jqlOutstanding = withTeamFilter(jqlOutstanding, teamId);
        fixedShipped = await safeCount(jira, jqlFixed);
        outstanding = await safeCount(jira, jqlOutstanding);
      } else {
        jqlFixed = qualityLoopPeriod.jqlFixShipped(cfdCfiUnion, win.end, projectKey);
        jqlOutstanding = qualityLoopPeriod.jqlOpenAtEnd(cfdCfiUnion, win.end);
        // belt-and-braces: cfdCfiUnion is now team-scoped, but ensure fixVersion JQL is not leaking ERA-wide
        jqlFixed = withTeamFilter(jqlFixed, teamId);
        jqlOutstanding = withTeamFilter(jqlOutstanding, teamId);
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
        // fix releases are those after GA (prefix-filtered, shipped)
        const fixReleases = releasesAll.filter(r=> r.gaDate && r.gaDate > gaDate && r.gaDate <= win.end);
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
      return { month: m.month, leaked, fixedShipped: fixedShippedMonth, jql: leakedJql, jiraUrl: leakedJql ? jiraUrlForJql(leakedJql) : null };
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
      return { month: m.month, cameIn, fixedShipped: fixedShippedMonth, outstanding, jql: createdJql, jiraUrl: createdJql ? jiraUrlForJql(createdJql) : null, jqlResolved: resolvedJql, jiraUrlResolved: resolvedJql ? jiraUrlForJql(resolvedJql) : null };
    });
    trend = await runBatched(trendTasks, 6);
    for (const r of releasesAll.filter(r=> r.gaDate && r.gaDate <= win.end)) {
      if (!r.gaDate) continue;
      const m = r.gaDate.slice(0,7);
      if (monthsWindow.some(x=>x.month===m)) gaMarkers.push({ release: r.release, month: m, gaDate: r.gaDate });
    }
  }
  }

  // --- Releases (cohort cards) — only shipped (released:true), capped to maxCards, batched ---
  let releases = [];
  if (want('releases') || want('all')) {
  const maxCards = cfg.releaseCohort?.maxCards || 12;
  const today = new Date().toISOString().slice(0,10);
  // Only shipped NDB* with GA <= today and <= period end — no future releases
  const shippedReleases = releasesAll.filter(r => r.gaDate && r.gaDate <= win.end && r.gaDate <= today);
  const releaseSlice = shippedReleases.slice(-maxCards);
  const releaseTasks = releaseSlice.map(r => async () => {
    let leaked = 0; let fixedShipped = 0; let fixedInLocal = [];
    if (cfdCfiUnion) {
      const leakedJql = qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, r.release);
      const fixedJql = withTeamFilter(`(${leakedJql}) AND fixVersion in releasedVersions(${projectKey}) AND resolutiondate is not EMPTY`, teamId);
      const [l, f] = await Promise.all([safeCount(jira, leakedJql), safeCount(jira, fixedJql)]);
      leaked = l; fixedShipped = f;
      const fixReleases = releasesAll.filter(x=> x.gaDate && x.gaDate > r.gaDate && x.gaDate <= win.end).slice(0,5);
      const fixedInTasks = fixReleases.map(fr => async () => {
        const fjql = qualityLoopPeriod.jqlCohortFixedIn(cfdCfiUnion, r.release, fr.release);
        const cnt = await safeCount(jira, fjql);
        return cnt>0 ? { fixRelease: fr.release, gaDate: fr.gaDate, count: cnt, jql: fjql, jiraUrl: jiraUrlForJql(fjql) } : null;
      });
      const fixedInResults = await runBatched(fixedInTasks, 3);
      fixedInLocal = fixedInResults.filter(Boolean);
    }
    // Reuse tcmsService per-release QI for ledger
    let rQi = null; try { const tcms=require('./tcmsService'); if (tcms.fetchReleaseQI) rQi = await tcms.fetchReleaseQI(r.release); } catch {}
    return { release: r.release, gaDate: r.gaDate, qi: rQi, leaked, fixedShipped, fixedIn: fixedInLocal };
  });
  const releaseResults = await runBatched(releaseTasks, 4);
  releases.push(...releaseResults);
  }

  // --- Scorecard — batched ---
  const scorecardMonthKey = monthKeyFromWindow(win) || (win.end ? win.end.slice(0,7) : null);
  const scorecardEnd = win.end;
  let scorecard = [];
  if (want('scorecard') || want('all')) {
  const scorecardCfg = cfg.scorecard || [];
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
      // TCMS is source of truth for QI per tcmsService; no placeholder — null if unavailable
      const lastGa = gaInWindowForScorecard(win, releasesAll);
      if (lastGa) {
        try { const tcms=require('./tcmsService'); const team=getTeamById(teamId); const tcmsCfg=team?.tcms || cfg.tcms; value = await tcms.fetchReleaseQI(lastGa.release, tcmsCfg); } catch { value=null; }
        if (value == null) { value = null; breakdown = `${lastGa.release} GA ${lastGa.gaDate} — QI unavailable`; }
        else { breakdown = `${lastGa.release} GA ${lastGa.gaDate}`; jql = null; }
      } else { value = null; breakdown = row.breakdown || 'QI unavailable'; }
      jql = null;
      if (!breakdown) breakdown = lastGa ? `${lastGa.release} GA ${lastGa.gaDate}` : (row.breakdown || '');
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
    return { id: row.id, label: row.label, value, target: row.target || null, status, breakdown, jql, jiraUrl: jql ? jiraUrlForJql(jql) : null, prevValue: null /* prevValue null — no prev month JQL yet; compare via trend panel */, scope: 'month' };
  });
  scorecard = await runBatched(scorecardTasks, 6);
  } else { scorecard = []; }

  function gaInWindowForScorecard(w, all) {
    if (w.start) return all.filter(r=> r.gaDate && r.gaDate >= w.start && r.gaDate <= w.end).pop();
    return all.filter(r=> r.gaDate && r.gaDate <= w.end).pop();
  }

  // Invariants enforcement (qualityLoopConfig.json:invariants) — validates Top ≤ Total, escalated ≤ resolved, fixed ≤ leaked etc.
  // DONE WHEN 5: validateInvariants checks config invariants; gated strict throw for QA, otherwise warn
  (function validateInvariants({ stages, scorecard }, cfg, releaseParam) {
    const invariants = cfg.invariants || [];
    if (!invariants.length) return;
    // helper: resolve path like "scorecard[id=top_cfds].value" or "stages[id=oncall_th].breakdown.resolved" or "stages[id=back_in_product].fixedIn[].count"
    function getByPath(collection, path) {
      // path examples: scorecard[id=top_cfds].value
      // split collection and rest
      const m = path.match(/^(scorecard|stages)\[id=([^\]]+)\](.*)$/);
      if (!m) return null;
      const coll = m[1];
      const id = m[2];
      let rest = m[3] || ''; // e.g. ".value" or ".breakdown.resolved" or ".fixedIn[].count"
      const arr = coll === 'scorecard' ? scorecard : stages;
      const entry = (arr || []).find(x => x.id === id);
      if (!entry) return null;
      if (!rest) return entry;
      if (rest.startsWith('.')) rest = rest.slice(1);
      // handle fixedIn[].count sum
      if (rest === 'fixedIn[].count') {
        const list = entry.fixedIn || [];
        return list.reduce((s, f) => s + (Number(f.count) || 0), 0);
      }
      // dotted path: breakdown.resolved, value, fixedIn etc
      const parts = rest.split('.');
      let cur = entry;
      for (const p of parts) {
        if (p.endsWith('[]')) {
          const key = p.slice(0, -2);
          cur = cur[key];
          if (!Array.isArray(cur)) return null;
          // if remaining parts, sum?
          continue;
        }
        if (cur == null) return null;
        cur = cur[p];
      }
      return cur;
    }
    function evalCondition(cond) {
      if (!cond) return true;
      // simple "stages[id=became_cfd_cfi].value > 0"
      const cm = cond.match(/^(.+?)\s*(>|<|>=|<=|==|!=)\s*(.+)$/);
      if (!cm) return true;
      const leftPath = cm[1].trim();
      const op = cm[2];
      const rightRaw = cm[3].trim();
      const leftVal = getByPath({ stages, scorecard }, leftPath) ?? getByPath({ stages, scorecard }, leftPath);
      // leftVal already via helper, but we need to call again with proper parsing — handle condition left is same format as invariant left
      const lv = getByPath(null, leftPath) !== null ? getByPath(null, leftPath) : leftVal;
      // Actually getByPath needs collection; re-evaluate with helper that handles both
      // For simplicity, reuse getByPath with collection detection inside leftPath
      const l = (() => {
        const mm = leftPath.match(/^(scorecard|stages)\[id=([^\]]+)\](.*)$/);
        if (!mm) return Number(rightRaw);
        const coll = mm[1]; const id = mm[2]; let rest = mm[3] || '';
        if (rest.startsWith('.')) rest = rest.slice(1);
        const arr = coll === 'scorecard' ? scorecard : stages;
        const e = (arr||[]).find(x=>x.id===id);
        if (!e) return null;
        if (!rest) return e;
        const parts = rest.split('.');
        let cur=e; for(const pp of parts){ if(cur==null) return null; cur=cur[pp]; } return cur;
      })();
      const rv = Number(rightRaw);
      if (l == null) return true;
      switch(op){ case '>': return l > rv; case '<': return l < rv; case '>=': return l >= rv; case '<=': return l <= rv; case '==': return l == rv; case '!=': return l != rv; default: return true; }
    }
    for (const inv of invariants) {
      if (inv.scope === 'release' && !releaseParam) continue;
      if (inv.allowWhen && !evalCondition(inv.allowWhen)) continue;
      let leftVal, rightVal;
      // resolve left/right using getByPath helper (handle sumEq left as array sum)
      leftVal = getByPath(null, inv.left);
      // getByPath expects first arg not used, but we have closure; use helper that checks path prefix
      // Actually getByPath currently uses scorecard/stages from closure; call with dummy first param
      // For second call, we need to reimplement quickly
      const resolve = (path) => {
        const mm = path.match(/^(scorecard|stages)\[id=([^\]]+)\](.*)$/);
        if (!mm) return null;
        const coll = mm[1]; const id = mm[2]; let rest = mm[3] || '';
        if (rest.startsWith('.')) rest = rest.slice(1);
        const arr = coll === 'scorecard' ? scorecard : stages;
        const e = (arr||[]).find(x=>x.id===id);
        if (!e) return null;
        if (!rest) return e;
        if (rest === 'fixedIn[].count') {
          const list = e.fixedIn || [];
          return list.reduce((s,f)=>s+(Number(f.count)||0),0);
        }
        const parts=rest.split('.');
        let cur=e; for(const pp of parts){ if(cur==null) return null; cur=cur[pp]; } return cur;
      };
      leftVal = resolve(inv.left);
      rightVal = resolve(inv.right);
      if (leftVal == null || rightVal == null) continue;
      let ok = true;
      if (inv.check === 'lte') ok = Number(leftVal) <= Number(rightVal);
      else if (inv.check === 'sumEq') ok = Number(leftVal) === Number(rightVal);
      else continue;
      if (!ok) {
        const msg = `[qualityLoop invariants] ${inv.id} violated: ${inv.left}=${leftVal} vs ${inv.right}=${rightVal} — ${inv.description}`;
        if (process.env.QUALITY_LOOP_INVARIANT_STRICT === '1') throw new Error(msg);
        else console.warn(msg);
    }
  })({ stages, scorecard }, cfg, releaseParam);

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
