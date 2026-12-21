/**
 * Shared JQL builders for Component Report — single source of truth (D3, D41).
 * Mirrors shared/src/domain/componentReportDerive.ts buildComponentKpiJql for browser use.
 * No Node builtins — safe for React.
 */

export function buildKpiJql(component, kpiJql, releases) {
  const esc = (component || '').replace(/"/g, '\\"');
  const comp = `(component = "${esc}" OR "Primary Component" = "${esc}")`;
  const scope = releases && releases.length > 0 ? ` AND fixVersion in (${releases.map((r) => `"${r}"`).join(', ')})` : '';
  const kpi = kpiJql ? ` AND (${kpiJql})` : '';
  return `${comp}${kpi}${scope}`;
}

export function buildCellJql(component, colKey, releases) {
  const esc = (component || '').replace(/"/g, '\\"');
  const comp = `(component = "${esc}" OR "Primary Component" = "${esc}")`;
  const typeMap = { Bug: 'issuetype = Bug', TaskUnit: 'issuetype in (Task, "Unit Test")', Improvement: 'issuetype = Improvement', Test: 'issuetype = Test', Other: 'issuetype not in (Bug, Task, "Unit Test", Improvement, Test)' };
  const type = typeMap[colKey] || '';
  const fv = releases && releases.length > 0 ? ` AND fixVersion in (${releases.map((r) => `"${r}"`).join(', ')})` : '';
  return `${comp} AND ${type}${fv}`;
}

export function jiraSearchUrl(jiraBaseUrl, jql) {
  if (!jiraBaseUrl) return `issues/?jql=${encodeURIComponent(jql)}`;
  const base = String(jiraBaseUrl).replace(/\/+$/, '');
  return `${base}/issues/?jql=${encodeURIComponent(jql)}`;
}

export function jiraBrowseUrl(jiraBaseUrl, jiraKey) {
  if (!jiraBaseUrl) return `browse/${jiraKey}`;
  const base = String(jiraBaseUrl).replace(/\/+$/, '');
  return `${base}/browse/${jiraKey}`;
}
