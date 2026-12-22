import React from 'react';
import { jiraSearchUrl } from '../../release/services/releaseBriefService';

export function CfdCfiBar({ data, release, jiraBase }) {
  if (Number(data?.cfdCfi?.total) <= 0) return null;
  return (
    <div className="dwb__cfdcfi" aria-label="CFI and CFD on this release">
      <span className="dwb__cfdcfi-label">CFI / CFD</span>
      <span className="dwb__cfdcfi-hint">
        Customer impact on {release || 'this release'} — open chip in Outstanding for the list
      </span>
      <span className="dwb__cfdcfi-chip dwb__cfdcfi-chip--active">
        <strong>{data.cfdCfi.total}</strong> All
      </span>
      {(data.cfdCfi.categories || []).map((c) => (
        <span key={c.id} className="dwb__cfdcfi-item">
          <span className="dwb__cfdcfi-chip">
            <strong>{c.count}</strong> {c.name}
          </span>
          <a
            className="dwb__tile-jira"
            href={jiraSearchUrl(jiraBase, c.jql)}
            target="_blank"
            rel="noopener noreferrer"
            title={c.jql}
            aria-label={`Open ${c.name} in JIRA`}
          >
            ↗
          </a>
        </span>
      ))}
      {data.cfdCfi.jql ? (
        <a
          className="dwb__tile-jira"
          href={jiraSearchUrl(jiraBase, data.cfdCfi.jql)}
          target="_blank"
          rel="noopener noreferrer"
          title={data.cfdCfi.jql}
          aria-label="Open all CFI/CFD in JIRA"
        >
          Open in JIRA ↗
        </a>
      ) : null}
    </div>
  );
}
