/**
 * Small JIRA helpers that are shared across every JIRA route family.
 * Pulled out of server/routes/jira/index.js during Phase 2a.
 *
 * Specifically these are:
 *   - upstreamStatus           — translate JIRA 501 -> 502 for client responses
 *   - getDefaultReleaseBaseFilter  — "filter={version}-All"
 *   - getTeamConfig            — find a team object in teamBoardConfig
 *   - getConfigOverride        — release-specific overrides from columns config
 *   - getReleaseBaseFilter     — orchestrates all of the above
 */

const path = require('path');
const { getTeamById, loadTeamBoardConfig } = require('./teamConfig');

const { RELEASE_VERSIONS_COLUMNS_CONFIG_PATH: COLUMNS_CONFIG_PATH } = require('./teamConfig');

/**
 * JIRA occasionally returns 501 Not Implemented for queries we know are valid.
 * Translate that to 502 Bad Gateway for clients so the UI doesn't display a
 * misleading "feature missing" error.
 */
const upstreamStatus = (status) => (status === 501 ? 502 : status);

/**
 * Default release base filter when no override is configured.
 * Convention: "filter={version}-All" (e.g. "NDB-2.11" -> "filter=NDB-2.11-All").
 */
function getDefaultReleaseBaseFilter(releaseVersion) {
  if (!releaseVersion || typeof releaseVersion !== 'string') return null;
  const v = releaseVersion.trim();
  return v ? `filter=${v}-All` : null;
}

/**
 * Look up a team object in teamBoardConfig.json by id (case-insensitive).
 * Reads through the mtime-cached loader so a saved baseFilter is visible
 * on the next request without a process restart.
 */
function getTeamConfig(teamId) {
  return getTeamById(teamId);
}

/**
 * Read releaseVersionsColumnsConfig.json fresh (bypassing require cache) and
 * return the configured override for a release version, if any.
 * The sentinel value "filter=0" means "no override, use default".
 */
function getConfigOverride(releaseVersion, teamId) {
  if (teamId) {
    try {
      const team = getTeamById(teamId);
      const map = team?.releaseColumns?.releaseBaseFilters || {};
      const override = map[releaseVersion] ? String(map[releaseVersion]).trim() : '';
      if (override && override !== 'filter=0') return override;
    } catch (_) {}
  }
  try {
    delete require.cache[require.resolve(COLUMNS_CONFIG_PATH)];
    const config = require(COLUMNS_CONFIG_PATH);
    const map = config.releaseBaseFilters || {};
    const override = map[releaseVersion] ? String(map[releaseVersion]).trim() : '';
    return (override && override !== 'filter=0') ? override : null;
  } catch (e) {
    return null;
  }
}

/**
 * Resolve the release base filter for a release version. Tries (in order):
 *   1. Per-team override from teams[].releaseColumns.releaseBaseFilters
 *   2. Global fallback from releaseVersionsColumnsConfig.json
 *   3. Default pattern: filter={version}-All
 */
function getReleaseBaseFilter(releaseVersion, teamId) {
  return getConfigOverride(releaseVersion, teamId) || getDefaultReleaseBaseFilter(releaseVersion);
}

/**
 * Resolve a team-scoped context from an optional teamId. Applies the
 * standard NDB-Ops fallback chain:
 *   1. The teamId the caller passed in
 *   2. teamBoardConfig.defaultTeamId
 *   3. The first team in the array (so we never return null in dev)
 *
 * Returns { effectiveTeamId, team, projectKey } so each caller can
 * destructure what it needs without re-loading the config.
 */
function resolveTeam(teamId) {
  const config = loadTeamBoardConfig();
  const teams = config.teams || [];
  const team = getTeamById(teamId) || getTeamById(config.defaultTeamId) || teams[0] || null;
  return {
    effectiveTeamId: (team && team.id) || teamId || config.defaultTeamId || null,
    team,
    projectKey: team && team.projectKey ? team.projectKey : null,
  };
}

/**
 * Resolve exactly the requested team. No fallback to NDB / defaultTeamId.
 * Version listing and team-scoped fetches must use this so Prism-Infra
 * never silently loads ERA/NDB.
 */
function resolveRequestedTeam(teamId) {
  const team = getTeamById(teamId);
  return {
    effectiveTeamId: team && team.id ? team.id : null,
    team: team || null,
    projectKey: team && team.projectKey ? team.projectKey : null,
  };
}

/**
 * Standard error responder for service-backed route handlers. Maps the
 * { statusCode, message, details? } shape thrown by services into the
 * { success: false, error, message, details? } JSON envelope the client
 * expects. Use this in catch blocks so every endpoint reports failures
 * the same way.
 *
 * - 400-class errors echo the service's message as the user-facing `error`.
 * - Other statuses use `fallbackMessage` so internals don't leak.
 * - `error.details` (set by services for upstream JIRA payloads) passes
 *   through when present.
 */
function sendServiceError(res, error, fallbackMessage, opts = {}) {
  const status = error.statusCode || error.response?.status || 500;
  const isClientError = status >= 400 && status < 500;
  if (error.code === 'TEAM_CONFIG_MISSING') {
    return res.status(status).json({
      success: false,
      code: 'TEAM_CONFIG_MISSING',
      field: error.field || 'team config',
      message: error.message || fallbackMessage,
      error: error.message || fallbackMessage,
    });
  }
  const body = {
    success: false,
    error: isClientError ? (error.message || fallbackMessage) : fallbackMessage,
    message: error.message,
  };
  if (error.code) body.code = error.code;
  if (error.field) body.field = error.field;
  if (error.publicError) body.publicError = error.publicError;
  if (error.details !== undefined) body.details = error.details;
  if (opts.includeStack && process.env.NODE_ENV !== 'production') {
    body.stack = error.stack;
  }
  return res.status(status).json(body);
}

module.exports = {
  upstreamStatus,
  getDefaultReleaseBaseFilter,
  getTeamConfig,
  getConfigOverride,
  getReleaseBaseFilter,
  resolveTeam,
  resolveRequestedTeam,
  sendServiceError,
};
