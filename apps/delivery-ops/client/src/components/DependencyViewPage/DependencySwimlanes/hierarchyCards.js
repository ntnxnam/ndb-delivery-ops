import React from 'react';
import TicketChip, { targetDateMeta } from '../../../shared/components/TicketChip.js';
import { browseUrl } from '../../../shared/utils/hygiene.js';
import { shortSummary, fixVersionLabel } from './linkUtils';

function statusOf(node) {
  return String(node?.status || node?.issue?.status || '').trim();
}

function statusTone(status) {
  const s = String(status || '').toLowerCase();
  if (!s) return 'unknown';
  if (s.includes('closed') || s.includes('done') || s.includes('resolved') || s.includes('complete')) {
    return 'done';
  }
  if (s.includes('block') || s.includes('imped')) return 'blocked';
  if (s.includes('progress') || s.includes('review') || s.includes('test') || s.includes('execute')) {
    return 'active';
  }
  if (s.includes('open') || s.includes('to do') || s.includes('backlog') || s.includes('new')) {
    return 'open';
  }
  return 'other';
}

/**
 * Top-level → … → linked ticket. Ancestors are crumbs; linked issue is emphasized separately.
 */
function HierarchyTrail({ issue, jiraBaseUrl }) {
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

function withHierarchy(node, jiraBaseUrl, inner) {
  const chain = Array.isArray(node?.ancestorChain) ? node.ancestorChain : [];
  if (chain.length < 2) return inner;
  return (
    <div className="dv-project-stack">
      <HierarchyTrail issue={node} jiraBaseUrl={jiraBaseUrl} />
      <div className="dv-project-linked">{inner}</div>
    </div>
  );
}

export function ProjectCard({ node, jiraBaseUrl }) {
  if (node?.orphan || String(node?.key || '').startsWith('_orphan_')) {
    return (
      <div className="dv-edge-project dv-edge-project--orphan">
        <span className="dv-edge-project-sum">{node.summary}</span>
      </div>
    );
  }
  const href = browseUrl(jiraBaseUrl, node.key);
  const fv = fixVersionLabel(node);
  const status = statusOf(node);
  const issueType = String(node.issueType || node?.issue?.issueType || '').trim();
  const dateMeta = targetDateMeta(node);
  return (
    <a
      className={`dv-edge-project${dateMeta?.overdue ? ' dv-edge-project--overdue' : ''}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={[
        node.summary,
        node.key,
        status ? `Status: ${status}` : '',
        issueType ? `Type: ${issueType}` : '',
        dateMeta ? dateMeta.text : '',
        dateMeta?.overdue
          ? 'OVERDUE — date/sprint ended and ticket is still open'
          : null,
        fv ? `fixVersion: ${fv}` : '',
      ]
        .filter(Boolean)
        .join('\n')}
    >
      <span className="dv-edge-project-sum">{shortSummary(node.summary)}</span>
      <span className="dv-edge-project-meta">
        {status ? (
          <span className={`dv-status dv-status--${statusTone(status)}`}>{status}</span>
        ) : (
          <span className="dv-status dv-status--unknown">no status</span>
        )}
        {issueType ? <span className="dv-issuetype">{issueType}</span> : null}
        {dateMeta ? (
          <span
            className={`dv-date dv-date--${dateMeta.source}${
              dateMeta.inferred ? ' dv-date--inferred' : ''
            }${dateMeta.overdue ? ' dv-date--overdue' : ''}`}
          >
            {dateMeta.text}
          </span>
        ) : null}
        {fv ? <span className="dv-fv">fixVersion: {fv}</span> : null}
        <span className="dv-chip-key" aria-hidden="true">
          {node.key}
        </span>
      </span>
    </a>
  );
}

export function ChainNode({ node, jiraBaseUrl, isRoot }) {
  if (!node) return null;
  if (node._truncated) {
    return <span className="dv-chain-truncated">{node.summary || '…'}</span>;
  }
  // Prefer full ticket chip when we have status or type (incl. hydrated link stubs)
  const hasIdentity =
    !node.orphan &&
    !String(node.key || '').startsWith('_orphan_') &&
    (Boolean(node.status) || Boolean(node.issueType) || !node._stub);

  let inner = null;
  if (hasIdentity) {
    inner = (
      <TicketChip
        issue={node}
        jiraBaseUrl={jiraBaseUrl}
        showAskFlags={!isRoot}
        emphasize={Boolean(isRoot && Array.isArray(node.ancestorChain) && node.ancestorChain.length > 1)}
      />
    );
  } else if (isRoot || node.orphan || String(node.key || '').startsWith('_orphan_')) {
    inner = <ProjectCard node={node} jiraBaseUrl={jiraBaseUrl} />;
  } else if (node._stub) {
    const status = statusOf(node);
    const issueType = String(node.issueType || '').trim();
    inner = (
      <a
        className="dv-chain-stub"
        href={browseUrl(jiraBaseUrl, node.key)}
        target="_blank"
        rel="noopener noreferrer"
        title={[
          node.summary,
          status ? `Status: ${status}` : '',
          issueType ? `Type: ${issueType}` : '',
        ]
          .filter(Boolean)
          .join('\n')}
      >
        <span className="dv-chip-sum">{shortSummary(node.summary, 48)}</span>
        <span className="dv-edge-project-meta">
          {status ? (
            <span className={`dv-status dv-status--${statusTone(status)}`}>{status}</span>
          ) : null}
          {issueType ? <span className="dv-issuetype">{issueType}</span> : null}
          <span className="dv-chip-key">{node.key}</span>
        </span>
      </a>
    );
  } else {
    inner = <TicketChip issue={node} jiraBaseUrl={jiraBaseUrl} />;
  }

  if (isRoot) return withHierarchy(node, jiraBaseUrl, inner);
  return inner;
}
