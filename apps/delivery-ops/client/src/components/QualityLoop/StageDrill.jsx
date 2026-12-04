import React, { useEffect, useState, useCallback } from 'react';
import { authenticatedGet } from '../../shared/services/apiService';

const creds = () => ({
  jiraToken: localStorage.getItem('jiraToken') || '',
  username: localStorage.getItem('username') || localStorage.getItem('userEmail') || '',
});

export default function StageDrill({ stage, windowLabel, jiraBaseUrl, onClose }) {
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(null);

  const fetchTickets = useCallback(async () => {
    if (!stage?.jql) return;
    // Ticket preview endpoint not available in this deployment — show breakdown + Open in JIRA only
    setTickets([]);
  }, [stage?.jql]);

  useEffect(() => {
    setTickets(null);
    setErr(null);
    if (stage?.jql) fetchTickets();
  }, [stage?.jql, fetchTickets]);

  if (!stage) return null;
  const jiraUrl = stage.jiraUrl;
  const title = `${stage.label} · ${stage.value} · ${windowLabel}`;

  return (
    <div className="ql-drill" role="region" aria-label={title}>
      <div className="ql-drill-head">
        <div className="ql-drill-title">{title}</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {jiraUrl && <a className="ql-jira-link" href={jiraUrl} target="_blank" rel="noreferrer">Open in JIRA ↗</a>}
          <button type="button" className="ql-btn-ghost" onClick={onClose} aria-label="Close drill">Close</button>
        </div>
      </div>
      {loading && <div style={{ fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>Loading tickets…</div>}
      {err && <div className="ql-error">{err}</div>}
      {tickets && tickets.length === 0 && !loading && (
        <div style={{ fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>
          Ticket preview not available in this environment. Use Open in JIRA to see the full list.
        </div>
      )}
      {tickets && tickets.length > 0 && (
        <table className="ql-drill-table">
          <thead>
            <tr>
              <th>Key</th>
              <th>Summary</th>
              <th>Status</th>
              {stage.id === 'back_in_product' && <th>Fix in</th>}
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => {
              const key = t.key || t.ticketKey || t.id;
              const summary = t.summary || t.fields?.summary || '';
              const status = t.status || t.fields?.status?.name || '';
              const fix = (t.fixVersions || t.fields?.fixVersions || []).map(v => typeof v === 'string' ? v : v.name).join(', ');
              const base = jiraBaseUrl || 'https://jira.nutanix.com';
              return (
                <tr key={key}>
                  <td><a href={`${String(base).replace(/\/+$/,'')}/browse/${key}`} target="_blank" rel="noreferrer">{key}</a></td>
                  <td>{summary || '—'}</td>
                  <td>{status || '—'}</td>
                  {stage.id === 'back_in_product' && <td>{fix || '—'}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {/* fallback breakdown when no tickets endpoint */}
      {(!tickets || tickets.length === 0) && !loading && stage.breakdown && (
        <div style={{ fontSize: 'var(--fs-small)', color: 'var(--muted)', marginTop: 6 }}>
          {stage.id === 'back_in_product' && stage.fixedIn && stage.fixedIn.length > 0 && (
            <div>
              Fixed in: {stage.fixedIn.map(f => `${f.fixRelease} (${f.count})`).join(', ')}
            </div>
          )}
          {stage.id === 'shipped' && stage.breakdown?.releases && (
            <div>
              {stage.breakdown.releases.map(r => `${r.release} GA ${r.gaDate || '—'}${r.qi != null ? ` QI ${r.qi}%` : ''}`).join(' · ')}
              {stage.breakdown.qi == null && <span style={{ color: 'var(--muted)', marginLeft: 6 }}>(QI N/A — TCMS unavailable)</span>}
            </div>
          )}
          {stage.id !== 'back_in_product' && stage.id !== 'shipped' && (
            <div>
              {stage.breakdown && typeof stage.breakdown === 'object' ? Object.entries(stage.breakdown).slice(0,4).map(([k,v]) => {
                if (Array.isArray(v)) {
                  if (v.length === 0) return `${k}: —`;
                  if (typeof v[0] === 'object' && v[0] !== null) {
                    const names = v.map(o => o.release || o.name || o.label || o.key || JSON.stringify(o)).join(', ');
                    return `${k}: ${names}`;
                  }
                  return `${k}: ${v.join(', ')}`;
                }
                if (v && typeof v === 'object') return `${k}: ${JSON.stringify(v)}`;
                return `${k}: ${String(v)}`;
              }).join(' · ') : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
