/**
 * workDays — pure working-day calc (spec §5.1)
 * Browser-safe, no I/O. See shared/src/domain/README.md D41.
 *
 * workDays(start, end) = weekdays(start..end) − holidays − teamEvents (inclusive)
 * All dates are UTC YYYY-MM-DD; weekends Sat/Sun excluded.
 */

// ── date helpers ──────────────────────────────────────────────────────────

function toDateKey(d) {
  if (!d) return null;
  if (d instanceof Date) {
    if (isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
  }
  const s = String(d).slice(0, 10);
  // Validate YYYY-MM-DD
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const dt = new Date(s + 'T00:00:00Z');
  if (isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
}

function parseUTC(key) {
  return new Date(key + 'T00:00:00Z');
}

function isWeekday(dateKey) {
  const d = parseUTC(dateKey);
  const dow = d.getUTCDay(); // 0 Sun, 6 Sat
  return dow !== 0 && dow !== 6;
}

function enumerateKeys(startKey, endKey) {
  const out = [];
  const s = parseUTC(startKey);
  const e = parseUTC(endKey);
  if (s.getTime() > e.getTime()) return out;
  const cur = new Date(s);
  while (cur.getTime() <= e.getTime()) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

function buildHolidaySet(holidays) {
  const set = new Set();
  for (const h of holidays || []) {
    const k = toDateKey(h);
    if (k) set.add(k);
  }
  return set;
}

function buildEventSet(teamEvents) {
  const set = new Set();
  for (const ev of teamEvents || []) {
    if (!ev) continue;
    // teamEvents can be: string date, Date, {start,end}, {from,to}, DateRange, or array
    if (typeof ev === 'string' || ev instanceof Date) {
      const k = toDateKey(ev);
      if (k) set.add(k);
      continue;
    }
    if (Array.isArray(ev)) {
      for (const inner of ev) {
        const k = toDateKey(inner);
        if (k) set.add(k);
      }
      continue;
    }
    if (typeof ev === 'object') {
      const s = toDateKey(ev.start || ev.from || ev.startDate || ev.begin);
      const e = toDateKey(ev.end || ev.to || ev.endDate || ev.finish);
      if (s && e) {
        for (const k of enumerateKeys(s, e)) set.add(k);
      } else if (s) {
        set.add(s);
      }
    }
  }
  return set;
}

// ── public API ─────────────────────────────────────────────────────────

export function workDays(start, end, holidays = [], teamEvents = []) {
  const sKey = toDateKey(start);
  const eKey = toDateKey(end);
  if (!sKey || !eKey) return 0;
  const sTime = parseUTC(sKey).getTime();
  const eTime = parseUTC(eKey).getTime();
  if (sTime > eTime) return 0;

  const holidaySet = buildHolidaySet(holidays);
  const eventSet = buildEventSet(teamEvents);

  let count = 0;
  for (const k of enumerateKeys(sKey, eKey)) {
    if (!isWeekday(k)) continue;
    if (holidaySet.has(k)) continue;
    if (eventSet.has(k)) continue;
    count++;
  }
  return count;
}

export function workDaysWithBreakdown(start, end, holidays = [], teamEvents = []) {
  const sKey = toDateKey(start);
  const eKey = toDateKey(end);
  if (!sKey || !eKey) return { total: 0, weekdays: 0, holidayDays: 0, eventDays: 0, weekendDays: 0 };
  const holidaySet = buildHolidaySet(holidays);
  const eventSet = buildEventSet(teamEvents);
  let weekdays = 0;
  let holidayDays = 0;
  let eventDays = 0;
  let weekendDays = 0;
  for (const k of enumerateKeys(sKey, eKey)) {
    if (!isWeekday(k)) { weekendDays++; continue; }
    if (holidaySet.has(k)) { holidayDays++; continue; }
    if (eventSet.has(k)) { eventDays++; continue; }
    weekdays++;
  }
  return { total: weekdays, weekdays, holidayDays, eventDays, weekendDays };
}

export function isWorkingDay(date, holidays = [], teamEvents = []) {
  const k = toDateKey(date);
  if (!k) return false;
  if (!isWeekday(k)) return false;
  const h = buildHolidaySet(holidays);
  const e = buildEventSet(teamEvents);
  if (h.has(k)) return false;
  if (e.has(k)) return false;
  return true;
}

export function listWorkingDays(start, end, holidays = [], teamEvents = []) {
  const sKey = toDateKey(start);
  const eKey = toDateKey(end);
  if (!sKey || !eKey) return [];
  const holidaySet = buildHolidaySet(holidays);
  const eventSet = buildEventSet(teamEvents);
  const out = [];
  for (const k of enumerateKeys(sKey, eKey)) {
    if (!isWeekday(k)) continue;
    if (holidaySet.has(k)) continue;
    if (eventSet.has(k)) continue;
    out.push(k);
  }
  return out;
}

// re-export helpers for capacity.js usage
export const _helpers = { toDateKey, parseUTC, isWeekday, enumerateKeys, buildHolidaySet, buildEventSet };
