import React, { useState, useCallback } from 'react';

export default function SalesforceSection({ dashboardUrl, manual, period, value, release, onSaveManual }) {
  // collapsed by default, hidden in release scope per spec: Manual Salesforce hidden in release scope
  const [open, setOpen] = useState(false);
  const [inputVal, setInputVal] = useState(manual?.value != null ? String(manual.value) : '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  React.useEffect(() => {
    setInputVal(manual?.value != null ? String(manual.value) : '');
  }, [manual?.value]);

  const monthKey = period === 'month' && value ? value : null;

  const handleSave = useCallback(async () => {
    if (!monthKey) {
      setError('Switch to a month to save a manual value.');
      return;
    }
    const num = Number(inputVal);
    if (Number.isNaN(num)) {
      setError('Enter a number');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveManual(monthKey, num);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }, [monthKey, inputVal, onSaveManual]);

  const isReleaseScope = Boolean(release);
  if (isReleaseScope) {
    return null;
  }

  return (
    <details className="ql-sf" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="ql-sf-summary">
        <span>Support cases · Salesforce dashboard</span>
        <span className="ql-sf-toggle">{open ? 'Hide' : 'Show'}</span>
      </summary>
      <div className="ql-sf-body">
        <p className="ql-sf-embed-note">
          Salesforce doesn't allow embedding here. Open the dashboard to read the month-end count, then record it below.
        </p>
        <div className="ql-sf-row">
          {dashboardUrl ? (
            <a className="ql-btn-secondary" href={dashboardUrl} target="_blank" rel="noreferrer">
              Open in Salesforce ↗
            </a>
          ) : (
            <span className="ql-sf-empty">No dashboard URL configured — record manual count below.</span>
          )}
          <span>Month-end support cases</span>
          <input
            className="ql-input ql-input--narrow"
            type="number"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            aria-label="Month-end support cases"
            disabled={!monthKey}
          />
          <button type="button" className="ql-btn-secondary" onClick={handleSave} disabled={saving || !monthKey}>
            {saving ? 'Saving…' : 'Save value'}
          </button>
          {saved && <span className="ql-sf-saved">Saved.</span>}
          {!monthKey && <span className="ql-sf-hint">Select a month to edit</span>}
        </div>
        {error && <div className="ql-error">{error}</div>}
        {manual?.updatedAt && <div className="ql-sf-meta">Last saved {new Date(manual.updatedAt).toLocaleString()} by {manual.updatedBy || '—'}</div>}
      </div>
    </details>
  );
}
