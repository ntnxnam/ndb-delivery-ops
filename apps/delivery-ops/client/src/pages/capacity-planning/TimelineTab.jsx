import React, { useMemo, useState } from 'react';

function toTs(d) {
  if (!d) return null;
  const t = new Date(d + 'T00:00:00Z').getTime();
  return isNaN(t) ? null : t;
}

function fmt(d) {
  if (!d) return '—';
  return String(d).slice(0, 10);
}

export function TimelineTab({ plan: _plan, derived }) {
  const [showNoCommit, setShowNoCommit] = useState(true);
  const [hoverId, setHoverId] = useState(null);

  const releases = useMemo(() => derived?.releasesDerived || [], [derived]);
  const half = derived?.half || null;
  const gatesConfig = derived?.config?.gates || [];

  const allItems = useMemo(() => {
    const out = [];
    for (const rel of releases) {
      for (const it of rel.itemsDerived || []) {
        out.push({ ...it, releaseName: rel.name, releaseId: rel.id, releaseGates: rel.gates });
      }
    }
    // sort by priority
    return out.sort((a, b) => (Number(a.priority ?? 9999) - Number(b.priority ?? 9999)) || String(a.id).localeCompare(String(b.id)));
  }, [releases]);

  const visibleItems = useMemo(() => {
    if (showNoCommit) return allItems;
    return allItems.filter((it) => !String(it.commitStatus || '').startsWith('No Commit'));
  }, [allItems, showNoCommit]);

  // Time window
  const window = useMemo(() => {
    const dates = [];
    for (const rel of releases) {
      if (rel.gates?.allocationStart) dates.push(rel.gates.allocationStart);
      if (rel.gates?.ship) dates.push(rel.gates.ship);
    }
    if (half?.start) dates.push(half.start);
    if (half?.end) dates.push(half.end);
    // also item dates
    for (const it of allItems) {
      if (it.devStart) dates.push(it.devStart);
      if (it.devFinish) dates.push(it.devFinish);
      if (it.qaFinish) dates.push(it.qaFinish);
    }
    const ts = dates.map(toTs).filter((v) => v != null);
    if (!ts.length) return null;
    const min = Math.min(...ts);
    const max = Math.max(...ts);
    // pad 2 days each side
    const pad = 2 * 86400000;
    return { min: min - pad, max: max + pad };
  }, [releases, half, allItems]);

  if (!releases.length) {
    return <div data-testid="timeline-empty" style={{ color: 'var(--muted)', padding: '1rem' }}>No releases to render timeline.</div>;
  }
  if (!allItems.length) {
    return <div data-testid="timeline-empty" style={{ color: 'var(--muted)', padding: '1rem' }}>No items to render.</div>;
  }
  if (!window) {
    return <div data-testid="timeline-empty" style={{ color: 'var(--muted)', padding: '1rem' }}>Timeline window unavailable.</div>;
  }

  const W = 900;
  const H_ROW = 28;
  const LABEL_W = 180;
  const CHART_W = W - LABEL_W - 20;
  const H = visibleItems.length * H_ROW + 40;
  const range = window.max - window.min;

  function xFor(date) {
    const t = toTs(date);
    if (t == null) return null;
    return LABEL_W + ((t - window.min) / range) * CHART_W;
  }

  // Gate lines: collect all unique gate dates across releases
  const gateLines = [];
  for (const rel of releases) {
    for (const g of gatesConfig) {
      const v = rel.gates?.[g.key];
      if (v) {
        gateLines.push({ key: g.key, label: g.label || g.key, date: v, releaseName: rel.name });
      }
    }
  }
  // Half boundary vertical line: half.end +1 day
  let halfBoundaryX = null;
  let halfBoundaryDate = null;
  if (half?.end) {
    const d = new Date(half.end + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    halfBoundaryX = xFor(iso);
    halfBoundaryDate = iso;
  }

  return (
    <div data-testid="capacity-timeline-tab" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h4 style={{ margin: 0 }}>Timeline — {visibleItems.length} of {allItems.length} item(s)</h4>
        <label style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <input type="checkbox" checked={showNoCommit} onChange={(e) => setShowNoCommit(e.target.checked)} data-testid="timeline-toggle-nocommit" />
          Show No-Commit
        </label>
      </div>

      <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 6 }}>
        <svg width={W} height={H} data-testid="timeline-svg" style={{ display: 'block', background: '#fff' }}>
          {/* half boundary shaded */}
          {halfBoundaryX != null && (
            <>
              <rect x={halfBoundaryX} y={0} width={W - halfBoundaryX} height={H} fill="#f1f3f5" opacity={0.6} data-testid="half-shade" />
              <line x1={halfBoundaryX} y1={0} x2={halfBoundaryX} y2={H} stroke="#adb5bd" strokeDasharray="4 4" data-testid="half-boundary" />
              <text x={halfBoundaryX + 4} y={14} fontSize={10} fill="#495057" data-testid="half-boundary-label">Next half {halfBoundaryDate}</text>
            </>
          )}
          {/* gate lines */}
          {gateLines.map((g, i) => {
            const x = xFor(g.date);
            if (x == null) return null;
            return (
              <g key={`${g.releaseName}-${g.key}-${i}`}>
                <line x1={x} y1={0} x2={x} y2={H} stroke="#e67700" strokeDasharray="6 3" opacity={0.7} data-testid={`gate-line-${g.key}`} />
                <text x={x + 2} y={12} fontSize={9} fill="#e67700" data-testid={`gate-label-${g.key}`}>{g.label} {g.date.slice(5)}</text>
              </g>
            );
          })}

          {/* rows */}
          {visibleItems.map((it, idx) => {
            const y = 24 + idx * H_ROW;
            const isNoCommit = String(it.commitStatus || '').startsWith('No Commit');
            const barY = y - 10;
            const devX1 = xFor(it.devStart);
            const devX2 = xFor(it.devFinish);
            const qaX1 = xFor(it.qaStart);
            const qaX2 = xFor(it.qaFinish);
            const hasDevBar = !isNoCommit && devX1 != null && devX2 != null;
            const hasQaBar = !isNoCommit && qaX1 != null && qaX2 != null && Number(it.qaEffortDays) > 0;
            const greyed = isNoCommit;
            return (
              <g key={it.id} data-testid={`timeline-row-${it.id}`} opacity={greyed ? 0.5 : 1}>
                <text x={4} y={y} fontSize={11} fill={greyed ? '#868e96' : '#212529'} data-testid={`timeline-label-${it.id}`}>
                  {(it.jiraKey || it.id).slice(0, 12)} {it.title ? `- ${String(it.title).slice(0, 22)}` : ''} {greyed ? '(No-Commit)' : ''}
                </text>
                {/* dev bar */}
                {hasDevBar && (
                  <rect
                    x={Math.min(devX1, devX2)}
                    y={barY}
                    width={Math.max(4, Math.abs(devX2 - devX1))}
                    height={12}
                    rx={3}
                    fill="#4c6ef5"
                    data-testid={`timeline-dev-bar-${it.id}`}
                    onMouseEnter={() => setHoverId(it.id)}
                    onMouseLeave={() => setHoverId(null)}
                  >
                    <title>{`Dev ${fmt(it.devStart)} → ${fmt(it.devFinish)} fySplit ${JSON.stringify(it.schedule?.fySplit || it.fySplit || {})}`}</title>
                  </rect>
                )}
                {!hasDevBar && greyed && (
                  <text x={LABEL_W + 4} y={y} fontSize={10} fill="#adb5bd" data-testid={`timeline-nocommit-${it.id}`}>No bar — No-Commit</text>
                )}
                {/* QA bar */}
                {hasQaBar && (
                  <rect
                    x={Math.min(qaX1, qaX2)}
                    y={barY + 6}
                    width={Math.max(4, Math.abs(qaX2 - qaX1))}
                    height={8}
                    rx={2}
                    fill="#40c057"
                    data-testid={`timeline-qa-bar-${it.id}`}
                    onMouseEnter={() => setHoverId(it.id)}
                    onMouseLeave={() => setHoverId(null)}
                  >
                    <title>{`QA ${fmt(it.qaStart)} → ${fmt(it.qaFinish)}`}</title>
                  </rect>
                )}
                {/* hover tooltip as text */}
                {hoverId === it.id && (
                  <g data-testid={`timeline-hover-${it.id}`}>
                    <rect x={LABEL_W + 10} y={barY - 14} width={260} height={18} fill="#212529" rx={4} />
                    <text x={LABEL_W + 14} y={barY - 2} fontSize={10} fill="#fff">
                      {`${fmt(it.devStart)}→${fmt(it.devFinish)} QA ${fmt(it.qaStart)}→${fmt(it.qaFinish)} fy ${JSON.stringify(it.schedule?.fySplit || it.fySplit || {}).slice(0, 60)}`}
                    </text>
                  </g>
                )}
                {/* spill badge */}
                {it.spillsToNextHalf || it.schedule?.spillsToNextHalf ? (
                  <text x={W - 60} y={y} fontSize={9} fill="#e67700" data-testid={`timeline-spill-${it.id}`}>spill</text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
        Bars: dev (blue) from allocationStart filling capacity; QA (green) from codeComplete. Gate lines from config. Half boundary shaded. No-Commit greyed with no bars.
      </div>
    </div>
  );
}
