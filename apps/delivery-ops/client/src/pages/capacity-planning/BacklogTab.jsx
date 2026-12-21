import React, { useState, useMemo } from 'react';

function statusBucket(commitStatus) {
  if (!commitStatus) return 'unknown';
  if (commitStatus === 'Commit – Non-Project' || commitStatus === 'Commit - Non-Project') return 'nonProject';
  if (String(commitStatus).startsWith('No Commit')) return 'noCommit';
  if (commitStatus === 'Commit') return 'commit';
  return 'unknown';
}

function statusBadgeColor(status) {
  if (!status) return { bg: 'var(--surface)', border: 'var(--border)', color: 'var(--muted)' };
  if (status === 'Commit') return { bg: '#d4edda', border: '#c3e6cb', color: '#155724' };
  if (status === 'Commit – Non-Project' || status === 'Commit - Non-Project') return { bg: '#d1ecf1', border: '#bee5eb', color: '#0c5460' };
  if (String(status).startsWith('No Commit')) return { bg: '#f8d7da', border: '#f5c6cb', color: '#721c24' };
  return { bg: 'var(--surface)', border: 'var(--border)', color: 'var(--muted)' };
}

function formatEstimate(item) {
  if (!item.estimate) return '—';
  if (item.estimate.mode === 'detailed' && item.estimate.buckets) {
    const sum = Object.values(item.estimate.buckets).reduce((s, v) => s + (Number(v) || 0), 0);
    return `detailed (${sum}d)`;
  }
  return item.estimate.size || '—';
}

export function BacklogTab({ plan, derived, onSave: _onSave, saving }) {
  const [releaseFilter, setReleaseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');

  const releases = useMemo(() => plan?.releases || [], [plan]);
  const rawItems = useMemo(() => plan?.items || [], [plan]);

  // Build map of enriched derived items by id
  const derivedById = useMemo(() => {
    const m = new Map();
    for (const rel of derived?.releasesDerived || []) {
      for (const it of rel.itemsDerived || []) {
        m.set(it.id, it);
      }
    }
    return m;
  }, [derived]);

  // Enrich all plan items with derived fields (effortDays etc) where available
  const enriched = useMemo(() => {
    return rawItems.map((it) => {
      const d = derivedById.get(it.id);
      if (d) return { ...it, ...d };
      // For unmatched items, compute effortDays fallback? Use plan's estimate but no derived status
      // effortDays may be missing if not in any release; leave as undefined and render as —
      return it;
    });
  }, [rawItems, derivedById]);

  const filtered = useMemo(() => {
    let list = enriched;
    if (releaseFilter !== 'all') {
      list = list.filter((it) => String(it.releaseId) === String(releaseFilter));
    }
    if (statusFilter !== 'all') {
      list = list.filter((it) => {
        const b = statusBucket(it.commitStatus);
        if (statusFilter === 'commit') return b === 'commit';
        if (statusFilter === 'noCommit') return b === 'noCommit';
        if (statusFilter === 'nonProject') return b === 'nonProject';
        return true;
      });
    }
    if (kindFilter !== 'all') {
      list = list.filter((it) => it.kind === kindFilter);
    }
    // sort by priority asc then id
    return list.slice().sort((a, b) => {
      const pa = Number(a.priority ?? 9999);
      const pb = Number(b.priority ?? 9999);
      if (pa !== pb) return pa - pb;
      return String(a.id).localeCompare(String(b.id));
    });
  }, [enriched, releaseFilter, statusFilter, kindFilter]);

  // Placeholder for reorder/edit will be added in Inc 5b-2

  return (
    <div data-testid="capacity-backlog-tab" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h4 style={{ margin: 0 }}>Backlog — {filtered.length} of {rawItems.length} item(s)</h4>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            Release
            <select value={releaseFilter} onChange={(e) => setReleaseFilter(e.target.value)} data-testid="backlog-filter-release" style={{ padding: '0.25rem 0.5rem' }}>
              <option value="all">All</option>
              {releases.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            Status
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} data-testid="backlog-filter-status" style={{ padding: '0.25rem 0.5rem' }}>
              <option value="all">All</option>
              <option value="commit">Commit</option>
              <option value="noCommit">No Commit</option>
              <option value="nonProject">Non-Project</option>
            </select>
          </label>
          <label style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            Kind
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} data-testid="backlog-filter-kind" style={{ padding: '0.25rem 0.5rem' }}>
              <option value="all">All</option>
              <option value="build">build</option>
              <option value="ktlo">ktlo</option>
              <option value="nonProject">nonProject</option>
            </select>
          </label>
          {saving && <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>Saving…</span>}
        </div>
      </div>

      {rawItems.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }} data-testid="backlog-empty">No items in this half. Sync from Jira or add a manual item.</p>
      ) : filtered.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }} data-testid="backlog-no-match">No items match the current filters.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }} data-testid="backlog-table">
            <thead>
              <tr style={{ background: 'var(--surface-hover, #f8f9fa)' }}>
                <th style={{ textAlign: 'right', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>#</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Key</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Title</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Kind</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Workstream</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Size</th>
                <th style={{ textAlign: 'right', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Buf%</th>
                <th style={{ textAlign: 'right', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Effort</th>
                <th style={{ textAlign: 'right', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>QA</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Status</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Finish</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => {
                const isRemoved = Boolean(it.removedFromJira);
                const isUnsized = !it.estimate || !it.estimate.size;
                const isUnmatched = !it.releaseId;
                const badgeBg = statusBadgeColor(it.commitStatus);
                const jiraKey = it.jiraKey || null;
                return (
                  <tr key={it.id} data-testid={`backlog-row-${it.id}`} draggable={false}>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'right' }}>{it.priority ?? '—'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>
                      {jiraKey ? (
                        <span data-testid={`backlog-jirakey-${it.id}`}>{jiraKey}</span>
                      ) : (
                        <span style={{ color: 'var(--muted)', fontStyle: 'italic' }} data-testid={`backlog-manual-${it.id}`}>manual</span>
                      )}
                    </td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={it.title || ''}>
                      {it.title || '—'}
                      <span style={{ marginLeft: '0.35rem', display: 'inline-flex', gap: '0.25rem', verticalAlign: 'middle' }}>
                        {isRemoved && <span data-testid={`badge-removed-${it.id}`} title="Removed from Jira" style={{ padding: '0.1rem 0.35rem', background: '#fff3cd', border: '1px solid #ffeaa7', borderRadius: 4, fontSize: '0.7rem', color: '#856404' }}>removedFromJira</span>}
                        {isUnsized && <span data-testid={`badge-unsized-${it.id}`} title="Missing or unknown size" style={{ padding: '0.1rem 0.35rem', background: '#f8d7da', border: '1px solid #f5c6cb', borderRadius: 4, fontSize: '0.7rem', color: '#721c24' }}>unsized</span>}
                        {isUnmatched && <span data-testid={`badge-unmatched-${it.id}`} title="No matching release" style={{ padding: '0.1rem 0.35rem', background: '#e2e3e5', border: '1px solid #d6d8db', borderRadius: 4, fontSize: '0.7rem', color: '#383d41' }}>unmatchedRelease</span>}
                      </span>
                    </td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>{it.kind || '—'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>{it.workstream || '—'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>{formatEstimate(it)}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'right' }}>{it.bufferPct != null ? `${(Number(it.bufferPct) * 100).toFixed(0)}%` : '0%'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'right' }} title={`effortDays ${it.effortDays ?? '—'} (§5.5)`}>{it.effortDays != null ? Number(it.effortDays).toFixed(1) : '—'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'right' }}>{it.qaEffortDays != null ? Number(it.qaEffortDays).toFixed(1) : '—'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>
                      {it.commitStatus ? (
                        <span data-testid={`status-${it.id}`} title={it.commitReason || it.commitStatus} style={{ padding: '0.15rem 0.45rem', background: badgeBg.bg, border: `1px solid ${badgeBg.border}`, borderRadius: 4, fontSize: '0.75rem', color: badgeBg.color, whiteSpace: 'nowrap' }}>
                          {it.commitStatus}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', fontSize: '0.8rem' }}>{it.projectedFinish || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
