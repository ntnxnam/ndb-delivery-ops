import React from 'react';
import { EW_SCOPES_WE } from './constants';

export function issueTypeId(iss) {
  if (iss?.spanInfo?.id != null) return String(iss.spanInfo.id);
  if (iss?.span != null) return String(iss.span);
  return 'team_internal';
}

export function filterByEwScope(issues, ewScopeId, scopes) {
  if (!ewScopeId || ewScopeId === 'all') return issues || [];
  const scope = (scopes || EW_SCOPES_WE).find((s) => s.id === ewScopeId);
  // Unknown scope for this tab (e.g. ndb_peer on They wait) → empty, not “all”
  if (!scope) return [];
  const allowed = new Set(scope.spans);
  return (issues || []).filter((iss) => allowed.has(issueTypeId(iss)));
}

/** Match JIRA component name on partner tickets — any project. */
export function filterByComponent(issues, componentName) {
  if (!componentName) return issues || [];
  return (issues || []).filter((iss) =>
    (iss.components || []).some((c) => c === componentName)
  );
}

export function uniqueComponentNames(issues) {
  const names = new Set();
  (issues || []).forEach((iss) => {
    (iss.components || []).forEach((c) => {
      if (c) names.add(c);
    });
  });
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

export function withComponentClause(jql, componentName) {
  if (!jql || !componentName) return jql || '';
  const escaped = String(componentName).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `(${jql}) AND component = "${escaped}"`;
}

export function jiraUrlForJql(baseUrl, jql) {
  if (!baseUrl || !jql) return '';
  return `${String(baseUrl).replace(/\/+$/, '')}/issues/?jql=${encodeURIComponent(jql)}`;
}

export function countByEwScope(issues, { excludeHome = false, homeProjects = [] } = {}) {
  const counts = { outside: 0, ndb_peer: 0, fyi: 0 };
  (issues || []).forEach((iss) => {
    if (excludeHome && isHomeIssue(iss, homeProjects)) return;
    const id = issueTypeId(iss);
    if (id === 'global_ew' || id === 'nutanix_ew') counts.outside += 1;
    else if (id === 'ndb_ew') counts.ndb_peer += 1;
    else counts.fyi += 1;
  });
  return counts;
}

/** Per-product home check via ProductService.getHomeProjects — no hardcoded NDB literals. */
export function isHomeIssue(iss, homeProjects = []) {
  const pk = String(iss?.project || String(iss?.key || '').split('-')[0] || '').toUpperCase();
  if (!pk || !Array.isArray(homeProjects) || !homeProjects.length) return false;
  const set = new Set(homeProjects.map((s) => String(s).trim().toUpperCase()).filter(Boolean));
  return set.has(pk);
}

export function Metric({ section, label }) {
  if (!section) return null;
  const count = section.count ?? section.issues?.length ?? 0;
  const href = section.jiraUrl;
  if (!href) {
    return (
      <span className="dv-meta">
        {label}: {count}
      </span>
    );
  }
  return (
    <a
      className="dv-meta"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={section.jql || ''}
      aria-label={`${label}: ${count} — open in JIRA`}
    >
      {label}: {count}
    </a>
  );
}
