/**
 * ktlo — suggested reserve hint (spec §5.4 history hint)
 * Pure, no I/O. Counts KTLO issues closed in previous FY ÷2 × avgEffort → %
 */

import { fyHalfRange } from './fyHalf.js';

/**
 * Previous FY range for a given fyHalf label.
 * FY27 starts Aug 2026; previous FY is Aug 2025–Jul 2026.
 */
export function previousFyRange(fyHalf, fyStartMonth) {
  const m = /^FY(\d{2,4})-H([12])$/i.exec(String(fyHalf || '').trim());
  if (!m) return null;
  let fyNum = parseInt(m[1], 10);
  if (m[1].length === 2) fyNum = 2000 + fyNum;
  const startMonth = Number(fyStartMonth) || 8;
  let baseYear = fyNum;
  if (startMonth !== 1) baseYear = fyNum - 1;
  // current FY start
  const prevFyStartYear = baseYear - 1;
  const prevFyEndYear = baseYear;
  // build dates: prev FY start = prevFyStartYear/fyStartMonth/01, end = previous day of next FY start
  const s = new Date(Date.UTC(prevFyStartYear, startMonth - 1, 1));
  const e = new Date(Date.UTC(prevFyEndYear, startMonth - 1, 0)); // last day before fyStartMonth
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { start: fmt(s), end: fmt(e), label: `FY${String(fyNum - 1).slice(-2)}` };
}

export function computeKtloHint({ count, halfCap, ktloAvgEffortDays }) {
  const c = Number(count) || 0;
  const perHalfCount = c / 2;
  if (!ktloAvgEffortDays || Number(ktloAvgEffortDays) === 0) {
    return { perHalfCount, suggestedReservePct: null, count };
  }
  const avg = Number(ktloAvgEffortDays) || 0;
  if (!halfCap || halfCap <= 0 || avg <= 0) {
    return { perHalfCount, suggestedReservePct: null, count };
  }
  const pct = (perHalfCount * avg / halfCap) * 100;
  return {
    perHalfCount,
    suggestedReservePct: Math.round(pct * 10) / 10,
    count,
  };
}
