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

  // Try to fetch drill tickets via search if jql available — use /api/jira/search proxy if exists
  // Fallback: no fetch, show note
  const fetchTickets = useCallback(async () => {
    if (!stage?.jql) return;
    setLoading(true);
    setErr(null);
    try {
      // Attempt generic JIRA search via /api/jira/search — if not available, gracefully skip
      const params = { jql: stage.jql, maxResults: 20, fields: 'summary,status,fixVersions' };
      // Try multiple possible endpoints
      let resp = null;
      try {
        resp = await authenticatedGet('/api/jira/search', params, creds());
      } catch {
        // try alternate
        try {
          resp = await authenticatedGet('/api/jira/issues/search', params, creds());
        } catch {}
      }
      if (resp && (resp.issues || resp.tickets || resp.data)) {
        const list = resp.issues || resp.tickets || resp.data?.issues || resp.data || [];
        setTickets(Array.isArray(list) ? list.slice(0, 20) : []);
      } else {
        setTickets([]);
      }
    } catch (e) {
      // Do not surface as error — drill still shows Open in JIRA
      setTickets([]);
    } finally {
      setLoading(false);
    }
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
          {stage.id !== 'back_in_product' && (
            <div>
              {stage.breakdown && typeof stage.breakdown === 'object' ? Object.entries(stage.breakdown).slice(0,4).map(([k,v]) => `${k}: ${String(v)}`).join(' · ') : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
