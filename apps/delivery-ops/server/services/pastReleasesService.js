/**
 * pastReleasesService — Past releases for /release-quality.
 * One JIRA call to list ERA versions, filter by period window, then batched JQL
 * per selected release to fetch Features/Initiatives. Reuses existing taxonomies.
 */
const fs = require('fs');
const path = require('path');
const { getJira } = require('../utils/jiraClient');
const { loadTeamBoardConfig, getTeamById, normalizeTeamId } = require('../utils/teamConfig');
const { listFixVersionsForTeam } = require('../utils/teamScope');
const qualityLoopPeriod = require('../utils/qualityLoopPeriod');
const { getFieldId, getFieldValue } = require('../utils/jiraFieldsConfig');
const { getLabelJql } = require('../utils/jiraFieldsConfig');

const RELEASE_EMAIL_CFG_PATH = path.join(__dirname, '..', 'config', 'releaseVersionsEmailConfig.json');

// Manual-cache only — never refetch until user pushes Refresh (per weave-past-releases-perf Goal Contract). Lives until server restart.
const pastReleasesCache = new Map(); // key: `${teamId}:${period}:${value}` → data
const pastReleasesInFlight = new Map(); // key → Promise

function loadReleaseGatesMap() {
  try {
    const raw = fs.readFileSync(RELEASE_EMAIL_CFG_PATH, 'utf8');
    const cfg = raw && raw.trim() ? JSON.parse(raw) : {};
    return cfg.releaseGateDates || {};
  } catch {
    return {};
  }
}

function effectiveReleaseDate(version, gatesMap) {
  if (version.releaseDate) return version.releaseDate;
  const entry = gatesMap[version.name];
  if (!entry) return null;
  // pick latest GA date among solid first
  const gaKeys = Object.keys(entry).filter((k) => /^ga\d*$/i.test(k));
  let solid = null;
  let any = null;
  for (const k of gaKeys) {
    const v = entry[k];
    if (v && v.date) {
      any = v.date;
      if (String(v.style).toLowerCase() === 'solid') solid = v.date;
    }
  }
  return solid || any || entry.gaDate || entry.ecDate || null;
}

function gatesForRelease(name, gatesMap) {
  const entry = gatesMap[name];
  if (!entry) return [];
  const gates = [];
  for (const [key, val] of Object.entries(entry)) {
    if (!val || typeof val !== 'object' || !val.date) continue;
    // only date gates (have label + date)
    if (!val.label) continue;
    gates.push({ key, label: val.label, date: val.date, color: val.color || null, style: val.style || null });
  }
  // sort by date
  gates.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return gates;
}

function jiraBaseUrl() {
  return process.env.JIRA_BASE_URL || 'https://jira.nutanix.com';
}

function jiraBrowseUrl(key) {
  return `${jiraBaseUrl()}/browse/${encodeURIComponent(key)}`;
}

function jiraSearchUrl(jql) {
  return `${jiraBaseUrl()}/issues/?jql=${encodeURIComponent(jql)}`;
}

function buildPastReleasesJql(versionName, team) {
  // Use existing taxonomy: fixVersion + issuetype in (Feature, Initiative) + status != Cancelled + POR filter
  const labelPrefix = team && team.labelPrefix ? String(team.labelPrefix).replace(/-+$/, '').toLowerCase() : 'ndb';
  // POR clause via central taxonomy
  const porJql = getLabelJql('porExclude', { prefix: labelPrefix });
  const porClause = porJql || `labels not in ("${labelPrefix}-not-por")`;
  // Escape versionName for JQL string literal
  const esc = String(versionName).replace(/"/g, '\\"');
  return `fixVersion = "${esc}" AND issuetype in (Feature, Initiative) AND status != Cancelled AND ${porClause}`;
}

function mapIssue(issue, versionName, gates) {
  const f = issue.fields || {};
  const testLeadId = getFieldId('testLead');
  const qaContactId = getFieldId('qaContact');
  const codeCompleteId = getFieldId('codeComplete');
  const commitGateId = getFieldId('commitGate');
  const promotionGateId = getFieldId('promotionGate');

  const person = (val) => {
    if (!val) return null;
    if (typeof val === 'object') return val.displayName || val.name || val.key || null;
    return String(val).trim() || null;
  };

  const assignee = person(f.assignee);
  const testLead = person(f[testLeadId]);
  const qaContact = person(f[qaContactId]);

  return {
    key: issue.key,
    summary: f.summary || '',
    status: f.status?.name || '',
    issuetype: f.issuetype?.name || '',
    assignee: assignee || '—',
    testLead: testLead || null,
    qaContact: qaContact || null,
    fixVersions: Array.isArray(f.fixVersions) ? f.fixVersions.map((v) => v.name).filter(Boolean) : [],
    labels: Array.isArray(f.labels) ? f.labels : [],
    codeComplete: f[codeCompleteId] || null,
    commitGate: f[commitGateId] || null,
    promotionGate: f[promotionGateId] || null,
    // release gates (team-configured)
    releaseGates: gates,
    jiraUrl: jiraBrowseUrl(issue.key),
  };
}

async function getPastReleases({ token, period = 'overall', value = null, teamId = null, refresh = false }) {
  const p = String(period || 'overall').toLowerCase();
  if (!['overall', 'month', 'quarter', 'year', 'date'].includes(p)) {
    const err = new Error(`Invalid period "${period}" — expected overall|month|quarter|year|date`);
    err.statusCode = 400;
    throw err;
  }
  // date is alias for month (YYYY-MM-DD handled as YYYY-MM) — support both for API compat
  const effectivePeriod = p === 'date' ? 'month' : p;
  const effectiveValue = p === 'date' && value && /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? String(value).slice(0, 7) : value;

  const win = qualityLoopPeriod.resolvePeriodWindow(effectivePeriod, effectiveValue || (effectivePeriod === 'overall' ? null : effectiveValue));
  // qualityLoopPeriod throws for missing/invalid value — bubble as 400
  const board = loadTeamBoardConfig();
  const requested = normalizeTeamId(teamId) || normalizeTeamId(board.defaultTeamId) || 'ndb';
  const team = getTeamById(requested) || getTeamById(board.defaultTeamId);
  if (!team) {
    const err = new Error(`Team "${requested}" not found`);
    err.statusCode = 400;
    throw err;
  }

  const cacheKey = `${requested}:${effectivePeriod}:${String(effectiveValue || '')}`;
  if (!refresh && pastReleasesCache.has(cacheKey)) {
    return pastReleasesCache.get(cacheKey);
  }
  if (!refresh && pastReleasesInFlight.has(cacheKey)) {
    return pastReleasesInFlight.get(cacheKey);
  }

  const promise = (async () => {
  const jira = await getJira(token);
  const versions = await listFixVersionsForTeam(team, jira, { includeReleased: true });

  const gatesMap = loadReleaseGatesMap();

  // Filter by period window using effectiveReleaseDate
  const filtered = versions.filter((v) => {
    const eff = effectiveReleaseDate(v, gatesMap);
    if (!eff) return false;
    // eff is YYYY-MM-DD
    if (!win.start) return true; // overall — include all that have a date
    return eff >= win.start && eff <= win.end;
  });

  // For Past Releases, default to shipped (released:true) unless includeUnreleased explicitly?
  // Requirement: Past releases = actually shipped; use released=true flag.
  // Keep JIRA released semantics; do not infer from date alone.
  let pastVersions = filtered.filter((v) => v.released === true);

  // Product scope: only releases that belong to the selected product/team.
  // User clarified: "we care about releases that start with NDB" — exclude Era 1.x/2.x, NDB Cloud, etc.
  // Generic: team.releasePrefixes (array) or team.releasePrefix (string); e.g. NDB → ["NDB-"].
  const prefixes = (() => {
    if (Array.isArray(team.releasePrefixes) && team.releasePrefixes.length) return team.releasePrefixes;
    if (team.releasePrefix) return [team.releasePrefix];
    if (team.releasePrefixes) return [team.releasePrefixes];
    return null;
  })();
  if (prefixes && prefixes.length) {
    const lower = (s) => String(s || '').toLowerCase();
    pastVersions = pastVersions.filter((v) => prefixes.some((p) => lower(v.name).startsWith(lower(p))));
  }

  // For each version, fetch issues batched with concurrency limit
  const FIELDS = ['key','summary','status','issuetype','fixVersions','labels','assignee', getFieldId('testLead'), getFieldId('qaContact'), getFieldId('codeComplete'), getFieldId('commitGate'), getFieldId('promotionGate')].filter(Boolean).join(',');

  const byRelease = {};
  const jqlByRelease = {};
  const gatesByRelease = {};

  const concurrency = 3;
  let idx = 0;
  const releasesList = pastVersions.map((v) => v.name);

  async function worker() {
    while (idx < releasesList.length) {
      const i = idx++;
      const ver = releasesList[i];
      const jql = buildPastReleasesJql(ver, team);
      jqlByRelease[ver] = jql;
      gatesByRelease[ver] = gatesForRelease(ver, gatesMap);
      try {
        const issues = await jira.searchAll(jql, FIELDS, { pageSize: 200, maxIssues: 2000 });
        const gates = gatesByRelease[ver];
        const mapped = (issues || []).map((iss) => mapIssue(iss, ver, gates));
        // Split into pmAsks (Feature) vs engInitiatives (Initiative) — mirrors SOS Features/Initiatives
        const pmAsks = mapped.filter((r) => String(r.issuetype).toLowerCase() === 'feature');
        const engInitiatives = mapped.filter((r) => String(r.issuetype).toLowerCase() === 'initiative');
        const other = mapped.filter((r) => !['feature','initiative'].includes(String(r.issuetype).toLowerCase()));
        byRelease[ver] = { all: mapped, pmAsks, engInitiatives, other, count: mapped.length };
      } catch (e) {
        byRelease[ver] = { all: [], pmAsks: [], engInitiatives: [], other: [], count: 0, error: e.message || String(e) };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, releasesList.length || 1) }, () => worker()));

  const result = {
    window: win,
    teamId: team.id || requested,
    projectKey: team.projectKey || 'ERA',
    jiraBaseUrl: jiraBaseUrl(),
    releases: pastVersions.map((v) => ({ name: v.name, released: !!v.released, releaseDate: v.releaseDate || null, effectiveDate: effectiveReleaseDate(v, gatesMap), gates: gatesForRelease(v.name, gatesMap) })),
    byRelease,
    jqlByRelease,
    gatesByRelease,
  };
  pastReleasesCache.set(cacheKey, result);
  return result;
  })();
  pastReleasesInFlight.set(cacheKey, promise);
  try {
    const res = await promise;
    return res;
  } finally {
    pastReleasesInFlight.delete(cacheKey);
  }
}

function clearPastReleasesCache(teamId, period, value) {
  if (teamId && period) {
    const key = `${normalizeTeamId(teamId)}:${String(period).toLowerCase()}:${String(value || '')}`;
    pastReleasesCache.delete(key);
  } else {
    pastReleasesCache.clear();
  }
}

module.exports = { getPastReleases, buildPastReleasesJql, effectiveReleaseDate, gatesForRelease, clearPastReleasesCache, _cache: pastReleasesCache };
