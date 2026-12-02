import React, { useState } from 'react';
import { useTeam } from '../../contexts/TeamContext';
import useMyWorkTabs from '../../hooks/useMyWorkTabs';
import './MyWorkDashboard.css';

function Pill({ active, onClick, label, count, dimmed }) {
  return (
    <button type="button" onClick={onClick} className={`mwd-pill ${active ? 'active' : ''} ${dimmed ? 'dimmed' : ''}`} title={label}>
      {label} <span className="mwd-pill-count">{count ?? '—'}</span>
    </button>
  );
}

function DrillModal({ open, onClose, title, jql, issues }) {
  if (!open) return null;
  return (
    <div className="mwd-modal-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="mwd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mwd-modal-header">
          <strong>{title}</strong>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {jql && <a href={`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(jql)}`} target="_blank" rel="noreferrer" className="mwd-link">Open in JIRA ↗</a>}
            <button type="button" onClick={onClose} aria-label="Close" className="mwd-modal-close">✕</button>
          </div>
        </div>
        <div className="mwd-modal-body">
          {!issues || issues.length === 0 ? <div style={{ color: '#6b7280', padding: '12px' }}>No issues</div> : (
            <table className="mwd-table"><thead><tr><th>Key</th><th>Summary</th><th>Status</th></tr></thead><tbody>{issues.map((iss) => <tr key={iss.key}><td><a href={`https://jira.nutanix.com/browse/${iss.key}`} target="_blank" rel="noreferrer">{iss.key}</a></td><td>{iss.summary}</td><td>{iss.status}</td></tr>)}</tbody></table>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MyWorkDashboardPage() {
  const { selectedTeam } = useTeam();
  const teamId = selectedTeam?.id || 'ndb';
  const { role, source, pills, activeTab, setActiveTab, cards, kpiCards, buckets, storyLine, loading, error } = useMyWorkTabs(teamId);
  const [modal, setModal] = useState(null);
  const [showAllKpis, setShowAllKpis] = useState(false);

  const isIC = role === 'ic';
  const headerChip = isIC ? 'IC — no leadership role found' : `${role} — from ${source}`;
  const headerTitle = isIC ? `role source: ${source}` : undefined;

  // status cards: hide 0 grid behind single empty state
  const hasNonZeroCards = cards.some((c) => (c.count ?? 0) > 0);
  const visibleCards = cards.filter((c) => (c.count ?? 0) > 0);
  const allCardsZero = cards.length > 0 && cards.every((c) => (c.count ?? 0) === 0);

  // KPI: collapse zeros — show Top non-zero + Show all expando
  const nonZeroKpis = kpiCards.filter((k) => (k.total ?? 0) > 0);
  const visibleKpis = showAllKpis ? kpiCards : nonZeroKpis;
  const hasZeroKpis = kpiCards.some((k) => (k.total ?? 0) === 0);
  const hasNonZeroKpis = nonZeroKpis.length > 0;

  return (
    <div className="mwd-page ds-scope" data-testid="my-work-dashboard">
      <div className="mwd-hero">
        <h1>My Work <span style={{ fontWeight: 400, color: '#6b7280' }}>· Signed in as {localStorage.getItem('username') || 'you'}</span> <span className="ds-pill ds-pill--info" title={headerTitle}>{headerChip}</span></h1>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}><span>Team ▾ {selectedTeam?.name || teamId}</span><span style={{ color: '#6b7280' }}>as of {new Date().toLocaleTimeString()}</span></div>
        {storyLine && <div className="mwd-story">{storyLine}</div>}
        {error && <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', padding: '8px', borderRadius: '6px' }}>{error}</div>}
      </div>

      <div className="mwd-pills">
        <div className="mwd-pill-row label">MINE:</div>
        <div className="mwd-pill-row">
          {pills.filter((p) => ['assignee','reporter','qa','all-roles'].includes(p.id)).map((p) => (
            <Pill key={p.id} active={activeTab === p.id} onClick={() => setActiveTab(p.id)} label={p.label} count={p.count} dimmed={p.count === 0} />
          ))}
        </div>
        {!isIC && (
          <>
            <div className="mwd-pill-row label">MY PEOPLE:</div>
            <div className="mwd-pill-row">
              {pills.filter((p) => ['org','dept','components_lead','components_managed'].includes(p.id)).map((p) => (
                <Pill key={p.id} active={activeTab === p.id} onClick={() => setActiveTab(p.id)} label={p.label} count={p.count} dimmed={p.count === 0} />
              ))}
            </div>
          </>
        )}
      </div>

      {loading ? <div className="ds-skeleton ds-skeleton--card" /> : (
        <>
          {allCardsZero || cards.length === 0 ? (
            <div className="ds-empty">{isIC ? 'No items — not applicable to your role (expected for IC)' : 'No open items in this scope.'} <a href={`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(pills.find((p)=>p.id===activeTab)?.jql||'')}`} target="_blank" rel="noreferrer">Open in JIRA ↗</a></div>
          ) : (
            <div className="mwd-grid">
              {(hasNonZeroCards ? visibleCards : cards).map((c) => (
                <div key={c.id} className={`ds-card mwd-card ${c.count === 0 ? 'dimmed' : ''} ${c.id === 'direct' && c.count > 0 ? 'warn' : ''}`}>
                  <div className="ds-card__title">{c.label}</div>
                  <div className="mwd-card-count">{c.count ?? '—'}</div>
                  <div className="mwd-card-hint">{c.hint}</div>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                    <button type="button" className="ds-badge" onClick={() => setModal({ title: c.label, jql: c.jql, issues: c.issuesSample || [] })}>{c.count ?? 0} — drill</button>
                    {c.jql && <a href={`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(c.jql)}`} target="_blank" rel="noreferrer" className="mwd-link">Open in JIRA ↗</a>}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mwd-section">
            <h3>By KPI — address these first</h3>
            {kpiCards.length===0 ? (
              <div style={{color:'#6b7280'}}>No KPIs set up for this team yet — <a href="/kpis" className="mwd-link">Go to KPIs</a></div>
            ) : (
              <>
                <div className="mwd-grid">
                  {visibleKpis.map((k) => <div key={k.id} className={`ds-card mwd-card ${k.total===0?'dimmed':''}`}><div className="ds-card__title">{k.name}</div><div className="mwd-card-count">{k.total??'—'}</div><a href={`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(k.jql||'')}`} target="_blank" rel="noreferrer" className="mwd-link">Open in JIRA ↗</a></div>)}
                  {visibleKpis.length===0 && !showAllKpis && <div className="ds-empty">No KPI items in this scope — all counts are 0.</div>}
                </div>
                {hasZeroKpis && (
                  <button type="button" className="mwd-link" style={{ marginTop: '8px', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }} onClick={() => setShowAllKpis((v) => !v)}>
                    {showAllKpis ? 'Show fewer' : `Show all (${kpiCards.length})`}
                  </button>
                )}
                {!hasNonZeroKpis && !showAllKpis && hasZeroKpis && null}
              </>
            )}
          </div>
          {buckets && <div className="mwd-section"><h3>Current releases</h3><div className="mwd-grid">{Object.entries(buckets).map(([bucket, data]) => <div key={bucket} className="ds-card mwd-card"><div className="ds-card__title">{bucket}</div><div style={{fontSize:'12px',color:'#6b7280'}}>{data.releases?.length?data.releases.join(' · '):'No active release'}</div><div className="mwd-card-count">{data.total??'—'}</div>{data.jql && <a href={`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(data.jql)}`} target="_blank" rel="noreferrer" className="mwd-link">Open in JIRA ↗</a>}</div>)}</div></div>}
        </>
      )}

      <DrillModal open={!!modal} onClose={() => setModal(null)} title={modal?.title} jql={modal?.jql} issues={modal?.issues} />
    </div>
  );
}
