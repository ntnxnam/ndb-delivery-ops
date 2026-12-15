/**
 * List JIRA component names for a project.
 * Shared by teamInspectService (Detect) and componentCoverageService.
 */

async function listProjectComponents(jira, projectKey) {
  const key = String(projectKey || '').trim().toUpperCase();
  const res = await jira.get(`/rest/api/2/project/${encodeURIComponent(key)}/components`, { timeout: 15000 });
  const components = (Array.isArray(res.data) ? res.data : [])
    .map((component) => String(component?.name || '').trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    .map((name) => ({ name, count: null, primaryComponents: [], suggested: true }));
  return {
    projectKey: key,
    components,
    featureComponents: Object.fromEntries(components.map((component) => [component.name, []])),
  };
}

module.exports = { listProjectComponents };
