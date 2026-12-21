import { getApiBase, getAuthHeaders } from '../shared/services/apiService';
export { fyHalfForDate, fyHalfRange, listFyHalves } from '@portfolio-delivery-ops/shared/capacity/fyHalf';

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

export async function syncPlan(teamId, fyHalf, opts = {}) {
  const qs = opts.force ? '?force=true' : '';
  const res = await fetch(`${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}/sync${qs}`, {
    method: 'POST',
    headers: headers(),
  });
  return parseOrThrow(res, 'syncPlan');
}

export function exportCsvUrl(teamId, fyHalf) {
  return `${API()}/${encodeURIComponent(teamId)}/plans/${encodeURIComponent(fyHalf)}/export.csv`;
}
