const { FIELDS, loadKpiConfigSync, getKpisForTeam, quote } = require('./constants');

function cfdCfiPriorityRank(name, order = 99) {
  const s = String(name || '');
  const isNonTop = /\bnon[-_\s]*top\b/i.test(s);
  const isCfi = /cfi/i.test(s);
  const isCfd = /cfd/i.test(s);
  if (!isNonTop && isCfi) return 0;
  if (!isNonTop && isCfd) return 1;
  if (isNonTop && isCfi) return 2;
  if (isNonTop && isCfd) return 3;
  return 4 + (Number(order) || 0);
}

function resolveTeamCfdCfiKpis(teamId) {
  try {
    const kpiTeams = loadKpiConfigSync();
    const { kpis } = getKpisForTeam(kpiTeams, teamId);
    return [...(kpis || [])]
      .filter(
        (k) =>
          k && k.name && k.baseQuery && /CFD|CFI/i.test(k.name) && !/oncalls?/i.test(k.name)
      )
      .sort((a, b) => cfdCfiPriorityRank(a.name, a.order) - cfdCfiPriorityRank(b.name, b.order));
  } catch {
    return [];
  }
}

async function fetchMatchingKeySet(jira, keys, filterClause) {
  const matched = new Set();
  const chunkSize = 80;
  for (let i = 0; i < keys.length; i += chunkSize) {
    const chunk = keys.slice(i, i + chunkSize);
    const jql = `key in (${chunk.map(quote).join(', ')}) AND (${filterClause})`;
    try {
      const res = await jira.get('/rest/api/2/search', {
        params: {
          jql,
          fields: 'key',
          maxResults: chunk.length,
          startAt: 0,
        },
      });
      for (const iss of res?.data?.issues || []) {
        if (iss?.key) matched.add(iss.key);
      }
    } catch {
      // ignore failed chunk
    }
  }
  return matched;
}

/**
 * Tag rows with winning CFD/CFI KPI category (Top-CFI > Top-CFD > Non-Top-CFI > Non-Top-CFD).
 * Uses clubbed OR membership query from kpiConfig baseQueries first, then resolves winning KPI.
 */
async function enrichCfdCfiCategories(jira, teamId, rowLists) {
  const byKey = new Map();
  for (const rows of rowLists || []) {
    for (const row of rows || []) {
      if (!row?.key) continue;
      if (row.cfdCfiCategory === undefined) row.cfdCfiCategory = null;
      const list = byKey.get(row.key);
      if (list) list.push(row);
      else byKey.set(row.key, [row]);
    }
  }
  const allKeys = [...byKey.keys()];
  const kpis = resolveTeamCfdCfiKpis(teamId);
  if (!allKeys.length || !kpis.length) return rowLists;

  const clubbedJql = kpis.map((k) => k.baseQuery).join(' OR ');
  const candidateKeys = [...(await fetchMatchingKeySet(jira, allKeys, clubbedJql))];
  if (!candidateKeys.length) return rowLists;

  const perKpiSets = await Promise.all(
    kpis.map((k) => fetchMatchingKeySet(jira, candidateKeys, k.baseQuery))
  );
  for (const key of candidateKeys) {
    const winner = kpis.find((_, idx) => perKpiSets[idx].has(key));
    if (!winner) continue;
    for (const row of byKey.get(key) || []) {
      row.cfdCfiCategory = winner.name;
    }
  }
  return rowLists;
}

/**
 * Visible CFI/CFD strip counts for a release scope (clubbed + per KPI).
 * scopeJql = release universe (e.g. All-filter ∧ not Done).
 */
async function buildCfdCfiStrip(jira, teamId, scopeJql) {
  const kpis = resolveTeamCfdCfiKpis(teamId);
  const scope = String(scopeJql || '').trim();
  if (!kpis.length || !scope) {
    return { total: 0, jql: '', categories: [] };
  }
  const clubbedInner = kpis.map((k) => `(${k.baseQuery})`).join(' OR ');
  const clubJql = `(${scope}) AND (${clubbedInner})`;
  let total = 0;
  try {
    total = Number(await jira.searchCount(clubJql)) || 0;
  } catch {
    total = 0;
  }
  const categories = [];
  await Promise.all(
    kpis.map(async (k) => {
      const jql = `(${scope}) AND (${k.baseQuery})`;
      let count = 0;
      try {
        count = Number(await jira.searchCount(jql)) || 0;
      } catch {
        count = 0;
      }
      if (count <= 0) return;
      let sample = [];
      try {
        // FIELDS is already a comma-joined string — do not .join() again.
        const res = await jira.get('/rest/api/2/search', {
          params: {
            jql,
            fields: FIELDS,
            maxResults: 80,
            startAt: 0,
          },
        });
        const { mapIssue } = require('./issueMapping');
        sample = (res?.data?.issues || []).map((iss) => {
          const row = mapIssue(iss, null);
          row.cfdCfiCategory = k.name;
          return row;
        });
      } catch (e) {
        console.warn('[cfd-cfi-strip] sample failed:', k.name, e.message || e);
        sample = [];
      }
      categories.push({
        id: `cfdcfi:${k.name}`,
        name: k.name,
        count,
        jql,
        sample,
        truncated: count > sample.length,
      });
    })
  );
  categories.sort(
    (a, b) => cfdCfiPriorityRank(a.name) - cfdCfiPriorityRank(b.name) || b.count - a.count
  );
  return {
    total,
    jql: clubJql,
    label: 'CFI / CFD',
    categories,
  };
}

module.exports = {
  cfdCfiPriorityRank,
  resolveTeamCfdCfiKpis,
  fetchMatchingKeySet,
  enrichCfdCfiCategories,
  buildCfdCfiStrip,
};
