/**
 * Release Quality — 9-row month-end scorecard (mirrors the "Monthly Update" Confluence page).
 * Always month-level: the selected month, or the last closed month inside the selected window.
 */
const qualityLoopPeriod = require('../utils/qualityLoopPeriod');
const qualityLoopStore = require('../utils/qualityLoopStore');
const { linkedIntoJql } = require('./oncallConfigResolve');
const {
  jiraUrlForJql, getTeamScopedKpiBase, getOncallBase, getTechHelpBase,
  safeCount, safeSumField, runBatched, computeStatus,
} = require('./qualityLoopShared');

function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function scorecardMonthKey(win, asOf = new Date()) {
  if (win.period === 'month' && win.value) return win.value;
  const lastClosed = shiftMonth(`${asOf.getFullYear()}-${String(asOf.getMonth() + 1).padStart(2, '0')}`, -1);
  const windowEndMonth = win.end.slice(0, 7);
  return windowEndMonth < lastClosed ? windowEndMonth : lastClosed;
}

function unionOf(teamId, names) {
  return names.map(n => getTeamScopedKpiBase(teamId, n)).filter(Boolean).join(' OR ') || null;
}

async function computeRow(row, ctx, monthWin) {
  const { jira, cfg, teamId, cfdCfiUnion, releasesAll, qiByRelease } = ctx;
  const openAtEnd = (base) => (base ? qualityLoopPeriod.jqlForPeriodOpenAtEnd(base, monthWin) : null);

  if (row.id === 'support_cases') {
    const manual = qualityLoopStore.getManual(monthWin.value);
    const linkedJql = cfdCfiUnion ? qualityLoopPeriod.jqlForPeriodCreated(cfdCfiUnion, monthWin) : null;
    const linked = await safeSumField(jira, linkedJql, cfg.fields?.salesforceCaseCount);
    const hasManual = manual?.value != null;
    return {
      value: hasManual ? Number(manual.value) : linked,
      target: hasManual ? row.target : null,
      jql: linkedJql,
      breakdown: hasManual
        ? `Salesforce month-end · ${linked ?? '—'} linked to defects`
        : `Month-end count not recorded yet · showing cases linked to defects`,
    };
  }
  if (row.id === 'tech_help' || row.id === 'oncall') {
    const base = row.id === 'tech_help' ? getTechHelpBase(teamId) : getOncallBase(teamId);
    const jql = openAtEnd(base);
    const [open, resolved] = await Promise.all([
      safeCount(jira, jql),
      safeCount(jira, base ? qualityLoopPeriod.jqlForPeriodResolved(base, monthWin) : null),
    ]);
    return { value: open, jql, breakdown: `Resolved ${resolved ?? '—'} · unresolved ${open ?? '—'}` };
  }
  if (row.id === 'last_release_qi') {
    const last = releasesAll.filter(r => r.released && r.gaDate <= monthWin.end).pop();
    if (!last) return { value: null, jql: null, breakdown: 'No release shipped yet', unavailableReason: 'No release shipped' };
    const qi = (await qiByRelease([last.release]))[last.release] ?? null;
    return {
      value: qi,
      jql: null,
      breakdown: `${last.release} · GA ${last.gaDate}`,
      unavailableReason: qi == null ? 'QI not available in TCMS' : null,
    };
  }
  if (row.id === 'field_escalations') {
    const oncallCreated = qualityLoopPeriod.jqlForPeriodCreated(getOncallBase(teamId), monthWin);
    const jql = cfdCfiUnion ? linkedIntoJql(oncallCreated, cfdCfiUnion) : null;
    return { value: await safeCount(jira, jql), jql, breakdown: row.breakdown || '' };
  }
  const jql = openAtEnd(unionOf(teamId, row.kpiRefs || []));
  return { value: await safeCount(jira, jql), jql, breakdown: row.breakdown || '' };
}

async function buildScorecard(ctx) {
  const monthKey = scorecardMonthKey(ctx.win);
  const monthWin = qualityLoopPeriod.resolvePeriodWindow('month', monthKey);
  const prevWin = qualityLoopPeriod.resolvePeriodWindow('month', shiftMonth(monthKey, -1));
  const rows = ctx.cfg.scorecard || [];
  const tasks = rows.map(row => async () => {
    const [cur, prev] = await Promise.all([computeRow(row, ctx, monthWin), computeRow(row, ctx, prevWin)]);
    const target = cur.target !== undefined ? cur.target : (row.target || null);
    return {
      id: row.id,
      label: row.label,
      unit: row.unit || '',
      value: cur.value,
      target,
      status: computeStatus(cur.value, target, ctx.band),
      unavailableReason: cur.value == null ? (cur.unavailableReason || 'JIRA query failed') : null,
      breakdown: cur.breakdown,
      jql: cur.jql,
      jiraUrl: cur.jql ? jiraUrlForJql(cur.jql) : null,
      prevValue: prev.value,
      scope: 'month',
    };
  });
  const scorecard = (await runBatched(tasks, 4)).filter(Boolean);
  return { scorecard, monthKey, monthLabel: monthWin.label, monthEnd: monthWin.end };
}

module.exports = { buildScorecard, scorecardMonthKey, shiftMonth };
