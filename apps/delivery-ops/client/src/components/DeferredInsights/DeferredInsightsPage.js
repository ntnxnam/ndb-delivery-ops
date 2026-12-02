import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Area, ComposedChart, Line } from 'recharts';
import { useTeam } from '../../contexts/TeamContext';
import { TeamRequiredGate } from '../../layout/components/TeamRequiredGate';
import { PageLoading } from '../../shared/components/PageLoading';
import { useDeferredInsights } from '../../hooks/useDeferredInsights';
import { jiraHref, ticketHref } from '../Oncalls/OncallsParts';
<<<<<<< HEAD
import DeferredMatrix from './DeferredMatrix';
=======
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
import './DeferredInsights.css';

function HeroCard({ label, count, meta, explain, jql, jiraBase, onOpen }) {
  const jiraUrl = jiraHref(jiraBase, jql);
<<<<<<< HEAD
=======
  const showJira = Boolean(jiraUrl);
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
  const clickable = Boolean(onOpen);
  return (
    <div className="di-hero">
      <div className="di-hero-label">{label}</div>
<<<<<<< HEAD
      {clickable ? <button type="button" className="di-hero-value di-hero-open" onClick={onOpen} aria-label={`Show ${label}: ${count}`}>{String(count)}</button> : <div className="di-hero-value">{String(count)}</div>}
      {meta ? <div className="di-hero-meta">{meta}</div> : null}
      {explain ? <div className="di-hero-explain">{explain}</div> : null}
      {jiraUrl ? <a className="di-jira-link" href={jiraUrl} target="_blank" rel="noopener noreferrer">Open in JIRA ↗</a> : null}
=======
      {clickable ? (
        <button type="button" className="di-hero-value di-hero-open" onClick={onOpen} aria-label={`Show ${label}: ${count}`}>{String(count)}</button>
      ) : (
        <div className="di-hero-value">{String(count)}</div>
      )}
      {meta ? <div className="di-hero-meta">{meta}</div> : null}
      {explain ? <div className="di-hero-explain">{explain}</div> : null}
      {showJira ? <a className="di-jira-link" href={jiraUrl} target="_blank" rel="noopener noreferrer">Open in JIRA ↗</a> : null}
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
    </div>
  );
}

<<<<<<< HEAD
function FilterBar({ releases, selectedReleases, setSelectedReleases, priority, setPriority, component, setComponent, issuetype, setIssuetype, onClear, teamComponents }) {
  const allPriorities = ['Blocker - P0', 'Critical - P1', 'Major - P2', 'Minor - P3'];
  const allSelected = selectedReleases.length === releases.length;
  const componentOptions = useMemo(() => {
    const list = Array.isArray(teamComponents) ? teamComponents : [];
    return [...new Set(list.map((c) => String(c).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }, [teamComponents]);
  const toggleRelease = (r) => setSelectedReleases((prev) => prev.includes(r) ? (prev.filter((x) => x !== r).length ? prev.filter((x) => x !== r) : prev) : [...prev, r].sort());
=======
function FilterBar({ releases, selectedReleases, setSelectedReleases, priority, setPriority, component, setComponent, onClear }) {
  const allPriorities = ['Blocker - P0', 'Critical - P1', 'Major - P2', 'Minor - P3'];
  const allSelected = selectedReleases.length === releases.length;
  const toggleRelease = (r) => {
    setSelectedReleases((prev) => {
      if (prev.includes(r)) {
        const next = prev.filter((x) => x !== r);
        return next.length ? next : prev;
      }
      return [...prev, r].sort();
    });
  };
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
  return (
    <div className="di-filter-bar">
      <div className="di-filter-group di-filter-group-releases">
        <span className="di-filter-label">Releases</span>
        <div className="di-chip-row" role="group" aria-label="Release filter">
<<<<<<< HEAD
          <button type="button" className={`di-filter-chip ${allSelected ? 'active' : ''}`} onClick={() => setSelectedReleases([...releases])} aria-pressed={allSelected}>All ({releases.length})</button>
          {releases.map((r) => { const active = selectedReleases.includes(r); return <button key={r} type="button" className={`di-filter-chip ${active ? 'active' : ''}`} onClick={() => toggleRelease(r)} aria-pressed={active}>{r}</button>; })}
        </div>
      </div>
      <div className="di-filter-group"><label className="di-filter-label" htmlFor="di-priority">Priority</label><select id="di-priority" className="di-select" value={priority || ''} onChange={(e) => setPriority(e.target.value || null)}><option value="">All priorities</option>{allPriorities.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
      <div className="di-filter-group"><label className="di-filter-label" htmlFor="di-component">Component</label><select id="di-component" className="di-select" value={component || ''} onChange={(e) => setComponent(e.target.value || null)}><option value="">All components</option>{componentOptions.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
      <div className="di-filter-group"><label className="di-filter-label" htmlFor="di-issuetype">Issuetype</label><select id="di-issuetype" className="di-select" value={issuetype || ''} onChange={(e) => setIssuetype(e.target.value || null)}><option value="">All (Bug + Improvement)</option><option value="Bug">Bug</option><option value="Improvement">Improvement</option></select></div>
      <button type="button" className="di-btn di-btn-ghost" onClick={onClear} disabled={!priority && !component && !issuetype && allSelected} aria-label="Clear all filters" title={priority || component || issuetype || !allSelected ? 'Clear filters' : 'No active filters'}>Clear filters</button>
=======
          <button
            type="button"
            className={`di-filter-chip ${allSelected ? 'active' : ''}`}
            onClick={() => setSelectedReleases([...releases])}
            aria-pressed={allSelected}
          >
            All ({releases.length})
          </button>
          {releases.map((r) => {
            const active = selectedReleases.includes(r);
            return (
              <button key={r} type="button" className={`di-filter-chip ${active ? 'active' : ''}`} onClick={() => toggleRelease(r)} aria-pressed={active}>{r}</button>
            );
          })}
        </div>
      </div>
      <div className="di-filter-group">
        <label className="di-filter-label" htmlFor="di-priority">Priority</label>
        <select id="di-priority" className="di-select" value={priority || ''} onChange={(e) => setPriority(e.target.value || null)}>
          <option value="">All priorities</option>
          {allPriorities.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      <div className="di-filter-group">
        <label className="di-filter-label" htmlFor="di-component">Component</label>
        <input id="di-component" className="di-input" placeholder="Filter by component" value={component || ''} onChange={(e) => setComponent(e.target.value || null)} />
      </div>
      {(priority || component || !allSelected) && (
        <button type="button" className="di-btn di-btn-ghost" onClick={onClear}>Clear filters</button>
      )}
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
    </div>
  );
}

function DeferredLineChart({ data, onPointClick }) {
<<<<<<< HEAD
  const chartData = useMemo(() => (!data?.releases ? [] : data.releases.map((r) => ({ name: r.release, deferred: r.total, fixed: r.fixed, pending: r.pending, fixRate: r.fixRate }))), [data]);
  if (!chartData.length) return <div className="di-empty-chart">No release data to chart.</div>;
  const handleChartClick = (payload) => { const label = payload?.activeLabel || payload?.activePayload?.[0]?.payload?.name; if (label && onPointClick) onPointClick(label); };
=======
  const chartData = useMemo(() => {
    if (!data || !data.releases) return [];
    return data.releases.map((r) => ({
      name: r.release,
      deferred: r.total,
      fixed: r.fixed,
      pending: r.pending,
      fixRate: r.fixRate,
    }));
  }, [data]);

  if (!chartData.length) return <div className="di-empty-chart">No release data to chart.</div>;

  const handleChartClick = (payload) => {
    const label = payload?.activeLabel || payload?.activePayload?.[0]?.payload?.name;
    if (label && onPointClick) onPointClick(label);
  };

>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
  return (
    <div className="di-chart-wrap">
      <h3 className="di-chart-title">Deferred trend — oldest → newest</h3>
      <p className="di-chart-sub">Total deferred per release. Click a point or label to jump to that release.</p>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }} onClick={handleChartClick}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle, #e5e7eb)" />
          <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-18} dy={10} height={48} />
          <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
<<<<<<< HEAD
          <Tooltip content={({ active, payload, label }) => { if (!active || !payload?.length) return null; const row = payload[0].payload; return <div className="di-tooltip"><div className="di-tooltip-title">{label}</div><div>Deferred: <strong>{row.deferred}</strong></div><div>Fixed elsewhere: <strong>{row.fixed}</strong></div><div>Still pending: <strong>{row.pending}</strong></div><div>Fix rate: <strong>{row.fixRate}%</strong></div></div>; }} />
=======
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload || !payload.length) return null;
              const row = payload[0]?.payload;
              return (
                <div className="di-tooltip">
                  <div className="di-tooltip-title">{label}</div>
                  <div>Deferred: <strong>{row.deferred}</strong></div>
                  <div>Fixed elsewhere: <strong>{row.fixed}</strong></div>
                  <div>Still pending: <strong>{row.pending}</strong></div>
                  <div>Fix rate: <strong>{row.fixRate}%</strong></div>
                </div>
              );
            }}
          />
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
          <Legend />
          <Area type="monotone" dataKey="fixed" name="Fixed elsewhere" stackId="a" stroke="var(--success, #16a34a)" fill="var(--success-soft, #bbf7d0)" fillOpacity={0.5} />
          <Area type="monotone" dataKey="pending" name="Still pending" stackId="a" stroke="var(--warning, #d97706)" fill="var(--warning-soft, #fde68a)" fillOpacity={0.5} />
          <Line type="monotone" dataKey="deferred" name="Total deferred" stroke="var(--accent, #2563eb)" strokeWidth={2.5} dot={{ r: 4, fill: 'var(--accent, #2563eb)', strokeWidth: 1, stroke: '#fff' }} activeDot={{ r: 6 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

<<<<<<< HEAD
function IssueDetailRow({ r, jiraBase }) {
  return <tr className={r.done ? 'di-row-done' : ''}><td><a href={ticketHref(jiraBase, r.key)} target="_blank" rel="noopener noreferrer">{r.key}</a></td><td className="di-cell-summary" title={r.summary}>{r.summary || '—'}</td><td>{r.issuetype || '—'}</td><td>{r.priority || '—'}</td><td>{r.owningTeam || '—'}</td><td>{r.deferredRelease || '—'}</td><td>{r.finalFixRelease || '—'}</td><td><span className={`di-pill ${r.done ? 'di-pill-done' : 'di-pill-open'}`}>{r.status || '—'}</span></td><td style={{ textAlign: 'center' }}>{r.numberOfDeferrals ?? 1}</td><td>{r.pendingAge || '—'}</td><td>{r.lastUpdatedDays || '—'}</td></tr>;
}
function IssueTable({ rows, jiraBase, jql }) {
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [rows]);
  const pageSize = 20;
  const totalPages = Math.ceil(rows.length / pageSize);
  const start = page * pageSize;
  const pageRows = rows.slice(start, start + pageSize);
  if (!rows.length) return <p className="di-muted">No issues for this selection.</p>;
  const jiraUrl = jql ? jiraHref(jiraBase, jql) : null;
  return <>
    <div className="di-table-wrap" style={{ overflowX: 'auto' }}><table className="di-table" style={{ minWidth: '1200px' }}><thead><tr><th scope="col">Jira key</th><th scope="col">Summary</th><th scope="col">Issuetype</th><th scope="col">Priority / severity</th><th scope="col">Owning team</th><th scope="col">Deferred release</th><th scope="col">Final fix release</th><th scope="col">Current status</th><th scope="col">Number of deferrals</th><th scope="col">Age</th><th scope="col">Last updated</th></tr></thead><tbody>{pageRows.map((r) => <IssueDetailRow key={r.key} r={r} jiraBase={jiraBase} />)}</tbody></table></div>
    {totalPages > 1 && <div className="di-pagination" style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', justifyContent: 'center' }}><button type="button" className="di-btn di-btn-sm" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>‹ Prev</button><span className="di-muted">Page {page + 1} of {totalPages} — {rows.length} tickets</span><button type="button" className="di-btn di-btn-sm" onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}>Next ›</button></div>}
    {jiraUrl && <p className="di-mono di-drawer-jql"><a href={jiraUrl} target="_blank" rel="noopener noreferrer">Open in JIRA ↗</a> <span className="di-mono-jql">{jql}</span></p>}
  </>;
}

function ReleaseCard({ entry, jiraBase, onDrill, expandedRelease, setExpandedRelease }) {
  const isExpanded = expandedRelease === entry.release;
=======
function ReleaseCard({ entry, jiraBase, onDrill, expandedRelease, setExpandedRelease }) {
  const isExpanded = expandedRelease === entry.release;
  const hasError = Boolean(entry.error);
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
  const rows = entry.sample || [];
  const byFixVersion = entry.breakdowns?.byFixVersion || {};
  const byPriority = entry.breakdowns?.byPriority || {};
  const byComponent = entry.breakdowns?.byComponent || {};
<<<<<<< HEAD
  const fixVersionSplit = useMemo(() => {
    const map = {};
    const sample = entry.sample || [];
    for (const r of sample) {
      const fvs = r.fixVersions && r.fixVersions.length ? r.fixVersions : (r.finalFixRelease && r.finalFixRelease !== '—' && r.finalFixRelease !== 'Pending' ? [r.finalFixRelease] : []);
      for (const fv of fvs) {
        if (!fv || fv === '—' || fv === 'Pending') continue;
        if (!map[fv]) map[fv] = { closed: 0, pendingQA: 0, devPending: 0 };
        if (r.status === 'Closed') map[fv].closed += 1;
        else if (r.status === 'Resolved') map[fv].pendingQA += 1;
        else map[fv].devPending += 1;
      }
    }
    return map;
  }, [entry.sample]);
  return (
    <div className="di-release-card" id={`di-release-${entry.release}`}>
      <div className="di-release-head">
        <span className="di-release-title"><span className="di-release-name">{entry.release}</span><span className="di-release-badge">{entry.deferredLabel}</span></span>
        <span className="di-release-counts">
          <button type="button" className="di-count di-count-total" title={entry.jql} onClick={() => onDrill(entry.release, entry.jql, entry.total)} aria-label={`View ${entry.total} deferred for ${entry.release}`}>{entry.total} deferred</button>
          <button type="button" className="di-count di-count-fixed" title={`(${entry.jql}) AND statusCategory = Done`} onClick={() => onDrill(entry.release, `(${entry.jql}) AND statusCategory = Done`, entry.fixed)} aria-label={`View ${entry.fixed} fixed for ${entry.release}`}>{entry.fixed} fixed</button>
          <button type="button" className="di-count di-count-pending" title={`(${entry.jql}) AND statusCategory != Done`} onClick={() => onDrill(entry.release, `(${entry.jql}) AND statusCategory != Done`, entry.pending)} aria-label={`View ${entry.pending} pending for ${entry.release}`}>{entry.pending} pending</button>
          <span className={`di-count di-count-rate ${entry.fixRate >= 70 ? 'good' : entry.fixRate >= 40 ? 'mid' : 'low'}`}>{entry.fixRate}% fixed</span>
        </span>
        <button type="button" className="di-expand-btn" onClick={() => setExpandedRelease(isExpanded ? null : entry.release)} aria-expanded={isExpanded} aria-controls={`di-release-table-${entry.release}`} aria-label={isExpanded ? `Collapse ${entry.release}` : `Expand ${entry.release}`}><span className="di-expand-icon" aria-hidden="true">{isExpanded ? '▴' : '▾'}</span></button>
      </div>
      {entry.error && <p className="di-error">Failed to load {entry.release}: {entry.error}</p>}
      <div className="di-release-meta"><span className="di-meta-item">Label: <code>{entry.deferredLabel}</code></span>{entry.jql && <a className="di-jira-link" href={jiraHref(jiraBase, entry.jql)} target="_blank" rel="noopener noreferrer">Open in JIRA ↗</a>}<button type="button" className="di-btn di-btn-sm" onClick={() => onDrill(entry.release, entry.jql, entry.total)}>View details ({entry.total})</button></div>
      <div className="di-mini-breakdowns">{Object.keys(fixVersionSplit).length > 0 ? <div className="di-mini-block"><div className="di-mini-title">Where they landed</div><div className="di-mini-chips">{Object.entries(fixVersionSplit).slice(0, 6).map(([fv, v]) => {
        const total = (v.closed||0)+(v.pendingQA||0)+(v.devPending||0);
        return <span key={fv} className="di-chip" title={`${fv}: ${v.closed} closed, ${v.pendingQA} pending QA, ${v.devPending} dev pending — click to drill`}>
          <span>{fv}</span>
          {v.closed > 0 && <button type="button" className="di-chip di-chip-closed" style={{ marginLeft: '6px' }} onClick={() => onDrill(`${entry.release} → ${fv} (closed)`, `(${entry.jql}) AND fixVersion = \"${fv}\" AND status = Closed`, v.closed)}>{v.closed} closed</button>}
          {v.pendingQA > 0 && <button type="button" className="di-chip di-chip-pending-qa" style={{ marginLeft: '4px' }} onClick={() => onDrill(`${entry.release} → ${fv} (pending QA)`, `(${entry.jql}) AND fixVersion = \"${fv}\" AND status = Resolved`, v.pendingQA)}>{v.pendingQA} pending QA</button>}
          {v.devPending > 0 && <button type="button" className="di-chip di-chip-dev-pending" style={{ marginLeft: '4px' }} onClick={() => onDrill(`${entry.release} → ${fv} (dev pending)`, `(${entry.jql}) AND fixVersion = \"${fv}\" AND statusCategory != Done`, v.devPending)}>{v.devPending} dev pending</button>}
        </span>;
      })}{Object.keys(fixVersionSplit).length > 6 && <span className="di-chip di-chip-more">+{Object.keys(fixVersionSplit).length - 6} more</span>}</div></div> : Object.keys(byFixVersion).length > 0 && <div className="di-mini-block"><div className="di-mini-title">Where they landed</div><div className="di-mini-chips">{Object.entries(byFixVersion).slice(0, 6).map(([fv, cnt]) => <span key={fv} className="di-chip" title={`${fv}: ${cnt}`}>{fv} <strong>{cnt}</strong></span>)}{Object.keys(byFixVersion).length > 6 && <span className="di-chip di-chip-more">+{Object.keys(byFixVersion).length - 6} more</span>}</div></div>}{Object.keys(byPriority).length > 0 && <div className="di-mini-block"><div className="di-mini-title">By priority</div><div className="di-mini-chips">{Object.entries(byPriority).map(([pri, cnt]) => <span key={pri} className="di-chip di-chip-pri" title={`${pri}: ${cnt}`}>{pri} <strong>{cnt}</strong></span>)}</div></div>}{Object.keys(byComponent).length > 0 && <div className="di-mini-block"><div className="di-mini-title">By component</div><div className="di-mini-chips">{Object.entries(byComponent).slice(0, 6).map(([comp, cnt]) => <span key={comp} className="di-chip" title={`${comp}: ${cnt}`}>{comp} <strong>{cnt}</strong></span>)}{Object.keys(byComponent).length > 6 && <span className="di-chip di-chip-more">+{Object.keys(byComponent).length - 6} more</span>}</div></div>}</div>
      {isExpanded && <div className="di-release-table-wrap" id={`di-release-table-${entry.release}`}>{rows.length === 0 ? <p className="di-muted">No sample tickets (count is {entry.total} but fetch returned 0 — may be a JIRA permission or page limit).</p> : <IssueTable rows={rows} jiraBase={jiraBase} jql={entry.jql} />}</div>}
=======

  return (
    <div className="di-release-card" id={`di-release-${entry.release}`}>
      <button type="button" className="di-release-head" onClick={() => setExpandedRelease(isExpanded ? null : entry.release)} aria-expanded={isExpanded} aria-controls={`di-release-table-${entry.release}`}>
        <span className="di-release-title">
          <span className="di-release-name">{entry.release}</span>
          <span className="di-release-badge">{entry.deferredLabel}</span>
        </span>
        <span className="di-release-counts">
          <span className="di-count di-count-total" role="button" tabIndex={0} title={entry.jql} onClick={(e) => { e.stopPropagation(); onDrill(entry.release, entry.jql, entry.total); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onDrill(entry.release, entry.jql, entry.total); } }}>{entry.total} deferred</span>
          <span className="di-count di-count-fixed" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onDrill(entry.release, entry.jql, entry.total); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onDrill(entry.release, entry.jql, entry.total); } }}>{entry.fixed} fixed</span>
          <span className="di-count di-count-pending" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onDrill(entry.release, entry.jql, entry.total); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onDrill(entry.release, entry.jql, entry.total); } }}>{entry.pending} pending</span>
          <span className={`di-count di-count-rate ${entry.fixRate >= 70 ? 'good' : entry.fixRate >= 40 ? 'mid' : 'low'}`}>{entry.fixRate}% fixed</span>
        </span>
        <span className="di-expand-icon" aria-hidden="true">{isExpanded ? '▴' : '▾'}</span>
      </button>

      {hasError && <p className="di-error">Failed to load {entry.release}: {entry.error}</p>}

      <div className="di-release-meta">
        <span className="di-meta-item">Label: <code>{entry.deferredLabel}</code></span>
        {entry.jql && <a className="di-jira-link" href={jiraHref(jiraBase, entry.jql)} target="_blank" rel="noopener noreferrer">Open in JIRA ↗</a>}
        <button type="button" className="di-btn di-btn-sm" onClick={() => onDrill(entry.release, entry.jql, entry.total)}>View tickets ({entry.total})</button>
      </div>

      <div className="di-mini-breakdowns">
        {Object.keys(byFixVersion).length > 0 && (
          <div className="di-mini-block">
            <div className="di-mini-title">Where they landed</div>
            <div className="di-mini-chips">
              {Object.entries(byFixVersion).slice(0, 6).map(([fv, cnt]) => (
                <span key={fv} className="di-chip" title={`${fv}: ${cnt}`}>{fv} <strong>{cnt}</strong></span>
              ))}
              {Object.keys(byFixVersion).length > 6 && <span className="di-chip di-chip-more">+{Object.keys(byFixVersion).length - 6} more</span>}
            </div>
          </div>
        )}
        {Object.keys(byPriority).length > 0 && (
          <div className="di-mini-block">
            <div className="di-mini-title">By priority</div>
            <div className="di-mini-chips">
              {Object.entries(byPriority).map(([pri, cnt]) => (
                <span key={pri} className="di-chip di-chip-pri" title={`${pri}: ${cnt}`}>{pri} <strong>{cnt}</strong></span>
              ))}
            </div>
          </div>
        )}
        {Object.keys(byComponent).length > 0 && (
          <div className="di-mini-block">
            <div className="di-mini-title">By component</div>
            <div className="di-mini-chips">
              {Object.entries(byComponent).slice(0, 6).map(([comp, cnt]) => (
                <span key={comp} className="di-chip" title={`${comp}: ${cnt}`}>{comp} <strong>{cnt}</strong></span>
              ))}
              {Object.keys(byComponent).length > 6 && <span className="di-chip di-chip-more">+{Object.keys(byComponent).length - 6} more</span>}
            </div>
          </div>
        )}
      </div>

      {isExpanded && (
        <div className="di-release-table-wrap" id={`di-release-table-${entry.release}`}>
          {rows.length === 0 ? (
            <p className="di-muted">No sample tickets (count is {entry.total} but fetch returned 0 — may be a JIRA permission or page limit).</p>
          ) : (
            <>
              <table className="di-table">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Summary</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Now in</th>
                    <th>Component</th>
                    <th>Assignee</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 100).map((r) => (
                    <tr key={r.key} className={r.done ? 'di-row-done' : ''}>
                      <td><a href={ticketHref(jiraBase, r.key)} target="_blank" rel="noopener noreferrer">{r.key}</a></td>
                      <td className="di-cell-summary" title={r.summary}>{r.summary || '—'}</td>
                      <td><span className={`di-pill ${r.done ? 'di-pill-done' : 'di-pill-open'}`}>{r.status || '—'}</span></td>
                      <td>{r.priority || '—'}</td>
                      <td>{r.fixVersionLabel || '—'}</td>
                      <td>{r.component || '—'}</td>
                      <td>{r.assignee || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {entry.sampleTruncated && <p className="di-muted">Showing {rows.length} of {entry.total} — open in JIRA for the full list.</p>}
            </>
          )}
        </div>
      )}
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
    </div>
  );
}

function DrillDrawer({ open, release, jql, total, tickets, jiraBase, onClose }) {
  const closeRef = useRef(null);
  const isOpen = Boolean(open);
  const closeCb = useCallback(() => onClose(), [onClose]);
<<<<<<< HEAD
  useEffect(() => { if (!isOpen) return undefined; const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; closeRef.current?.focus(); const onKey = (e) => { if (e.key === 'Escape') closeCb(); }; document.addEventListener('keydown', onKey); return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); }; }, [isOpen, closeCb]);
  if (!isOpen) return null;
  const rows = Array.isArray(tickets) ? tickets : [];
  return <div className="di-drawer" role="dialog" aria-modal="true" aria-label={`Deferred: ${release}`} onClick={(e) => { if (e.target === e.currentTarget) closeCb(); }}><div className="di-drawer-panel di-drawer-panel-wide"><div className="di-drawer-head"><div><h3>Deferred from {release} · {total} tickets</h3><p className="di-mono">Jira key · Summary · Priority · Owning team · Deferred · Final fix · Status · # deferrals · Age</p></div><button type="button" className="di-btn" ref={closeRef} onClick={closeCb} aria-label="Close drill">Close ✕</button></div><IssueTable rows={rows} jiraBase={jiraBase} jql={jql} /></div></div>;
}

export default function DeferredInsightsPage() {
  const { selectedTeamId, hasTeamSelected, selectedTeam } = useTeam();
  const teamComponents = useMemo(() => {
    if (!selectedTeam) return [];
    const direct = Array.isArray(selectedTeam.components) ? selectedTeam.components : [];
    const fromFeature = selectedTeam.featureComponents ? Object.values(selectedTeam.featureComponents).flat() : [];
    return [...new Set([...direct, ...fromFeature].map((c) => String(c).trim()).filter(Boolean))];
  }, [selectedTeam]);
  const [selectedReleases, setSelectedReleases] = useState([]);
  const [priority, setPriority] = useState(null);
  const [component, setComponent] = useState(null);
  const [issuetype, setIssuetype] = useState(null);
  const [expandedRelease, setExpandedRelease] = useState(null);
  const [drill, setDrill] = useState(null);
  const { data, loading, refreshing, error, refresh } = useDeferredInsights(selectedTeamId, {});
  const allReleases = useMemo(() => (data?.releases || []).map((r) => r.release), [data]);
  const seededRef = useRef(false);
  useEffect(() => { if (!seededRef.current && allReleases.length) { seededRef.current = true; setSelectedReleases([...allReleases]); } if (seededRef.current && allReleases.length && selectedReleases.length === 0) setSelectedReleases([...allReleases]); }, [allReleases, selectedReleases.length]);
  const filteredReleases = useMemo(() => { if (!data?.releases) return []; if (!selectedReleases.length || selectedReleases.length === allReleases.length) return data.releases; const set = new Set(selectedReleases); return data.releases.filter((r) => set.has(r.release)); }, [data, selectedReleases, allReleases]);
  const filteredMatrix = useMemo(() => { if (!data?.matrix) return null; if (!selectedReleases.length || selectedReleases.length === allReleases.length) return data.matrix; const set = new Set(selectedReleases); return { cols: data.matrix.cols, rows: data.matrix.rows.filter((r) => set.has(r.deferredIn)) }; }, [data, selectedReleases, allReleases]);
  const chartData = useMemo(() => (!filteredReleases.length ? null : { releases: filteredReleases }), [filteredReleases]);
  const handlePointClick = useCallback((releaseName) => { if (!releaseName) return; const el = document.getElementById(`di-release-${releaseName}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); setExpandedRelease(releaseName); }, []);
  const filterTickets = useCallback((tickets) => {
    return tickets.filter((s) => {
      if (priority && s.priority !== priority) return false;
      if (component && !(s.components || []).includes(component) && s.component !== component) return false;
      if (issuetype && s.issuetype !== issuetype) return false;
      return true;
    });
  }, [priority, component, issuetype]);
  const openDrill = useCallback((release, jql, total) => {
    const entry = (data?.releases || []).find((r) => r.release === release);
    let tickets = entry?.sample || [];
    if (jql && jql.includes('statusCategory = Done')) tickets = tickets.filter((s) => s.done);
    else if (jql && jql.includes('statusCategory != Done')) tickets = tickets.filter((s) => !s.done);
    tickets = filterTickets(tickets);
    setDrill({ release, jql, total: tickets.length, tickets });
  }, [data, filterTickets]);
  const openHeroDrill = useCallback((kind) => {
    if (!data?.hero) return;
    const h = data.hero;
    const all = (data?.releases || []).flatMap((r) => r.sample);
    let tickets;
    if (kind === 'total') tickets = all;
    else if (kind === 'fixed') tickets = all.filter((s) => s.done);
    else if (kind === 'pending') tickets = all.filter((s) => !s.done);
    else return;
    tickets = filterTickets(tickets);
    const jql = kind === 'total' ? h.jql : kind === 'fixed' ? h.fixedJql : h.pendingJql;
    const label = kind === 'total' ? 'All releases' : kind === 'fixed' ? 'Fixed elsewhere' : 'Still pending';
    setDrill({ release: label, jql, total: tickets.length, tickets });
  }, [data, filterTickets]);
  const jiraBase = data?.jiraBaseUrl || 'https://jira.nutanix.com';
  const hero = data?.hero || {};
  const handleMatrixCellClick = useCallback((deferredIn, fixedIn, _count, jql) => {
    const entry = (data?.releases || []).find((r) => r.release === deferredIn);
    if (!entry) return;
    if (fixedIn === 'Total') {
      const tickets = filterTickets(entry.sample);
      setDrill({ release: `${deferredIn} → Total`, jql, total: tickets.length, tickets });
      return;
    }
    const isClosed = jql && jql.includes('status = Closed');
    let filtered;
    if (fixedIn === 'Pending') filtered = entry.sample.filter((s) => !s.done);
    else {
      const wantPendingQA = jql && jql.includes('status = Resolved');
      const wantDevPending = jql && jql.includes('statusCategory != Done') && !jql.includes('status = Closed') && !jql.includes('status = Resolved');
      filtered = entry.sample.filter((s) => {
        const inFix = (s.fixVersions && s.fixVersions.includes(fixedIn)) || s.finalFixRelease === fixedIn;
        if (!inFix) return false;
        if (wantPendingQA) return s.status === 'Resolved';
        if (wantDevPending) return s.status !== 'Closed' && s.status !== 'Resolved';
        return s.status === 'Closed';
      });
    }
    filtered = filterTickets(filtered);
    const label = isClosed ? 'closed' : 'pending QA';
    setDrill({ release: `${deferredIn} → ${fixedIn} (${label})`, jql, total: filtered.length, tickets: filtered });
  }, [data, filterTickets]);
  const openRepeatedDrill = useCallback(() => {
    const filtered = (data?.releases || []).flatMap((r) => r.sample).filter((s) => (s.numberOfDeferrals || 1) >= 2);
    setDrill({ release: 'Repeated (2×+)', jql: hero.jql, total: filtered.length, tickets: filtered });
  }, [data, hero.jql]);
  const handleCloseDrill = useCallback(() => setDrill(null), []);
  const handleClearFilters = useCallback(() => { setPriority(null); setComponent(null); setIssuetype(null); if (allReleases.length) setSelectedReleases([...allReleases]); }, [allReleases]);
  if (!hasTeamSelected) return <TeamRequiredGate title="Select a team for Deferred Insights" description="Deferred Insights follows the selected team's releases and label prefix. Pick a team in the sidebar." />;
  return (
    <div className="deferred-insights-page">
      <header className="di-header"><div><h1>Deferred Insights</h1><p className="di-subtitle">Per release: how many bugs got deferred, where they landed, what is still pending.</p>{data?.asOf && <p className="di-asof">As of {new Date(data.asOf).toLocaleString()} · team {data.teamId}</p>}</div><div className="di-header-actions"><button type="button" className="di-btn di-btn-primary" onClick={refresh} disabled={loading || refreshing}>{refreshing ? 'Pulling…' : 'Pull from JIRA'}</button></div></header>
      {error && <div className="di-error-banner">{error}</div>}
      {data?.emptyReason && <div className="di-empty-banner">{data.emptyReason}</div>}
      {loading && !data && <PageLoading message="Loading Deferred Insights…" />}
      {data && (<><FilterBar releases={allReleases} selectedReleases={selectedReleases} setSelectedReleases={setSelectedReleases} priority={priority} setPriority={setPriority} component={component} setComponent={setComponent} issuetype={issuetype} setIssuetype={setIssuetype} onClear={handleClearFilters} teamComponents={teamComponents} /><div className="di-heroes"><HeroCard label="Total deferred" count={hero.totalDeferred ?? 0} meta={`${hero.releaseCount ?? 0} releases`} explain="Bugs with deferred label across all selected releases" jql={hero.jql} jiraBase={jiraBase} onOpen={hero.totalDeferred ? () => openHeroDrill('total') : null} /><HeroCard label="Fixed elsewhere" count={hero.totalFixed ?? 0} meta={`${hero.fixRate ?? 0}% fix rate`} explain="Deferred bugs that are now Closed/Resolved" jql={hero.fixedJql} jiraBase={jiraBase} onOpen={hero.totalFixed ? () => openHeroDrill('fixed') : null} /><HeroCard label="Still pending" count={hero.totalPending ?? 0} meta={`${hero.totalDeferred ? Math.round((hero.totalPending / hero.totalDeferred) * 100) : 0}% of total`} explain="Deferred bugs still open" jql={hero.pendingJql} jiraBase={jiraBase} onOpen={hero.totalPending ? () => openHeroDrill('pending') : null} /><HeroCard label="Avg deferrals" count={hero.avgDeferrals ?? '—'} meta={`max ${hero.maxDeferrals ?? 0} releases`} explain="Avg times a bug kept getting deferred" jql={null} jiraBase={jiraBase} /><HeroCard label="Repeated" count={hero.repeated ?? 0} meta={`${hero.totalDeferred ? Math.round((hero.repeated / hero.totalDeferred) * 100) : 0}% of total`} explain="Deferred 2+ times (2×,3×,4+)" jql={hero.jql} jiraBase={jiraBase} onOpen={hero.repeated ? openRepeatedDrill : null} /></div><DeferredMatrix matrix={filteredMatrix} onCellClick={handleMatrixCellClick} />
      {hero.byDeferralDepth && <div className="di-card di-depth-card"><h3 className="di-chart-title">By deferral depth</h3><p className="di-chart-sub">How many times a bug kept getting deferred — click to drill</p><div className="di-mini-chips">{Object.entries(hero.byDeferralDepth).sort((a,b)=>a[0].localeCompare(b[0])).map(([k,v]) => <button key={k} type="button" className="di-chip" onClick={() => { const filtered = (data?.releases||[]).flatMap(r=>r.sample).filter(s=> (s.numberOfDeferrals>=4?'4+':String(s.numberOfDeferrals))===k); setDrill({ release: `${k}× deferred`, jql: hero.jql, total: v, tickets: filtered }); }} title={`${k}× deferred: ${v}`}>{k}× <strong>{v}</strong></button>)}</div></div>}<div className="di-card"><DeferredLineChart data={chartData} onPointClick={handlePointClick} /></div><div className="di-section"><h2 className="di-section-title">By release</h2><p className="di-section-sub">Oldest → newest. Expand a release or click a matrix cell to see the 9-col issue table.</p><div className="di-release-list">{filteredReleases.length === 0 ? <p className="di-muted">No releases in scope. Adjust filters.</p> : filteredReleases.map((entry) => <ReleaseCard key={entry.release} entry={entry} jiraBase={jiraBase} onDrill={openDrill} expandedRelease={expandedRelease} setExpandedRelease={setExpandedRelease} />)}</div></div><DrillDrawer open={Boolean(drill)} release={drill?.release} jql={drill?.jql} total={drill?.total} tickets={drill?.tickets} jiraBase={jiraBase} onClose={handleCloseDrill} /></>)}
=======
  useEffect(() => {
    if (!isOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') closeCb(); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [isOpen, closeCb]);
  if (!isOpen) return null;
  const jiraUrl = jiraHref(jiraBase, jql);
  const rows = Array.isArray(tickets) ? tickets : [];
  return (
    <div className="di-drawer" role="dialog" aria-modal="true" aria-label={`Deferred: ${release}`} onClick={(e) => { if (e.target === e.currentTarget) closeCb(); }}>
      <div className="di-drawer-panel">
        <div className="di-drawer-head">
          <div>
            <h3>Deferred from {release} · {total} tickets</h3>
            <p className="di-mono">Deferred label · click count in-page, Open in JIRA for exact JQL</p>
          </div>
          <button type="button" className="di-btn" ref={closeRef} onClick={closeCb} aria-label="Close drill">Close ✕</button>
        </div>
        <p className="di-mono di-drawer-jql">
          {jiraUrl ? <a href={jiraUrl} target="_blank" rel="noopener noreferrer">Open in JIRA ↗</a> : 'No JQL'}
          {jql ? <span className="di-mono-jql">{jql}</span> : null}
        </p>
        {rows.length === 0 ? <p className="di-muted">No tickets in this view.</p> : (
          <div className="di-table-wrap">
            <table className="di-table">
              <thead><tr><th>Key</th><th>Summary</th><th>Status</th><th>Priority</th><th>Now in</th><th>Component</th><th>Assignee</th></tr></thead>
              <tbody>
                {rows.slice(0, 100).map((r) => (
                  <tr key={r.key} className={r.done ? 'di-row-done' : ''}>
                    <td><a href={ticketHref(jiraBase, r.key)} target="_blank" rel="noopener noreferrer">{r.key}</a></td>
                    <td className="di-cell-summary">{r.summary || '—'}</td>
                    <td><span className={`di-pill ${r.done ? 'di-pill-done' : 'di-pill-open'}`}>{r.status || '—'}</span></td>
                    <td>{r.priority || '—'}</td>
                    <td>{r.fixVersionLabel || '—'}</td>
                    <td>{r.component || '—'}</td>
                    <td>{r.assignee || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DeferredInsightsPage() {
  const { selectedTeamId, hasTeamSelected } = useTeam();
  const [selectedReleases, setSelectedReleases] = useState([]);
  const [priority, setPriority] = useState(null);
  const [component, setComponent] = useState(null);
  const [expandedRelease, setExpandedRelease] = useState(null);
  const [drill, setDrill] = useState(null);

  const { data, loading, refreshing, error, refresh } = useDeferredInsights(selectedTeamId, {
    priority: priority || undefined,
    component: component || undefined,
  });

  const allReleases = useMemo(() => (data?.releases || []).map((r) => r.release), [data]);

  // Track whether we've seeded selectedReleases from discovered releases — avoid double-fetch loop
  const seededRef = useRef(false);
  useEffect(() => {
    if (!seededRef.current && allReleases.length) {
      seededRef.current = true;
      setSelectedReleases([...allReleases]);
    }
    if (seededRef.current && allReleases.length && selectedReleases.length === 0) {
      setSelectedReleases([...allReleases]);
    }
  }, [allReleases, selectedReleases.length]);

  const filteredReleases = useMemo(() => {
    if (!data?.releases) return [];
    if (!selectedReleases.length || selectedReleases.length === allReleases.length) return data.releases;
    const set = new Set(selectedReleases);
    return data.releases.filter((r) => set.has(r.release));
  }, [data, selectedReleases, allReleases]);

  const chartData = useMemo(() => {
    if (!filteredReleases.length) return null;
    return { releases: filteredReleases };
  }, [filteredReleases]);

  const handlePointClick = useCallback((releaseName) => {
    if (!releaseName) return;
    const el = document.getElementById(`di-release-${releaseName}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setExpandedRelease(releaseName);
  }, []);

  const openDrill = useCallback((release, jql, total) => {
    const entry = (data?.releases || []).find((r) => r.release === release);
    setDrill({ release, jql, total, tickets: entry?.sample || [] });
  }, [data]);

  const openHeroDrill = useCallback((kind) => {
    if (!data?.hero) return;
    const h = data.hero;
    if (kind === 'total') openDrill('All releases', h.jql, h.totalDeferred);
    else if (kind === 'fixed') openDrill('Fixed elsewhere', h.fixedJql, h.totalFixed);
    else if (kind === 'pending') openDrill('Still pending', h.pendingJql, h.totalPending);
  }, [data, openDrill]);

  const handleCloseDrill = useCallback(() => setDrill(null), []);

  const handleClearFilters = useCallback(() => {
    setPriority(null);
    setComponent(null);
    if (allReleases.length) setSelectedReleases([...allReleases]);
  }, [allReleases]);

  const jiraBase = data?.jiraBaseUrl || 'https://jira.nutanix.com';
  const hero = data?.hero || {};

  if (!hasTeamSelected) {
    return <TeamRequiredGate title="Select a team for Deferred Insights" description="Deferred Insights follows the selected team's releases and label prefix. Pick a team in the sidebar." />;
  }

  return (
    <div className="deferred-insights-page">
      <header className="di-header">
        <div>
          <h1>Deferred Insights</h1>
          <p className="di-subtitle">Per release: how many bugs got deferred, where they landed, what is still pending.</p>
          {data?.asOf && <p className="di-asof">As of {new Date(data.asOf).toLocaleString()} · team {data.teamId}</p>}
        </div>
        <div className="di-header-actions">
          <button type="button" className="di-btn di-btn-primary" onClick={refresh} disabled={loading || refreshing}>{refreshing ? 'Pulling…' : 'Pull from JIRA'}</button>
        </div>
      </header>

      {error && <div className="di-error-banner">{error}</div>}
      {data?.emptyReason && <div className="di-empty-banner">{data.emptyReason}</div>}

      {loading && !data && <PageLoading message="Loading Deferred Insights…" />}

      {data && (
        <>
          <FilterBar
            releases={allReleases}
            selectedReleases={selectedReleases}
            setSelectedReleases={setSelectedReleases}
            priority={priority}
            setPriority={setPriority}
            component={component}
            setComponent={setComponent}
            onClear={handleClearFilters}
          />

          <div className="di-card">
            <DeferredLineChart data={chartData} onPointClick={handlePointClick} />
          </div>

          <div className="di-heroes">
            <HeroCard label="Total deferred" count={hero.totalDeferred ?? 0} meta={`${hero.releaseCount ?? 0} releases`} explain="Bugs with deferred label across all selected releases" jql={hero.jql} jiraBase={jiraBase} onOpen={hero.totalDeferred ? () => openHeroDrill('total') : null} />
            <HeroCard label="Fixed elsewhere" count={hero.totalFixed ?? 0} meta={`${hero.fixRate ?? 0}% fix rate`} explain="Deferred bugs that are now Closed/Resolved" jql={hero.fixedJql} jiraBase={jiraBase} onOpen={hero.totalFixed ? () => openHeroDrill('fixed') : null} />
            <HeroCard label="Still pending" count={hero.totalPending ?? 0} meta={`${hero.totalDeferred ? Math.round((hero.totalPending / hero.totalDeferred) * 100) : 0}% of total`} explain="Deferred bugs still open" jql={hero.pendingJql} jiraBase={jiraBase} onOpen={hero.totalPending ? () => openHeroDrill('pending') : null} />
            <HeroCard label="Fix rate" count={`${hero.fixRate ?? 0}%`} meta={hero.totalDeferred ? `${hero.totalFixed} of ${hero.totalDeferred}` : '—'} explain="Fixed / total deferred" jql={null} jiraBase={jiraBase} />
            <HeroCard label="Releases" count={hero.releaseCount ?? 0} meta={allReleases.join(', ') || '—'} explain="Releases in scope (oldest → newest)" jql={null} jiraBase={jiraBase} />
          </div>

          <div className="di-section">
            <h2 className="di-section-title">By release</h2>
            <p className="di-section-sub">Oldest → newest. Expand a release to see tickets and where they landed.</p>
            <div className="di-release-list">
              {filteredReleases.length === 0 ? (
                <p className="di-muted">No releases in scope. Adjust filters.</p>
              ) : (
                filteredReleases.map((entry) => (
                  <ReleaseCard
                    key={entry.release}
                    entry={entry}
                    jiraBase={jiraBase}
                    onDrill={openDrill}
                    expandedRelease={expandedRelease}
                    setExpandedRelease={setExpandedRelease}
                  />
                ))
              )}
            </div>
          </div>

          <DrillDrawer open={Boolean(drill)} release={drill?.release} jql={drill?.jql} total={drill?.total} tickets={drill?.tickets} jiraBase={jiraBase} onClose={handleCloseDrill} />
        </>
      )}
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
    </div>
  );
}
