/**
 * Release Projects Config — per-product via ProductService.
 * Deprecated global releaseProjectsConfig.json is archived; this shim
 * now delegates to teamBoardConfig.json (ProductService) and requires
 * productId. No NDB fallback — throws if missing.
 */

const { loadTeamBoardConfig } = require('./teamConfig');

function _requireProductId(productId) {
  if (!productId || !String(productId).trim()) {
    throw new Error('releaseProjectsConfig: productId is required — pass active productId, never use default project');
  }
  return String(productId).trim();
}

// Sync shim for callers that already have product config in memory; prefer async version
function getReleaseProjectsSync(productId) {
  const pid = _requireProductId(productId);
  const cfg = loadTeamBoardConfig();
  const team = (cfg.teams || []).find((t) => String(t.id).trim().toLowerCase() === pid.toLowerCase());
  if (!team || !team.releaseProjects || !team.releaseProjects.primary) {
    throw new Error(`ProductService: product '${pid}' has no releaseProjects.primary configured.`);
  }
  const primary = String(team.releaseProjects.primary).trim().toUpperCase();
  const companions = Array.isArray(team.releaseProjects.companions)
    ? team.releaseProjects.companions.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
    : [];
  const seen = new Set();
  const out = [];
  for (const k of [primary, ...companions]) {
    if (!seen.has(k)) { seen.add(k); out.push(k); }
  }
  return out;
}

function getReleaseProjects(productId) {
  if (!productId) {
    throw new Error('getReleaseProjects(productId) is required — global fallback removed');
  }
  return getReleaseProjectsSync(productId);
}

function getDefaultReleaseProject(productId) {
  return getReleaseProjects(productId)[0];
}

function getCompanionReleaseProjects(productId) {
  return getReleaseProjects(productId).slice(1);
}

function releaseProjectsForTeam(productId) {
  if (!productId) {
    throw new Error('releaseProjectsForTeam(productId) is required — pass productId, not projectKey');
  }
  return getReleaseProjectsSync(productId);
}

// ── Companion / exclude helpers (A13) ────────────────────────────────────────
// Per-product via teamBoardConfig.json — no hardcoded DEFAULT_COMPANION_PROJECTS.

function getCompanionDisciplineKeys(productId) {
  const pid = _requireProductId(productId);
  const cfg = loadTeamBoardConfig();
  const team = (cfg.teams || []).find((t) => String(t.id).trim().toLowerCase() === pid.toLowerCase());
  if (!team || !Array.isArray(team.companionDisciplines)) return [];
  return team.companionDisciplines.map((d) => String(d.projectKey || d).trim().toUpperCase()).filter(Boolean);
}

function getFeatureProjectExcludeKeys(productId) {
  const pid = _requireProductId(productId);
  const cfg = loadTeamBoardConfig();
  const team = (cfg.teams || []).find((t) => String(t.id).trim().toLowerCase() === pid.toLowerCase());
  if (!team) return [];
  const feat = String(team.featureProjectKey || '').trim().toUpperCase();
  return feat ? [feat] : [];
}

function getCompanionComponentProjectKeys(productId) {
  const pid = _requireProductId(productId);
  const cfg = loadTeamBoardConfig();
  const team = (cfg.teams || []).find((t) => String(t.id).trim().toLowerCase() === pid.toLowerCase());
  if (!team || !Array.isArray(team.companionComponentProjects)) return [];
  return team.companionComponentProjects.map((k) => String(k).trim().toUpperCase()).filter(Boolean);
}

// Legacy no-arg form — throw clearly instead of returning NDB fallback
function getReleaseProjectsConfig() {
  throw new Error('getReleaseProjectsConfig() is removed — read teams[].releaseProjects from teamBoardConfig.json via ProductService');
}

module.exports = {
  getReleaseProjectsConfig,
  getDefaultReleaseProject,
  getCompanionReleaseProjects,
  getReleaseProjects,
  releaseProjectsForTeam,
  getReleaseProjectsSync,
  getCompanionDisciplineKeys,
  getFeatureProjectExcludeKeys,
  getCompanionComponentProjectKeys,
};
