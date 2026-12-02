import React, { useState, useCallback } from 'react';

function statusDot(status) {
  const s = String(status || 'track_trend');
  if (s === 'healthy') return 'healthy';
  if (s === 'monitoring') return 'monitoring';
  if (s === 'off_track') return 'off_track';
  return 'track_trend';
}

function statusLabel(status) {
  const map = { healthy: 'Healthy', monitoring: 'Monitoring', off_track: 'Off Track', track_trend: 'Track Trend' };
  return map[status] || status;
}

function targetText(t) {
  if (!t || t.value == null) return 'No target';
  return `${t.operator} ${t.value}${t.unit || ''}`;
}

export default function Scorecard({ scorecard, windowLabel, periodLabel, highlights, onSaveHighlight, onStageClick }) {
  const [editHighlight, setEditHighlight] = useState(highlights || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // keep editHighlight in sync when highlights prop changes (e.g., after save)
  React.useEffect(() => {
    setEditHighlight(highlights || '');
  }, [highlights]);

  const monthTitle = windowLabel || periodLabel || '';
  // scorecard title: Scorecard · {Month YYYY}
  // For overall/quarter/year, spec says scorecard stays month-level and labelled; use monthTitle fallback

  const handleSaveHighlight = useCallback(async () => {
    if (!onSaveHighlight) return;
    setSaving(true);
    try {
      await onSaveHighlight(editHighlight);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }, [editHighlight, onSaveHighlight]);

  return (
    <div style={{ marginTop: 8 }}>
      <div className="ql-scorecard-head">
        <h3 className="ql-scorecard-title">Scorecard · {monthTitle}</h3>
        <span className="ql-scorecard-footnote">Numbers as of the last day of the month</span>
      </div>
      <table className="ql-scorecard">
        <thead>
          <tr>
            <th style={{ width: '36%' }}>Metric</th>
            <th>Status</th>
            <th style={{ textAlign: 'right' }}>Value</th>
            <th style={{ textAlign: 'right' }}>Target</th>
            <th style={{ textAlign: 'right' }}>vs previous month</th>
          </tr>
        </thead>
        <tbody>
          {(scorecard || []).map((row) => (
            <tr key={row.id}>
              <td>
                <div className="ql-metric-label">{row.label}</div>
                {row.breakdown && <div className="ql-metric-note">{row.breakdown}</div>}
              </td>
              <td>
                <span className="ql-status">
                  <span className={`ql-dot ${statusDot(row.status)}`} aria-hidden="true" />
                  <span>{statusLabel(row.status)}</span>
                </span>
              </td>
              <td style={{ textAlign: 'right' }}>
                {row.jiraUrl ? (
                  <button type="button" className="ql-value-link" onClick={() => onStageClick && onStageClick(row.id)} aria-label={`Show ${row.label}: ${row.value}`}>
                    {row.value}{row.unit || ''}
                  </button>
                ) : (
                  <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}>{row.value}{row.unit || ''}</span>
                )}
              </td>
              <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{targetText(row.target)}</td>
              <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--muted)' }}>
                {row.prevValue != null ? (row.value > row.prevValue ? `+${row.value - row.prevValue}` : `${row.value - row.prevValue}`) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ql-highlights">
        <div style={{ fontSize: 'var(--fs-small)', fontWeight: 500, marginBottom: 6 }}>Highlights</div>
        <textarea
          value={editHighlight}
          onChange={(e) => setEditHighlight(e.target.value)}
          placeholder="Add context for this month — e.g., influx due to provisioning failures"
          aria-label="Edit highlights"
        />
        <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
          <button type="button" className="ql-btn-secondary" onClick={handleSaveHighlight} disabled={saving}>
            {saving ? 'Saving…' : 'Save highlights'}
          </button>
          {saved && <span style={{ fontSize: 'var(--fs-small)', color: 'var(--success)' }}>Saved</span>}
        </div>
      </div>
    </div>
  );
}
