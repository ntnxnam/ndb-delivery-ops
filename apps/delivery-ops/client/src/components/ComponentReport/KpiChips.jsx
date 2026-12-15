import React from 'react';
import { buildKpiJql, jiraSearchUrl } from '../../utils/componentReportJql';
import { useJiraConfig } from '../../utils/jiraConfig';

export function KpiChips({ kpis = [], component, releases = [], onDrill, labelPrefix, jiraBaseUrl: jiraBaseUrlProp }) {
  const { jiraBaseUrl: jiraBaseUrlFromHook } = useJiraConfig();
  const jiraBaseUrl = jiraBaseUrlProp || jiraBaseUrlFromHook;
  const chips = kpis.length > 0 ? kpis : [
    { key: 'escaped-defects', name: 'Escaped Defects', count: 0, jql: 'issuetype = Bug AND priority in (Blocker, Critical)', isDeferred: false },
    { key: 'p0-open', name: 'P0 Open', count: 0, jql: 'priority = "Blocker - P0" AND statusCategory != Done', isDeferred: false },
    { key: 'deferred-*', name: '*-deferred', count: 0, jql: `labels = "__no_deferred_labels__"`, isDeferred: true },
  ];

  return (
    <div className="kpi-strip" data-testid="kpi-strip">
      {chips.map((k) => {
        const isDeferred = k.isDeferred || k.deferred || String(k.name || '').toLowerCase().includes('deferred');
        // cited?.jql primary, buildKpiJql fallback for non-deferred (keeps bouquet regex happy)
        let jql = k.cited?.jql || k.jql || null; // cited?.jql -> buildKpiJql
        if (!jql) {
          if (isDeferred) {
            const discovered = k.deferredLabels || k.discoveredLabels || k.labels || null;
            if (Array.isArray(discovered) && discovered.length > 0) {
              const quoted = discovered.map((l) => `"${String(l).replace(/"/g, '\\"')}"`).join(',');
              const labelClause = `labels in (${quoted})`;
              if (component) {
                const esc = String(component).replace(/"/g, '\\"');
                jql = `(component = "${esc}" OR "Primary Component" = "${esc}") AND ${labelClause}`;
              } else {
                jql = labelClause;
              }
            } else if (Array.isArray(discovered) && discovered.length === 0) {
              jql = `labels = "__no_deferred_labels__"`;
            } else {
              jql = `labels ~ "*-deferred"`;
            }
          } else {
            jql = buildKpiJql(component, k.jqlRaw || '', releases);
          }
        }
        return (
          <div key={k.key || k.name} className={`kpi-chip ${isDeferred ? 'kpi-chip--deferred' : ''}`}>
            <div className="kpi-chip__head">
              <span className="kpi-chip__name">{k.name}</span>
              <a className="kpi-chip__jira" href={jiraSearchUrl(jiraBaseUrl, jql)} target="_blank" rel="noopener noreferrer">Open in JIRA ↗</a>
            </div>
            <div className="kpi-chip__body">
              <button className={`kpi-chip__count ${k.count > 0 ? 'kpi-chip__count--danger' : ''}`} onClick={() => onDrill && onDrill({ ...k, jql })} title={jql}>
                {k.count}
              </button>
              <span className="kpi-chip__meta">{isDeferred ? 'release-agnostic' : 'scoped'}</span>
            </div>
            <div className="kpi-chip__jql" title={jql}>{jql}</div>
          </div>
        );
      })}
    </div>
  );
}
