/**
 * schedule — projected finish via daily capacity (spec §5.7)
 * Pure, no I/O. Browser-safe.
 *
 * Daily team dev capacity d(t) = Σ member daily cap on date t.
 * Committed items fill capacity in priority order from allocationStart.
 * An item's finish date is the day its cumulative effort is covered.
 * QA effort scheduled from codeComplete and may spill into next half.
 */

import { workDays, listWorkingDays, _helpers } from './workDays.js';
import { dailyCapacity } from './capacity.js';

const { toDateKey, parseUTC, enumerateKeys } = _helpers;

function sortByPriority(items) {
  return (items || []).slice().sort((a, b) => {
    const pa = Number(a.priority ?? 9999);
    const pb = Number(b.priority ?? 9999);
    if (pa !== pb) return pa - pb;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

export function buildWorkingDayCapacityMap(members, start, end, opts = {}) {
  const s = toDateKey(start);
  const e = toDateKey(end);
  if (!s || !e) return [];
  const holidays = opts.holidays || opts.calendar?.holidays || [];
  const teamEvents = opts.teamEvents || opts.calendar?.teamEvents || [];
  const working = listWorkingDays(s, e, holidays, teamEvents);
  const map = [];
  for (const d of working) {
    const cap = dailyCapacity(members, d, opts);
    map.push({ date: d, capacity: cap });
  }
  return map;
}

export function computeProjectedFinishes(items, members, release, opts = {}) {
  if (!items || !items.length || !release || !release.gates) return [];

  const allocStart = toDateKey(release.gates.allocationStart);
  const codeComplete = toDateKey(release.gates.codeComplete);
  if (!allocStart || !codeComplete) return items.map((it) => ({ id: it.id, projectedFinish: null }));

  const dayCaps = buildWorkingDayCapacityMap(members, allocStart, codeComplete, opts);
  // if no working days, no finish
  if (!dayCaps.length || dayCaps.every((d) => d.capacity <= 0)) {
    return items.map((it) => ({ id: it.id, projectedFinish: null }));
  }

  const sorted = sortByPriority(items);
  const results = [];
  let dayIdx = 0;
  let carry = 0; // remaining capacity on current day after previous item

  // For UX honesty: if item already marked nonProject, it still gets a finish but not counted for bandwidth
  // We schedule all items in priority order; caller can filter by commit status later

  for (const it of sorted) {
    let effort = Number(it.effortDays ?? it.effort ?? 0);
    if (!Number.isFinite(effort) || effort <= 0) {
      results.push({ id: it.id, projectedFinish: allocStart, effortDays: 0 });
      continue;
    }

    // available capacity on current day includes carry
    let remaining = effort;
    let finishDate = null;

    // if carry >0 from previous day, use it first
    if (carry > 0) {
      // carry is leftover capacity on current dayIdx day
      if (carry >= remaining) {
        carry -= remaining;
        remaining = 0;
        finishDate = dayCaps[dayIdx]?.date || null;
      } else {
        remaining -= carry;
        carry = 0;
        dayIdx++;
      }
    }

    while (remaining > 1e-9 && dayIdx < dayCaps.length) {
      const dc = dayCaps[dayIdx].capacity;
      if (dc <= 0) { dayIdx++; continue; }
      if (dc >= remaining) {
        // finishes intra-day
        carry = dc - remaining;
        remaining = 0;
        finishDate = dayCaps[dayIdx].date;
        // carry stays for next item on same day
        break;
      } else {
        remaining -= dc;
        dayIdx++;
        carry = 0;
      }
    }

    // if effort exceeds total remaining capacity, finish is beyond CC (null or last day + spill)
    if (remaining > 1e-9) {
      // not enough capacity before CC
      finishDate = null; // signals beyond CC; commit logic will mark No Commit – Exceeds
      // Alternative: spill date beyond CC for fySplit honesty — caller can compute spill
      results.push({ id: it.id, projectedFinish: null, effortDays: effort, spilledEffort: remaining });
    } else {
      results.push({ id: it.id, projectedFinish: finishDate, effortDays: effort });
    }

    // if we consumed exactly a day's capacity (carry==0), move to next day for next item
    if (carry === 0 && finishDate && dayIdx < dayCaps.length && dayCaps[dayIdx]?.date === finishDate) {
      // we finished exactly at end of day, next item starts next day
      // But we keep dayIdx at current; if carry==0, next iteration will move to next day when needed
      // To avoid reusing same day with 0, advance
      if (remaining === 0 && carry === 0) {
        // check if we used full day
        // dayIdx currently points to finished day; next item should start next day if carry==0
        // But if we have remaining capacity logic above, we need to advance
        // We advance only if we fully consumed current day
        const used = dayCaps[dayIdx].capacity - (carry || 0);
        if (used >= dayCaps[dayIdx].capacity - 1e-9) {
          dayIdx++;
          carry = 0;
        }
      }
    }
  }

  // return in original input order for convenience
  const byId = new Map(results.map((r) => [r.id, r]));
  return items.map((it) => byId.get(it.id) || { id: it.id, projectedFinish: null });
}

export function computeQaSchedule(items, members, release, opts = {}) {
  const cc = toDateKey(release?.gates?.codeComplete);
  const ship = toDateKey(release?.gates?.ship);
  if (!cc || !ship || !items || !items.length) return [];

  // QA starts day after CC inclusive? Spec: QA from codeComplete to ship, starts after CC
  const qaStart = enumerateKeys(cc, ship).length > 1
    ? (() => { const d = parseUTC(cc); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0,10); })()
    : cc;

  const dayCaps = buildWorkingDayCapacityMap(members, qaStart, ship, { ...opts, roles: opts.roles || opts.roleConfig }); // caller should pass QA-filtered members via opts
  // But dailyCapacity already respects rolePct; if members are QA-only, it's QA capacity. If mixed, need to filter.
  // For honesty, we accept pre-filtered QA members.

  const sorted = sortByPriority(items.filter((it) => Number(it.qaEffortDays ?? it.qaEffort ?? 0) > 0));
  const results = [];
  let dayIdx = 0;
  let carry = 0;

  for (const it of sorted) {
    let effort = Number(it.qaEffortDays ?? it.qaEffort ?? 0);
    if (!Number.isFinite(effort) || effort <= 0) continue;
    let remaining = effort;
    let finishDate = null;

    if (carry > 0) {
      if (carry >= remaining) { carry -= remaining; remaining = 0; finishDate = dayCaps[dayIdx]?.date || null; }
      else { remaining -= carry; carry = 0; dayIdx++; }
    }

    while (remaining > 1e-9 && dayIdx < dayCaps.length) {
      const dc = dayCaps[dayIdx].capacity;
      if (dc <= 0) { dayIdx++; continue; }
      if (dc >= remaining) { carry = dc - remaining; remaining = 0; finishDate = dayCaps[dayIdx].date; break; }
      else { remaining -= dc; dayIdx++; carry = 0; }
    }

    const spills = remaining > 1e-9;
    results.push({
      id: it.id,
      qaProjectedFinish: finishDate,
      qaEffortDays: effort,
      qaSpills: spills,
      qaSpilledDays: spills ? remaining : 0,
    });
    if (carry === 0 && finishDate) {
      const cur = dayCaps[dayIdx];
      if (cur && cur.date === finishDate && cur.capacity - (carry||0) <= 1e-9) { dayIdx++; }
    }
  }

  const byId = new Map(results.map((r) => [r.id, r]));
  return items.map((it) => byId.get(it.id) || { id: it.id, qaProjectedFinish: null, qaEffortDays: Number(it.qaEffortDays||0), qaSpills: false });
}
