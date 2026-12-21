import React from 'react';

export function EmptyState({ teamId, fyHalf, onCreateRoster, onCreateRelease, reason }) {
  return (
    <div
      data-testid="capacity-empty-state"
      style={{
        padding: '2rem',
        textAlign: 'center',
        background: 'var(--surface-raised)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        maxWidth: 640,
        margin: '2rem auto',
      }}
    >
      <h3 style={{ margin: '0 0 0.5rem 0' }}>No plan yet for {fyHalf || 'this half'}</h3>
      <p style={{ color: 'var(--muted)', margin: '0 0 1rem 0', fontSize: '0.9rem' }}>
        {reason || 'Create a roster and at least one release to see capacity and commit status.'}
      </p>
      <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0 0 1rem 0' }}>
        Team: <strong>{teamId}</strong> · FY half: <strong>{fyHalf}</strong>
      </p>
      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={onCreateRoster}
          data-testid="empty-create-roster"
          style={{ padding: '0.5rem 1rem', borderRadius: 6, border: '1px solid var(--accent)', background: 'var(--accent)', color: '#fff', cursor: 'pointer' }}
        >
          Add roster
        </button>
        <button
          type="button"
          onClick={onCreateRelease}
          data-testid="empty-create-release"
          style={{ padding: '0.5rem 1rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer' }}
        >
          Add release
        </button>
      </div>
      <p style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '1rem' }}>
        Tip: Roster drives capacity (§5.2). Releases hold gate dates; capacity is measured from allocationStart to codeComplete.
      </p>
    </div>
  );
}

export function FlagOffBanner() {
  return (
    <div
      data-testid="capacity-flag-off"
      style={{ padding: '2rem', textAlign: 'center', background: 'var(--warning-soft, #fff3cd)', border: '1px solid var(--warning-border, #ffc107)', borderRadius: 8, maxWidth: 600, margin: '2rem auto' }}
    >
      <h3 style={{ margin: '0 0 0.5rem 0', color: 'var(--warning-text, #856404)' }}>Capacity Planning is not enabled</h3>
      <p style={{ margin: 0, color: 'var(--warning-text, #856404)', fontSize: '0.9rem' }}>
        Ask an admin to turn on <code>FEATURE_CAPACITY_PLANNING</code> and enable <code>capacity.enabled</code> for this team in Team Management.
      </p>
    </div>
  );
}
