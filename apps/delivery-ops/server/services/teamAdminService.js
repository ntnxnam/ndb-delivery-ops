/**
 * Team Management persistence: create, update, list, and smoke-test teams
 * in teamBoardConfig.json. Everything except name and id is detected from
 * the team's base filter (see teamInspectService).
 */

const fs = require('fs');
const path = require('path');
const { loadTeamBoardConfig, saveTeamBoardConfig, normalizeTeamId } = require('../utils/teamConfig');
const { parseSprintCalendar } = require('../utils/sprintCalendar');
const { sprintScopeFromBaseFilter, isUnreleasedVersion } = require('../utils/teamScope');

function getKpiConfigPath() { return process.env.KPI_CONFIG_PATH || path.join(__dirname, '../config/kpiConfig.json'); }
function getAllowedUsersPath() { return process.env.ALLOWED_USERS_CONFIG_PATH || path.join(__dirname, '../config/allowedUsers.json'); }
const TEAM_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]+$/;
const LEGACY_FIELDS = ['projectType', 'versionPatterns', 'sprintBaseFilter'];

function httpError(statusCode, error, message) {
  const err = new Error(message || error);
  err.statusCode = statusCode;
  err.publicError = error;
  return err;
}

function readJson(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw && raw.trim() ? JSON.parse(raw) : {};
  } catch (_e) {
    return {};
  }
}

function slugifyTeamId(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

function normalizeFeatureComponents(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, children] of Object.entries(raw)) {
    const name = String(key || '').trim();
    if (!name) continue;
    const list = Array.isArray(children) ? children : [];
    out[name] = [...new Set(list.map((c) => String(c || '').trim()).filter(Boolean))].sort();
  }
  return out;
}

/** Managed fields present in the body; undefined means "not supplied". */
function pickManagedFields(body) {
  const fields = {};
  if (body.name !== undefined) fields.name = String(body.name || '').trim();
  if (body.baseFilter !== undefined) fields.baseFilter = String(body.baseFilter || '').trim();
  if (body.projectKey !== undefined) fields.projectKey = String(body.projectKey || '').trim().toUpperCase();
  if (body.boardId !== undefined) {
    const id = Number(body.boardId);
    fields.boardId = Number.isInteger(id) && id > 0 ? id : null;
  }
  if (body.sprintCalendar !== undefined) fields.sprintCalendar = parseSprintCalendar(body.sprintCalendar);
  if (body.featureComponents !== undefined) fields.featureComponents = normalizeFeatureComponents(body.featureComponents);
  return fields;
}

function assertValidTeam(team) {
  if (!team.name) throw httpError(400, 'name is required');
  if (!team.baseFilter) throw httpError(400, 'baseFilter is required');
  if (!team.projectKey || !PROJECT_KEY_PATTERN.test(team.projectKey)) {
    throw httpError(400, 'projectKey is required', 'Run Detect on the base filter to fill in the JIRA project.');
  }
  if (!team.sprintCalendar) {
    throw httpError(400, 'sprintCalendar is required', 'Detect the sprint calendar from the team\'s scrum board.');
  }
}

function stripLegacy(team) {
  const out = { ...team };
  LEGACY_FIELDS.forEach((f) => delete out[f]);
  if (out.boardId == null) delete out.boardId;
  return out;
}

function listTeams() {
  const config = loadTeamBoardConfig();
  const kpiConfig = readJson(getKpiConfigPath());
  const teams = (config.teams || []).map((team) => ({
    ...team,
    sprintScope: sprintScopeFromBaseFilter(team.baseFilter),
    kpiCount: (kpiConfig.teams?.[team.id] || []).length,
  }));
  return { teams, defaultTeamId: config.defaultTeamId };
}

function createTeam(body = {}) {
  const fields = pickManagedFields(body);
  const id = normalizeTeamId(body.id) || slugifyTeamId(fields.name);
  if (!TEAM_ID_PATTERN.test(id)) {
    throw httpError(400, 'Invalid team code', 'Use lowercase letters, digits, and dashes (max 40).');
  }
  const team = stripLegacy({ id, ...fields });
  assertValidTeam(team);

  const config = loadTeamBoardConfig();
  if ((config.teams || []).some((t) => normalizeTeamId(t.id) === id)) {
    throw httpError(409, 'Team already exists', `Team with id "${id}" already exists`);
  }
  saveTeamBoardConfig({ ...config, teams: [...(config.teams || []), team] });

  const kpiConfigPath = getKpiConfigPath();
  const kpiConfig = readJson(kpiConfigPath);
  if (!kpiConfig.teams?.[id]) {
    kpiConfig.teams = { ...(kpiConfig.teams || {}), [id]: [] };
    fs.writeFileSync(kpiConfigPath, JSON.stringify(kpiConfig, null, 2), 'utf8');
  }
  return team;
}

function updateTeam(teamId, body = {}) {
  const config = loadTeamBoardConfig();
  const teams = [...(config.teams || [])];
  const index = teams.findIndex((t) => normalizeTeamId(t.id) === normalizeTeamId(teamId));
  if (index === -1) throw httpError(404, 'Team not found', `Team with id "${teamId}" not found`);

  const existing = teams[index];
  const team = stripLegacy({ ...existing, ...pickManagedFields(body), id: existing.id });
  assertValidTeam(team);
  teams[index] = team;
  saveTeamBoardConfig({ ...config, teams });
  return team;
}

function getTeam(teamId) {
  const team = (loadTeamBoardConfig().teams || []).find(
    (t) => normalizeTeamId(t.id) === normalizeTeamId(teamId)
  );
  if (!team) throw httpError(404, 'Team not found', `Team with id "${teamId}" not found`);
  return team;
}

function getProductAdmins() {
  return readJson(getAllowedUsersPath()).productAdminUsers || {};
}

function setProductAdmins(teamId, users) {
  const nid = normalizeTeamId(teamId);
  if (!nid) throw httpError(400, 'teamId is required');
  const config = loadTeamBoardConfig();
  if (!config.teams.some((t) => normalizeTeamId(t.id) === nid)) {
    throw httpError(404, 'Team not found', `Team with id "${teamId}" not found`);
  }
  const allowedPath = getAllowedUsersPath();
  const allowed = readJson(allowedPath);
  const normalized = [...new Set(
    (Array.isArray(users) ? users : [])
      .map((u) => String(u || '').trim().toLowerCase().replace(/@nutanix\.com$/i, ''))
      .filter(Boolean)
  )];
  allowed.productAdminUsers = { ...(allowed.productAdminUsers || {}), [nid]: normalized };
  fs.writeFileSync(allowedPath, JSON.stringify(allowed, null, 2), 'utf8');
  try { delete require.cache[require.resolve(allowedPath)]; } catch (_) {}
  return { teamId: nid, users: normalized, productAdminUsers: allowed.productAdminUsers };
}

function errorText(err) {
  return err?.response?.data?.errorMessages?.join(', ') || err?.message || 'Request failed';
}

async function runCheck(fn) {
  try {
    return { valid: true, ...(await fn()) };
  } catch (err) {
    return { valid: false, error: errorText(err) };
  }
}

/**
 * Run the config checks. With `draft` ({ baseFilter, projectKey, name }) the
 * unsaved values are tested, so a team is only persisted after it passes.
 */
async function testTeamConfig(teamId, jira, draft = null) {
  const team = draft
    ? { ...(teamId ? getTeam(teamId) : { id: '' }), ...draft, baseFilter: String(draft.baseFilter || '').trim() }
    : getTeam(teamId);
  if (draft && (!team.baseFilter || !team.projectKey)) {
    throw Object.assign(new Error('baseFilter and projectKey are required'), { statusCode: 400 });
  }
  const sprintScope = sprintScopeFromBaseFilter(team.baseFilter);
  const teamFilterNormalizeService = require('./teamFilterNormalizeService');

  let guidance = null;
  async function checkFilter(jql) {
    try {
      const info = await teamFilterNormalizeService.normalizeBaseFilter(jira, jql);
      if (!info.ok) {
        if (info.savedFilter) {
          guidance = info.notice || info.error;
          return { valid: false, error: info.notice || info.error };
        }
        if (info.unrewritable) {
          return { valid: false, error: info.error };
        }
        return { valid: false, error: info.error };
      }
      if (info.changed) {
        guidance = `${info.notice} Suggested fix: ${info.rewritten}`;
      }
      const probeJql = info.rewritten || jql;
      return { valid: true, issueCount: await jira.searchCount(probeJql), rewritten: info.changed ? info.rewritten : undefined };
    } catch (err) {
      return { valid: false, error: errorText(err) };
    }
  }

  // Check for non-Primary-Component JQL errors (e.g. stale membersOf groups) on the raw filter too,
  // so saved-filter issues outside our auto-fix domain still surface with guidance.
  async function checkRaw(jql) {
    try {
      return { valid: true, issueCount: await jira.searchCount(jql) };
    } catch (err) {
      return { valid: false, error: errorText(err) };
    }
  }

  const baseResult = await checkFilter(team.baseFilter);
  // If base failed due to a saved-filter that also contains stale membersOf, surface that too
  let extraGuidance = null;
  if (!baseResult.valid && team.baseFilter.trim().toLowerCase().startsWith('filter=')) {
    const rawCheck = await checkRaw(team.baseFilter);
    if (!rawCheck.valid && rawCheck.error && rawCheck.error !== baseResult.error) {
      // Raw error has extra context (e.g. membersOf group) beyond Primary Component
      if (rawCheck.error.includes('membersOf')) {
        const groupMatch = rawCheck.error.match(/group\s+'([^']+)'/i);
        const group = groupMatch ? groupMatch[1] : 'unknown group';
        extraGuidance = `The saved filter also references a JIRA group that no longer exists (${group}). Ask the filter owner to fix both the Primary Component values and the group in JIRA, or paste the filter's JQL here with those fixed. Raw JIRA error: ${rawCheck.error}`;
        if (rawCheck.error.includes('does not exist') && !baseResult.error.includes('membersOf')) {
          guidance = guidance ? `${guidance} Also: ${extraGuidance}` : extraGuidance;
        }
      }
    }
  }

  const sprintResult = await checkFilter(sprintScope);

  const results = {
    projectAccess: await runCheck(async () => {
      const res = await jira.get(`/rest/api/2/project/${team.projectKey}`, { timeout: 15000 });
      return { projectName: res.data?.name };
    }),
    versionAccess: await runCheck(async () => {
      const versions = ((await jira.getProjectVersions(team.projectKey)) || []).filter(isUnreleasedVersion);
      return { totalVersions: versions.length, sampleVersions: versions.slice(0, 5).map((v) => v.name) };
    }),
    baseFilter: baseResult,
    sprintScope: sprintResult,
  };
  return {
    success: Object.values(results).every((r) => r.valid),
    teamId: team.id,
    teamName: team.name,
    results,
    ...(guidance ? { guidance } : {}),
  };
}

module.exports = {
  slugifyTeamId,
  normalizeFeatureComponents,
  listTeams,
  createTeam,
  updateTeam,
  testTeamConfig,
  getProductAdmins,
  setProductAdmins,
};
