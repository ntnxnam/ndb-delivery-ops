import React from 'react';

export default function SvpExpandPanel({ card, data, windowLabel, jiraBaseUrl, onClose }) {
  if (!card) return null;
  const stage = card.stage;
  const jiraUrl = stage.jiraUrl;
  const title = `${card.label} · ${card.value} · ${windowLabel || ''}`;
  return (
    <div className="svp-expand" role="region" aria-label={title}>
      <div className="svp-expand-head">
        <div className="svp-expand-title">{title}</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {jiraUrl && <a className="ql-jira-link" href={jiraUrl} target="_blank" rel="noreferrer">Open in JIRA ↗</a>}
          <button type="button" className="ql-btn-ghost" onClick={onClose} aria-label="Close expand">Close</button>
        </div>
      </div>
      <div className="svp-expand-body">
        <div className="svp-expand-meta">
          <span className="svp-expand-subline">{card.subline}</span>
          {stage.jql && <code className="svp-expand-jql">{stage.jql}</code>}
        </div>
        {stage.id === 'shipped' && data?.releases && (
          <table className="ql-drill-table">
            <thead><tr><th>Release</th><th>GA</th><th>QI</th><th>JIRA</th></tr></thead>
            <tbody>
              {data.releases.slice(0, 12).map(r => (
                <tr key={r.release}>
                  <td>{r.release}</td>
                  <td>{r.gaDate || '—'}</td>
                  <td>{r.qi != null ? `${r.qi}%` : 'N/A'}</td>
                  <td>{r.jql ? <a href={r.jiraUrl || `${String(jiraBaseUrl||'https://jira.nutanix.com').replace(/\/+$/,'')}/issues/?jql=${encodeURIComponent(r.jql)}`} target="_blank" rel="noreferrer">Open ↗</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {stage.id === 'back_in_product' && stage.fixedIn && stage.fixedIn.length > 0 && (
          <div style={{ marginTop: 8 }}>
            Fixed in: {stage.fixedIn.map(f => `${f.fixRelease} (${f.count})`).join(', ')}
          </div>
        )}
        {stage.id === 'back_in_product' && data?.burndown && data.burndown.length > 0 && (
          <div className="svp-burndown" style={{ marginTop: 8 }}>
            Burndown: {data.burndown.map(b => `${b.month} open ${b.open}`).join(' · ').slice(0, 200)}
          </div>
        )}
        {stage.id !== 'shipped' && stage.breakdown && (
          <div style={{ fontSize: 'var(--fs-small)', color: 'var(--muted)', marginTop: 6 }}>
            {Object.entries(stage.breakdown).slice(0,4).map(([k,v]) => {
              if (Array.isArray(v)) {
                if (v.length===0) return `${k}: —`;
                if (typeof v[0]==='object') return `${k}: ${v.map(o=>o.release||o.name||JSON.stringify(o)).join(', ')}`;
                return `${k}: ${v.join(', ')}`;
              }
              if (v && typeof v==='object') return `${k}: ${JSON.stringify(v)}`;
              return `${k}: ${String(v)}`;
            }).join(' · ')}
          </div>
        )}
      </div>
    </div>
  );
}
