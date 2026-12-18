/**
 * @deprecated — per-product releaseProjects now live in teamBoardConfig.json teams[].releaseProjects.
 * This file is kept as a shim that throws to surface missed call sites. Use
 * getReleaseProjectsFromTeam(selectedTeam) from utils/jqlTemplates.js instead.
 */

export function getReleaseProjectsFromTeamShim(selectedTeam) {
  if (!selectedTeam || !selectedTeam.releaseProjects || !selectedTeam.releaseProjects.primary) {
    throw new Error('releaseProjectsConfig shim: pass selectedTeam with releaseProjects.primary');
  }
  const primary = String(selectedTeam.releaseProjects.primary).trim().toUpperCase();
  const companions = Array.isArray(selectedTeam.releaseProjects.companions)
    ? selectedTeam.releaseProjects.companions.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
    : [];
  const seen = new Set();
  const out = [];
  for (const k of [primary, ...companions]) if (!seen.has(k)) { seen.add(k); out.push(k); }
  return out;
}

export const DEFAULT_RELEASE_PROJECT = undefined;
export const DEFAULT_COMPANION_RELEASE_PROJECTS = undefined;
export const DEFAULT_RELEASE_PROJECTS = undefined;

export function releaseProjectsForTeam() {
  throw new Error('client releaseProjectsConfig.releaseProjectsForTeam removed — use getReleaseProjectsFromTeam(selectedTeam) from utils/jqlTemplates');
}
