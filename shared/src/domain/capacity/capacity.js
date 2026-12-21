/**
 * capacity — member/team bandwidth & half capacity (spec §5.2–5.4)
 * Pure, no I/O. Browser-safe.
 */

import { workDays, _helpers } from './workDays.js';

const { toDateKey, parseUTC } = _helpers;

const DEFAULT_ROLE_PCT = {
  SWE: 0.8,
  TL: 0.4,
  QA: 0.8,
};

// Normalize rolePct map: { SWE:0.8, TL:0.4 } or [{key,pct}] or undefined → map
export function normalizeRolePct(rolesOrMap) {
  if (!rolesOrMap) return { ...DEFAULT_ROLE_PCT };
  if (Array.isArray(rolesOrMap)) {
    const m = {};
    for (const r of rolesOrMap) {
      if (!r || !r.key) continue;
      const pct = Number(r.pct);
      if (!Number.isFinite(pct)) continue;
      m[r.key] = pct;
    }
    return { ...DEFAULT_ROLE_PCT, ...m };
  }
  if (typeof rolesOrMap === 'object') {
    const m = {};
    for (const [k, v] of Object.entries(rolesOrMap)) {
      const n = Number(v);
      if (Number.isFinite(n)) m[k] = n;
    }
    return { ...DEFAULT_ROLE_PCT, ...m };
  }
  return { ...DEFAULT_ROLE_PCT };
}

function clampRangeToMember(startKey, endKey, member) {
  let s = startKey;
  let e = endKey;
  if (member.startDate) {
    const mS = toDateKey(member.startDate);
    if (mS && mS > s) s = mS;
  }
  if (member.endDate) {
    const mE = toDateKey(member.endDate);
    if (mE && mE < e) e = mE;
  }
  if (!s || !e) return null;
  if (parseUTC(s).getTime() > parseUTC(e).getTime()) return null;
  return { start: s, end: e };
}

function timeOffDaysForRange(member, rangeStart, rangeEnd, holidays, teamEvents) {
  if (!member.timeOff || !member.timeOff.length) return 0;
  let total = 0;
  for (const t of member.timeOff) {
    if (!t) continue;
    let tS, tE;
    if (typeof t === 'string' || t instanceof Date) {
      tS = toDateKey(t);
      tE = tS;
    } else {
      tS = toDateKey(t.start || t.from || t.startDate || t.begin);
      tE = toDateKey(t.end || t.to || t.endDate || t.finish) || tS;
    }
    if (!tS) continue;
    if (!tE) tE = tS;
    // intersect with range
    const iS = tS > rangeStart ? tS : rangeStart;
    const iE = tE < rangeEnd ? tE : rangeEnd;
    if (parseUTC(iS).getTime() > parseUTC(iE).getTime()) continue;
    // only count working days within intersection (weekdays minus holidays/events)
    total += workDays(iS, iE, holidays, teamEvents);
  }
  return total;
}

export function memberCapacity(member, start, end, opts = {}) {
  if (!member || !start || !end) return 0;
  const sKey = toDateKey(start);
  const eKey = toDateKey(end);
  if (!sKey || !eKey) return 0;
  if (parseUTC(sKey).getTime() > parseUTC(eKey).getTime()) return 0;

  const holidays = opts.holidays || opts.calendar?.holidays || [];
  const teamEvents = opts.teamEvents || opts.calendar?.teamEvents || [];
  const rolePctMap = normalizeRolePct(opts.rolePct || opts.roles);
  const roleKey = member.role || 'SWE';
  const rp = rolePctMap[roleKey] ?? DEFAULT_ROLE_PCT[roleKey] ?? 0.8;

  const clamped = clampRangeToMember(sKey, eKey, member);
  if (!clamped) return 0;

  const allocPct = Number(member.allocationPct ?? 100);
  if (!Number.isFinite(allocPct) || allocPct <= 0) return 0;
  const allocFrac = allocPct / 100;

  const wd = workDays(clamped.start, clamped.end, holidays, teamEvents);
  const off = timeOffDaysForRange(member, clamped.start, clamped.end, holidays, teamEvents);
  const netDays = Math.max(0, wd - off);
  return netDays * rp * allocFrac;
}

function filterByRoleKind(members, kind, roleConfig) {
  if (!members || !members.length) return [];
  if (!kind) return members.slice();
  // roleConfig: array of {key,label,pct,kind}
  if (Array.isArray(roleConfig)) {
    const kindByKey = {};
    for (const r of roleConfig) kindByKey[r.key] = r.kind;
    return members.filter((m) => {
      const k = kindByKey[m.role];
      if (k) return k === kind;
      // fallback defaults: QA role -> qa, others dev
      if (m.role === 'QA') return kind === 'qa';
      return kind === 'dev';
    });
  }
  // string kind fallback
  if (kind === 'dev') return members.filter((m) => m.role !== 'QA');
  if (kind === 'qa') return members.filter((m) => m.role === 'QA');
  return members.slice();
}

export function teamBandwidth(members, start, end, opts = {}) {
  const list = members || [];
  let sum = 0;
  for (const m of list) sum += memberCapacity(m, start, end, opts);
  return sum;
}

// spec §5.3 per-release bandwidth
export function releaseBandwidth(members, release, opts = {}) {
  if (!release || !release.gates) return { devBW: 0, totalBW: 0, qaBW: 0 };
  const allocStart = release.gates.allocationStart;
  const codeComplete = release.gates.codeComplete;
  const ship = release.gates.ship;
  const roles = opts.roles || opts.roleConfig || null;

  const devMembers = filterByRoleKind(members, 'dev', roles);
  const qaMembers = filterByRoleKind(members, 'qa', roles);

  const devBW = allocStart && codeComplete ? teamBandwidth(devMembers, allocStart, codeComplete, opts) : 0;
  const totalBW = allocStart && ship ? teamBandwidth(devMembers, allocStart, ship, opts) : 0;
  const qaBW = codeComplete && ship ? teamBandwidth(qaMembers, codeComplete, ship, opts) : 0;

  return { devBW, totalBW, qaBW };
}

// spec §5.4 FY-half capacity & reserve
export function halfCapacity(members, halfStart, halfEnd, opts = {}) {
  const roles = opts.roles || opts.roleConfig || null;
  // halfCap sums all dev roles (dev+lead) — qa excluded per spec
  const devMembers = filterByRoleKind(members, 'dev', roles);
  return teamBandwidth(devMembers, halfStart, halfEnd, opts);
}

export function calcReserve(halfCap, reservePct) {
  const pct = Number(reservePct);
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  const frac = pct > 1 ? pct / 100 : pct;
  return halfCap * frac;
}

export function calcBuildCapacity(halfCap, reservePct, nonProjectEffortSum = 0) {
  const reserve = calcReserve(halfCap, reservePct);
  return Math.max(0, halfCap - reserve - (Number(nonProjectEffortSum) || 0));
}

export function dailyCapacity(members, dateKey, opts = {}) {
  // daily capacity for schedule: sum of member daily rates on that date
  const k = toDateKey(dateKey);
  if (!k) return 0;
  let sum = 0;
  for (const m of members || []) {
    // check member active on this date
    if (m.startDate) {
      const s = toDateKey(m.startDate);
      if (s && k < s) continue;
    }
    if (m.endDate) {
      const e = toDateKey(m.endDate);
      if (e && k > e) continue;
    }
    // check timeOff contains this day
    let onTimeOff = false;
    for (const t of m.timeOff || []) {
      if (!t) continue;
      let tS, tE;
      if (typeof t === 'string' || t instanceof Date) {
        tS = toDateKey(t); tE = tS;
      } else {
        tS = toDateKey(t.start || t.from || t.startDate);
        tE = toDateKey(t.end || t.to || t.endDate) || tS;
      }
      if (tS && k >= tS && k <= tE) { onTimeOff = true; break; }
    }
    if (onTimeOff) continue;

    // check calendar holidays/events make it non-working
    const holidays = opts.holidays || opts.calendar?.holidays || [];
    const teamEvents = opts.teamEvents || opts.calendar?.teamEvents || [];
    // if not a working day, no capacity
    // quick check: if holiday/event set contains k, skip
    // Use workDays for single day check via helpers
    const wd = workDays(k, k, holidays, teamEvents);
    if (wd === 0) continue;

    const rolePctMap = normalizeRolePct(opts.rolePct || opts.roles);
    const rp = rolePctMap[m.role] ?? DEFAULT_ROLE_PCT[m.role] ?? 0.8;
    const allocFrac = Number(m.allocationPct ?? 100) / 100;
    sum += rp * allocFrac;
  }
  return sum;
}
