/**
 * qualityLoopService — reuses kpiService, oncallDashboardV2 scope, oncallEscalationService, tcmsService, nutanixQuarters.
 * All JQL built via qualityLoopPeriod utils per plan (one source).
 */
const { getJira } = require('../utils/jiraClient');
const { getTeamById } = require('../utils/teamConfig');
const qualityLoopPeriod = require('../utils/qualityLoopPeriod');
const qualityLoopStore = require('../utils/qualityLoopStore');
const {
  loadConfig, loadReleases, jiraBaseUrl, jiraUrlForJql,
  getTeamScopedKpiBase, buildCfdCfiUnionBase, buildTopUnionBase, getOncallBase, getTechHelpBase, getOncallThUnionBase,
  safeCount, safeSumField, sub, runBatched, monthKeyFromWindow, computeStatus, toMonthList,
  qualityLoopCache,
} = require('./qualityLoopShared');
const { buildScorecard, scorecardMonthKey: scorecardMonthKeyFor } = require('./qualityLoopScorecard');
const { buildConfluenceStorage } = require('./qualityLoopConfluence');

function clearCache() { qualityLoopCache.clear(); }


const n = (v) => (v == null ? 'an unavailable number of' : String(v));
const missed = (stage) => (stage?.target && (stage.status === 'monitoring' || stage.status === 'off_track')
  ? `, above the target of ${stage.target.value}` : '');

function buildStoryLine({ window, stages, releaseParam }) {
  const byId = (id) => stages.find(s => s.id === id);
  const shipped = byId('shipped');
  const field = byId('field');
  const became = byId('became_cfd_cfi');
  const critical = byId('critical');
  const fixed = byId('back_in_product');
  const qi = shipped?.breakdown?.qi;
  if (releaseParam) {
    const rel = shipped?.breakdown?.releases?.[0];
    const fixedIn = fixed?.fixedIn?.length ? ` in ${fixed.fixedIn.map(f => f.fixRelease).join(', ')}` : '';
    return `${releaseParam} shipped${rel?.gaDate ? ` on ${rel.gaDate}` : ''}${qi != null ? ` at ${qi}% QI` : ''}. `
      + `${n(became?.value)} issues leaked to the field; ${n(fixed?.breakdown?.fixedShipped)} are fixed and shipped${fixedIn}; `
      + `${n(fixed?.breakdown?.outstanding)} still open, ${n(critical?.value)} of them critical.`;
  }
  const parts = [];
  if (shipped) {
    const latest = shipped.breakdown?.latestRelease;
    parts.push(shipped.value
      ? `${window.label}: ${shipped.value === 1 ? latest : `${shipped.value} releases`} shipped${latest && qi != null ? ` (${latest} at ${qi}% QI)` : ''}`
      : `${window.label}: no release shipped`);
  }
  if (field) {
    parts.push(field.breakdown?.source === 'salesforce'
      ? `Customers opened ${n(field.value)} support cases${missed(field)}`
      : `${n(field.value)} customer cases are linked to product defects`);
  }
  if (became) parts.push(`${n(became.value)} OnCalls became CFDs or CFIs`);
  if (critical) parts.push(`${n(critical.value)} critical items are open${missed(critical)}`);
  if (fixed) parts.push(`${n(fixed.breakdown?.fixedShipped)} fixes shipped and ${n(fixed.breakdown?.outstanding)} remain open`);
  return parts.join('. ') + '.';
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
  const oncallThUnion = getOncallThUnionBase(teamId) || [oncallBase, thBase].filter(Boolean).join(' OR ');

  const productCfg = cfg.products?.[teamId] || {};
  const projectKey = (() => {
    try { const team = getTeamById(teamId); if (team?.projectKey) return team.projectKey; } catch { /* fall through to config */ }
    return (productCfg.jiraProjectsForVersions || [])[0];
  })();
  const qiByRelease = async (names) => {
    const tcms = require('./tcmsService');
    const { getTcmsQiForRelease } = require('../utils/teamConfig');
    const teamTcmsCfg = (() => { try { const t = getTeamById(teamId); return t?.tcms || null; } catch { return null; } })();
    const out = {};
    await runBatched(names.map(n => async () => {
      let qi = null;
      try { const r = await tcms.fetchReleaseQI(n, teamTcmsCfg); if (r && r.qi != null) qi = r.qi; } catch {}
      if (qi == null) { const fb = getTcmsQiForRelease(teamId, n); if (fb != null) qi = fb; }
      out[n] = qi;
    }), 4);
    return out;
  };

  // --- Stage computations ---
  const stages = [];
  const needStages = want('stages') || want('all');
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
    // Overall lists every shipped release; QI is looked up for the latest few only.
    const qiTargets = gaInWindow.slice(-6).map(r => r.release);
    const qiMap = qiTargets.length ? await qiByRelease(qiTargets) : {};
    const latest = gaInWindow[gaInWindow.length - 1] || null;
    const qi = latest ? (qiMap[latest.release] ?? null) : null;
    const value = gaInWindow.length;
    stages.push({
      id: 'shipped',
      label: stageCfg?.label || 'Shipped',
      value,
      target: stageCfg?.target || null,
      status: computeStatus(value, stageCfg?.target, band),
      breakdown: {
        gaCount: value,
        releases: gaInWindow.map(r => ({ release: r.release, gaDate: r.gaDate, qi: qiMap[r.release] ?? null })),
        latestRelease: latest?.release || null,
        qi,
        qiAvailable: qi != null,
      },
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
    let linkedJql = null; let linkedCount = null;
    if (cfdCfiUnion) {
      if (releaseParam) {
        linkedJql = qualityLoopPeriod.jqlLeakedByRelease(cfdCfiUnion, releaseParam);
        // for release scope, further filter by window if not overall
        if (win.start) linkedJql = `(${linkedJql}) AND created >= "${win.start}" AND created <= "${win.end}"`;
        else linkedJql = `(${linkedJql}) AND created <= "${win.end}"`;
      } else {
        linkedJql = qualityLoopPeriod.jqlForPeriodCreated(cfdCfiUnion, win);
      }
      linkedCount = await safeSumField(jira, linkedJql, cfg.fields?.salesforceCaseCount);
    }
    // The support-case target applies to the Salesforce month-end count only, not the linked-case sum.
    const useManual = manualValue != null && !releaseParam;
    const value = useManual ? Number(manualValue) : linkedCount;
    const target = useManual ? (stageCfg?.target || null) : null;
    const status = computeStatus(value, target, band);
    const jql = linkedJql;
    stages.push({
      id: 'field',
      label: useManual ? (stageCfg?.label || 'Field cases') : (stageCfg?.linkedLabel || 'Cases linked to defects'),
      value,
      target,
      status,
      breakdown: { linkedCases: linkedCount, manualValue: useManual ? Number(manualValue) : null, source: useManual ? 'salesforce' : 'linked', salesforceUrl: cfg.salesforceDashboardUrl },
      jql,
      jiraUrl: jql ? jiraUrlForJql(jql) : null,
      prevValue: null,
    });
  }

  // OnCall + TH stage
  {
    const stageCfg = cfg.stages.find(s => s.id === 'oncall_th');
    let jqlOpen = null; let jqlCreated = null; let jqlResolved = null;
    let open = null; let created = null; let resolved = null;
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
    let jql = null; let value = null;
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
    const oncallThResolved = stages.find(s=>s.id==='oncall_th')?.breakdown?.resolved ?? null;
    const conversionRate = value != null && oncallThResolved ? Math.round((value / oncallThResolved) * 100) : null;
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
    let jql = null; let value = null;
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
    let topCfd = null; let topCfi = null;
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
    let fixedShipped = null; let outstanding = null;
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
    for (const b of burned) {
      const delta = b ? sub(b.leaked, b.fixedShipped) : null;
      open = open == null || delta == null ? null : Math.max(0, open + delta);
      burndown.push({ ...(b || {}), open });
    }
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
  const cardQi = await qiByRelease(releaseSlice.map(r => r.release));
  const releaseTasks = releaseSlice.map(r => async () => {
    let leaked = null; let fixedShipped = null; let fixedInLocal = [];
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
    return { release: r.release, gaDate: r.gaDate, qi: cardQi[r.release] ?? null, leaked, fixedShipped, fixedIn: fixedInLocal };
  });
  const releaseResults = await runBatched(releaseTasks, 4);
  releases.push(...releaseResults.filter(Boolean));
  }

  // --- Scorecard (month-level) ---
  const scorecardMonthKey = scorecardMonthKeyFor(win);
  let scorecard = [];
  let scorecardMeta = { monthKey: scorecardMonthKey, monthLabel: null };
  if (want('scorecard') || want('all')) {
    const built = await buildScorecard({ jira, cfg, teamId, win, releasesAll, band, cfdCfiUnion, qiByRelease });
    scorecard = built.scorecard;
    scorecardMeta = { monthKey: built.monthKey, monthLabel: built.monthLabel, monthEnd: built.monthEnd };
  }


  // Sectioned calls are merged client-side: only emit keys for sections computed here.
  const result = {
    window: win,
    highlights: qualityLoopStore.getHighlight(scorecardMonthKey),
    salesforce: { dashboardUrl: cfg.salesforceDashboardUrl, monthKey: scorecardMonthKey, manual: qualityLoopStore.getManual(scorecardMonthKey) },
    config: {
      monitoringBandPct: band,
      salesforceDashboardUrl: cfg.salesforceDashboardUrl,
      jiraBaseUrl: jiraBaseUrl(),
      productDisplayName: productCfg.displayName || teamId.toUpperCase(),
    },
    ...(releaseParam ? { release: releaseParam } : {}),
  };
  if (needStages) {
    result.stages = stages;
    result.storyLine = buildStoryLine({ window: win, stages, releaseParam });
    if (releaseParam) result.fixedIn = stages.find(s => s.id === 'back_in_product')?.fixedIn || [];
  }
  if (trend) { result.trend = trend; result.gaMarkers = gaMarkers; }
  if (burndown) result.burndown = burndown;
  if (want('releases') || want('all')) result.releases = releases;
  if (want('scorecard') || want('all')) { result.scorecard = scorecard; result.scorecardMonth = scorecardMeta; }
  qualityLoopCache.set(cacheKey, { at: Date.now(), data: result });
  return result;
}

module.exports = { getQualityLoop, buildConfluenceStorage, clearCache, loadConfig, loadReleases, jiraUrlForJql };
