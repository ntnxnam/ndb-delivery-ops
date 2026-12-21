import React from 'react';
import { SectionPanel } from '../../design-system';
import { KpiTiles, StackedBar } from './KpiTiles';

export function OverviewTab({ plan, derived }) {
  if (!plan || !derived) {
    return <div style={{ padding: '1rem', color: 'var(--muted)' }}>No derived data — add roster and releases to see overview.</div>;
  }

  const half = derived.half || {};
  const releases = derived.releasesDerived || [];

  const totalRemaining = derived.totalRemaining ?? 0;
  const totalCommitted = derived.totalCommitted ?? (derived.releasesDerived || []).reduce((s, r) => s + (r.committedEffort || 0), 0);

  return (
    <div data-testid="capacity-overview-tab" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <KpiTiles derived={derived} plan={plan} />
      <div data-testid="overview-remaining" style={{ padding: '0.75rem 1rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, fontSize: '0.9rem' }}>
        Total remaining <strong>{Number(totalRemaining).toFixed(1)}d</strong> vs committed <strong>{Number(totalCommitted).toFixed(1)}d</strong>
        <span style={{ color: 'var(--muted)', marginLeft: '0.5rem', fontSize: '0.8rem' }}>(remaining = Σ effort × (1 − devDoneRatio), display-only §5.8)</span>
      </div>

      <SectionPanel title="Capacity vs committed per release" caption="Derived from §5.3–5.6; every number shows its formula in a tooltip.">
        <StackedBar derived={derived} />
      </SectionPanel>

      <SectionPanel title="Gate timeline" caption={`${half.start || ''} → ${half.end || ''} · FY half ${half.label || plan.fyHalf} · fyStartMonth ${derived.config?.fyStartMonth ?? 8}`}>
        <div data-testid="gate-timeline" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {releases.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>No releases to render timeline.</div>
          ) : (
            releases.map((rel) => (
              <div key={rel.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ minWidth: 120, fontWeight: 600 }}>{rel.name}</span>
                <div style={{ flex: 1, display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {Object.entries(rel.gates || {}).map(([k, v]) => (
                    <span key={k} data-testid={`gate-${rel.id}-${k}`} title={`${k} for ${rel.name}`} style={{ padding: '0.2rem 0.5rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 4, fontSize: '0.8rem' }}>
                      {k}: {v || '—'}
                    </span>
                  ))}
                  {(!rel.gates || Object.keys(rel.gates).length === 0) && <span style={{ color: 'var(--muted)' }}>No gates set</span>}
                </div>
              </div>
            ))
          )}
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.25rem' }}>
            Gates are per-release (§6 amended). Labels come from Admin config; dates are edited in the Releases tab.
          </div>
        </div>
      </SectionPanel>
    </div>
  );
}
