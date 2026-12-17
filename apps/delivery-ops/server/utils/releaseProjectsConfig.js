/**
 * Release Projects Config — per-product via ProductService.
 * Deprecated global releaseProjectsConfig.json is archived; this shim
 * now delegates to teamBoardConfig.json (ProductService) and requires
 * productId. No NDB fallback — throws if missing.
 */

let _sharedPromise = null;
function getShared() {
  if (!_sharedPromise) _sharedPromise = import('@portfolio-delivery-ops/shared');
  return _sharedPromise;
}
const path = require('path');

const PRODUCT_CONFIG_PATH = path.join(__dirname, '../config/teamBoardConfig.json');

async function _getProductService() {
  const { getProductService } = await getShared();
  return getProductService(PRODUCT_CONFIG_PATH);
}

function _requireProductId(productId) {
  if (!productId || !String(productId).trim()) {
    throw new Error('releaseProjectsConfig: productId is required — pass active productId, never fallback to ERA');
  }
  return String(productId).trim();
}

// Sync shim for callers that already have product config in memory; prefer async version
function getReleaseProjectsSync(productId) {
  const pid = _requireProductId(productId);
  // Lazy require to avoid ESM sync issue — use sync read via productService singleton if available
  // Fallback: try sync load via direct JSON read if shared not loaded
  try {
    const fs = require('fs');
    const raw = fs.readFileSync(PRODUCT_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const team = (parsed.teams || []).find((t) => String(t.id).trim().toLowerCase() === pid.toLowerCase());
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
  } catch (e) {
    throw e;
  }
}

function getReleaseProjects(productId) {
  if (!productId) {
    throw new Error('getReleaseProjects(productId) is required — global fallback removed (was ERA)');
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
};
