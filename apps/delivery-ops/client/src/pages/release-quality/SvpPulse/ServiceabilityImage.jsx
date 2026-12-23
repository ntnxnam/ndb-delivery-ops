import React, { useState, useCallback } from 'react';

export default function ServiceabilityImage({ src, dashboardUrl, data, period, value, onSaveManual }) {
  const [inputVal, setInputVal] = useState('');
  const [saving, setSaving] = useState(false);
  const monthKey = period === 'month' && value ? value : (data?.window?.end ? data.window.end.slice(0,7) : null);
  const manual = data?.salesforce?.manual || null;

  React.useEffect(() => {
    setInputVal(manual?.value != null ? String(manual.value) : '');
  }, [manual?.value]);

  const handleSave = useCallback(async () => {
    if (!monthKey) return;
    const num = Number(inputVal);
    if (Number.isNaN(num)) return;
    setSaving(true);
    try { await onSaveManual(monthKey, num); } catch {} finally { setSaving(false); }
  }, [monthKey, inputVal, onSaveManual]);

  return (
    <figure className="svp-serviceability">
      <img src={src} alt="Serviceability — NDB (Salesforce)" loading="lazy" style={{ width: '100%', height: 'auto', borderRadius: 'var(--radius)', border: '1px solid var(--border-subtle)', maxHeight: '70vh', objectFit: 'contain' }} onError={(e) => { e.currentTarget.style.display='none'; }} />
      <figcaption className="svp-serviceability-caption">
        Salesforce paste — static image from {src}. {dashboardUrl && <a href={dashboardUrl} target="_blank" rel="noreferrer">Open in Salesforce ↗</a>}
      </figcaption>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
        <span style={{ fontSize: 'var(--fs-small)' }}>Month-end support cases</span>
        <input className="ql-input" type="number" value={inputVal} onChange={(e)=>setInputVal(e.target.value)} style={{ width: 90 }} aria-label="Month-end support cases" disabled={!monthKey} />
        <button type="button" className="ql-btn-secondary" onClick={handleSave} disabled={saving || !monthKey}>{saving ? 'Saving…' : 'Save value'}</button>
        {manual?.updatedAt && <span style={{ fontSize: 'var(--fs-muted)', color: 'var(--muted)' }}>Last saved {new Date(manual.updatedAt).toLocaleString()} by {manual.updatedBy || '—'}</span>}
        {!monthKey && <span style={{ fontSize: 'var(--fs-muted)', color: 'var(--muted)' }}>Select a month to edit</span>}
      </div>
    </figure>
  );
}
