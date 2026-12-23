import React, { useEffect } from 'react';

export default function StageDrill({ stage, windowLabel, jiraBaseUrl, onClose, tickets }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  if (!stage) return null;
  const jiraUrl = stage.jiraUrl;
  const title = `${stage.label} \u00b7 ${stage.value} \u00b7 ${windowLabel}`;
  return (
    <div id="ql-drill" className="ql-drill" role="region" aria-label={title} tabIndex={-1}>
      <div className="ql-drill-head">
        <div className="ql-drill-title">{title}</div>
        <div className="ql-drill-actions">
          {jiraUrl && <a className="ql-jira-link" href={jiraUrl} target="_blank" rel="noreferrer">Open in JIRA \u2197</a>}
          <button type="button" className="ql-btn-ghost" onClick={onClose} aria-label="Close drill">Close</button>
        </div>
      </div>
      {Array.isArray(tickets) && tickets.length > 0 && (
        <table className="ql-drill-table">
          <thead><tr><th>Key</th><th>Summary</th><th>Status</th>{stage.id === 'back_in_product' && <th>Fix in</th>}</tr></thead>
          <tbody>{tickets.map((t) => {
            const key = t.key || t.ticketKey || t.id;
            const summary = t.summary || t.fields?.summary || '';
            const status = t.status || t.fields?.status?.name || '';
            const fix = (t.fixVersions || t.fields?.fixVersions || []).map((v) => (typeof v === 'string' ? v : v.name)).join(', ');
            const base = jiraBaseUrl || 'https://jira.nutanix.com';
            return <tr key={key}><td><a href={`${String(base).replace(/\/+$/, '')}/browse/${key}`} target="_blank" rel="noreferrer">{key}</a></td><td>{summary || '\u2014'}</td><td>{status || '\u2014'}</td>{stage.id === 'back_in_product' && <td>{fix || '\u2014'}</td>}</tr>;
          })}</tbody>
        </table>
      )}
      {stage.breakdown && (
        <div className="ql-drill-breakdown">
          {stage.id === 'back_in_product' && stage.fixedIn && stage.fixedIn.length > 0 && (
            <div>Fixed in: {stage.fixedIn.map((f, idx) => <span key={f.fixRelease}>{idx > 0 ? ', ' : ''}{f.fixRelease} ({f.count}){f.jiraUrl ? <> <a className="ql-jira-link" href={f.jiraUrl} target="_blank" rel="noreferrer">Open in JIRA \u2197</a></> : null}</span>)}</div>
          )}
          {stage.id !== 'back_in_product' && <div>{stage.breakdown && typeof stage.breakdown === 'object' ? Object.entries(stage.breakdown).slice(0, 4).map(([k, v]) => `${k}: ${String(v)}`).join(' \u00b7 ') : ''}</div>}
        </div>
      )}
    </div>
  );
}
