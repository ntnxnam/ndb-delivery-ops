/**
 * commit — commit status per release (spec §5.6)
 * Pure, no I/O. 100% branch coverage target.
 *
 * Walk items sorted by priority (1=highest) with cumulative effort.
 * 1. kind=nonProject → Commit – Non-Project (does not consume BW, per §5.4)
 * 2. projectedFinish > codeComplete → No Commit – Code Complete After
 * 3. cum > devBW → No Commit – Exceeds Bandwidth
 * 4. QA cumulative > qaBW → No Commit – Exceeds QA Bandwidth
 * 5. else → Commit
 * No-Commit items do NOT consume bandwidth (cum rolls back).
 */

function toDateKey(d) {
  if (!d) return null;
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  const s = String(d).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return s;
}

function isAfter(a, b) {
  if (!a || !b) return false;
  return toDateKey(a) > toDateKey(b);
}

export const COMMIT_STATUS = {
  COMMIT: 'Commit',
  COMMIT_NON_PROJECT: 'Commit – Non-Project',
  NO_COMMIT_CC_AFTER: 'No Commit – Code Complete After',
  NO_COMMIT_BW: 'No Commit – Exceeds Bandwidth',
  NO_COMMIT_QA: 'No Commit – Exceeds QA Bandwidth',
};

export function determineCommitStatuses(items, ctx = {}) {
  const devBW = Number(ctx.devBW ?? ctx.devBandwidth ?? 0);
  const qaBW = Number(ctx.qaBW ?? ctx.qaBandwidth ?? 0);
  const codeComplete = ctx.codeComplete ? toDateKey(ctx.codeComplete) : null;

  if (!items || !items.length) return [];

  // stable sort by priority asc (1 highest), then id
  const sorted = items.slice().sort((a, b) => {
    const pa = Number(a.priority ?? 9999);
    const pb = Number(b.priority ?? 9999);
    if (pa !== pb) return pa - pb;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  let cum = 0;
  let qaCum = 0;
  const results = [];

  for (const it of sorted) {
    const effort = Number(it.effortDays ?? it.effort ?? 0);
    const qaEffort = Number(it.qaEffortDays ?? it.qaEffort ?? 0);
    const kind = it.kind || 'build';
    const projFinish = it.projectedFinish ? toDateKey(it.projectedFinish) : null;

    // 1. nonProject always commits, never consumes dev BW
    if (kind === 'nonProject') {
      results.push({
        id: it.id,
        priority: it.priority,
        status: COMMIT_STATUS.COMMIT_NON_PROJECT,
        reason: 'Non-project work (KTLO/unallocated) — always committed per §5.6',
        effortDays: effort,
        qaEffortDays: qaEffort,
        consumed: false,
      });
      // QA for nonProject still counts? Spec says qaEffort only vs qaBW; nonProject QA likely not, but we keep not consuming for honesty
      continue;
    }

    const tentativeCum = cum + (Number.isFinite(effort) ? effort : 0);
    const tentativeQaCum = qaCum + (Number.isFinite(qaEffort) ? qaEffort : 0);

    // 2. CC after — projectedFinish beyond codeComplete
    if (codeComplete && projFinish && isAfter(projFinish, codeComplete)) {
      results.push({
        id: it.id,
        priority: it.priority,
        status: COMMIT_STATUS.NO_COMMIT_CC_AFTER,
        reason: `Projected finish ${projFinish} after codeComplete ${codeComplete}`,
        effortDays: effort,
        qaEffortDays: qaEffort,
        consumed: false,
      });
      continue; // no consume
    }

    // 3. Exceeds dev bandwidth
    if (Number.isFinite(devBW) && devBW > 0 && tentativeCum > devBW + 1e-9) {
      results.push({
        id: it.id,
        priority: it.priority,
        status: COMMIT_STATUS.NO_COMMIT_BW,
        reason: `Cumulative ${tentativeCum.toFixed(1)} > devBW ${devBW.toFixed(1)}`,
        effortDays: effort,
        qaEffortDays: qaEffort,
        consumed: false,
      });
      continue;
    }

    // 4. Exceeds QA bandwidth (only if item has QA effort and qaBW defined)
    if (qaEffort > 0 && Number.isFinite(qaBW) && qaBW > 0 && tentativeQaCum > qaBW + 1e-9) {
      results.push({
        id: it.id,
        priority: it.priority,
        status: COMMIT_STATUS.NO_COMMIT_QA,
        reason: `QA cumulative ${tentativeQaCum.toFixed(1)} > qaBW ${qaBW.toFixed(1)}`,
        effortDays: effort,
        qaEffortDays: qaEffort,
        consumed: false,
      });
      continue;
    }

    // 5. Commit
    cum = tentativeCum;
    qaCum = tentativeQaCum;
    results.push({
      id: it.id,
      priority: it.priority,
      status: COMMIT_STATUS.COMMIT,
      reason: 'Fits within bandwidth and gates',
      effortDays: effort,
      qaEffortDays: qaEffort,
      consumed: true,
    });
  }

  return results;
}

export function summarizeCommit(results) {
  const committed = results.filter((r) => r.status === COMMIT_STATUS.COMMIT || r.status === COMMIT_STATUS.COMMIT_NON_PROJECT);
  const noCommit = results.filter((r) => r.status.startsWith('No Commit'));
  return {
    total: results.length,
    committedCount: committed.length,
    noCommitCount: noCommit.length,
    committedEffort: committed.reduce((s, r) => s + (Number(r.effortDays) || 0), 0),
    noCommitEffort: noCommit.reduce((s, r) => s + (Number(r.effortDays) || 0), 0),
  };
}
