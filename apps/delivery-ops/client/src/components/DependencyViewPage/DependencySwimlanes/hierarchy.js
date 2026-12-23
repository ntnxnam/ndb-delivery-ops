import React from 'react';
import { browseUrl } from '../../../shared/utils/hygiene.js';
import { shortSummary } from './issueHelpers';

/**
 * Top-level → … → linked ticket. Ancestors are crumbs; linked issue is emphasized separately.
 */
export function HierarchyTrail({ issue, jiraBaseUrl }) {
  const chain = Array.isArray(issue?.ancestorChain) ? issue.ancestorChain : [];
  if (chain.length < 2) return null;
  const ancestors = chain.slice(0, -1);
  return (
    <div className="dv-hierarchy" aria-label="Parent hierarchy">
      <span className="dv-hierarchy-label">From</span>
      {ancestors.map((anc, i) => (
        <React.Fragment key={anc.key}>
          {i > 0 ? <span className="dv-hierarchy-sep">›</span> : null}
          <a
            className={`dv-hierarchy-node${i === 0 ? ' dv-hierarchy-node--top' : ''}`}
            href={browseUrl(jiraBaseUrl, anc.key)}
            target="_blank"
            rel="noopener noreferrer"
            title={[anc.summary, anc.key, anc.issueType, anc.status].filter(Boolean).join('\n')}
          >
            {anc.issueType ? <span className="dv-hierarchy-type">{anc.issueType}</span> : null}
            <span className="dv-hierarchy-sum">{shortSummary(anc.summary, 42)}</span>
            <span className="dv-chip-key">{anc.key}</span>
          </a>
        </React.Fragment>
      ))}
      <span className="dv-hierarchy-sep">›</span>
      <span className="dv-hierarchy-linked-label">linked</span>
    </div>
  );
}

export function withHierarchy(node, jiraBaseUrl, inner) {
  const chain = Array.isArray(node?.ancestorChain) ? node.ancestorChain : [];
  if (chain.length < 2) return inner;
  return (
    <div className="dv-project-stack">
      <HierarchyTrail issue={node} jiraBaseUrl={jiraBaseUrl} />
      <div className="dv-project-linked">{inner}</div>
    </div>
  );
}
