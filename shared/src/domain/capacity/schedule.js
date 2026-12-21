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

/**
 * Inc 6 — full schedule per item (spec §5.7)
 * For committed items: devStart/devFinish filled from allocationStart via daily capacity.
 * No-Commit → null schedule (all dates null). Zero-capacity days are skipped.
 * QA starts at codeComplete (same day per spec task “qaStart(=codeComplete)”).
 */
export function computeSchedules(items, members, release, half, opts = {}) {
  if (!items || !items.length || !release || !release.gates) return [];
  const allocStart = toDateKey(release.gates.allocationStart);
  const codeComplete = toDateKey(release.gates.codeComplete);
  const ship = toDateKey(release.gates.ship);
  if (!allocStart || !codeComplete) {
    return items.map((it) => ({
      id: it.id,
      devStart: null,
      devFinish: null,
      qaStart: null,
      qaFinish: null,
      fySplit: { half: half?.label || null, devDays: 0, qaDays: 0, inHalf: 0, spill: 0 },
      spillsToNextHalf: false,
    }));
  }

  // Build dev capacity map (Mon-Fri minus holidays/events, per member alloc)
  const devDayCaps = buildWorkingDayCapacityMap(members, allocStart, codeComplete, opts);
  const qaStartDate = codeComplete; // per spec task: qaStart (=codeComplete)
  const qaDayCaps = ship ? buildWorkingDayCapacityMap(members, qaStartDate, ship, opts) : [];

  // Determine commit map if provided, else assume all committed (caller should filter)
  const commitById = opts.commitById || null; // Map id -> {status, consumed}
  // Sort by priority for sequential fill
  const sorted = sortByPriority(items);
  const results = [];
  let dayIdx = 0;
  let carry = 0;
  let qaDayIdx = 0;
  let qaCarry = 0;

  // For half-boundary fySplit: need to attribute dev effort per day to which half
  const fyStartMonth = Number(opts.fyStartMonth ?? 8);
  const halfStart = half?.start ? toDateKey(half.start) : null;
  const halfEnd = half?.end ? toDateKey(half.end) : null;

  function halfTagFor(dateKey) {
    const d = parseUTC(dateKey);
    const m = d.getUTCMonth() + 1;
    let dist = m - fyStartMonth;
    if (dist < 0) dist += 12;
    return dist < 6 ? 'H1' : 'H2';
  }

  for (const it of sorted) {
    const isCommitted = commitById ? Boolean(commitById.get(it.id)?.consumed ?? commitById.get(it.id)?.committed) : true;
    // No-Commit → null schedule
    if (!isCommitted) {
      results.push({
        id: it.id,
        devStart: null,
        devFinish: null,
        qaStart: null,
        qaFinish: null,
        fySplit: { half: half?.label || null, devDays: 0, qaDays: 0, inHalf: 0, spill: 0 },
        spillsToNextHalf: false,
      });
      continue;
    }

    const effort = Number(it.effortDays ?? it.effort ?? 0);
    const qaEffort = Number(it.qaEffortDays ?? it.qaEffort ?? 0);

    // — dev schedule —
    let devStart = null;
    let devFinish = null;
    let devDaysInHalf = 0;
    let devSpill = 0;
    if (Number.isFinite(effort) && effort > 0) {
      let remaining = effort;
      // find start: current dayIdx where capacity remains
      // carry indicates we are mid-day on dayIdx
      if (devDayCaps.length === 0) {
        // zero-capacity window → null finish, no spill calc
        devStart = null;
        devFinish = null;
      } else {
        // skip zero-capacity days at start
        while (dayIdx < devDayCaps.length && devDayCaps[dayIdx].capacity <= 0) dayIdx++;
        if (dayIdx < devDayCaps.length) devStart = devDayCaps[dayIdx].date;
        // handle carry from previous item (leftover on same day)
        if (carry > 0 && dayIdx < devDayCaps.length) {
          const avail = carry;
          const take = Math.min(avail, remaining);
          // attribute take to half
          const d = devDayCaps[dayIdx].date;
          if (halfStart && halfEnd) {
            if (d >= halfStart && d <= halfEnd) devDaysInHalf += take; else devSpill += take;
          } else {
            const tag = halfTagFor(d);
            if (tag === 'H1') devDaysInHalf += take;
          }
          remaining -= take;
          carry -= take;
          if (remaining <= 1e-9) devFinish = devDayCaps[dayIdx].date;
          if (carry <= 1e-9) { dayIdx++; carry = 0; }
        }
        while (remaining > 1e-9 && dayIdx < devDayCaps.length) {
          const dc = devDayCaps[dayIdx].capacity;
          if (dc <= 0) { dayIdx++; continue; }
          if (!devStart) devStart = devDayCaps[dayIdx].date;
          const take = Math.min(dc, remaining);
          const d = devDayCaps[dayIdx].date;
          if (halfStart && halfEnd) {
            if (d >= halfStart && d <= halfEnd) devDaysInHalf += take; else devSpill += take;
          }
          remaining -= take;
          if (dc >= take + 1e-9 && remaining <= 1e-9) {
            // finished intra-day
            carry = dc - take;
            devFinish = d;
            break;
          } else if (remaining <= 1e-9) {
            devFinish = d;
            carry = 0;
            dayIdx++;
            break;
          } else {
            dayIdx++;
            carry = 0;
            devFinish = d; // will be overwritten if more days
          }
        }
        if (remaining > 1e-9) {
          // beyond CC → treat as spill beyond half + no finish
          devSpill += remaining;
          devFinish = null;
        }
        // if we finished exactly consuming full day, advance for next item
        if (carry === 0 && devFinish && dayIdx < devDayCaps.length && devDayCaps[dayIdx]?.date === devFinish) {
          dayIdx++;
        }
      }
    } else if (effort === 0) {
      devStart = allocStart;
      devFinish = allocStart;
    }

    // — QA schedule —
    let qaStart = null;
    let qaFinish = null;
    let qaDaysInHalf = 0;
    let qaSpill = 0;
    if (qaEffort > 0 && qaDayCaps.length) {
      qaStart = qaStartDate;
      let remaining = qaEffort;
      while (qaDayIdx < qaDayCaps.length && qaDayCaps[qaDayIdx].capacity <= 0) qaDayIdx++;
      if (qaCarry > 0 && qaDayIdx < qaDayCaps.length) {
        const avail = qaCarry;
        const take = Math.min(avail, remaining);
        const d = qaDayCaps[qaDayIdx].date;
        if (halfStart && halfEnd) {
          if (d >= halfStart && d <= halfEnd) qaDaysInHalf += take; else qaSpill += take;
        }
        remaining -= take;
        qaCarry -= take;
        if (remaining <= 1e-9) qaFinish = qaDayCaps[qaDayIdx].date;
        if (qaCarry <= 1e-9) { qaDayIdx++; qaCarry = 0; }
      }
      while (remaining > 1e-9 && qaDayIdx < qaDayCaps.length) {
        const dc = qaDayCaps[qaDayIdx].capacity;
        if (dc <= 0) { qaDayIdx++; continue; }
        const take = Math.min(dc, remaining);
        const d = qaDayCaps[qaDayIdx].date;
        if (halfStart && halfEnd) {
          if (d >= halfStart && d <= halfEnd) qaDaysInHalf += take; else qaSpill += take;
        }
        remaining -= take;
        if (dc >= take + 1e-9 && remaining <= 1e-9) {
          qaCarry = dc - take;
          qaFinish = d;
          break;
        } else if (remaining <= 1e-9) {
          qaFinish = d;
          qaDayIdx++;
          break;
        } else {
          qaFinish = d;
          qaDayIdx++;
        }
      }
      if (remaining > 1e-9) {
        qaSpill += remaining;
        // spill beyond ship: qaFinish stays as last available, but spill flagged
      }
      if (qaCarry === 0 && qaFinish && qaDayIdx < qaDayCaps.length && qaDayCaps[qaDayIdx]?.date === qaFinish) {
        qaDayIdx++;
      }
    } else if (qaEffort === 0) {
      // no QA effort → no QA bar
      qaStart = null;
      qaFinish = null;
    }

    const totalInHalf = Math.round((devDaysInHalf + qaDaysInHalf) * 10) / 10;
    const totalSpill = Math.round((devSpill + qaSpill) * 10) / 10;
    const spillsToNextHalf = totalSpill > 1e-9;

    results.push({
      id: it.id,
      devStart,
      devFinish,
      qaStart: qaEffort > 0 ? qaStart : null,
      qaFinish,
      fySplit: {
        half: half?.label || null,
        devDays: Math.round(devDaysInHalf * 10) / 10,
        qaDays: Math.round(qaDaysInHalf * 10) / 10,
        inHalf: totalInHalf,
        spill: totalSpill,
        H1: halfTagFor(devStart || allocStart) === 'H1' ? totalInHalf : 0,
        H2: 0,
      },
      spillsToNextHalf,
    });
  }

  const byId = new Map(results.map((r) => [r.id, r]));
  return items.map((it) => byId.get(it.id) || {
    id: it.id,
    devStart: null,
    devFinish: null,
    qaStart: null,
    qaFinish: null,
    fySplit: { half: half?.label || null, devDays: 0, qaDays: 0, inHalf: 0, spill: 0 },
    spillsToNextHalf: false,
  });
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
