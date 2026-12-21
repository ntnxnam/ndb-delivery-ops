import React, { useState, useMemo, useCallback, useEffect } from 'react';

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

function withOverride(item, field, value) {
  const isJira = item.source === 'jira' || Boolean(item.jiraKey);
  if (!isJira) {
    return { ...item, [field]: value };
  }
  const overrides = { ...(item.overrides || {}), [field]: value };
  return { ...item, [field]: value, overrides };
}

export function BacklogTab({ plan, derived, onSave, saving }) {
  const [releaseFilter, setReleaseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [adding, setAdding] = useState(false);
  const [addDraft, setAddDraft] = useState({ title: '', kind: 'build', workstream: '', size: 'M', bufferPct: 0, qaEffortDays: 0, releaseId: '' });
  const [dragId, setDragId] = useState(null);
  const [optimisticItems, setOptimisticItems] = useState(null);
  const [localError, setLocalError] = useState('');

  const releases = useMemo(() => plan?.releases || [], [plan]);
  const rawItems = useMemo(() => plan?.items || [], [plan]);
  const tshirtSizes = useMemo(() => {
    const t = derived?.config?.tshirt;
    if (Array.isArray(t) && t.length) return t.map((r) => r.size).filter(Boolean);
    return ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  }, [derived]);

  const displayRaw = optimisticItems || rawItems;

  useEffect(() => {
    // clear optimistic when plan updates from server (after save success)
    if (optimisticItems && !saving) {
      // if plan already reflects optimistic, clear
      // simple: clear on any plan change while not saving (server fetch completed)
      // but we need to avoid clearing during save; so clear after saving flips false
      // we can just clear if optimistic matches plan length? For now clear when plan changes while not saving and optimistic exists
      setOptimisticItems(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, saving]);

  const derivedById = useMemo(() => {
    const m = new Map();
    for (const rel of derived?.releasesDerived || []) {
      for (const it of rel.itemsDerived || []) {
        m.set(it.id, it);
      }
    }
    return m;
  }, [derived]);

  const enriched = useMemo(() => {
    return displayRaw.map((it) => {
      const d = derivedById.get(it.id);
      if (d) return { ...it, ...d };
      return it;
    });
  }, [displayRaw, derivedById]);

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
    return list.slice().sort((a, b) => {
      const pa = Number(a.priority ?? 9999);
      const pb = Number(b.priority ?? 9999);
      if (pa !== pb) return pa - pb;
      return String(a.id).localeCompare(String(b.id));
    });
  }, [enriched, releaseFilter, statusFilter, kindFilter]);

  const persist = useCallback(async (nextItems) => {
    setOptimisticItems(nextItems);
    setLocalError('');
    try {
      await onSave(nextItems);
    } catch (e) {
      setOptimisticItems(null);
      setLocalError(e.message || 'Save failed');
      throw e;
    }
  }, [onSave]);

  const handleReorder = useCallback(async (fromId, toId) => {
    if (!fromId || !toId || fromId === toId) return;
    // Reorder within visible filtered list, then map back to full displayRaw
    const visibleIds = filtered.map((it) => it.id);
    const fromIdx = visibleIds.indexOf(fromId);
    const toIdx = visibleIds.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const reorderedVisible = [...visibleIds];
    const [moved] = reorderedVisible.splice(fromIdx, 1);
    reorderedVisible.splice(toIdx, 0, moved);

    // Build new priority map: within the release filter, renumber 1..n; if all, renumber globally for moved items
    // Spec: renumber within the release
    let nextRaw;
    if (releaseFilter !== 'all') {
      // only affect items of that release
      const relItems = displayRaw.filter((it) => String(it.releaseId) === String(releaseFilter));
      const otherItems = displayRaw.filter((it) => String(it.releaseId) !== String(releaseFilter));
      const relById = new Map(relItems.map((it) => [it.id, it]));
      const orderedRel = reorderedVisible.map((id) => relById.get(id)).filter(Boolean);
      const renumberedRel = orderedRel.map((it, idx) => withOverride(it, 'priority', idx + 1));
      nextRaw = [...otherItems, ...renumberedRel];
    } else {
      // global reorder: reorder displayRaw according to reorderedVisible interleaving
      // For items in filtered, assign new priorities by their new order; keep non-visible items' priorities after?
      // Simpler: take displayRaw sorted by current priority, replace order of visible ids, then renumber 1..n globally
      const allSorted = [...displayRaw].sort((a, b) => (Number(a.priority ?? 9999) - Number(b.priority ?? 9999)) || String(a.id).localeCompare(String(b.id)));
      const visibleSet = new Set(visibleIds);
      // Build map from visible id to new position
      const newOrder = [];
      let visCursor = 0;
      for (const it of allSorted) {
        if (visibleSet.has(it.id)) {
          newOrder.push(reorderedVisible[visCursor]);
          visCursor += 1;
        } else {
          newOrder.push(it.id);
        }
      }
      const byId = new Map(displayRaw.map((it) => [it.id, it]));
      nextRaw = newOrder.map((id, idx) => {
        const it = byId.get(id);
        if (!it) return null;
        if (visibleSet.has(id)) {
          return withOverride(it, 'priority', idx + 1);
        }
        return { ...it, priority: idx + 1 };
      }).filter(Boolean);
    }
    await persist(nextRaw);
  }, [filtered, displayRaw, releaseFilter, persist]);

  const moveBy = useCallback(async (id, dir) => {
    const visibleIds = filtered.map((it) => it.id);
    const idx = visibleIds.indexOf(id);
    if (idx === -1) return;
    const targetIdx = dir === -1 ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= visibleIds.length) return;
    await handleReorder(id, visibleIds[targetIdx]);
  }, [filtered, handleReorder]);

  const startEdit = useCallback((item) => {
    setEditingId(item.id);
    const isDetailed = item.estimate?.mode === 'detailed';
    setDraft({
      title: item.title || '',
      kind: item.kind || 'build',
      workstream: item.workstream || '',
      size: item.estimate?.size || 'M',
      mode: isDetailed ? 'detailed' : 'tshirt',
      buckets: item.estimate?.buckets ? { ...item.estimate.buckets } : { investigation: 0, design: 0, codingUT: 0, automation: 0, releaseChecklist: 0, bugfix: 0 },
      bufferPct: item.bufferPct != null ? Number(item.bufferPct) * 100 : 0,
      qaEffortDays: item.qaEffortDays != null ? Number(item.qaEffortDays) : 0,
      releaseId: item.releaseId || '',
    });
  }, []);

  const saveEdit = useCallback(async () => {
    if (!editingId || !draft) return;
    const orig = displayRaw.find((it) => it.id === editingId);
    if (!orig) return;
    let next = { ...orig };
    next = withOverride(next, 'title', draft.title);
    next = withOverride(next, 'kind', draft.kind);
    next = withOverride(next, 'workstream', draft.workstream || undefined);
    next = withOverride(next, 'releaseId', draft.releaseId || null);
    next = withOverride(next, 'bufferPct', Number(draft.bufferPct) / 100);
    next = withOverride(next, 'qaEffortDays', draft.qaEffortDays === '' || draft.qaEffortDays == null ? undefined : Number(draft.qaEffortDays));
    let estimate;
    if (draft.mode === 'detailed') {
      estimate = { mode: 'detailed', buckets: draft.buckets };
    } else {
      estimate = { mode: 'tshirt', size: draft.size };
    }
    next = withOverride(next, 'estimate', estimate);
    const nextRaw = displayRaw.map((it) => it.id === editingId ? next : it);
    setEditingId(null);
    setDraft(null);
    await persist(nextRaw);
  }, [editingId, draft, displayRaw, persist]);

  const handleAddManual = useCallback(async () => {
    if (!addDraft.title.trim()) {
      setLocalError('Title required');
      return;
    }
    const id = `manual-${Date.now()}`;
    const maxPri = Math.max(0, ...displayRaw.map((it) => Number(it.priority) || 0));
    const newItem = {
      id,
      source: 'manual',
      title: addDraft.title.trim(),
      kind: addDraft.kind,
      workstream: addDraft.workstream || undefined,
      releaseId: addDraft.releaseId || null,
      priority: maxPri + 1,
      estimate: { mode: 'tshirt', size: addDraft.size },
      bufferPct: Number(addDraft.bufferPct) / 100,
      qaEffortDays: addDraft.qaEffortDays === '' ? undefined : Number(addDraft.qaEffortDays),
    };
    if (!newItem.workstream) delete newItem.workstream;
    if (newItem.qaEffortDays == null) delete newItem.qaEffortDays;
    const nextRaw = [...displayRaw, newItem];
    setAdding(false);
    setAddDraft({ title: '', kind: 'build', workstream: '', size: 'M', bufferPct: 0, qaEffortDays: 0, releaseId: '' });
    await persist(nextRaw);
  }, [addDraft, displayRaw, persist]);

  const handleDelete = useCallback(async (id) => {
    const it = displayRaw.find((x) => x.id === id);
    if (!it) return;
    const isManual = it.source === 'manual' || (!it.source && !it.jiraKey);
    if (!isManual) return; // Jira items can't be deleted
    const nextRaw = displayRaw.filter((x) => x.id !== id);
    await persist(nextRaw);
  }, [displayRaw, persist]);

  return (
    <div data-testid="capacity-backlog-tab" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h4 style={{ margin: 0 }}>Backlog — {filtered.length} of {displayRaw.length} item(s)</h4>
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
          <button type="button" onClick={() => setAdding((v) => !v)} data-testid="backlog-add-toggle" style={{ padding: '0.3rem 0.6rem', borderRadius: 6, border: '1px solid var(--accent)', background: 'var(--surface-raised)', cursor: 'pointer', fontSize: '0.85rem' }}>Add manual item</button>
          {saving && <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>Saving…</span>}
        </div>
      </div>

      {localError && <div data-testid="backlog-error" style={{ padding: '0.5rem 0.75rem', background: '#f8d7da', border: '1px solid #f5c6cb', borderRadius: 6, color: '#721c24', fontSize: '0.85rem' }}>{localError}</div>}

      {adding && (
        <div data-testid="backlog-add-form" style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Title<input value={addDraft.title} onChange={(e) => setAddDraft((d) => ({ ...d, title: e.target.value }))} data-testid="backlog-add-title" style={{ padding: '0.3rem', minWidth: 180 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Kind<select value={addDraft.kind} onChange={(e) => setAddDraft((d) => ({ ...d, kind: e.target.value }))} data-testid="backlog-add-kind" style={{ padding: '0.3rem' }}><option value="build">build</option><option value="ktlo">ktlo</option><option value="nonProject">nonProject</option></select></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Workstream<input value={addDraft.workstream} onChange={(e) => setAddDraft((d) => ({ ...d, workstream: e.target.value }))} data-testid="backlog-add-workstream" style={{ padding: '0.3rem', width: 120 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Size<select value={addDraft.size} onChange={(e) => setAddDraft((d) => ({ ...d, size: e.target.value }))} data-testid="backlog-add-size" style={{ padding: '0.3rem' }}>{tshirtSizes.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Buf%<input type="number" value={addDraft.bufferPct} onChange={(e) => setAddDraft((d) => ({ ...d, bufferPct: e.target.value }))} data-testid="backlog-add-buffer" style={{ padding: '0.3rem', width: 70 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>QA<input type="number" value={addDraft.qaEffortDays} onChange={(e) => setAddDraft((d) => ({ ...d, qaEffortDays: e.target.value }))} data-testid="backlog-add-qa" style={{ padding: '0.3rem', width: 70 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Release<select value={addDraft.releaseId} onChange={(e) => setAddDraft((d) => ({ ...d, releaseId: e.target.value }))} data-testid="backlog-add-release" style={{ padding: '0.3rem' }}><option value="">—</option>{releases.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" onClick={handleAddManual} data-testid="backlog-add-save" style={{ padding: '0.3rem 0.75rem', background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)', borderRadius: 6, cursor: 'pointer' }}>Save</button>
            <button type="button" onClick={() => setAdding(false)} style={{ padding: '0.3rem 0.75rem', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {editingId && draft && (
        <div data-testid="backlog-edit-form" style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Edit {editingId}</div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Title<input value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} data-testid="backlog-edit-title" style={{ padding: '0.3rem', minWidth: 160 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Kind<select value={draft.kind} onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value }))} data-testid="backlog-edit-kind" style={{ padding: '0.3rem' }}><option value="build">build</option><option value="ktlo">ktlo</option><option value="nonProject">nonProject</option></select></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Workstream<input value={draft.workstream} onChange={(e) => setDraft((d) => ({ ...d, workstream: e.target.value }))} data-testid="backlog-edit-workstream" style={{ padding: '0.3rem', width: 120 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Mode<select value={draft.mode} onChange={(e) => setDraft((d) => ({ ...d, mode: e.target.value }))} data-testid="backlog-edit-mode" style={{ padding: '0.3rem' }}><option value="tshirt">tshirt</option><option value="detailed">detailed</option></select></label>
            {draft.mode === 'tshirt' ? (
              <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Size<select value={draft.size} onChange={(e) => setDraft((d) => ({ ...d, size: e.target.value }))} data-testid="backlog-edit-size" style={{ padding: '0.3rem' }}>{tshirtSizes.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            ) : (
              <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Buckets JSON<textarea value={JSON.stringify(draft.buckets)} onChange={(e) => { try { const b = JSON.parse(e.target.value); setDraft((d) => ({ ...d, buckets: b })); } catch {} }} data-testid="backlog-edit-buckets" style={{ padding: '0.3rem', minWidth: 180, minHeight: 40 }} /></label>
            )}
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Buf%<input type="number" value={draft.bufferPct} onChange={(e) => setDraft((d) => ({ ...d, bufferPct: e.target.value }))} data-testid="backlog-edit-buffer" style={{ padding: '0.3rem', width: 70 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>QA<input type="number" value={draft.qaEffortDays} onChange={(e) => setDraft((d) => ({ ...d, qaEffortDays: e.target.value }))} data-testid="backlog-edit-qa" style={{ padding: '0.3rem', width: 70 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.8rem' }}>Release<select value={draft.releaseId} onChange={(e) => setDraft((d) => ({ ...d, releaseId: e.target.value }))} data-testid="backlog-edit-release" style={{ padding: '0.3rem' }}><option value="">—</option>{releases.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" onClick={saveEdit} data-testid="backlog-edit-save" style={{ padding: '0.3rem 0.75rem', background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)', borderRadius: 6, cursor: 'pointer' }}>Save</button>
            <button type="button" onClick={() => { setEditingId(null); setDraft(null); }} data-testid="backlog-edit-cancel" style={{ padding: '0.3rem 0.75rem', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {displayRaw.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }} data-testid="backlog-empty">No items in this half. Sync from Jira or add a manual item.</p>
      ) : filtered.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }} data-testid="backlog-no-match">No items match the current filters.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }} data-testid="backlog-table">
            <thead>
              <tr style={{ background: 'var(--surface-hover, #f8f9fa)' }}>
                <th style={{ textAlign: 'center', padding: '0.5rem', borderBottom: '1px solid var(--border)', width: 40 }}></th>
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
                <th style={{ textAlign: 'right', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>FY split</th>
                <th style={{ textAlign: 'right', padding: '0.5rem', borderBottom: '1px solid var(--border)' }} data-testid="backlog-progress-header">Progress</th>
                <th style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => {
                const isRemoved = Boolean(it.removedFromJira);
                const isUnsized = !it.estimate || !it.estimate.size;
                const isUnmatched = !it.releaseId;
                const badgeBg = statusBadgeColor(it.commitStatus);
                const jiraKey = it.jiraKey || null;
                const isManual = it.source === 'manual' || (!it.source && !it.jiraKey);
                const canDelete = isManual;
                return (
                  <tr
                    key={it.id}
                    data-testid={`backlog-row-${it.id}`}
                    draggable
                    onDragStart={() => setDragId(it.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragId && dragId !== it.id) handleReorder(dragId, it.id);
                      setDragId(null);
                    }}
                    onDragEnd={() => setDragId(null)}
                    style={{ opacity: dragId === it.id ? 0.5 : 1 }}
                  >
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'center' }}>
                      <span data-testid={`backlog-drag-${it.id}`} title="Drag to reorder" style={{ cursor: 'grab', userSelect: 'none' }} draggable={false}>⋮⋮</span>
                      <button type="button" onClick={() => moveBy(it.id, -1)} data-testid={`backlog-up-${it.id}`} aria-label="Move up" style={{ marginLeft: '0.2rem', padding: '0.1rem 0.3rem', fontSize: '0.7rem' }}>↑</button>
                      <button type="button" onClick={() => moveBy(it.id, 1)} data-testid={`backlog-down-${it.id}`} aria-label="Move down" style={{ padding: '0.1rem 0.3rem', fontSize: '0.7rem' }}>↓</button>
                    </td>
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
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', fontSize: '0.8rem' }}>{it.projectedFinish || it.devFinish || '—'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'right', fontSize: '0.8rem' }} data-testid={`fy-split-${it.id}`}>
                      {(() => {
                        const fs = it.schedule?.fySplit || it.fySplit;
                        if (!fs) return '—';
                        const dev = fs.devDays ?? fs.inHalf ?? 0;
                        const qa = fs.qaDays ?? 0;
                        const spill = fs.spill ?? 0;
                        const halfLabel = fs.half || derived?.half?.label || '';
                        return (
                          <span title={`${halfLabel} dev ${dev} qa ${qa} spill ${spill}`}>
                            {halfLabel ? `${halfLabel}: ` : ''}{Number(dev).toFixed(1)}d{qa ? ` + ${Number(qa).toFixed(1)} QA` : ''}{it.spillsToNextHalf || it.schedule?.spillsToNextHalf || spill > 0 ? ' spill' : ''}
                            {(it.spillsToNextHalf || it.schedule?.spillsToNextHalf) && <span data-testid={`spill-badge-${it.id}`} style={{ marginLeft: '0.35rem', padding: '0.1rem 0.35rem', background: '#fff3cd', border: '1px solid #ffeaa7', borderRadius: 4, fontSize: '0.7rem', color: '#856404' }}>spill</span>}
                          </span>
                        );
                      })()}
                    </td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', textAlign: 'right', fontSize: '0.8rem' }} data-testid={`progress-${it.id}`} title={`devDone ${(it.devDoneRatio ?? 0)*100}% qaDone ${(it.qaDoneRatio ?? 0)*100}% remaining ${it.remainingDevDays ?? it.effortDays} dev / ${it.remainingQaDays ?? 0} QA`}>
                      {it.devDoneRatio != null || it.qaDoneRatio != null ? `${Math.round((it.devDoneRatio ?? 0)*100)}% dev / ${Math.round((it.qaDoneRatio ?? 0)*100)}% QA` : '—'}
                      {(it.remainingDevDays != null || it.remainingQaDays != null) && <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--muted)' }}>rem {Number(it.remainingDevDays ?? 0).toFixed(1)}d / {Number(it.remainingQaDays ?? 0).toFixed(1)} QA</span>}
                    </td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border-subtle, #f1f3f5)', whiteSpace: 'nowrap' }}>
                      <button type="button" onClick={() => startEdit(it)} data-testid={`backlog-edit-${it.id}`} style={{ padding: '0.2rem 0.45rem', fontSize: '0.75rem', marginRight: '0.25rem' }}>Edit</button>
                      {canDelete && <button type="button" onClick={() => handleDelete(it.id)} data-testid={`backlog-delete-${it.id}`} style={{ padding: '0.2rem 0.45rem', fontSize: '0.75rem', color: '#721c24' }}>Delete</button>}
                    </td>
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
