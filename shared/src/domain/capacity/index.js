/**
 * capacity — domain calc index (spec §5)
 * Single source of truth for all capacity math.
 * Pure, no I/O, browser-safe.
 *
 * Files (one per §5 section):
 *  workDays  §5.1 — weekdays minus holidays/events
 *  capacity  §5.2–5.4 — member/team bandwidth, half cap, reserve, buildCap, dailyCapacity
 *  effort    §5.5 — tshirt & detailed effort
 *  commit    §5.6 — commit status (100% branch coverage)
 *  schedule  §5.7 — projectedFinish & QA spill
 *  fySplit   §5.7 — FY-half split
 *
 * Guardrail: no fs/path/http imports — unit-tested golden cases must match workbook ±0.5d.
 * UX note: every number should show tooltip breakdown (traceable to §5) — UI in Inc 4+ will use these helpers.
 */

export * from './workDays.js';
export * from './capacity.js';
export * from './effort.js';
export * from './commit.js';
export * from './schedule.js';
export * from './fyHalf.js';

// Convenience re-exports with explicit names for consumer clarity
export { workDays, workDaysWithBreakdown, isWorkingDay, listWorkingDays } from './workDays.js';
export {
  memberCapacity,
  teamBandwidth,
  releaseBandwidth,
  halfCapacity,
  calcReserve,
  calcBuildCapacity,
  dailyCapacity,
  normalizeRolePct,
} from './capacity.js';
export { effortDaysForItem, qaEffortDays, normalizeTshirt, DEFAULT_TSHIRT } from './effort.js';
export { determineCommitStatuses, COMMIT_STATUS, summarizeCommit } from './commit.js';
export { computeProjectedFinishes, computeQaSchedule, computeSchedules, buildWorkingDayCapacityMap } from './schedule.js';
export { computeFySplitForItem, computeFySplits } from './fySplit.js';
export { fyHalfForDate, fyHalfRange, listFyHalves } from './fyHalf.js';
