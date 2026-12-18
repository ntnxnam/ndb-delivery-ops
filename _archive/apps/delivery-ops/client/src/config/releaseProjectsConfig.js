export const DEFAULT_RELEASE_PROJECT = 'ERA';
export const DEFAULT_COMPANION_RELEASE_PROJECTS = ['FEAT', 'SDL', 'LBDR', 'TECHPUBS', 'LEG', 'SR'];
export const DEFAULT_RELEASE_PROJECTS = [DEFAULT_RELEASE_PROJECT, ...DEFAULT_COMPANION_RELEASE_PROJECTS];

export function releaseProjectsForTeam(projectKey) {
  const key = String(projectKey || '').trim().toUpperCase();
  const projects = [];
  if (key) projects.push(key);
  for (const companion of DEFAULT_COMPANION_RELEASE_PROJECTS) {
    if (companion !== key) projects.push(companion);
  }
  return projects.length ? projects : [...DEFAULT_RELEASE_PROJECTS];
}
