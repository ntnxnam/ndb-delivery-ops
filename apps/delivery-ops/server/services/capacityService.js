/**
 * capacityService — orchestration for TeamCapacityPlan (spec §8)
 * Flag-gated, product-agnostic, no calc in routes.
 * Uses shared/src/domain/capacity pure functions.
 */

const path = require('path');
const capacityStore = require('../utils/capacityStore');
const { getTeamById } = require('../utils/teamConfig');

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
  const team = getTeamById(teamId);
  if (!team) return null;
  // per spec: teamBoardConfig.capacity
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
  return {
    enabled: false,
    fyStartMonth: 8,
    roles: [
      { key: 'SWE', label: 'SWE', pct: 0.8, kind: 'dev' },
      { key: 'TL', label: 'TL', pct: 0.4, kind: 'dev' },
      { key: 'QA', label: 'QA', pct: 0.8, kind: 'qa' },
    ],
    tshirt: [
      { size: 'XS', minWeeks: 0, maxWeeks: 1 },
      { size: 'S', minWeeks: 1, maxWeeks: 3 },
      { size: 'M', minWeeks: 3, maxWeeks: 5 },
      { size: 'L', minWeeks: 5, maxWeeks: 8 },
      { size: 'XL', minWeeks: 8, maxWeeks: 13 },
      { size: 'XXL', minWeeks: 13, maxWeeks: 26 },
      { size: 'XXXL', minWeeks: 26, maxWeeks: 52 },
    ],
    gates: [
      { key: 'allocationStart', label: 'EC' },
      { key: 'commitGate', label: 'CG' },
      { key: 'codeComplete', label: 'CC' },
      { key: 'ship', label: 'PG' },
    ],
    reservePct: 20,
    demandJql: '',
    fields: {},
    ktloJql: '',
    doneRules: { dev: [{ statuses: ['Closed'] }], qa: [{ statuses: ['Closed'] }] },
    workstreams: [],
  };
}

function resolveCapacityConfig(teamId) {
  const def = getDefaultCapacityConfig();
  const cap = getCapacityConfig(teamId);
  if (!cap) return def;
  return {
    enabled: cap.enabled === true,
    fyStartMonth: Number.isFinite(cap.fyStartMonth) ? cap.fyStartMonth : def.fyStartMonth,
    roles: Array.isArray(cap.roles) && cap.roles.length ? cap.roles : def.roles,
    tshirt: Array.isArray(cap.tshirt) && cap.tshirt.length ? cap.tshirt : def.tshirt,
    gates: Array.isArray(cap.gates) && cap.gates.length ? cap.gates : def.gates,
    reservePct: Number.isFinite(cap.reservePct) ? cap.reservePct : def.reservePct,
    demandJql: typeof cap.demandJql === 'string' ? cap.demandJql : def.demandJql,
    fields: cap.fields && typeof cap.fields === 'object' ? cap.fields : def.fields,
    ktloJql: typeof cap.ktloJql === 'string' ? cap.ktloJql : def.ktloJql,
    doneRules: cap.doneRules || def.doneRules,
    workstreams: Array.isArray(cap.workstreams) ? cap.workstreams : def.workstreams,
  };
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
    // fySplit per item
    const splits = d.computeFySplits(withFinish, roster, rel, halfRange, {
      roles: capConfig.roles,
      fyStartMonth: capConfig.fyStartMonth,
      holidays: calendar.holidays,
      teamEvents: calendar.teamEvents,
    });
    const byIdSplit = new Map(splits.map(s => [s.id, s.fySplit]));

    const itemsDerived = withFinish.map(it => {
      const c = byIdCommit.get(it.id);
      const split = byIdSplit.get(it.id);
      return {
        ...it,
        commitStatus: c ? c.status : null,
        commitReason: c ? c.reason : null,
        committed: c ? c.consumed : false,
        fySplit: split || null,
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

  // QA spill: from schedule compute? For Inc2 we expose basic fySplit spill via itemsDerived fySplit.spill
  const derived = {
    half: halfRange,
    halfCapacity: halfCap,
    ktloReserve,
    buildCapacity: buildCap,
    headroom,
    nonProjectEffort,
    releasesDerived,
    config: {
      fyStartMonth: capConfig.fyStartMonth,
      reservePct: capConfig.reservePct,
      roles: capConfig.roles,
      tshirt: capConfig.tshirt,
      gates: capConfig.gates,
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

function exportCsv(planWithDerived) {
  const { plan, derived } = planWithDerived;
  const rows = [];
  rows.push(['teamId', 'fyHalf', 'releaseId', 'releaseName', 'itemId', 'title', 'kind', 'priority', 'effortDays', 'qaEffortDays', 'commitStatus', 'projectedFinish', 'fySplitInHalf', 'fySplitSpill'].join(','));
  for (const rel of derived.releasesDerived || []) {
    for (const it of rel.itemsDerived || []) {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      rows.push([
        esc(plan.teamId),
        esc(plan.fyHalf),
        esc(rel.id),
        esc(rel.name),
        esc(it.id),
        esc(it.title || ''),
        esc(it.kind || ''),
        it.priority ?? '',
        it.effortDays ?? 0,
        it.qaEffortDays ?? 0,
        esc(it.commitStatus || ''),
        esc(it.projectedFinish || ''),
        it.fySplit?.inHalf ?? 0,
        it.fySplit?.spill ?? 0,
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
  exportCsv,
  loadDomain,
};
