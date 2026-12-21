import React, { useState } from 'react';

function GateInputs({ gates, onChange }) {
  const keys = ['allocationStart', 'commitGate', 'codeComplete', 'ship'];
  return (
    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
      {keys.map((k) => (
        <label key={k} style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>
          {k}
          <input type="date" value={gates?.[k] || ''} onChange={(e) => onChange(k, e.target.value)} style={{ padding: '0.35rem' }} data-testid={`gate-${k}`} />
        </label>
      ))}
    </div>
  );
}

export function ReleasesTab({ releases, derived, onSave, saving }) {
  const [local, setLocal] = useState(() => releases || []);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ id: '', name: '', gates: {} });

  React.useEffect(() => {
    setLocal(releases || []);
  }, [releases]);

  const derivedById = new Map((derived?.releasesDerived || []).map((r) => [r.id, r]));

  const startAdd = () => {
    const id = `rel-${Date.now()}`;
    setDraft({ id, name: 'Release A', gates: {} });
    setEditing(id);
  };

  const submit = () => {
    if (!draft.id || !draft.name) return;
    const next = local.find((r) => r.id === editing)
      ? local.map((r) => (r.id === editing ? draft : r))
      : [...local, draft];
    setLocal(next);
    onSave(next);
    setEditing(null);
  };

  const remove = (id) => {
    const next = local.filter((r) => r.id !== id);
    setLocal(next);
    onSave(next);
  };

  return (
    <div data-testid="capacity-releases-tab">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h4 style={{ margin: 0 }}>Releases — {local.length} in this half</h4>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <button type="button" onClick={startAdd} data-testid="releases-add" style={{ padding: '0.35rem 0.75rem', borderRadius: 6, border: '1px solid var(--accent)', background: 'var(--surface-raised)', cursor: 'pointer' }}>Add release</button>
          {saving && <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>Saving…</span>}
        </div>
      </div>

      {editing && (
        <div data-testid="release-editor" style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ fontSize: '0.85rem' }}>Name<input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} style={{ marginLeft: '0.5rem', padding: '0.35rem' }} data-testid="release-name" /></label>
          <GateInputs gates={draft.gates} onChange={(k, v) => setDraft((d) => ({ ...d, gates: { ...d.gates, [k]: v } }))} />
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" onClick={submit} data-testid="release-save" style={{ padding: '0.35rem 0.75rem', background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)', borderRadius: 6, cursor: 'pointer' }}>Save</button>
            <button type="button" onClick={() => setEditing(null)} style={{ padding: '0.35rem 0.75rem', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {local.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>No releases in this FY half. Add one — gate dates live per release (§6 amended: Admin holds gate labels only; dates are per-release in this tab).</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {local.map((rel) => {
            const d = derivedById.get(rel.id);
            return (
              <div key={rel.id} data-testid={`release-card-${rel.id}`} style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface-raised)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <strong>{rel.name}</strong>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button type="button" onClick={() => { setDraft({ ...rel, gates: rel.gates || {} }); setEditing(rel.id); }} data-testid={`release-edit-${rel.id}`} style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}>Edit gates</button>
                    <button type="button" onClick={() => remove(rel.id)} data-testid={`release-remove-${rel.id}`} style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}>Remove</button>
                  </div>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '0.35rem' }}>
                  Gates: {['allocationStart', 'commitGate', 'codeComplete', 'ship'].map((k) => `${k}=${rel.gates?.[k] || '—'}`).join(' · ')}
                </div>
                {d && (
                  <div style={{ fontSize: '0.8rem', marginTop: '0.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <span title="devBW = Σ memberCap(devRoles, allocationStart→codeComplete) (§5.3)">devBW: <strong>{(d.bandwidth?.devBW ?? 0).toFixed(1)}d</strong></span>
                    <span title="totalBW = Σ memberCap(devRoles, allocationStart→ship)">totalBW: <strong>{(d.bandwidth?.totalBW ?? 0).toFixed(1)}d</strong></span>
                    <span title="qaBW = Σ memberCap(qaRoles, codeComplete→ship) (§5.3)">qaBW: <strong>{(d.bandwidth?.qaBW ?? 0).toFixed(1)}d</strong></span>
                    <span>committed: <strong>{(d.committedEffort ?? 0).toFixed(1)}d</strong></span>
                    <span>{d.summary ? `${d.summary.commit ?? 0} Commit · ${d.summary.noCommit ?? 0} No Commit` : ''}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
