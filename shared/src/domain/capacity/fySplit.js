/**
 * fySplit — FY-half effort split per item (spec §5.7)
 * Pure, no I/O. Browser-safe.
 *
 * fySplit = item's effort-days that fall in each FY half (by consumed days).
 * FY half boundaries: fyStartMonth configurable (1=Jan, 8=Aug default).
 * H1 = fyStartMonth .. fyStartMonth+5, H2 = fyStartMonth+6 .. fyStartMonth+11.
 * We compute split by walking the daily capacity consumption.
 */

import { _helpers } from './workDays.js';
import { dailyCapacity } from './capacity.js';

const { toDateKey, parseUTC, enumerateKeys } = _helpers;

function fyHalfForDate(dateKey, fyStartMonth) {
  const d = parseUTC(dateKey);
  const m = d.getUTCMonth() + 1; // 1-12
  const start = Number(fyStartMonth) || 8;
  // normalize month distance from fyStart
  let dist = m - start;
  if (dist < 0) dist += 12;
  return dist < 6 ? 'H1' : 'H2';
}

function fyHalfRange(fyHalfLabel, fyStartMonth, yearHint) {
  // Returns {start,end} for the FY half that contains yearHint date's FY
  // Simplified: we don't compute FY year, just two 6-month windows around fyStartMonth.
  // For split calculation we only need to know boundary date, not FY label year.
  // So we compute boundary as the date 6 months after fyStartMonth.
  // Instead we provide helper to get half boundaries for a given reference halfStart/halfEnd.
  return null;
}

export function computeFySplitForItem(item, members, release, half, opts = {}) {
  // half: { start: 'YYYY-MM-DD', end: 'YYYY-MM-DD', label: 'FY27-H1' } or fyStartMonth config
  // We compute split by simulating schedule and attributing daily consumed effort to which half the date falls in.
  if (!item || !release || !release.gates) return { H1: 0, H2: 0, inHalf: 0, spill: 0 };

  const allocStart = toDateKey(release.gates.allocationStart);
  const codeComplete = toDateKey(release.gates.codeComplete);
  if (!allocStart || !codeComplete) return { H1: 0, H2: 0, inHalf: 0, spill: 0 };

  const fyStartMonth = Number(opts.fyStartMonth ?? 8);
  const halfStart = half?.start ? toDateKey(half.start) : null;
  const halfEnd = half?.end ? toDateKey(half.end) : null;

  const effort = Number(item.effortDays ?? item.effort ?? 0);
  if (!Number.isFinite(effort) || effort <= 0) return { H1: 0, H2: 0, inHalf: 0, spill: 0, label: half?.label || null };

  // Need to know where this item sits in priority order to compute its start offset
  // Caller should provide all items sorted; we compute prefixSum before this item
  // For standalone item split (without priority), we attribute its own effort from allocStart
  // Simplified: attribute effort from allocStart sequentially
  // If prefixEffort provided, shift window

  const prefixEffort = Number(opts.prefixEffort ?? 0);
  const totalEffortBefore = prefixEffort;

  // Build day capacity map from allocStart to codeComplete
  const allDays = [];
  for (const k of enumerateKeys(allocStart, codeComplete)) {
    const cap = dailyCapacity(members, k, opts);
    if (cap > 0) allDays.push({ date: k, cap });
  }

  // Walk to find start day for this item
  let consumedBefore = 0;
  let dayIdx = 0;
  let carry = 0;
  // fast-forward through prefix effort
  let remBefore = totalEffortBefore;
  if (remBefore > 0) {
    for (let i = 0; i < allDays.length && remBefore > 1e-9; i++) {
      const dc = allDays[i].cap;
      if (dc >= remBefore) {
        // item's prefix ends mid-day
        dayIdx = i;
        carry = dc - remBefore;
        remBefore = 0;
        break;
      } else {
        remBefore -= dc;
        dayIdx = i + 1;
        carry = 0;
      }
    }
    if (remBefore > 1e-9) {
      // prefix exceeds capacity → this item beyond CC (should not happen for committed)
      return { H1: 0, H2: 0, inHalf: 0, spill: effort, label: half?.label || null, beyondCC: true };
    }
  }

  // Now consume this item's effort, attributing per day
  let remaining = effort;
  let h1 = 0, h2 = 0, inHalf = 0, spill = 0;

  // handle carry on current day (partial day from prefix)
  if (carry > 0 && dayIdx < allDays.length) {
    const dcAvail = carry;
    const take = Math.min(dcAvail, remaining);
    const d = allDays[dayIdx].date;
    // attribute take to H1/H2 and inHalf/spill
    const halfTag = fyHalfForDate(d, fyStartMonth);
    if (halfTag === 'H1') h1 += take; else h2 += take;
    if (halfStart && halfEnd) {
      if (d >= halfStart && d <= halfEnd) inHalf += take; else spill += take;
    }
    remaining -= take;
    carry -= take;
    if (carry <= 1e-9) { dayIdx++; carry = 0; }
    // if still remaining and carry>0 (should not), loop will continue
  }

  while (remaining > 1e-9 && dayIdx < allDays.length) {
    const { date, cap } = allDays[dayIdx];
    const take = Math.min(cap, remaining);
    const halfTag = fyHalfForDate(date, fyStartMonth);
    if (halfTag === 'H1') h1 += take; else h2 += take;
    if (halfStart && halfEnd) {
      if (date >= halfStart && date <= halfEnd) inHalf += take; else spill += take;
    }
    remaining -= take;
    if (take >= cap - 1e-9) { dayIdx++; }
    else {
      // intra-day finish, carry for next item (not needed for split)
      break;
    }
  }

  if (remaining > 1e-9) {
    // spilled beyond CC
    spill += remaining;
  }

  return {
    H1: Math.round(h1 * 10) / 10,
    H2: Math.round(h2 * 10) / 10,
    inHalf: halfStart ? Math.round(inHalf * 10) / 10 : Math.round((h1 + h2) * 10) / 10,
    spill: Math.round(spill * 10) / 10,
    label: half?.label || null,
    beyondCC: remaining > 1e-9,
  };
}

export function computeFySplits(items, members, release, half, opts = {}) {
  // items must be in priority order; we compute prefixEffort cumulative for committed items
  const sorted = (items || []).slice().sort((a, b) => {
    const pa = Number(a.priority ?? 9999), pb = Number(b.priority ?? 9999);
    if (pa !== pb) return pa - pb;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  const results = [];
  let prefix = 0;
  for (const it of sorted) {
    const eff = Number(it.effortDays ?? it.effort ?? 0);
    const split = computeFySplitForItem({ ...it, effortDays: eff }, members, release, half, { ...opts, prefixEffort: prefix });
    results.push({ id: it.id, fySplit: split });
    // Only advance prefix if item is committed (caller indicates via it._committed or we assume all)
    // For pure math, we advance always; commit filtering done by caller
    const shouldConsume = opts.onlyCommitted ? Boolean(it._committed) : true;
    if (shouldConsume) prefix += eff;
  }
  const byId = new Map(results.map((r) => [r.id, r.fySplit]));
  // return in original order
  return (items || []).map((it) => ({ id: it.id, fySplit: byId.get(it.id) || { H1: 0, H2: 0, inHalf: 0, spill: 0 } }));
}

export { fyHalfForDate };
