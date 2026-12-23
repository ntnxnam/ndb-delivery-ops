/**
 * Team-config lookup helpers. Encapsulates the two config files that
 * NDB-Ops projects use to identify teams, boards, and KPIs:
 *
 *   - config/teamBoardConfig.json — team -> { id, baseFilter, boardId, ... }
 *   - config/kpiConfig.json       — { teams: { [teamId]: KPI[] } }
 *
 * Pulled out of server/routes/jira/index.js during Phase 2a.
 *
 * Team lookups are case-insensitive. The board config is cached by file
 * mtime so getTeamBaseFilter / sprint / SoS paths do not re-parse JSON
 * on every request; writes call invalidateTeamBoardCache().
 */

const fs = require('fs');
const path = require('path');
const { sprintScopeFromBaseFilter } = require('./teamScope');

const KPI_CONFIG_PATH = process.env.KPI_CONFIG_PATH || path.join(__dirname, '..', 'config', 'kpiConfig.json');
const TEAM_CONFIG_PATH = process.env.TEAM_BOARD_CONFIG_PATH || path.join(__dirname, '..', 'config', 'teamBoardConfig.json');
const ALLOWED_USERS_PATH = process.env.ALLOWED_USERS_PATH || process.env.ALLOWED_USERS_CONFIG_PATH || path.join(__dirname, '..', 'config', 'allowedUsers.json');
const RELEASE_VERSIONS_EMAIL_CONFIG_PATH = process.env.RELEASE_VERSIONS_EMAIL_CONFIG_PATH || path.join(__dirname, '..', 'config', 'releaseVersionsEmailConfig.json');
const RELEASE_VERSIONS_COLUMNS_CONFIG_PATH = process.env.RELEASE_VERSIONS_COLUMNS_CONFIG_PATH || path.join(__dirname, '..', 'config', 'releaseVersionsColumnsConfig.json');
const RELEASE_VERSIONS_CC_CONFIG_PATH = process.env.RELEASE_VERSIONS_CC_CONFIG_PATH || path.join(__dirname, '..', 'config', 'releaseVersionsCCConfig.json');
const DEPENDENCY_VIEW_CONFIG_PATH = process.env.DEPENDENCY_VIEW_CONFIG_PATH || path.join(__dirname, '..', 'config', 'dependencyViewConfig.json');
const SCHEDULES_CONFIG_PATH = process.env.SCHEDULES_CONFIG_PATH || path.join(__dirname, '..', 'config', 'schedules.json');
const JIRA_FIELDS_HISTORY_SOS_PATH = process.env.JIRA_FIELDS_HISTORY_SOS_PATH || path.join(__dirname, '..', 'JIRA-fields-history-for-sos.json');
const TEAM_JQL_CONFIG_PATH = process.env.TEAM_JQL_CONFIG_PATH || path.join(__dirname, '..', 'config', 'teamJqlConfigs.json');
const DELIVERY_DEFAULTS_PATH = process.env.DELIVERY_DEFAULTS_PATH || path.join(__dirname, '..', 'config', 'deliveryDefaults.json');

const EMPTY_BOARD_CONFIG = { teams: [], defaultTeamId: null };

let boardCache = { config: null, mtimeMs: -1 };
let deliveryCache = { config: null, mtimeMs: -1 };

/**
 * Normalize a teamId for consistent lookup: trim + lowercase.
 * @param {*} teamId
 * @returns {string} normalized id, or '' if input is invalid
 */
function normalizeTeamId(teamId) {
  if (teamId == null || typeof teamId !== 'string') return '';
  return String(teamId).trim().toLowerCase();
}

/**
 * Coerce teams to an array. Older configs stored a map keyed by id.
 * @param {*} teams
 * @returns {Array<object>}
 */
function normalizeTeamsList(teams) {
  if (Array.isArray(teams)) return teams;
  if (teams && typeof teams === 'object') {
    return Object.entries(teams).map(([id, value]) => {
      if (value && typeof value === 'object') {
        return { ...value, id: value.id || id };
      }
      return { id };
    });
  }
  return [];
}

/**
 * Find a team in a list by id (case-insensitive).
 * @param {Array|object} teams
 * @param {string} teamId
 * @returns {object|null}
 */
function findTeamInList(teams, teamId) {
  const nid = normalizeTeamId(teamId);
  if (!nid) return null;
  return normalizeTeamsList(teams).find((t) => normalizeTeamId(t.id) === nid) || null;
}

/**
 * Load the KPI config file synchronously and return the teams map as
 * { [normalizedTeamId]: KPI[] }. Returns {} on parse / read failure.
 * Logs a warning rather than throwing so the calling route stays alive.
 */
function loadKpiConfigSync() {
  let config = { teams: {} };
  try {
    const raw = fs.readFileSync(KPI_CONFIG_PATH, 'utf8');
    if (raw && raw.trim()) config = JSON.parse(raw);
  } catch (e) {
    console.warn('KPI config load failed:', e.message);
    return {};
  }
  const teams = config.teams;
  if (!teams || typeof teams !== 'object') return {};
  const standardKpis = Array.isArray(config.standardKpis) ? config.standardKpis : [];
  const out = {};
  for (const [tid, arr] of Object.entries(teams)) {
    const key = normalizeTeamId(tid) || tid;
    const teamKpis = Array.isArray(arr) ? arr : [];
    out[key] = [...standardKpis, ...teamKpis];
  }
  try {
    const boardRaw = fs.readFileSync(TEAM_CONFIG_PATH, 'utf8');
    const board = boardRaw && boardRaw.trim() ? JSON.parse(boardRaw) : {};
    const boardTeams = normalizeTeamsList(board.teams);
    for (const t of boardTeams) {
      const nid = normalizeTeamId(t.id);
      if (nid && !out[nid]) out[nid] = [...standardKpis];
    }
  } catch (_) {}
  return out;
}

function loadStandardKpiIds() {
  try {
    const raw = fs.readFileSync(KPI_CONFIG_PATH, 'utf8');
    const cfg = raw && raw.trim() ? JSON.parse(raw) : {};
    return new Set((cfg.standardKpis || []).map((k) => k.id));
  } catch (_) {
    return new Set();
  }
}

/**
 * Sort KPIs by config `order` (stable for display / batch execution).
 * @param {Array} kpis
 * @returns {Array}
 */
function sortKpisByOrder(kpis) {
  if (!Array.isArray(kpis)) return [];
  return [...kpis].sort((a, b) => (a.order ?? 999999) - (b.order ?? 999999));
}

/**
 * Given a teams map (from loadKpiConfigSync) and a teamId, return the team's
 * KPI array sorted by `order`.
 *
 * **Config-driven contract** (`kpiConfig.json` is the sole source of truth):
 * - Returns the **full** list — never slice/cap by a magic number.
 * - Callers must `.map` over this list; never hard-code KPI names/ids in UI
 *   or route handlers (e.g. do not special-case "Top-CFI").
 * - New KPIs added on the KPIs admin page must appear on every consumer
 *   without a code change.
 *
 * Returns { kpis: null, normalizedTeamId: '' } if team not found.
 */
function getKpisForTeam(teams, teamId) {
  const normalizedTeamId = normalizeTeamId(teamId);
  if (!normalizedTeamId) return { kpis: null, normalizedTeamId: '' };
  const kpis = teams[normalizedTeamId];
  if (!Array.isArray(kpis)) return { kpis: null, normalizedTeamId };
  return {
    kpis: sortKpisByOrder(kpis),
    normalizedTeamId,
  };
}

function bustRequireCache() {
  try {
    delete require.cache[require.resolve(TEAM_CONFIG_PATH)];
  } catch (e) {
    // not yet required
  }
}

/**
 * Load teamBoardConfig. Cached by file mtime so live admin edits are
 * picked up without re-reading on every JIRA request.
 * @returns {{ teams: Array, defaultTeamId: string|null }}
 */
function loadTeamBoardConfig() {
  try {
    let stat;
    try {
      stat = fs.statSync(TEAM_CONFIG_PATH);
      if (!stat || typeof stat.mtimeMs !== 'number') throw new Error('invalid stat');
    } catch {
      // fs is mocked in some tests (jest.mock('fs')) — fall back to uncached load
      stat = { mtimeMs: -1 };
    }
    if (boardCache.config && stat.mtimeMs !== -1 && boardCache.mtimeMs === stat.mtimeMs) {
      return boardCache.config;
    }
    bustRequireCache();
    const parsed = require(TEAM_CONFIG_PATH) || {};
    const config = {
      ...parsed,
      teams: normalizeTeamsList(parsed.teams),
      defaultTeamId: parsed.defaultTeamId || null,
    };
    boardCache = { config, mtimeMs: stat.mtimeMs };
    return config;
  } catch (e) {
    console.warn('teamBoardConfig load failed:', e.message);
    return boardCache.config || { ...EMPTY_BOARD_CONFIG, teams: [] };
  }
}

function invalidateTeamBoardCache() {
  boardCache = { config: null, mtimeMs: -1 };
  bustRequireCache();
}

/**
 * Persist teamBoardConfig and refresh the in-memory cache so the next
 * getTeamBaseFilter call sees the new base query without a restart.
 */
function saveTeamBoardConfig(config) {
  const toWrite = {
    ...config,
    teams: normalizeTeamsList(config && config.teams),
  };
  fs.writeFileSync(TEAM_CONFIG_PATH, JSON.stringify(toWrite, null, 2), 'utf8');
  invalidateTeamBoardCache();
  return loadTeamBoardConfig();
}

function getTeamById(teamId) {
  const config = loadTeamBoardConfig();
  return findTeamInList(config.teams, teamId);
}

function getTeamField(teamId, fieldName) {
  const team = getTeamById(teamId);
  const value = team && team[fieldName] ? String(team[fieldName]).trim() : '';
  return value || null;
}

/**
 * Return the JQL base filter for a team (e.g. "filter=NDB-All-Base-Filter and statusCategory!=Done").
 * Returns null if the team is not configured or has no baseFilter.
 * @param {string} teamId
 * @returns {string|null}
 */
function getTeamBaseFilter(teamId) {
  const team = getTeamById(teamId);
  if (!team) return null;
  const v = team.baseFilter || team.base_jql || team.baseJql || '';
  return v ? String(v).trim() : null;
}

/**
 * Sprint scope: the team base filter without its trailing statusCategory!=Done
 * clause, because sprint reports must count completed/Resolved issues.
 * @param {string} teamId
 * @returns {string|null}
 */
function getTeamSprintBaseFilter(teamId) {
  return sprintScopeFromBaseFilter(getTeamBaseFilter(teamId)) || null;
}

/**
 * SoS-specific base filter (used by the SoS Summary page — always live JIRA, no cache).
 * @param {string} teamId
 * @returns {string|null}
 */
function getTeamSosBaseFilter(teamId) {
  return getTeamField(teamId, 'sosBaseFilter');
}

/**
 * ProductConfig extension — leadership + componentOwnership (weave/component-report-redo).
 * @typedef {object} LeadershipNode
 * @property {string} displayName
 * @property {string} handle — JIRA username (e.g. ramesh.velureunni)
 * @property {string} orgGroup — Outlook DL (e.g. Team-Ramesh-Velureunni-Org)
 * @property {string} [responsibility]
 * @property {LeadershipNode[]} [children]
 *
 * @typedef {object} ProductConfigExt
 * @property {{depth:number, root:LeadershipNode}} [leadership] — dev leadership tree, root is exec (Ramesh V)
 * @property {Record<string,{owner:string,ownerDisplayName:string}>} [componentOwnership] — component → owner override, keys may be regex
 */

function getTeamLeadership(teamId) {
  const team = getTeamById(teamId);
  return team && team.leadership ? team.leadership : null;
}

function getComponentOwnership(teamId) {
  const team = getTeamById(teamId);
  if (!team || !team.componentOwnership || typeof team.componentOwnership !== 'object') return {};
  return team.componentOwnership;
}

function getComponentOwnerForComponent(teamId, componentName) {
  const ownership = getComponentOwnership(teamId);
  const comp = String(componentName || '').trim();
  if (!comp) return null;
  if (ownership[comp]) return ownership[comp];
  for (const [pattern, val] of Object.entries(ownership)) {
    let re = null;
    if (pattern.startsWith('/') && pattern.endsWith('/') && pattern.length > 2) {
      try { re = new RegExp(pattern.slice(1, -1)); } catch {}
    } else if (/[*+?^${}()|[\]\\]/.test(pattern)) {
      try { re = new RegExp(pattern); } catch {}
    }
    if (re && re.test(comp)) return val;
  }
  const lc = comp.toLowerCase();
  for (const [k, v] of Object.entries(ownership)) {
    if (k.toLowerCase() === lc) return v;
  }
  return null;
}

// ── Delivery defaults — global companions + capacity (single source) ────────
function bustDeliveryRequireCache() {
  try { delete require.cache[require.resolve(DELIVERY_DEFAULTS_PATH)]; } catch (_) {}
}

function loadDeliveryDefaults() {
  try {
    let stat;
    try {
      stat = fs.statSync(DELIVERY_DEFAULTS_PATH);
      if (!stat || typeof stat.mtimeMs !== 'number') throw new Error('invalid stat');
    } catch {
      stat = { mtimeMs: -1 };
    }
    if (deliveryCache.config && stat.mtimeMs !== -1 && deliveryCache.mtimeMs === stat.mtimeMs) {
      return deliveryCache.config;
    }
    bustDeliveryRequireCache();
    const parsed = require(DELIVERY_DEFAULTS_PATH) || {};
    deliveryCache = { config: parsed, mtimeMs: stat.mtimeMs };
    return parsed;
  } catch (e) {
    console.warn('deliveryDefaults load failed:', e.message);
    if (deliveryCache.config) return deliveryCache.config;
    // fallback to direct file read when require cache or stat is mocked
    try {
      const raw = fs.readFileSync(DELIVERY_DEFAULTS_PATH, 'utf8');
      const parsed = raw && raw.trim() ? JSON.parse(raw) : {};
      deliveryCache = { config: parsed, mtimeMs: -1 };
      return parsed;
    } catch {}
    return { companions: {}, capacity: {} };
  }
}

function invalidateDeliveryCache() {
  deliveryCache = { config: null, mtimeMs: -1 };
  bustDeliveryRequireCache();
}

function getStandardCompanions() {
  const cfg = loadDeliveryDefaults();
  const arr = cfg && cfg.companions && Array.isArray(cfg.companions.release) ? cfg.companions.release : [];
  return [...arr];
}

function getStandardDisciplines() {
  const cfg = loadDeliveryDefaults();
  const arr = cfg && cfg.companions && Array.isArray(cfg.companions.disciplines) ? cfg.companions.disciplines : [];
  return JSON.parse(JSON.stringify(arr));
}

function getStandardComponentProjects() {
  const cfg = loadDeliveryDefaults();
  const arr = cfg && cfg.companions && Array.isArray(cfg.companions.componentProjects) ? cfg.companions.componentProjects : [];
  return [...arr];
}

// ── Capacity Planning config (§6) ───────────────────────────────────────────
// teamBoardConfig.capacity — optional per-team, edited in TeamForm, read via
// teamConfig loader. Missing fields → defaults or [], never throw, never
// fall back to any product's values. Product-agnostic, flag-gated (§10).
// enabled is deprecated — hierarchy gating via leadership + global flag; kept for backwards compat.
const DEFAULT_CAPACITY_CONFIG = {
  enabled: false,
  fyStartMonth: 8,
  roles: [
    { key: 'SWE', label: 'SWE', pct: 0.8, kind: 'dev' },
    { key: 'TL', label: 'TL', pct: 0.4, kind: 'dev' },
    { key: 'QA', label: 'QA', pct: 0.8, kind: 'qa' },
  ],
  tshirt: [
    { size: 'XS', minWeeks: 0, maxWeeks: 1 },
    { size: 'S', minWeeks: 1, maxWeeks: 3 },
    { size: 'M', minWeeks: 3, maxWeeks: 5 },
    { size: 'L', minWeeks: 5, maxWeeks: 8 },
    { size: 'XL', minWeeks: 8, maxWeeks: 13 },
    { size: 'XXL', minWeeks: 13, maxWeeks: 26 },
    { size: 'XXXL', minWeeks: 26, maxWeeks: 52 },
  ],
  gates: [
    { key: 'allocationStart', label: 'EC' },
    { key: 'commitGate', label: 'CG' },
    { key: 'codeComplete', label: 'CC' },
    { key: 'ship', label: 'PG' },
  ],
  reservePct: 20,
  demandJql: '',
  fields: {},
  ktloJql: '',
  ktloAvgEffortDays: 0,
  doneRules: { dev: [{ statuses: ['Closed'] }, { types: ['Bug', 'Improvement'], statuses: ['Resolved'] }], qa: [{ types: ['Bug', 'Improvement', 'Test', 'Test Plan'], statuses: ['Closed'] }] },
  workstreams: [],
};

function cloneDefaultCapacity() {
  return JSON.parse(JSON.stringify(DEFAULT_CAPACITY_CONFIG));
}

function getCapacityConfigRaw(teamId) {
  try {
    const team = getTeamById(teamId);
    if (!team) return null;
    if (team.capacity && typeof team.capacity === 'object') return team.capacity;
    // legacy nested path (if any future migration uses teamBoardConfig.capacity)
    if (team.teamBoardConfig && team.teamBoardConfig.capacity && typeof team.teamBoardConfig.capacity === 'object') {
      return team.teamBoardConfig.capacity;
    }
    return null;
  } catch (_) {
    return null;
  }
}

function normalizeCapacityConfig(raw) {
  const def = cloneDefaultCapacity();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  return {
    // enabled deprecated — hierarchy gating (leadership + global flag); retained as no-op for backwards compat
    enabled: true,
    fyStartMonth: Number.isFinite(raw.fyStartMonth) && raw.fyStartMonth >= 1 && raw.fyStartMonth <= 12 ? raw.fyStartMonth : def.fyStartMonth,
    roles: Array.isArray(raw.roles) && raw.roles.length ? raw.roles : def.roles,
    tshirt: Array.isArray(raw.tshirt) && raw.tshirt.length ? raw.tshirt : def.tshirt,
    gates: Array.isArray(raw.gates) && raw.gates.length ? raw.gates : def.gates,
    reservePct: Number.isFinite(raw.reservePct) && raw.reservePct >= 0 && raw.reservePct <= 100 ? raw.reservePct : def.reservePct,
    demandJql: typeof raw.demandJql === 'string' ? raw.demandJql : def.demandJql,
    fields: raw.fields && typeof raw.fields === 'object' && !Array.isArray(raw.fields) ? raw.fields : def.fields,
    ktloJql: typeof raw.ktloJql === 'string' ? raw.ktloJql : def.ktloJql,
    ktloAvgEffortDays: Number.isFinite(raw.ktloAvgEffortDays) && raw.ktloAvgEffortDays >= 0 ? raw.ktloAvgEffortDays : def.ktloAvgEffortDays,
    doneRules: raw.doneRules && typeof raw.doneRules === 'object' ? raw.doneRules : def.doneRules,
    workstreams: Array.isArray(raw.workstreams) ? raw.workstreams : def.workstreams,
  };
}

function getCapacityConfig(teamId) {
  // Public loader — never throw, missing → defaults, per §6
  // Merged with deliveryDefaults as fallback: per-team overrides global.
  const raw = getCapacityConfigRaw(teamId);
  const delivery = loadDeliveryDefaults();
  const globalCap = delivery && delivery.capacity && typeof delivery.capacity === 'object' ? delivery.capacity : null;
  if (!raw) {
    if (globalCap && Object.keys(globalCap).length) {
      return normalizeCapacityConfig(globalCap);
    }
    return cloneDefaultCapacity();
  }
  if (globalCap && Object.keys(globalCap).length) {
    const merged = { ...globalCap, ...raw };
    return normalizeCapacityConfig(merged);
  }
  return normalizeCapacityConfig(raw);
}

function getDefaultCapacityConfig() {
  return cloneDefaultCapacity();
}

// ── Release columns (A16: per-team releaseBaseFilters + defaultReleaseVersion) ──
function normalizeReleaseColumns(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  if (raw.releaseBaseFilters !== undefined) {
    const m = raw.releaseBaseFilters;
    if (m && typeof m === 'object' && !Array.isArray(m)) {
      const norm = {};
      for (const [k, v] of Object.entries(m)) {
        const kk = String(k || '').trim();
        const vv = String(v || '').trim();
        if (kk && vv) norm[kk] = vv;
      }
      out.releaseBaseFilters = norm;
    }
  }
  if (raw.defaultReleaseVersion !== undefined) {
    const v = String(raw.defaultReleaseVersion || '').trim();
    if (v) out.defaultReleaseVersion = v;
  }
  if (Object.keys(out).length === 0) return null;
  return out;
}
function getReleaseColumns(teamId) {
  const team = getTeamById(teamId);
  if (!team || !team.releaseColumns || typeof team.releaseColumns !== 'object') return { releaseBaseFilters: {}, defaultReleaseVersion: '' };
  const rc = team.releaseColumns;
  const filters = rc.releaseBaseFilters && typeof rc.releaseBaseFilters === 'object' && !Array.isArray(rc.releaseBaseFilters) ? rc.releaseBaseFilters : {};
  const def = typeof rc.defaultReleaseVersion === 'string' ? rc.defaultReleaseVersion.trim() : '';
  return { releaseBaseFilters: { ...filters }, defaultReleaseVersion: def };
}
function getReleaseBaseFilters(teamId) { return getReleaseColumns(teamId).releaseBaseFilters; }
function getDefaultReleaseVersion(teamId) { return getReleaseColumns(teamId).defaultReleaseVersion; }
function getReleaseGateDates(teamId) {
  const team = getTeamById(teamId);
  if (!team || !team.releaseGateDates || typeof team.releaseGateDates !== 'object' || Array.isArray(team.releaseGateDates)) return {};
  return team.releaseGateDates;
}
function getCheckpointDates() {
  try { const raw = fs.readFileSync(RELEASE_VERSIONS_EMAIL_CONFIG_PATH, 'utf8'); return (raw && raw.trim() ? JSON.parse(raw) : {}).checkpointDates || {}; } catch { return {}; }
}
// ── Release email CC (A18: per-team releaseEmailCC) ───────────────────────────
function normalizeReleaseEmailCC(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { defaultCC: [], mustFixLeadershipCC: [], versionDRIs: {} };
  const out = {};
  if (raw.defaultCC !== undefined) out.defaultCC = Array.isArray(raw.defaultCC) ? dedupeEmails(raw.defaultCC) : dedupeEmails(String(raw.defaultCC).split(/[,;\n]+/));
  if (raw.mustFixLeadershipCC !== undefined) out.mustFixLeadershipCC = Array.isArray(raw.mustFixLeadershipCC) ? dedupeEmails(raw.mustFixLeadershipCC) : dedupeEmails(String(raw.mustFixLeadershipCC).split(/[,;\n]+/));
  if (raw.versionDRIs !== undefined) {
    const m = raw.versionDRIs;
    if (m && typeof m === 'object' && !Array.isArray(m)) {
      const norm = {};
      for (const [k, v] of Object.entries(m)) { const kk = String(k || '').trim(); if (!kk) continue; const arr = Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/); const emails = dedupeEmails(arr.map((e) => String(e || '').trim()).filter(Boolean)); if (emails.length) norm[kk] = emails; }
      out.versionDRIs = norm;
    } else out.versionDRIs = {};
  }
  if (Object.keys(out).length === 0) return null;
  return out;
}
function dedupeEmails(arr) {
  const seen = new Set(); const out = [];
  for (const v of arr) { const s = String(v || '').trim(); if (!s) continue; const k = s.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(s); }
  return out;
}
function getReleaseEmailCC(teamId) {
  const team = getTeamById(teamId);
  if (team && team.releaseEmailCC && typeof team.releaseEmailCC === 'object' && !Array.isArray(team.releaseEmailCC)) {
    const r = team.releaseEmailCC;
    return { defaultCC: Array.isArray(r.defaultCC) ? [...r.defaultCC] : [], mustFixLeadershipCC: Array.isArray(r.mustFixLeadershipCC) ? [...r.mustFixLeadershipCC] : [], versionDRIs: r.versionDRIs && typeof r.versionDRIs === 'object' && !Array.isArray(r.versionDRIs) ? { ...r.versionDRIs } : {} };
  }
  // fallback to legacy file (trimmed -> empty)
  try { const raw = fs.readFileSync(RELEASE_VERSIONS_CC_CONFIG_PATH, 'utf8'); const cfg = raw && raw.trim() ? JSON.parse(raw) : {}; return { defaultCC: Array.isArray(cfg.defaultCC) ? [...cfg.defaultCC] : [], mustFixLeadershipCC: Array.isArray(cfg.mustFixLeadershipCC) ? [...cfg.mustFixLeadershipCC] : [], versionDRIs: cfg.versionDRIs && typeof cfg.versionDRIs === 'object' ? { ...cfg.versionDRIs } : {} }; } catch { return { defaultCC: [], mustFixLeadershipCC: [], versionDRIs: {} }; }
}
function getDefaultCC(teamId) { return getReleaseEmailCC(teamId).defaultCC; }
function getMustFixLeadershipCC(teamId) { return getReleaseEmailCC(teamId).mustFixLeadershipCC; }
function getVersionDRIs(teamId) { return getReleaseEmailCC(teamId).versionDRIs; }
function normalizeDependencyView(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ndbProjects: [], releases: [], alignedTrains: {}, projectSpanHints: {} };
  const ndbProjects = Array.isArray(raw.ndbProjects) ? raw.ndbProjects.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean) : [];
  const releases = Array.isArray(raw.releases) ? raw.releases.map((v) => String(v || '').trim()).filter(Boolean) : [];
  const alignedTrains = raw.alignedTrains && typeof raw.alignedTrains === 'object' && !Array.isArray(raw.alignedTrains) ? raw.alignedTrains : {};
  const projectSpanHints = raw.projectSpanHints && typeof raw.projectSpanHints === 'object' && !Array.isArray(raw.projectSpanHints) ? raw.projectSpanHints : {};
  return { ndbProjects, releases, alignedTrains, projectSpanHints };
}
function getDependencyView(teamId) {
  const team = getTeamById(teamId);
  const dv = team && team.dependencyView && typeof team.dependencyView === 'object' ? team.dependencyView : null;
  if (!dv) return { ndbProjects: [], releases: [], alignedTrains: {}, projectSpanHints: {} };
  const n = normalizeDependencyView(dv);
  if (!n.ndbProjects.length && Array.isArray(team.homeProjects) && team.homeProjects.length) n.ndbProjects = team.homeProjects.map((v) => String(v).trim().toUpperCase()).filter(Boolean);
  return n;
}
function normalizeLeaderOrg(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { root: '', rootChain: [], leaders: [] };
  const out = {};
  if (raw.root !== undefined) out.root = String(raw.root || '').trim();
  if (raw.rootChain !== undefined) out.rootChain = Array.isArray(raw.rootChain) ? raw.rootChain : [];
  if (raw.leaders !== undefined) out.leaders = Array.isArray(raw.leaders) ? raw.leaders : [];
  if (!Object.keys(out).length) return null;
  return out;
}
function getLeaderOrg(teamId) {
  const team = getTeamById(teamId);
  if (!team || !team.leaderOrg || typeof team.leaderOrg !== 'object') return null;
  return team.leaderOrg;
}
function normalizeCompanionTemplates(raw) {
  if (raw == null) return null;
  if (!Array.isArray(raw)) throw new Error('companionTemplates must be array of { projectKey, summaryTpl, descriptionTpl?, issuetype?, fixVersionFromRelease?, labels?, priority? }');
  if (raw.length === 0) return [];
  const out = []; const seen = new Set();
  for (const e of raw) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) throw new Error('companionTemplates entry must be object');
    const projectKey = String(e.projectKey || e.project || '').trim().toUpperCase();
    if (!projectKey || !/^[A-Z][A-Z0-9_]+$/.test(projectKey)) throw new Error(`companionTemplates projectKey "${projectKey}" invalid`);
    const summaryTpl = String(e.summaryTpl || e.template || '').trim();
    if (!summaryTpl) throw new Error(`companionTemplates summaryTpl for ${projectKey} required`);
    const id = String(e.id || `${projectKey.toLowerCase()}-${summaryTpl.slice(0,20).toLowerCase().replace(/[^a-z0-9]+/g,'-')}`).trim();
    if (seen.has(id)) continue; seen.add(id);
    const rec = { id, projectKey, summaryTpl };
    if (e.descriptionTpl != null) rec.descriptionTpl = String(e.descriptionTpl);
    if (e.issuetype) rec.issuetype = String(e.issuetype).trim();
    if (e.fixVersionFromRelease != null) rec.fixVersionFromRelease = Boolean(e.fixVersionFromRelease);
    if (Array.isArray(e.labels)) rec.labels = e.labels.map((s)=>String(s).trim()).filter(Boolean);
    if (e.priority) rec.priority = String(e.priority).trim();
    out.push(rec);
  }
  return out;
}
function renderCompanionTpl(tpl, version) { return String(tpl||'').replace(/\{\{version\}\}/g, String(version||'')); }
function getCompanionTemplates(teamId) {
  const team = getTeamById(teamId);
  if (!team || !Array.isArray(team.companionTemplates)) return [];
  return team.companionTemplates;
}
function getCompanionTemplatesRendered(teamId, version) {
  const v = String(version||''); return getCompanionTemplates(teamId).map((t)=>({ ...t, summary: renderCompanionTpl(t.summaryTpl, v), description: renderCompanionTpl(t.descriptionTpl||'', v) }));
}

function normalizeCfdcfi(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { teams: {} };
  const teams = raw.teams && typeof raw.teams === 'object' && !Array.isArray(raw.teams) ? raw.teams : {};
  const norm = {};
  for (const [k, v] of Object.entries(teams)) { const kk = String(k||'').trim(); if (!kk) continue; norm[kk] = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  return { teams: norm };
}
function getCfdcfiConfig(teamId) {
  const team = getTeamById(teamId);
  if (!team || !team.cfdcfi || typeof team.cfdcfi !== 'object' || Array.isArray(team.cfdcfi)) return { teams: {} };
  return normalizeCfdcfi(team.cfdcfi) || { teams: {} };
}
function getCfdcfiTeams(teamId) { return getCfdcfiConfig(teamId).teams; }
// ── Email per-team (A23) — defaultCC/defaultTo/smtp.from; smtp.host org-wide stays global ──
const EMAIL_CONFIG_PATH = process.env.EMAIL_CONFIG_PATH || path.join(__dirname, '..', 'config', 'emailConfig.json');
function normalizeEmail(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { defaultCC: [], defaultTo: [], smtp: { from: '' } };
  const out = {};
  if (raw.defaultCC !== undefined) out.defaultCC = Array.isArray(raw.defaultCC) ? dedupeEmails(raw.defaultCC) : dedupeEmails(String(raw.defaultCC).split(/[,;\n]+/));
  if (raw.defaultTo !== undefined) out.defaultTo = Array.isArray(raw.defaultTo) ? dedupeEmails(raw.defaultTo) : dedupeEmails(String(raw.defaultTo).split(/[,;\n]+/));
  if (raw.smtp !== undefined) {
    if (raw.smtp == null) out.smtp = { from: '' };
    else if (typeof raw.smtp !== 'object' || Array.isArray(raw.smtp)) out.smtp = { from: '' };
    else { const f = raw.smtp.from !== undefined ? String(raw.smtp.from || '').trim() : ''; out.smtp = {}; if (f) out.smtp.from = f; }
  }
  if (Object.keys(out).length === 0) return null;
  return out;
}
function getEmailConfig(teamId) {
  const team = getTeamById(teamId);
  if (team && team.email && typeof team.email === 'object' && !Array.isArray(team.email)) {
    const e = team.email;
    return { defaultCC: Array.isArray(e.defaultCC) ? [...e.defaultCC] : [], defaultTo: Array.isArray(e.defaultTo) ? [...e.defaultTo] : [], smtp: { from: (e.smtp && typeof e.smtp === 'object' && typeof e.smtp.from === 'string' ? e.smtp.from.trim() : '') } };
  }
  try { const raw = require('fs').readFileSync(EMAIL_CONFIG_PATH, 'utf8'); const cfg = raw && raw.trim() ? JSON.parse(raw) : {}; return { defaultCC: Array.isArray(cfg.defaultCC) ? [...cfg.defaultCC] : [], defaultTo: Array.isArray(cfg.defaultTo) ? [...cfg.defaultTo] : [], smtp: { from: (cfg.smtp && typeof cfg.smtp.from === 'string' ? cfg.smtp.from : '') } }; } catch { return { defaultCC: [], defaultTo: [], smtp: { from: '' } }; }
}
function getEmailDefaultCC(teamId) { return getEmailConfig(teamId).defaultCC; }
function getEmailDefaultTo(teamId) { return getEmailConfig(teamId).defaultTo; }
function getEmailSmtpFrom(teamId) { return getEmailConfig(teamId).smtp.from; }
function getSmtpHost() { try { const raw = require('fs').readFileSync(EMAIL_CONFIG_PATH, 'utf8'); const cfg = raw && raw.trim() ? JSON.parse(raw) : {}; return cfg?.smtp?.host || ''; } catch { return ''; } }

// ── Generic Emailer CC per-team (A25) — defaultCC/optionalCCRecipients; projectTeamFields org-wide stays global ──
const GENERIC_EMAILER_CC_CONFIG_PATH = process.env.GENERIC_EMAILER_CC_CONFIG_PATH || path.join(__dirname, '..', 'config', 'genericEmailerCCConfig.json');
function normalizeGenericEmailerCC(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { defaultCC: [], optionalCCRecipients: [] };
  const out = {};
  if (raw.defaultCC !== undefined) out.defaultCC = Array.isArray(raw.defaultCC) ? dedupeEmails(raw.defaultCC) : dedupeEmails(String(raw.defaultCC).split(/[,;\n]+/));
  if (raw.optionalCCRecipients !== undefined) out.optionalCCRecipients = Array.isArray(raw.optionalCCRecipients) ? dedupeEmails(raw.optionalCCRecipients) : dedupeEmails(String(raw.optionalCCRecipients).split(/[,;\n]+/));
  if (Object.keys(out).length === 0) return null;
  return out;
}
function getGenericEmailerCC(teamId) {
  const team = getTeamById(teamId);
  if (team && team.genericEmailerCC && typeof team.genericEmailerCC === 'object' && !Array.isArray(team.genericEmailerCC)) {
    const g = team.genericEmailerCC;
    return { defaultCC: Array.isArray(g.defaultCC) ? [...g.defaultCC] : [], optionalCCRecipients: Array.isArray(g.optionalCCRecipients) ? [...g.optionalCCRecipients] : [] };
  }
  try { const raw = fs.readFileSync(GENERIC_EMAILER_CC_CONFIG_PATH, 'utf8'); const cfg = raw && raw.trim() ? JSON.parse(raw) : {}; return { defaultCC: Array.isArray(cfg.defaultCC) ? [...cfg.defaultCC] : [], optionalCCRecipients: Array.isArray(cfg.optionalCCRecipients) ? [...cfg.optionalCCRecipients] : [] }; } catch { return { defaultCC: [], optionalCCRecipients: [] }; }
}
function getGenericEmailerProjectTeamFields() { try { const raw = fs.readFileSync(GENERIC_EMAILER_CC_CONFIG_PATH, 'utf8'); const cfg = raw && raw.trim() ? JSON.parse(raw) : {}; return Array.isArray(cfg.projectTeamFields) ? cfg.projectTeamFields : []; } catch { return []; } }

// ── Email Sender CC per-team (A24) — defaultCC; projectTeamFields org-wide stays global ──
const EMAIL_SENDER_CC_CONFIG_PATH = process.env.EMAIL_SENDER_CC_CONFIG_PATH || path.join(__dirname, '..', 'config', 'emailSenderCCConfig.json');
function normalizeEmailSenderCC(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { defaultCC: [] };
  const out = {};
  if (raw.defaultCC !== undefined) out.defaultCC = Array.isArray(raw.defaultCC) ? dedupeEmails(raw.defaultCC) : dedupeEmails(String(raw.defaultCC).split(/[,;\n]+/));
  if (Object.keys(out).length === 0) return null;
  return out;
}
function getEmailSenderCC(teamId) {
  const team = getTeamById(teamId);
  if (team && team.emailSenderCC && typeof team.emailSenderCC === 'object' && !Array.isArray(team.emailSenderCC)) {
    const e = team.emailSenderCC;
    return { defaultCC: Array.isArray(e.defaultCC) ? [...e.defaultCC] : [] };
  }
  try { const raw = fs.readFileSync(EMAIL_SENDER_CC_CONFIG_PATH, 'utf8'); const cfg = raw && raw.trim() ? JSON.parse(raw) : {}; return { defaultCC: Array.isArray(cfg.defaultCC) ? [...cfg.defaultCC] : [] }; } catch { return { defaultCC: [] }; }
}
function getEmailSenderDefaultCC(teamId) { return getEmailSenderCC(teamId).defaultCC; }

// ── OnCall per-team (A19) — onCallProject + reportDefaults; global customfield_/jiraBaseUrl stay in oncallConfig.json ──
function normalizeOncall(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('oncall must be an object { onCallProject, reportDefaults }');
  const out = {};
  if (raw.onCallProject !== undefined) {
    const v = String(raw.onCallProject || '').trim();
    if (v) {
      if (!/^[A-Z][A-Z0-9_]+$/i.test(v)) throw new Error(`oncall.onCallProject "${v}" must be JIRA project key`);
      out.onCallProject = v;
    }
  }
  if (raw.reportDefaults !== undefined) {
    if (raw.reportDefaults == null) out.reportDefaults = { to: [], cc: [] };
    else if (typeof raw.reportDefaults !== 'object' || Array.isArray(raw.reportDefaults)) throw new Error('oncall.reportDefaults must be { to, cc }');
    else {
      const to = Array.isArray(raw.reportDefaults.to) ? raw.reportDefaults.to.map((s)=>String(s).trim()).filter(Boolean) : [];
      const cc = Array.isArray(raw.reportDefaults.cc) ? raw.reportDefaults.cc.map((s)=>String(s).trim()).filter(Boolean) : [];
      out.reportDefaults = { to, cc };
    }
  }
  if (Object.keys(out).length===0) return null;
  return out;
}
function getOncallConfig(teamId) {
  const team = getTeamById(teamId);
  if (!team || !team.oncall || typeof team.oncall !== 'object') return { onCallProject: 'OnCall', reportDefaults: { to: [], cc: [] } };
  const o = team.oncall;
  const onCallProject = typeof o.onCallProject === 'string' && o.onCallProject.trim() ? String(o.onCallProject).trim() : 'OnCall';
  const rd = o.reportDefaults && typeof o.reportDefaults === 'object' ? o.reportDefaults : {};
  const to = Array.isArray(rd.to) ? rd.to.map((s)=>String(s).trim()).filter(Boolean) : [];
  const cc = Array.isArray(rd.cc) ? rd.cc.map((s)=>String(s).trim()).filter(Boolean) : [];
  return { onCallProject, reportDefaults: { to, cc } };
}
function getOnCallProject(teamId) { return getOncallConfig(teamId).onCallProject; }
function getReportDefaults(teamId) { return getOncallConfig(teamId).reportDefaults; }

// ── Team JQL Configs — separate per-team store (popup) ──────────────────────
// Shape: { teams: { [teamId]: Array<{id,label,jql,createdAt,updatedAt,createdBy}> } }
// Product-agnostic, env-aware path, never falls back, honor TEAM_JQL_CONFIG_PATH.
let jqlCache = { config: null, mtimeMs: -1 };
function bustJqlRequireCache() {
  try { delete require.cache[require.resolve(TEAM_JQL_CONFIG_PATH)]; } catch (_) {}
}
function loadTeamJqlConfigs() {
  try {
    let stat;
    try { stat = fs.statSync(TEAM_JQL_CONFIG_PATH); if (!stat || typeof stat.mtimeMs !== 'number') throw new Error('invalid stat'); } catch { stat = { mtimeMs: -1 }; }
    if (jqlCache.config && stat.mtimeMs !== -1 && jqlCache.mtimeMs === stat.mtimeMs) return jqlCache.config;
    bustJqlRequireCache();
    const parsed = require(TEAM_JQL_CONFIG_PATH) || {};
    const teams = parsed.teams && typeof parsed.teams === 'object' ? parsed.teams : {};
    // normalize keys lowercase
    const normTeams = {};
    for (const [k, v] of Object.entries(teams)) {
      const nk = normalizeTeamId(k) || String(k).trim();
      if (!nk) continue;
      normTeams[nk] = Array.isArray(v) ? v : [];
    }
    const config = { teams: normTeams };
    jqlCache = { config, mtimeMs: stat.mtimeMs };
    return config;
  } catch (e) {
    console.warn('teamJqlConfigs load failed:', e.message);
    return jqlCache.config || { teams: {} };
  }
}
function invalidateTeamJqlCache() { jqlCache = { config: null, mtimeMs: -1 }; bustJqlRequireCache(); }
function saveTeamJqlConfigs(config) {
  const teams = config && config.teams && typeof config.teams === 'object' ? config.teams : {};
  const normTeams = {};
  for (const [k, v] of Object.entries(teams)) {
    const nk = normalizeTeamId(k) || String(k).trim().toLowerCase();
    if (!nk) continue;
    normTeams[nk] = Array.isArray(v) ? v : [];
  }
  const toWrite = { teams: normTeams };
  fs.writeFileSync(TEAM_JQL_CONFIG_PATH, JSON.stringify(toWrite, null, 2), 'utf8');
  invalidateTeamJqlCache();
  return loadTeamJqlConfigs();
}
function getTeamJqlConfigs(teamId) {
  const nid = normalizeTeamId(teamId);
  if (!nid) return [];
  const cfg = loadTeamJqlConfigs();
  return Array.isArray(cfg.teams[nid]) ? cfg.teams[nid] : [];
}

module.exports = {
  TEAM_CONFIG_PATH,
  KPI_CONFIG_PATH,
  ALLOWED_USERS_PATH,
  RELEASE_VERSIONS_EMAIL_CONFIG_PATH,
  RELEASE_VERSIONS_COLUMNS_CONFIG_PATH,
  RELEASE_VERSIONS_CC_CONFIG_PATH,
  DEPENDENCY_VIEW_CONFIG_PATH,
  SCHEDULES_CONFIG_PATH,
  JIRA_FIELDS_HISTORY_SOS_PATH,
  TEAM_JQL_CONFIG_PATH,
  DELIVERY_DEFAULTS_PATH,
  normalizeTeamId,
  normalizeTeamsList,
  findTeamInList,
  loadKpiConfigSync,
  loadStandardKpiIds,
  getKpisForTeam,
  sortKpisByOrder,
  loadTeamBoardConfig,
  saveTeamBoardConfig,
  invalidateTeamBoardCache,
  getTeamById,
  getTeamBaseFilter,
  getTeamSprintBaseFilter,
  getTeamSosBaseFilter,
  getTeamLeadership,
  getComponentOwnership,
  getComponentOwnerForComponent,
  loadDeliveryDefaults,
  invalidateDeliveryCache,
  getStandardCompanions,
  getStandardDisciplines,
  getStandardComponentProjects,
  DEFAULT_CAPACITY_CONFIG,
  getCapacityConfig,
  getCapacityConfigRaw,
  getDefaultCapacityConfig,
  normalizeCapacityConfig,
  normalizeReleaseColumns,
  getReleaseColumns,
  getReleaseBaseFilters,
  getDefaultReleaseVersion,
  getReleaseGateDates,
  getCheckpointDates,
  normalizeReleaseEmailCC,
  getReleaseEmailCC,
  getDefaultCC,
  getMustFixLeadershipCC,
  getVersionDRIs,
  EMAIL_CONFIG_PATH,
  normalizeEmail,
  getEmailConfig,
  getEmailDefaultCC,
  getEmailDefaultTo,
  getEmailSmtpFrom,
  getSmtpHost,
  GENERIC_EMAILER_CC_CONFIG_PATH,
  normalizeGenericEmailerCC,
  getGenericEmailerCC,
  getGenericEmailerProjectTeamFields,
  EMAIL_SENDER_CC_CONFIG_PATH,
  normalizeEmailSenderCC,
  getEmailSenderCC,
  getEmailSenderDefaultCC,
  normalizeOncall,
  getOncallConfig,
  getOnCallProject,
  getReportDefaults,
  normalizeDependencyView,
  getDependencyView,
  normalizeLeaderOrg,
  getLeaderOrg,
  normalizeCompanionTemplates,
  renderCompanionTpl,
  getCompanionTemplates,
  getCompanionTemplatesRendered,
  normalizeCfdcfi,
  getCfdcfiConfig,
  getCfdcfiTeams,
  loadTeamJqlConfigs,
  saveTeamJqlConfigs,
  getTeamJqlConfigs,
  invalidateTeamJqlCache,
};
