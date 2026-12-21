import React from 'react';
import { EW_LANES, EW_RANK } from './constants';
import { spanIdOf } from './linkUtils';
import { ChainNode } from './hierarchyCards';

function WaitArrow({ count }) {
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
            {kids.length > 1 ? (
              <span className="dv-wait-fan-label">
                waits on {kids.length} tickets
              </span>
            ) : null}
            <div className="dv-wait-fan-items">
              {kids.map((child) => (
                <div key={child.node.key} className="dv-wait-fan-item">
                  <WaitTreeView
                    tree={child}
                    jiraBaseUrl={jiraBaseUrl}
                    mode={mode}
                    depth={depth + 1}
                  />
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
  // Widest EW among direct “waits on” children (fan-out)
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
          <ProjectWaitRow
            key={item.project.key}
            tree={item.tree}
            jiraBaseUrl={jiraBaseUrl}
            mode={mode}
          />
        ))}
      </div>
    </div>
  );
}
