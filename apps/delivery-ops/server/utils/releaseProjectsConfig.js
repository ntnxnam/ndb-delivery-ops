/**
 * Release Projects Config Utility
 *
 * Single source of truth for release project registry (product-agnostic).
 * Reads from server/config/releaseProjectsConfig.json with env override support.
 */

const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, '../config/releaseProjectsConfig.json');
let cachedConfig = null;

function loadConfig() {
  if (cachedConfig) return cachedConfig;
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    cachedConfig = JSON.parse(raw);
  } catch (_e) {
    cachedConfig = {};
  }
  return cachedConfig;
}

function getReleaseProjectsConfig() {
  return loadConfig();
}

function getDefaultReleaseProject() {
  if (process.env.RELEASE_DEFAULT_PROJECT) return String(process.env.RELEASE_DEFAULT_PROJECT).trim().toUpperCase();
  const cfg = loadConfig();
  return cfg.defaultReleaseProject || 'ERA';
}

function getCompanionReleaseProjects() {
  if (process.env.RELEASE_COMPANION_PROJECTS) {
    return String(process.env.RELEASE_COMPANION_PROJECTS).split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  }
  const cfg = loadConfig();
  return Array.isArray(cfg.companionReleaseProjects) && cfg.companionReleaseProjects.length
    ? cfg.companionReleaseProjects
    : ['FEAT', 'SDL', 'LBDR', 'TECHPUBS', 'LEG', 'SR'];
}

function getReleaseProjects() {
  const cfg = loadConfig();
  if (Array.isArray(cfg.releaseProjects) && cfg.releaseProjects.length) return cfg.releaseProjects;
  return [getDefaultReleaseProject(), ...getCompanionReleaseProjects()];
}

function releaseProjectsForTeam(projectKey) {
  const key = String(projectKey || '').trim().toUpperCase();
  const companion = getCompanionReleaseProjects();
  const projects = [];
  if (key) projects.push(key);
  for (const c of companion) {
    if (c !== key) projects.push(c);
  }
  return projects.length ? projects : [getDefaultReleaseProject(), ...companion];
}

module.exports = {
  getReleaseProjectsConfig,
  getDefaultReleaseProject,
  getCompanionReleaseProjects,
  getReleaseProjects,
  releaseProjectsForTeam,
};
