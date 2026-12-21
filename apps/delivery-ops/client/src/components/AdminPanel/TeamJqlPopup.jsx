import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useTeam } from '../../contexts/TeamContext';
import { useTeamJqlConfig } from '../../hooks/useTeamJqlConfig';
import { useNotifications } from '../../shared/services/notificationService';

function genLocalId() {
  return 'cfg_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function Card({ item, onChange, onDelete, onTest, teamId }) {
  const [testState, setTestState] = useState({ status: 'idle', msg: '' }); // idle|testing|ok|err

  const doTest = async () => {
    if (!item.jql?.trim()) { setTestState({ status: 'err', msg: 'JQL empty' }); return; }
    setTestState({ status: 'testing', msg: 'Testing…' });
    try {
      const res = await onTest(item.jql);
      setTestState({ status: 'ok', msg: `${res.total ?? 0} issues` });
    } catch (e) {
      setTestState({ status: 'err', msg: e.message || 'Invalid JQL' });
    }
  };

  return (
    <div
      style={{
        minWidth: '360px',
        maxWidth: '420px',
        flex: '0 0 380px',
        background: 'white',
        border: testState.status === 'ok' ? '2px solid #10b981' : testState.status === 'err' ? '2px solid #ef4444' : '1px solid #e5e7eb',
        borderRadius: '12px',
        padding: '16px',
        scrollSnapAlign: 'start',
        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {item.id?.slice(0, 10) || 'new'} · {teamId}
        </span>
        <button type="button" onClick={() => onDelete(item.id)} title="Delete" style={{ border: 'none', background: '#fef2f2', color: '#dc2626', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', fontSize: '12px' }}>✕ Delete</button>
      </div>

      <div>
        <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Text <span style={{ color: '#dc2626' }}>*</span></label>
        <input
          value={item.label || ''}
          onChange={(e) => onChange(item.id, { label: e.target.value })}
          placeholder="e.g. Escalations, My Filter"
          maxLength={80}
          style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: '14px', border: '1px solid #d1d5db', borderRadius: '8px' }}
        />
      </div>

      <div>
        <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>JQL <span style={{ color: '#dc2626' }}>*</span></label>
        <textarea
          value={item.jql || ''}
          onChange={(e) => onChange(item.id, { jql: e.target.value })}
          placeholder='project = MYPROJ AND status != Closed  or  filter="My-Filter"'
          rows={3}
          style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: '13px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', border: '1px solid #d1d5db', borderRadius: '8px', resize: 'vertical' }}
        />
      </div>

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={doTest}
          disabled={testState.status === 'testing'}
          style={{
            padding: '6px 12px',
            borderRadius: '8px',
            border: '1px solid #d1d5db',
            background: testState.status === 'ok' ? '#ecfdf5' : testState.status === 'err' ? '#fef2f2' : '#f9fafb',
            color: testState.status === 'ok' ? '#065f46' : testState.status === 'err' ? '#991b1b' : '#374151',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
            minHeight: '32px',
          }}
        >
          {testState.status === 'testing' ? 'Testing…' : testState.status === 'ok' ? '✓ Test' : testState.status === 'err' ? '✕ Test' : 'Test'}
        </button>
        {testState.status !== 'idle' && (
          <span style={{ fontSize: '12px', fontWeight: 600, color: testState.status === 'ok' ? '#059669' : testState.status === 'err' ? '#dc2626' : '#6b7280' }}>
            {testState.status === 'ok' ? '✓' : testState.status === 'err' ? '✕' : ''} {testState.msg}
          </span>
        )}
        {testState.status === 'ok' && <span title="Valid JQL" style={{ marginLeft: 'auto', background: '#10b981', color: 'white', borderRadius: '999px', width: '24px', height: '24px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>✓</span>}
      </div>

      <div style={{ fontSize: '11px', color: '#9ca3af' }}>Saved to separate config · team-associated</div>
    </div>
  );
}

export default function TeamJqlPopup({ open, onClose }) {
  const { selectedTeamId, teams } = useTeam();
  const [teamId, setTeamId] = useState(selectedTeamId || teams?.[0]?.id || 'ndb');
  const { items, setItems, loading, saving, error, load, save, testJql } = useTeamJqlConfig(teamId);
  const stripRef = useRef(null);
  const { success, error: showError } = useNotifications();

  useEffect(() => { if (open) { const tid = selectedTeamId || teams?.[0]?.id || 'ndb'; setTeamId(tid); } }, [open, selectedTeamId, teams]);
  useEffect(() => { if (open && teamId) load(teamId); }, [open, teamId, load]);

  // lock body scroll when open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const handleAdd = useCallback(() => {
    const newItem = { id: genLocalId(), label: '', jql: '' };
    setItems((prev) => [...prev, newItem]);
    setTimeout(() => {
      const el = stripRef.current;
      if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
    }, 50);
  }, [setItems]);

  const handleChange = useCallback((id, patch) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, [setItems]);

  const handleDelete = useCallback((id) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }, [setItems]);

  const handleSave = useCallback(async () => {
    try {
      // validate locally
      for (const it of items) {
        if (!String(it.label || '').trim()) { showError('Text is required for every card'); return; }
        if (!String(it.jql || '').trim()) { showError(`JQL required for "${it.label || it.id}"`); return; }
      }
      await save(items);
      success('Team JQL configs saved');
    } catch (e) {
      showError(e.message || 'Save failed');
    }
  }, [items, save, success, showError]);

  const scrollBy = (dir) => {
    const el = stripRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 400, behavior: 'smooth' });
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Team Config"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(2px)' }} />

      <div
        style={{
          position: 'relative',
          width: 'min(1200px, 96vw)',
          maxHeight: '86vh',
          background: '#f9fafb',
          borderRadius: '16px',
          boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e5e7eb', background: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '18px', fontWeight: 800, color: '#111827' }}>Team Config</div>
            <div style={{ fontSize: '12px', color: '#6b7280' }}>Text + JQL · scroll left/right · Test tick · separate per-team store</div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '13px', fontWeight: 600 }}>Team</label>
            <select value={teamId} onChange={(e) => setTeamId(e.target.value)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '13px', minWidth: '140px' }}>
              {(teams || []).map((t) => <option key={t.id} value={t.id}>{t.name || t.id}</option>)}
            </select>
            <button type="button" onClick={handleAdd} style={{ padding: '8px 14px', background: '#2563eb', color: 'white', border: 'none', borderRadius: '999px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}>+ Add</button>
            <button type="button" onClick={onClose} aria-label="Close" style={{ padding: '6px 10px', background: '#f3f4f6', border: '1px solid #e5e7eb', borderRadius: '8px', cursor: 'pointer' }}>✕</button>
          </div>
        </div>

        {/* Controls */}
        <div style={{ padding: '10px 20px', display: 'flex', gap: '8px', alignItems: 'center', background: '#f3f4f6', borderBottom: '1px solid #e5e7eb' }}>
          <button type="button" onClick={() => scrollBy(-1)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #d1d5db', background: 'white', cursor: 'pointer' }}>‹ Scroll left</button>
          <button type="button" onClick={() => scrollBy(1)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #d1d5db', background: 'white', cursor: 'pointer' }}>Scroll right ›</button>
          <span style={{ marginLeft: 'auto', fontSize: '12px', color: '#6b7280' }}>{items.length} config(s) · {loading ? 'Loading…' : ''}{error ? error : ''}</span>
        </div>

        {/* Horizontal strip */}
        <div
          ref={stripRef}
          style={{
            padding: '20px',
            display: 'flex',
            gap: '16px',
            overflowX: 'auto',
            overflowY: 'auto',
            scrollSnapType: 'x mandatory',
            flex: 1,
            minHeight: '260px',
            background: 'linear-gradient(180deg, #f9fafb 0%, #eef2ff 100%)',
          }}
        >
          {loading ? (
            <div style={{ padding: '20px', color: '#6b7280' }}>Loading…</div>
          ) : items.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '12px', minHeight: '220px', border: '2px dashed #d1d5db', borderRadius: '12px', background: 'white' }}>
              <div style={{ fontSize: '14px', color: '#6b7280' }}>No configs yet for <strong>{teamId}</strong>. Click + Add to create one.</div>
              <button type="button" onClick={handleAdd} style={{ padding: '8px 14px', background: '#2563eb', color: 'white', border: 'none', borderRadius: '999px', fontWeight: 700, cursor: 'pointer' }}>+ Add first config</button>
            </div>
          ) : (
            items.map((it) => (
              <Card key={it.id} item={it} onChange={handleChange} onDelete={handleDelete} onTest={testJql} teamId={teamId} />
            ))
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 20px', borderTop: '1px solid #e5e7eb', background: 'white', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" onClick={onClose} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #d1d5db', background: 'white', cursor: 'pointer' }}>Close</button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{ padding: '8px 18px', borderRadius: '8px', background: saving ? '#9ca3af' : '#111827', color: 'white', border: 'none', fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer' }}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
