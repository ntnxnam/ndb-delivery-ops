import React from 'react';
import { KPICard } from '../../design-system';

/**
 * KpiTiles — Overview KPI grid for Capacity Planning.
 * Pure presentational; numbers come directly from API derived payload.
 * Each tile shows formula breakdown in title tooltip (spec §5, traceable).
 *
 * Props:
 *  - derived: { halfCapacity, ktloReserve, buildCapacity, headroom, nonProjectEffort, releasesDerived, config }
 *  - plan: { fyHalf, teamId }
 */
export function KpiTiles({ derived, plan }) {
  if (!derived) return null;

  const committedEffort = (derived.releasesDerived || []).reduce(
    (sum, r) => sum + (r.committedEffort || 0),
    0
  );

  const fmt = (n) => {
    if (n == null || Number.isNaN(n)) return '–';
    const v = Number(n);
    if (!Number.isFinite(v)) return '–';
    return v.toFixed(1);
  };

  const halfLabel = plan?.fyHalf || derived.half?.label || 'half';
  const reservePct = derived.config?.reservePct ?? 20;
  const ktloHint = derived.ktloHint || null;
  const ktloCaption = (() => {
    if (!ktloHint || !derived.config?.ktloJql) return `${reservePct}% of half cap · reservePct from Admin`;
    if (ktloHint.suggestedReservePct != null) return `suggested ${ktloHint.suggestedReservePct}% (${ktloHint.perHalfCount} KTLO/half)`;
    return `${ktloHint.perHalfCount} KTLO items last FY (per half) — set avg effort for %`;
  })();
  const ktloTitle = ktloHint ? `suggestedReservePct = count×avg/halfCap×100 = ${ktloHint.perHalfCount}×${derived.config?.ktloAvgEffortDays ?? 0}/${fmt(derived.halfCapacity)} (read-only, previous FY ${ktloHint.previousFy?.start || ''}→${ktloHint.previousFy?.end || ''})` : `ktloReserve = halfCap × reservePct (${reservePct}%) (§5.4)`;

  const tiles = [
    {
      label: 'Half capacity',
      value: fmt(derived.halfCapacity),
      unit: 'd',
      caption: `${halfLabel} · Σ memberCap(all dev roles, halfStart–halfEnd)`,
      title: `halfCap = Σ memberCap(all dev roles, ${derived.half?.start || '?'}..${derived.half?.end || '?'}) (§5.4)`,
      testId: 'kpi-half-capacity',
    },
    {
      label: 'KTLO reserve',
      value: fmt(derived.ktloReserve),
      unit: 'd',
      caption: ktloCaption,
      title: ktloTitle,
      testId: 'kpi-ktlo-reserve',
    },
    {
      label: 'Build capacity',
      value: fmt(derived.buildCapacity),
      unit: 'd',
      caption: `halfCap − reserve − non-project (${fmt(derived.nonProjectEffort)}d)`,
      title: `buildCap = halfCap − ktloReserve − Σ effort(kind=nonProject) = ${fmt(derived.halfCapacity)} − ${fmt(derived.ktloReserve)} − ${fmt(derived.nonProjectEffort)} (§5.4)`,
      testId: 'kpi-build-capacity',
    },
    {
      label: 'Committed effort',
      value: fmt(committedEffort),
      unit: 'd',
      caption: `${(derived.releasesDerived || []).length} release(s) · Σ committed by priority`,
      title: `Committed = sum of items where cum ≤ devBW and projectedFinish ≤ codeComplete, priority order (§5.6)`,
      testId: 'kpi-committed',
    },
    {
      label: 'Headroom',
      value: fmt(derived.headroom),
      unit: 'd',
      caption: derived.headroom != null && derived.headroom < 0 ? 'Over-committed' : 'Remaining build capacity',
      title: `headroom = halfCap − ktloReserve − Σ effort(kind≠nonProject) (§5.4 derived)`,
      testId: 'kpi-headroom',
      rag: derived.headroom != null && derived.headroom < 0 ? 'red' : derived.headroom != null && derived.headroom < 10 ? 'amber' : 'green',
    },
  ];

  return (
    <div
      data-testid="capacity-kpi-tiles"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
        gap: '1rem',
        marginBottom: '1rem',
      }}
    >
      {tiles.map((t) => (
        <KPICard
          key={t.testId}
          label={t.label}
          value={t.value}
          unit={t.unit}
          caption={t.caption}
          title={t.title}
          rag={t.rag}
          data-testid={t.testId}
          className="capacity-kpi-card"
        />
      ))}
    </div>
  );
}

export function StackedBar({ derived }) {
  if (!derived || !Array.isArray(derived.releasesDerived) || derived.releasesDerived.length === 0) {
    return <div style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>No releases to chart.</div>;
  }
  const max = Math.max(
    1,
    ...derived.releasesDerived.map((r) => {
      const committed = r.committedEffort || 0;
      const noCommit = r.summary?.noCommitEffort ?? r.noCommitEffort ?? 0;
      return Math.max(r.bandwidth?.devBW || 0, committed + noCommit);
    })
  );
  return (
    <div data-testid="capacity-stacked-bar" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {derived.releasesDerived.map((rel) => {
        const committed = rel.committedEffort || 0;
        const noCommit = rel.summary?.noCommitEffort ?? rel.noCommitEffort ?? 0;
        const devBW = rel.bandwidth?.devBW || 0;
        const pctCommitted = Math.min(100, (committed / max) * 100);
        const pctNoCommit = Math.min(100, (noCommit / max) * 100);
        const pctBw = Math.min(100, (devBW / max) * 100);
        const pctCommittedOffset = pctCommitted;
        return (
          <div key={rel.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ minWidth: 120, fontSize: '0.85rem', fontWeight: 600 }}>{rel.name}</div>
            <div style={{ flex: 1, position: 'relative', height: 18, background: 'var(--border-subtle, #e9ecef)', borderRadius: 4, overflow: 'hidden' }} title={`devBW ${devBW.toFixed(1)}d, committed ${committed.toFixed(1)}d, no-commit ${noCommit.toFixed(1)}d`}>
              <div
                data-testid={`bar-bw-${rel.id}`}
                style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pctBw}%`, background: 'var(--surface-hover, #dee2e6)', borderRadius: 4 }}
              />
              <div
                data-testid={`bar-committed-${rel.id}`}
                style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pctCommitted}%`, background: 'var(--accent, #0d6efd)', borderRadius: 4 }}
              />
              <div
                data-testid={`bar-nocommit-${rel.id}`}
                style={{ position: 'absolute', left: `${pctCommittedOffset}%`, top: 0, bottom: 0, width: `${pctNoCommit}%`, background: 'var(--warning, #ffc107)', borderRadius: 4, opacity: 0.85 }}
              />
            </div>
            <div style={{ minWidth: 140, fontSize: '0.8rem', color: 'var(--muted)' }}>{committed.toFixed(1)} / {devBW.toFixed(1)}d{noCommit > 0 ? ` + ${noCommit.toFixed(1)} no-commit` : ''}</div>
          </div>
        );
      })}
      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Blue = committed · Amber = no-commit (§5.6) · Grey = dev bandwidth (allocationStart → codeComplete)</div>
    </div>
  );
}
