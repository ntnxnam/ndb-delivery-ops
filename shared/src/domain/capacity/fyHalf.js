/**
 * fyHalf — FY half label helpers (spec §5.7, shared FY calendar)
 * Pure, no I/O, browser-safe.
 *
 * FY calendar:
 *   fyStartMonth 1=Jan (default 8=Aug)
 *   FY number = year that FY ends in (Aug 2026..Jul 2027 → FY27)
 *   H1 = fyStartMonth .. fyStartMonth+5, H2 = fyStartMonth+6 .. fyStartMonth+11
 *
 * Helpers:
 *   fyHalfForDate(date, fyStartMonth) → "FY27-H1" etc.
 *   fyHalfRange(fyHalfLabel, fyStartMonth) → {start,end,label}
 *   listFyHalves(fyStartMonth, count) → ["FY27-H1", ...] 6 halves, 2 back + rest forward
 */

export function fyHalfForDate(date, fyStartMonth) {
  if (date == null || date === '') return null;
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return null;
  const m = Number(fyStartMonth) || 8;
  const month = d.getUTCMonth() + 1; // 1..12
  const year = d.getUTCFullYear();
  let fyNum;
  if (m === 1) fyNum = year;
  else {
    fyNum = month >= m ? year + 1 : year;
  }
  const fyShort = String(fyNum).slice(-2);
  const offset = (month - m + 12) % 12;
  const half = offset < 6 ? 'H1' : 'H2';
  return `FY${fyShort}-${half}`;
}

export function fyHalfRange(fyHalf, fyStartMonth) {
  const mm = /^FY(\d{2,4})-H([12])$/i.exec(String(fyHalf || '').trim());
  if (!mm) return null;
  let fyNum = parseInt(mm[1], 10);
  if (mm[1].length === 2) fyNum = 2000 + fyNum;
  const isH1 = mm[2] === '1';
  const startMonth = Number(fyStartMonth) || 8;
  let baseYear = fyNum;
  if (startMonth !== 1) baseYear = fyNum - 1;
  const baseMonthIdx = startMonth - 1;
  const h1Start = new Date(Date.UTC(baseYear, baseMonthIdx, 1));
  const h1End = new Date(Date.UTC(baseYear, baseMonthIdx + 6, 0));
  const h2Start = new Date(Date.UTC(baseYear, baseMonthIdx + 6, 1));
  const h2End = new Date(Date.UTC(baseYear, baseMonthIdx + 12, 0));
  const fmt = (d) => d.toISOString().slice(0, 10);
  if (isH1) return { start: fmt(h1Start), end: fmt(h1End), label: fyHalf };
  return { start: fmt(h2Start), end: fmt(h2End), label: fyHalf };
}

export function listFyHalves(fyStartMonth, count = 6) {
  const m = Number(fyStartMonth) || 8;
  const nowHalf = fyHalfForDate(new Date(), m);
  if (!nowHalf) return [];
  const out = [];
  const curM = /^FY(\d{2})-H([12])$/i.exec(nowHalf);
  if (!curM) return [];
  let curYear = 2000 + parseInt(curM[1], 10);
  let curH = parseInt(curM[2], 10);
  let y = curYear;
  let h = curH;
  for (let i = 0; i < 2; i += 1) {
    h -= 1;
    if (h === 0) { h = 2; y -= 1; }
  }
  for (let i = 0; i < count; i += 1) {
    out.push(`FY${String(y).slice(-2)}-H${h}`);
    h += 1;
    if (h === 3) { h = 1; y += 1; }
  }
  return out;
}
