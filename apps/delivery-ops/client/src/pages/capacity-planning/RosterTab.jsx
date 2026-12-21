import React, { useState } from 'react';

const ROLE_OPTIONS = ['SWE', 'TL', 'QA'];

export function RosterTab({ roster, releases, onSave, saving }) {
  const [local, setLocal] = useState(() => roster || []);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({ id: '', displayName: '', role: 'SWE', allocationPct: 100, startDate: '', endDate: '' });

  React.useEffect(() => {
    setLocal(roster || []);
  }, [roster]);

  const startAdd = () => {
    const id = `m-${Date.now()}`;
    setDraft({ id, displayName: '', role: 'SWE', allocationPct: 100, startDate: '', endDate: '' });
    setEditingId(id);
  };

  const submitDraft = () => {
    if (!draft.id) return;
    const next = editingId && local.find((m) => m.id === editingId)
      ? local.map((m) => (m.id === editingId ? { ...draft, allocationPct: Number(draft.allocationPct) } : m))
      : [...local, { ...draft, allocationPct: Number(draft.allocationPct) }];
    setLocal(next);
    onSave(next);
    setEditingId(null);
  };

  const removeMember = (id) => {
    const next = local.filter((m) => m.id !== id);
    setLocal(next);
    onSave(next);
  };

  return (
    <div data-testid="capacity-roster-tab">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h4 style={{ margin: 0 }}>Roster — {local.length} member(s)</h4>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" onClick={startAdd} data-testid="roster-add" style={{ padding: '0.35rem 0.75rem', borderRadius: 6, border: '1px solid var(--accent)', background: 'var(--surface-raised)', cursor: 'pointer' }}>Add member</button>
          {saving && <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>Saving…</span>}
        </div>
      </div>

      {editingId && (
        <div data-testid="roster-editor" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end', marginBottom: '1rem', padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Display name<input value={draft.displayName} onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))} placeholder="Optional" style={{ padding: '0.35rem' }} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Role<select value={draft.role} onChange={(e) => setDraft((d) => ({ ...d, role: e.target.value }))} style={{ padding: '0.35rem' }}>{ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Alloc %<input type="number" value={draft.allocationPct} onChange={(e) => setDraft((d) => ({ ...d, allocationPct: e.target.value }))} min={0} max={100} style={{ padding: '0.35rem', width: 80 }} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Start<input type="date" value={draft.startDate} onChange={(e) => setDraft((d) => ({ ...d, startDate: e.target.value }))} style={{ padding: '0.35rem' }} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>End<input type="date" value={draft.endDate} onChange={(e) => setDraft((d) => ({ ...d, endDate: e.target.value }))} style={{ padding: '0.35rem' }} /></label>
          <button type="button" onClick={submitDraft} data-testid="roster-save" style={{ padding: '0.35rem 0.75rem', background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)', borderRadius: 6, cursor: 'pointer' }}>Save</button>
          <button type="button" onClick={() => setEditingId(null)} style={{ padding: '0.35rem 0.75rem', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}>Cancel</button>
        </div>
      )}

      {local.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>No members yet. Add at least one to calculate half capacity (§5.2).</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'var(--surface-hover, #f8f9fa)' }}>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Member</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Role</th>
                <th style={{ textAlign: 'right', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Alloc %</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Start–End</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Capacity per release</th>
                <th style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }} />
              </tr>
            </thead>
            <tbody>
              {local.map((m) => (
                <tr key={m.id}>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>{m.displayName || m.id}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>{m.role}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'right' }}>{m.allocationPct ?? 100}%</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>{m.startDate || '—'} → {m.endDate || '—'}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', fontSize: '0.8rem', color: 'var(--muted)' }}>
                    {releases && releases.length
                      ? releases.map((r) => `${r.name}: ${r.bandwidth ? `${(r.bandwidth.devBW ?? 0).toFixed(1)}d dev` : '—'}`).join(' · ')
                      : 'Add a release to see per-release bandwidth (§5.3)'}
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)' }}>
                    <button type="button" onClick={() => { setDraft({ ...m }); setEditingId(m.id); }} data-testid={`roster-edit-${m.id}`} style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}>Edit</button>{' '}
                    <button type="button" onClick={() => removeMember(m.id)} data-testid={`roster-remove-${m.id}`} style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
