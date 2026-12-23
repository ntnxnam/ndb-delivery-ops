import React from 'react';
import TicketChip, { targetDateMeta } from '../../../shared/components/TicketChip.js';
import { browseUrl } from '../../../shared/utils/hygiene.js';
import { EW_LANES, EW_RANK } from './constants';
import { spanIdOf, shortSummary, fixVersionLabel } from './issueHelpers';
import { withHierarchy } from './hierarchy';

export function statusOf(node) {
  return String(node?.status || node?.issue?.status || '').trim();
}

export function statusTone(status) {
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
        dateMeta?.overdue ? 'OVERDUE — date/sprint ended and ticket is still open' : null,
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
            className={`dv-date dv-date--${dateMeta.source}${dateMeta.inferred ? ' dv-date--inferred' : ''}${dateMeta.overdue ? ' dv-date--overdue' : ''}`}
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
          {status ? <span className={`dv-status dv-status--${statusTone(status)}`}>{status}</span> : null}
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

export function WaitArrow({ count }) {
  const multi = count > 1;
  return (
    <div className="dv-chain-arrow" aria-hidden="true">
      <span className="dv-edge-arrow-label">{multi ? `waits on ${count}` : 'waits on'}</span>
      <span className="dv-edge-arrow-line">→</span>
    </div>
  );
}

/**
 * Recursive fan-out: one node waiting on many children, each may wait on more.
 */
export function WaitTreeView({ tree, jiraBaseUrl, mode, depth = 0 }) {
  if (!tree?.node) return null;
  const kids = tree.waitsOn || [];
  const isRoot = depth === 0;
  const hopLabel = (() => {
    if (mode === 'they') {
      if (depth === 0) return 'Partner';
      if (depth === 1) return 'Our ticket';
      return 'Ticket';
    }
    if (depth === 0) return 'Project';
    if (depth === 1) return 'Them';
    return 'Ticket';
  })();

  return (
    <div className={`dv-wait-tree dv-wait-tree--d${depth}`}>
      <div className="dv-chain-node">
        <span className="dv-chain-hop">{hopLabel}</span>
        <ChainNode node={tree.node} jiraBaseUrl={jiraBaseUrl} isRoot={isRoot} />
      </div>
      {kids.length > 0 ? (
        <>
          <WaitArrow count={kids.length} />
          <div
            className={`dv-wait-fan${kids.length > 1 ? ' dv-wait-fan--multi' : ''}`}
            aria-label={`Waits on ${kids.length} ticket${kids.length === 1 ? '' : 's'}`}
          >
            {kids.length > 1 ? <span className="dv-wait-fan-label">waits on {kids.length} tickets</span> : null}
            <div className="dv-wait-fan-items">
              {kids.map((child) => (
                <div key={child.node.key} className="dv-wait-fan-item">
                  <WaitTreeView tree={child} jiraBaseUrl={jiraBaseUrl} mode={mode} depth={depth + 1} />
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function ProjectWaitRow({ tree, jiraBaseUrl, mode }) {
  if (!tree) return null;
  return (
    <div className="dv-chain-row dv-chain-row--tree">
      <WaitTreeView tree={tree} jiraBaseUrl={jiraBaseUrl} mode={mode} depth={0} />
    </div>
  );
}

export function laneForTree(tree, mode) {
  if (mode === 'they') {
    const partner = tree?.node;
    if (partner && !partner.orphan && !String(partner.key || '').startsWith('_')) {
      return spanIdOf(partner);
    }
  }
  // Widest EW among direct "waits on" children (fan-out)
  let best = 'team_internal';
  let bestRank = -1;
  (tree?.waitsOn || []).forEach((child) => {
    const id = spanIdOf(child.node);
    const r = EW_RANK[id] || 0;
    if (r > bestRank) {
      best = id;
      bestRank = r;
    }
  });
  return best;
}

export function groupProjectTreesByEw(projectTrees, mode) {
  const map = Object.fromEntries(EW_LANES.map((l) => [l.id, []]));
  (projectTrees || []).forEach((row) => {
    const lane = laneForTree(row.tree, mode);
    const id = map[lane] ? lane : 'team_internal';
    map[id].push(row);
  });
  return map;
}

export function EdgeLane({ lane, items, jiraBaseUrl, mode, emptyHint }) {
  if (!items.length) {
    return emptyHint ? (
      <div className={`dv-edge-lane dv-edge-lane--${lane.tone}`}>
        <p className="dv-empty">{emptyHint}</p>
      </div>
    ) : null;
  }
  return (
    <div className={`dv-edge-lane dv-edge-lane--${lane.tone}`}>
      <div className="dv-edge-lane-head">
        <span className="dv-edge-lane-title">{lane.title}</span>
        <span className="dv-edge-lane-hint">{lane.hint}</span>
        <span className="dv-edge-lane-count">
          {items.length} project{items.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="dv-edge-lane-body">
        {items.map((item) => (
          <ProjectWaitRow key={item.project.key} tree={item.tree} jiraBaseUrl={jiraBaseUrl} mode={mode} />
        ))}
      </div>
    </div>
  );
}
