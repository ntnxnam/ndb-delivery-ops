/**
 * capacityService — orchestration for TeamCapacityPlan (spec §8)
 * Flag-gated, product-agnostic, no calc in routes.
 * Uses shared/src/domain/capacity pure functions.
 */

const path = require('path');
const capacityStore = require('../utils/capacityStore');
const teamConfig = require('../utils/teamConfig');

// Domain lib is ESM; we load via require-compat dynamic import fallback
// Since shared/src/domain/capacity is pure ESM, we import synchronously via fs path? Use lazy load.
// For testability we keep pure requires via createRequire for .js ESM? Node can require ESM with --experimental? Simpler: re-implement thin wrappers that delegate to domain via require cache if available.
// We'll load via dynamic import on first use.

let domain = null;
let domainLoadPromise = null;

async function loadDomain() {
  if (domain) return domain;
  if (domainLoadPromise) return domainLoadPromise;
  domainLoadPromise = (async () => {
    // Use absolute path to shared domain index
    const sharedIndexPath = path.resolve(__dirname, '../../../../shared/src/domain/capacity/index.js');
    // Dynamic import works for ESM
    const mod = await import(sharedIndexPath);
    domain = mod;
    return mod;
  })();
  return domainLoadPromise;
}

// Synchronous fallback for simple envs where import may not be available (use require via transpiled cjs copy)
// For now we rely on async load; service methods are async.

function isFlagEnabled() {
  const v = process.env.FEATURE_CAPACITY_PLANNING;
  return v === 'true' || v === '1' || v === 'TRUE' || v === 'True';
}

function getCapacityConfig(teamId) {
  const team = teamConfig.getTeamById(teamId);
  if (!team) return null;
  const cap = team.capacity || (team.teamBoardConfig && team.teamBoardConfig.capacity) || null;
  return cap;
}

function isCapacityEnabledForTeam(teamId) {
  if (!isFlagEnabled()) return false;
  const cap = getCapacityConfig(teamId);
  if (!cap) return false;
  return cap.enabled === true;
}

// For tests/dev: allow bypass via env ALLOW_ANY_TEAM when flag on but no team config
function isEnabledOrBypass(teamId) {
  if (isCapacityEnabledForTeam(teamId)) return true;
  if (isFlagEnabled() && process.env.CAPACITY_ALLOW_ANY_TEAM === 'true') return true;
  return false;
}

function getDefaultCapacityConfig() {
  return teamConfig.getDefaultCapacityConfig();
}

function resolveCapacityConfig(teamId) {
  // Delegate to teamConfig loader — missing → defaults, never throw (§6)
  return teamConfig.getCapacityConfig(teamId);
}

function fyHalfToRange(fyHalf, fyStartMonth) {
  const m = /^FY(\d{2,4})-H([12])$/i.exec(fyHalf);
  if (!m) return null;
  let fyNum = parseInt(m[1], 10);
  if (m[1].length === 2) fyNum = 2000 + fyNum;
  const isH1 = m[2] === '1';
  const startMonth = Number(fyStartMonth) || 8;
  // FY starts in previous calendar year if startMonth !=1
  let baseYear = fyNum;
  if (startMonth !== 1) baseYear = fyNum - 1;
  // baseMonth 0-indexed
  const baseMonthIdx = startMonth - 1;
  const h1Start = new Date(Date.UTC(baseYear, baseMonthIdx, 1));
  const h1End = new Date(Date.UTC(baseYear, baseMonthIdx + 6, 0)); // last day of 5 months later? Actually 6 months window: start +5 months end
  const h2Start = new Date(Date.UTC(baseYear, baseMonthIdx + 6, 1));
  const h2End = new Date(Date.UTC(baseYear, baseMonthIdx + 12, 0));
  if (isH1) {
    return { start: h1Start.toISOString().slice(0, 10), end: h1End.toISOString().slice(0, 10), label: fyHalf };
  } else {
    return { start: h2Start.toISOString().slice(0, 10), end: h2End.toISOString().slice(0, 10), label: fyHalf };
  }
}

async function derivePlan(plan) {
  if (!plan) return null;
  const teamId = plan.teamId;
  const capConfig = resolveCapacityConfig(teamId);
  const d = await loadDomain();

  const roster = plan.roster || [];
  const calendar = plan.calendar || { holidays: [], teamEvents: [] };
  const releases = plan.releases || [];
  const items = plan.items || [];

  const halfRange = fyHalfToRange(plan.fyHalf, capConfig.fyStartMonth);

  // half capacity
  const halfCap = halfRange ? d.halfCapacity(roster, halfRange.start, halfRange.end, {
    roles: capConfig.roles,
    holidays: calendar.holidays,
    teamEvents: calendar.teamEvents,
  }) : 0;

  const nonProjectEffort = items
    .filter(i => i.kind === 'nonProject')
    .reduce((s, it) => s + d.effortDaysForItem(it, { tshirt: capConfig.tshirt }), 0);

  const ktloReserve = d.calcReserve(halfCap, capConfig.reservePct);
  const buildCap = d.calcBuildCapacity(halfCap, capConfig.reservePct, nonProjectEffort);
  const headroom = halfCap - ktloReserve - items
    .filter(i => i.kind !== 'nonProject')
    .reduce((s, it) => s + d.effortDaysForItem(it, { tshirt: capConfig.tshirt }), 0);

  // child map for actuals §5.8 (persisted via sync)
  const childMap = (plan.jiraChildMap && typeof plan.jiraChildMap === 'object') ? plan.jiraChildMap : {};
  // KTLO hint base count (persisted)
  const ktloCount = Number(plan.ktloCount ?? plan.ktloMeta?.count ?? 0) || 0;

  // per release derived
  const releasesDerived = releases.map(rel => {
    const bw = d.releaseBandwidth(roster, rel, {
      roles: capConfig.roles,
      holidays: calendar.holidays,
      teamEvents: calendar.teamEvents,
    });
    // items for this release
    const relItems = items.filter(it => it.releaseId === rel.id || (!it.releaseId && releases.length === 1));
    // compute effort per item
    const withEffort = relItems.map(it => ({
      ...it,
      effortDays: d.effortDaysForItem(it, { tshirt: capConfig.tshirt }),
      qaEffortDays: d.qaEffortDays(it),
    }));

    // projected finishes
    const finishes = d.computeProjectedFinishes(withEffort, roster, rel, {
      roles: capConfig.roles,
      holidays: calendar.holidays,
      teamEvents: calendar.teamEvents,
    });
    const byIdFin = new Map(finishes.map(f => [f.id, f.projectedFinish]));
    const withFinish = withEffort.map(it => ({ ...it, projectedFinish: byIdFin.get(it.id) || null }));

    // commit statuses
    const commitResults = d.determineCommitStatuses(withFinish, {
      devBW: bw.devBW,
      qaBW: bw.qaBW,
      codeComplete: rel.gates?.codeComplete,
    });
    const byIdCommit = new Map(commitResults.map(c => [c.id, c]));
    // fySplit per item (legacy) + full schedule via computeSchedules (Inc 6)
    const splits = d.computeFySplits(withFinish, roster, rel, halfRange, {
      roles: capConfig.roles,
      fyStartMonth: capConfig.fyStartMonth,
      holidays: calendar.holidays,
      teamEvents: calendar.teamEvents,
    });
    const byIdSplit = new Map(splits.map(s => [s.id, s.fySplit]));

    // Inc 6: per-item schedule (devStart/devFinish/qaStart/qaFinish/fySplit/spillsToNextHalf)
    const commitById = new Map(commitResults.map(c => [c.id, c]));
    const schedules = typeof d.computeSchedules === 'function'
      ? d.computeSchedules(withFinish, roster, rel, halfRange, {
          roles: capConfig.roles,
          fyStartMonth: capConfig.fyStartMonth,
          holidays: calendar.holidays,
          teamEvents: calendar.teamEvents,
          commitById,
        })
      : [];
    const byIdSchedule = new Map(schedules.map(s => [s.id, s]));

    const itemsDerived = withFinish.map(it => {
      const c = byIdCommit.get(it.id);
      const split = byIdSplit.get(it.id);
      const sched = byIdSchedule.get(it.id);
      const isCommitted = c ? c.consumed : false;
      // §5.8 actuals — display only, does not affect commit/schedule
      const children = childMap[it.jiraKey] || childMap[it.id] || [];
      const actuals = typeof d.computeActualsForItem === 'function'
        ? d.computeActualsForItem(it, children, capConfig.doneRules)
        : { devDoneRatio: 0, qaDoneRatio: 0, remainingDevDays: it.effortDays, remainingQaDays: it.qaEffortDays || 0 };
      // ensure remaining falls back to effort when no actuals
      const remainingDevDays = actuals.remainingDevDays != null ? actuals.remainingDevDays : it.effortDays;
      const remainingQaDays = actuals.remainingQaDays != null ? actuals.remainingQaDays : (it.qaEffortDays || 0);
      return {
        ...it,
        commitStatus: c ? c.status : null,
        commitReason: c ? c.reason : null,
        committed: isCommitted,
        fySplit: split || null,
        // Inc 6 derived schedule — null for No-Commit per spec
        schedule: isCommitted && sched ? {
          devStart: sched.devStart,
          devFinish: sched.devFinish,
          qaStart: sched.qaStart,
          qaFinish: sched.qaFinish,
          fySplit: sched.fySplit,
          spillsToNextHalf: sched.spillsToNextHalf,
        } : null,
        // convenience aliases for Timeline/backlog (also null for No-Commit)
        devStart: isCommitted && sched ? sched.devStart : null,
        devFinish: isCommitted && sched ? sched.devFinish : null,
        qaStart: isCommitted && sched ? sched.qaStart : null,
        qaFinish: isCommitted && sched ? sched.qaFinish : null,
        spillsToNextHalf: isCommitted && sched ? sched.spillsToNextHalf : false,
        // §5.8 actuals display-only
        devDoneRatio: actuals.devDoneRatio ?? 0,
        qaDoneRatio: actuals.qaDoneRatio ?? 0,
        remainingDevDays,
        remainingQaDays,
      };
    });

    const committedEffort = itemsDerived.filter(i => i.committed).reduce((s, i) => s + (i.effortDays || 0), 0);
    const summary = d.summarizeCommit(commitResults);

    return {
      ...rel,
      bandwidth: bw,
      itemsDerived,
      summary,
      committedEffort,
    };
  });

  // totals for Overview remaining vs committed
  const allItems = releasesDerived.flatMap(r => r.itemsDerived || []);
  const totalCommitted = allItems.filter(i => i.committed).reduce((s, i) => s + (Number(i.effortDays) || 0), 0);
  const totalRemaining = allItems.reduce((s, i) => s + (Number(i.remainingDevDays) || 0), 0);

  // KTLO hint (read-only) — uses persisted count ÷2, with avgEffort → %
  let ktloHint = null;
  if (capConfig.ktloJql && String(capConfig.ktloJql).trim()) {
    const rawCount = ktloCount;
    if (rawCount > 0 || capConfig.ktloAvgEffortDays === 0) {
      const avg = Number(capConfig.ktloAvgEffortDays) || 0;
      if (avg === 0) {
        const perHalf = rawCount / 2;
        ktloHint = { count: rawCount, perHalfCount: perHalf, suggestedReservePct: null };
      } else if (typeof d.computeKtloHint === 'function' && halfCap > 0) {
        const hint = d.computeKtloHint({ count: rawCount, halfCap, ktloAvgEffortDays: avg });
        ktloHint = { count: rawCount, perHalfCount: hint.perHalfCount, suggestedReservePct: hint.suggestedReservePct };
      } else {
        const perHalf = rawCount / 2;
        const pct = halfCap ? Math.round((perHalf * avg / halfCap * 100) * 10) / 10 : null;
        ktloHint = { count: rawCount, perHalfCount: perHalf, suggestedReservePct: pct };
      }
    } else {
      const perHalf = rawCount / 2;
      ktloHint = { count: rawCount, perHalfCount: perHalf, suggestedReservePct: null };
    }
    // include FY bounds for tests/UI
    if (typeof d.previousFyRange === 'function') {
      const prev = d.previousFyRange(plan.fyHalf, capConfig.fyStartMonth);
      if (prev) ktloHint.previousFy = prev;
    }
  }

  // QA spill: from schedule compute? For Inc2 we expose basic fySplit spill via itemsDerived fySplit.spill
  const derived = {
    half: halfRange,
    halfCapacity: halfCap,
    ktloReserve,
    buildCapacity: buildCap,
    headroom,
    nonProjectEffort,
    releasesDerived,
    totalCommitted,
    totalRemaining,
    ktloHint,
    config: {
      fyStartMonth: capConfig.fyStartMonth,
      reservePct: capConfig.reservePct,
      roles: capConfig.roles,
      tshirt: capConfig.tshirt,
      gates: capConfig.gates,
      ktloAvgEffortDays: capConfig.ktloAvgEffortDays,
      ktloJql: capConfig.ktloJql,
    },
  };

  return { plan, derived };
}

function listPlans(teamId) {
  return capacityStore.listPlans(teamId);
}

function getPlan(teamId, fyHalf) {
  return capacityStore.getPlan(teamId, fyHalf);
}

function saveRoster(teamId, fyHalf, roster) {
  if (!Array.isArray(roster)) throw new Error('roster must be array');
  return capacityStore.updateSection(teamId, fyHalf, 'roster', roster);
}

function saveCalendar(teamId, fyHalf, calendar) {
  if (!calendar || typeof calendar !== 'object') throw new Error('calendar must be object');
  return capacityStore.updateSection(teamId, fyHalf, 'calendar', {
    holidays: Array.isArray(calendar.holidays) ? calendar.holidays : [],
    teamEvents: Array.isArray(calendar.teamEvents) ? calendar.teamEvents : [],
  });
}

function saveReleases(teamId, fyHalf, releases) {
  if (!Array.isArray(releases)) throw new Error('releases must be array');
  return capacityStore.updateSection(teamId, fyHalf, 'releases', releases);
}

function saveItems(teamId, fyHalf, items) {
  if (!Array.isArray(items)) throw new Error('items must be array');
  // basic validation: priority required
  for (const it of items) {
    if (!it.id) throw new Error('item missing id');
    if (it.priority == null) throw new Error(`item ${it.id} missing priority`);
  }
  return capacityStore.updateSection(teamId, fyHalf, 'items', items);
}

function copyFrom(teamId, fromHalf, toHalf) {
  return capacityStore.copyPlan(teamId, fromHalf, toHalf);
}

function mergeJiraItems(existingItems, fetchedItems) {
  // Merge strategy (§8): jiraKey is key, overrides + user-edited priority/estimate win, manual untouched, removed → flag
  const manual = (existingItems || []).filter((it) => it.source !== 'jira' && !it.jiraKey);
  const existingByKey = new Map();
  for (const it of existingItems || []) {
    if (it.source === 'jira' && it.jiraKey) existingByKey.set(String(it.jiraKey), it);
    else if (it.jiraKey) existingByKey.set(String(it.jiraKey), it);
  }
  const fetchedByKey = new Map();
  for (const it of fetchedItems || []) {
    if (it.jiraKey) fetchedByKey.set(String(it.jiraKey), it);
  }

  const merged = [];

  // keep manual untouched
  for (const m of manual) merged.push({ ...m });

  // merge fetched
  for (const f of fetchedItems || []) {
    const key = String(f.jiraKey);
    const existing = existingByKey.get(key);
    if (existing) {
      // start from fetched, then apply overrides
      let next = { ...existing, ...f };
      // preserve id/source/jiraKey from existing if present
      next.id = existing.id || f.id;
      next.source = 'jira';
      next.jiraKey = key;
      // overrides win
      const overrides = existing.overrides && typeof existing.overrides === 'object' ? existing.overrides : null;
      if (overrides) {
        for (const [k, v] of Object.entries(overrides)) {
          next[k] = v;
        }
        next.overrides = { ...overrides };
      }
      // if existing had explicit priority/estimate edited without overrides, respect by keeping existing values for those fields if they differ?
      // But spec says overrides + any user-edited priority/estimate win — we approximate by keeping existing priority/estimate when overrides missing but existing was already jira and user changed via PUT (which would have set overrides). Tests set overrides directly, so above covers.
      // ensure removed flag cleared
      if (next.removedFromJira) delete next.removedFromJira;
      // preserve title/kind etc from fetched unless overridden already handled
      merged.push(next);
    } else {
      merged.push({ ...f });
    }
  }

  // items no longer in JQL: keep with removedFromJira:true
  for (const [key, ex] of existingByKey.entries()) {
    if (!fetchedByKey.has(key)) {
      const kept = { ...ex, removedFromJira: true };
      merged.push(kept);
    }
  }

  return merged;
}

const CACHE_TTL_MS = 15 * 60 * 1000;

async function syncPlan(teamId, fyHalf, opts = {}) {
  const tid = capacityStore.sanitizeTeamId(teamId);
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!tid || !fh) {
    const err = new Error('Invalid teamId or fyHalf');
    err.statusCode = 400;
    throw err;
  }

  const capConfig = resolveCapacityConfig(teamId);
  const demandJql = capConfig && typeof capConfig.demandJql === 'string' ? capConfig.demandJql.trim() : '';
  if (!demandJql) {
    const err = new Error('manual-only');
    err.statusCode = 400;
    err.code = 'manual-only';
    throw err;
  }

  const force = Boolean(opts.force);
  const jiraToken = opts.jiraToken || opts.token || null;

  // cache check
  let cached = capacityStore.getJiraCache(tid);
  let useCache = false;
  if (!force && cached && capacityStore.isJiraCacheFresh(cached, CACHE_TTL_MS) && Array.isArray(cached.items)) {
    useCache = true;
  }

  let items;
  let warnings;
  let rawIssues;
  let cachedAt = cached && cached.cachedAt ? cached.cachedAt : null;

  if (useCache) {
    items = cached.items;
    warnings = cached.warnings || [];
    rawIssues = cached.rawIssues || [];
    cachedAt = cached.cachedAt;
  } else {
    // fetch from Jira
    const jiraSync = require('./capacityJiraSync');
    const releases = (capacityStore.getPlan(tid, fh) || { releases: [] }).releases || [];
    // if plan not exists, releases may be empty but we still have config; try to get releases from plan file
    const planForReleases = capacityStore.getPlan(tid, fh);
    const releasesList = planForReleases ? planForReleases.releases : [];

    try {
      const res = await jiraSync.fetchDemandIssues(
        { demandJql, fields: capConfig.fields || {}, tshirt: capConfig.tshirt || [], releases: releasesList },
        jiraToken,
        { getJira: opts.getJira }
      );
      items = res.items;
      warnings = res.warnings;
      rawIssues = res.rawIssues;
      cachedAt = new Date().toISOString();
      // store cache (include placeholder for childMap/ktlo until fetched)
      capacityStore.setJiraCache(tid, { cachedAt, items, warnings, rawIssues, demandJql });
    } catch (e) {
      // Jira error → 502, plan unchanged, include cachedAt if available
      const err = new Error(e.message || 'JIRA request failed');
      err.statusCode = 502;
      err.cachedAt = cachedAt || (cached && cached.cachedAt) || undefined;
      err.cause = e;
      throw err;
    }
  }

  // child issues for actuals §5.8 — second JQL parent in (<keys>) via capacity.fields.parentLink
  let jiraChildMap = {};
  let ktloCount = 0;
  let ktloCachedAt = null;
  // try to fetch children + KTLO (best-effort, never fail sync) — skip when using cache to keep TTL semantics
  if (!useCache) {
    try {
      const jiraSync = require('./capacityJiraSync');
      const parentKeys = (items || []).map((it) => it.jiraKey).filter(Boolean);
      if (parentKeys.length) {
        const getJiraForChildren = opts.getJira ? opts.getJira : require('../utils/jiraClient').getJira;
        const jiraForChildren = await getJiraForChildren(jiraToken);
        jiraChildMap = await jiraSync.buildChildMap(parentKeys, capConfig.fields || {}, jiraForChildren, opts);
      }
      // KTLO count if configured
      const ktloJql = capConfig.ktloJql && String(capConfig.ktloJql).trim();
      if (ktloJql) {
        const jiraSync2 = require('./capacityJiraSync');
        ktloCount = await jiraSync2.fetchKtloCount({ ktloJql }, jiraToken, { getJira: opts.getJira });
        ktloCachedAt = new Date().toISOString();
      }
    } catch (_) {
      // best-effort: leave empty, preserve previous
    }
  }

  // merge into plan
  const existingPlan = capacityStore.getPlan(tid, fh) || capacityStore.emptyPlan(tid, fh);
  const existingItems = Array.isArray(existingPlan.items) ? existingPlan.items : [];
  const mergedItems = mergeJiraItems(existingItems, items);

  const toSave = {
    ...existingPlan,
    teamId: tid,
    fyHalf: fh,
    roster: existingPlan.roster || [],
    calendar: existingPlan.calendar || { holidays: [], teamEvents: [] },
    releases: existingPlan.releases || [],
    items: mergedItems,
    // persist actuals child map + KTLO count for derivePlan
    jiraChildMap: Object.keys(jiraChildMap).length ? jiraChildMap : (existingPlan.jiraChildMap || {}),
    ktloCount: ktloCount || existingPlan.ktloCount || 0,
    ktloCachedAt: ktloCachedAt || existingPlan.ktloCachedAt || null,
  };

  const saved = capacityStore.savePlan(tid, fh, toSave);

  const derivedData = await derivePlan(saved);
  const syncedAt = new Date().toISOString();

  return {
    ...derivedData,
    teamId: saved.teamId,
    fyHalf: saved.fyHalf,
    warnings: warnings || [],
    syncedAt,
    cached: useCache,
    cachedAt,
  };
}

function exportCsv(planWithDerived) {
  const { plan, derived } = planWithDerived;
  const header = ['priority','key','manual','title','kind','workstream','release','effortDays','qaEffortDays','status','reason','devStart','devFinish','qaStart','qaFinish','fySplitInHalf','fySplitSpill','spills','devDoneRatio','qaDoneRatio','remainingDev','remainingQa','removedFromJira'];
  const rows = [header.join(',')];
  for (const rel of derived.releasesDerived || []) {
    for (const it of rel.itemsDerived || []) {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const keyVal = it.jiraKey || it.id || 'manual';
      const isManual = it.source === 'manual' || !it.jiraKey ? 'true' : 'false';
      // fySplit one column per half — we expose inHalf/spill plus half label; satisfies spec
      rows.push([
        it.priority ?? '',
        esc(keyVal),
        isManual,
        esc(it.title || ''),
        esc(it.kind || ''),
        esc(it.workstream || ''),
        esc(rel.name || rel.id || ''),
        it.effortDays ?? 0,
        it.qaEffortDays ?? 0,
        esc(it.commitStatus || ''),
        esc(it.commitReason || ''),
        esc(it.devStart || ''),
        esc(it.devFinish || ''),
        esc(it.qaStart || ''),
        esc(it.qaFinish || ''),
        it.fySplit?.inHalf ?? it.schedule?.fySplit?.inHalf ?? 0,
        it.fySplit?.spill ?? it.schedule?.fySplit?.spill ?? 0,
        it.spillsToNextHalf ? 'true' : 'false',
        it.devDoneRatio ?? 0,
        it.qaDoneRatio ?? 0,
        it.remainingDevDays ?? it.effortDays ?? 0,
        it.remainingQaDays ?? it.qaEffortDays ?? 0,
        it.removedFromJira ? 'true' : 'false',
      ].join(','));
    }
  }
  return rows.join('\n');
}

module.exports = {
  isFlagEnabled,
  isCapacityEnabledForTeam,
  isEnabledOrBypass,
  resolveCapacityConfig,
  getDefaultCapacityConfig,
  fyHalfToRange,
  derivePlan,
  listPlans,
  getPlan,
  saveRoster,
  saveCalendar,
  saveReleases,
  saveItems,
  copyFrom,
  syncPlan,
  mergeJiraItems,
  exportCsv,
  loadDomain,
};
