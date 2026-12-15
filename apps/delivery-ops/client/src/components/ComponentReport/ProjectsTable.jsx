import React, { useState } from 'react';
import { SectionPanel } from '../../design-system';
import { buildCellJql, jiraBrowseUrl, jiraSearchUrl } from '../../utils/componentReportJql';
import { useJiraConfig } from '../../utils/jiraConfig';

const W4_COLS = [
  { key: 'Bug', label: 'Bugs' },
  { key: 'TaskUnit', label: 'Tasks+UnitTests' },
  { key: 'Improvement', label: 'Improvements' },
  { key: 'Test', label: 'Tests' },
  { key: 'Other', label: 'Others' },
];

function W4Cell({ colKey, counts, topBugAssignees, component, releases, onDrill, jiraBaseUrl }) {
  const c = counts[colKey] || { outstanding: 0, done: 0, p0: 0, p1: 0 };
  if (c.outstanding === 0 && c.done === 0) return <td className="cr-count-cell cr-count-cell--empty"><span className="cr-zero">—</span></td>;
  const jql = c.cited?.jql || buildCellJql(component, colKey, releases);
  const tooltip = [`${c.outstanding} open`, c.p0 ? `${c.p0} P0` : null, c.p1 ? `${c.p1} P1` : null, c.done ? `${c.done} done` : null].filter(Boolean).join(' · ');
  return (
    <td className="cr-count-cell" title={tooltip}>
      {c.outstanding > 0 && (
        <div className="cr-cell-out">
          <button className="cell-count" onClick={() => onDrill && onDrill({ colKey, jql, counts: c })}>{c.outstanding} open</button>
          {(c.p0 > 0 || c.p1 > 0) && (
            <span className="prio-sub">{c.p0 > 0 && <span className="prio-p0">🔴 {c.p0} P0</span>}{c.p1 > 0 && <span className="prio-p1">⚠ {c.p1} P1</span>}</span>
          )}
          <a className="cell-jira" href={jiraSearchUrl(jiraBaseUrl, jql)} target="_blank" rel="noopener noreferrer">↗</a>
          {colKey === 'Bug' && topBugAssignees?.length > 0 && (
            <div className="cr-assignees-inline">{topBugAssignees.slice(0, 3).map((a) => <span key={a.name} className="cr-assignee-chip">{a.name.split(' ')[0]} ({a.count})</span>)}</div>
          )}
        </div>
      )}
      {c.done > 0 && <div className="done-sub">✓ {c.done} done</div>}
    </td>
  );
}

function W4Row({ row, component, releases, onDrill, jiraBaseUrl }) {
  const { counts, topBugAssignees } = row.breakdown || { counts: {}, topBugAssignees: [] };
  const label = row.rowType === 'feature' ? 'Feature' : row.rowType === 'epic' ? 'Epic' : 'Direct';
  return (
    <tr className={`cr-proj-row cr-row-${row.rowType}${row.mismatch ? ' cr-row-mismatch' : ''}`}>
      <td><a href={jiraBrowseUrl(jiraBaseUrl, row.key)} target="_blank" rel="noopener noreferrer" className="mono">{row.key}</a>{row.mismatch && <span className="cr-mismatch-flag">*</span>}</td>
      <td className="cr-summary-cell" title={row.summary}>{row.summary}</td>
      <td><span className="type-badge">{label}</span></td>
      <td><span className="cr-status-badge">{row.status}</span></td>
      <td>{row.health === 'red' ? '🔴' : row.health === 'yellow' ? '🟡' : '🟢'}</td>
      {W4_COLS.map((col) => <W4Cell key={col.key} colKey={col.key} counts={counts} topBugAssignees={topBugAssignees} component={component} releases={releases} onDrill={onDrill} jiraBaseUrl={jiraBaseUrl} />)}
    </tr>
  );
}

function W4ReleaseTable({ rows, component, releases, onDrill, jiraBaseUrl }) {
  if (!rows || rows.length === 0) return null;
  return (
    <div className="bucket-table-wrap">
      <table className="bucket-table">
        <thead><tr><th>Key</th><th>Summary</th><th>Type</th><th>Status</th><th>Health</th>{W4_COLS.map((c) => <th key={c.key} className="is-numeric">{c.label} ↑</th>)}</tr></thead>
        <tbody>{rows.map((row) => <W4Row key={row.key} row={row} component={component} releases={releases} onDrill={onDrill} jiraBaseUrl={jiraBaseUrl} />)}</tbody>
      </table>
    </div>
  );
}

function filterByReleased(byRelease, releaseOrder, selectedSet, wantReleased) {
  const filteredOrder = releaseOrder.filter((fv) => (wantReleased ? selectedSet.has(fv) : !selectedSet.has(fv)));
  const filteredByRelease = {};
  filteredOrder.forEach((fv) => { filteredByRelease[fv] = byRelease[fv]; });
  return { filteredOrder, filteredByRelease };
}

function BucketSection({ title, rows, component, releases, onDrill, jiraBaseUrl }) {
  if (!rows || rows.length === 0) return <p className="cr-empty-inline">None</p>;
  return (
    <div className="bucket-section">
      <h4 className="cr-w4-subtype-heading">{title} ({rows.length})</h4>
      <W4ReleaseTable rows={rows} component={component} releases={releases} onDrill={onDrill} jiraBaseUrl={jiraBaseUrl} />
    </div>
  );
}

export function ProjectsTable({ projectBreakdown, selectedReleases, component, onDrill, jiraBaseUrl: jiraBaseUrlProp }) {
  const { jiraBaseUrl: jiraBaseUrlFromHook } = useJiraConfig();
  const jiraBaseUrl = jiraBaseUrlProp || jiraBaseUrlFromHook;
  const [bucketTab, setBucketTab] = useState('released');
  const { byRelease = {}, releaseOrder = [] } = projectBreakdown || {};
  const selectedSet = selectedReleases instanceof Set ? selectedReleases : new Set(selectedReleases || []);
  const isReleased = bucketTab === 'released';
  const { filteredOrder, filteredByRelease } = filterByReleased(byRelease, releaseOrder, selectedSet, isReleased);

  const collect = (order, map) => {
    const all = [];
    order.forEach((fv) => {
      const g = map[fv] || {};
      (g.features || []).forEach((r) => all.push({ ...r, fv }));
      (g.epics || []).forEach((r) => all.push({ ...r, fv }));
      (g.directTickets || []).forEach((r) => all.push({ ...r, fv }));
    });
    return all;
  };
  const allRows = collect(filteredOrder, filteredByRelease);
  const projectsRows = allRows.filter((r) => r.rowType === 'feature');
  const psiRows = allRows.filter((r) => (r.issuetype || '').toLowerCase() === 'psi' || r.rowType === 'psi');
  const spareRows = allRows.filter((r) => r.rowType === 'direct' || (r.rowType === 'epic' && (r.issuetype || '').toLowerCase() !== 'psi'));

  const projectsDedup = projectsRows.filter((r) => !psiRows.some((p) => p.key === r.key));

  return (
    <SectionPanel title="Project matrix — 3 buckets × released/unreleased" caption={`${filteredOrder.length} releases in ${isReleased ? 'Released' : 'Unreleased'} · ${allRows.length} items`}>
      <div className="bucket-tabs" role="tablist">
        <button className={`bucket-tab ${isReleased ? 'bucket-tab--active' : ''}`} onClick={() => setBucketTab('released')} role="tab" aria-selected={isReleased}>Released <small>{[...selectedSet].join(', ') || '—'}</small></button>
        <button className={`bucket-tab ${!isReleased ? 'bucket-tab--active' : ''}`} onClick={() => setBucketTab('unreleased')} role="tab" aria-selected={!isReleased}>Unreleased <small>{filteredOrder.length} releases</small></button>
      </div>

      {allRows.length === 0 ? <p className="cr-empty-inline">No data for this filter.</p> : (
        <>
          <div className="bucket-section">
            <h4 className="bucket-heading">Projects — Features / Initiatives</h4>
            <BucketSection title="Projects" rows={projectsDedup} component={component} releases={[...selectedSet]} onDrill={onDrill} jiraBaseUrl={jiraBaseUrl} />
          </div>
          <div className="bucket-section">
            <h4 className="bucket-heading">PSIs</h4>
            <BucketSection title="PSIs" rows={psiRows} component={component} releases={[...selectedSet]} onDrill={onDrill} jiraBaseUrl={jiraBaseUrl} />
          </div>
          <div className="bucket-section">
            <h4 className="bucket-heading">Spare — Direct Tickets / Standalone Epics</h4>
            <BucketSection title="Spare" rows={spareRows} component={component} releases={[...selectedSet]} onDrill={onDrill} jiraBaseUrl={jiraBaseUrl} />
          </div>
        </>
      )}

      {onDrill && (
        <div className="small-note">Metric dual-action: <strong>count</strong> drills inline · <strong>↗</strong> opens JIRA</div>
      )}
    </SectionPanel>
  );
}
