import { getApiBase, getAuthHeaders } from '../shared/services/apiService';

const API = () => `${getApiBase()}/api/capacity`;

function headers() {
  const { headers: auth } = getAuthHeaders();
  return { 'Content-Type': 'application/json', ...auth };
}

async function parseOrThrow(res, ctx) {
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { error: text }; }
  if (!res.ok) {
    const msg = body?.error || body?.message || `${ctx} failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export async function getCapacityFlag() {
  const res = await fetch(`${API()}/flag`, { headers: headers() });
  return parseOrThrow(res, 'getCapacityFlag');
}

export async function listPlans(teamId) {
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans`, { headers: headers() });
  return parseOrThrow(res, 'listPlans');
}

export async function getPlan(teamId, fyHalf) {
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}`, { headers: headers() });
  return parseOrThrow(res, 'getPlan');
}

export async function saveRoster(teamId, fyHalf, roster) {
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}/roster`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify({ roster }),
  });
  return parseOrThrow(res, 'saveRoster');
}

export async function saveCalendar(teamId, fyHalf, calendar) {
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}/calendar`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify({ calendar }),
  });
  return parseOrThrow(res, 'saveCalendar');
}

export async function saveReleases(teamId, fyHalf, releases) {
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}/releases`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify({ releases }),
  });
  return parseOrThrow(res, 'saveReleases');
}

export async function saveItems(teamId, fyHalf, items) {
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}/items`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify({ items }),
  });
  return parseOrThrow(res, 'saveItems');
}

export async function copyFrom(teamId, fromHalf, toHalf) {
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(toHalf)}/copy-from/${encodeURIComponent(fromHalf)}`, {
    method: 'POST',
    headers: headers(),
  });
  return parseOrThrow(res, 'copyFrom');
}

export function exportCsvUrl(teamId, fyHalf) {
  return `${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}/export.csv`;
}

export function fyHalfForDate(date, fyStartMonth) {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return null;
  const m = Number(fyStartMonth) || 8;
  const month = d.getUTCMonth() + 1; // 1..12
  const year = d.getUTCFullYear();
  // FY number: if FY starts in Aug, FY27 = Aug 2026..Jul 2027 → fyNum = year+1 when month>= Aug else year
  let fyNum;
  if (m === 1) fyNum = year;
  else {
    fyNum = month >= m ? year + 1 : year;
  }
  const fyShort = String(fyNum).slice(-2);
  // month offset from fy start
  const offset = (month - m + 12) % 12;
  const half = offset < 6 ? 'H1' : 'H2';
  return `FY${fyShort}-${half}`;
}

export function fyHalfRange(fyHalf, fyStartMonth) {
  const m = /^FY(\d{2,4})-H([12])$/i.exec(String(fyHalf || '').trim());
  if (!m) return null;
  let fyNum = parseInt(m[1], 10);
  if (m[1].length === 2) fyNum = 2000 + fyNum;
  const isH1 = m[2] === '1';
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
  // parse current
  const curM = /^FY(\d{2})-H([12])$/i.exec(nowHalf);
  let curYear = 2000 + parseInt(curM[1], 10);
  let curH = parseInt(curM[2], 10);
  // go back 2, forward count-2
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
