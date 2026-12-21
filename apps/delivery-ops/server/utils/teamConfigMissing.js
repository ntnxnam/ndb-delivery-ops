/**
 * TEAM_CONFIG_MISSING helper — maps required ProductService throws to 4xx.
 * Required getters: getProduct, getSprintCalendar, getReleaseProjects / getDefaultReleaseProject / getCompanion* / releaseProjectsForTeam.
 * Optional getters (homeProjects, gapPrefixes, etc.) return [] and never hit here.
 */

function isTeamConfigMissingError(err) {
  if (!err || !err.message) return false;
  const m = String(err.message);
  return (
    m.includes('has no sprintCalendar configured') ||
    m.includes('has no releaseProjects') ||
    m.includes('releaseProjectsConfig: productId is required') ||
    m.includes('getReleaseProjects(productId) is required') ||
    m.includes('ProductService: unknown productId') ||
    m.includes('releaseProjectsForTeam(productId) is required')
  );
}

function fieldForTeamConfigError(err) {
  if (!err || !err.message) return 'team config';
  const m = String(err.message);
  if (m.includes('sprintCalendar')) return 'sprintCalendar';
  if (m.includes('releaseProjects')) return 'releaseProjects.primary';
  if (m.includes('unknown productId')) return 'team';
  return 'team config';
}

function toTeamConfigMissingBody(err, productId) {
  const field = fieldForTeamConfigError(err);
  const team = productId ? String(productId) : 'team';
  return {
    code: 'TEAM_CONFIG_MISSING',
    field,
    message: `Set ${field} for ${team} in Admin`,
    productId: productId || null,
    detail: String(err.message || err),
  };
}

function sendTeamConfigMissing(res, err, productId) {
  const body = toTeamConfigMissingBody(err, productId);
  const status = 400;
  if (res && typeof res.status === 'function') {
    return res.status(status).json(body);
  }
  const e = new Error(body.message);
  e.statusCode = status;
  e.code = body.code;
  e.field = body.field;
  throw e;
}

module.exports = { isTeamConfigMissingError, fieldForTeamConfigError, toTeamConfigMissingBody, sendTeamConfigMissing };
