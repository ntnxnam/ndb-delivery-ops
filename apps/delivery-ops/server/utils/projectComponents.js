/**
 * List JIRA components for a project.
 * Shared by teamInspectService (Detect) and componentCoverageService.
 */

async function listProjectComponents(jira, projectKey) {
  const key = String(projectKey || '').trim().toUpperCase();
  const res = await jira.get(`/rest/api/2/project/${encodeURIComponent(key)}/components`, { timeout: 15000 });
  const raw = Array.isArray(res.data) ? res.data : [];
  const components = raw
    .filter((c) => c.archived !== true && c.deleted !== true)
    .map((c) => ({
      id: c.id, name: String(c.name || '').trim(), description: c.description || '', lead: c.lead || null, assigneeType: c.assigneeType || null, isAssigneeTypeValid: c.isAssigneeTypeValid, project: c.project || c.projectId || key,
      count: null, primaryComponents: [], suggested: true
    }))
    .filter((c) => c.name)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return {
    projectKey: key,
    components,
    featureComponents: Object.fromEntries(components.map((component) => [component.name, []])),
  };
}

module.exports = { listProjectComponents };
