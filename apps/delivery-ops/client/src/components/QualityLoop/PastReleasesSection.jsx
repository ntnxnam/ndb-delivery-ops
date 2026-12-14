import React, { useMemo, useState } from 'react';
import { usePastReleases } from '../../hooks/usePastReleases';
import { getPeriodPills } from '../../hooks/useQualityLoop';
import './PastReleasesSection.css';

function formatDateShort(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return iso; }
}

function GateStrip({ gates }) {
  if (!gates || gates.length === 0) return null;
  return (
    <div className="prs-gate-strip" aria-label="Team gate dates">
      {gates.map((g) => (
        <span key={`${g.key}-${g.date}`} className="prs-gate-chip" title={`${g.label}: ${g.date}`}>
          <strong>{g.label}</strong> {formatDateShort(g.date)}
        </span>
      ))}
    </div>
  );
}

function ReleaseTicketsTable({ items, jiraBaseUrl }) {
  if (!items || items.length === 0) {
    return <p className="prs-empty">No tickets in this section.</p>;
  }
  return (
    <div className="prs-table-wrap">
      <table className="prs-table">
        <thead>
          <tr>
            <th>JIRA Ticket</th>
            <th>Summary</th>
            <th>Assignee</th>
            <th>Test Lead + QA Contact</th>
            <th>Gate Dates</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.key}>
              <td>
                <a href={jiraBaseUrl ? `${jiraBaseUrl}/browse/${it.key}` : `https://jira.nutanix.com/browse/${it.key}`} target="_blank" rel="noreferrer" className="prs-key-link">
                  {it.key}
                </a>
                <div className="prs-status">{it.status || '—'}</div>
              </td>
              <td className="prs-summary" title={it.summary}>{it.summary}</td>
              <td>{it.assignee || '—'}</td>
              <td>
                <div className="prs-person">{it.testLead || '—'}</div>
                <div className="prs-person prs-person--qa">{it.qaContact && it.qaContact !== it.testLead ? it.qaContact : ''}</div>
              </td>
              <td>
                <div className="prs-gate-cell">
                  {it.codeComplete && <span><strong>CC:</strong> {formatDateShort(it.codeComplete)}</span>}
                  {it.commitGate && <span><strong>CG:</strong> {formatDateShort(it.commitGate)}</span>}
                  {it.promotionGate && <span><strong>PG:</strong> {formatDateShort(it.promotionGate)}</span>}
                  {!it.codeComplete && !it.commitGate && !it.promotionGate && <span className="prs-muted">—</span>}
                </div>
                {it.releaseGates && it.releaseGates.length > 0 && (
                  <div className="prs-gate-cell prs-gate-cell--release" title="Team gate dates for this release">
                    {it.releaseGates.map((g) => (
                      <span key={g.key}>{g.label}: {formatDateShort(g.date)}</span>
                    ))}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CollapsibleSection({ title, count, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="prs-collapsible">
      <button type="button" className="prs-collapsible-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="prs-collapsible-arrow">{open ? '▾' : '▸'}</span>
        {title}
        <span className="prs-collapsible-count">{count}</span>
      </button>
      {open && <div className="prs-collapsible-body">{children}</div>}
    </div>
  );
}

export function getPeriodPillsReexport(yearMode = 'FY') {
  return getPeriodPills(yearMode);
}

export default function PastReleasesSection() {
  const { data, loading, error, period, value, setPeriod, refresh } = usePastReleases();
  const [pickerType, setPickerType] = useState('month');
  const [pickerValue, setPickerValue] = useState('');

  const pills = useMemo(() => {
    try {
      return getPeriodPills('FY');
    } catch { return [{ period: 'overall', value: '', label: 'Overall' }]; }
  }, []);

  const handlePill = (p) => {
    setPeriod(p.period, p.value);
  };

  const handlePickerGo = () => {
    const v = String(pickerValue || '').trim();
    if (!v) return;
    if (pickerType === 'month' && !/^\d{4}-\d{2}$/.test(v)) return;
    if (pickerType === 'quarter' && !/^FY\d{2,4}-Q[1-4]$/i.test(v)) return;
    if (pickerType === 'year' && !/^FY\d{2,4}$/i.test(v)) return;
    if (pickerType === 'date' && !/^\d{4}-\d{2}(-\d{2})?$/.test(v)) return;
    setPeriod(pickerType, v);
  };

  // auto-fetch handled by usePastReleases; no manual retry needed now but keep for error case
  if (loading && !data) return <div className="prs-loading">Loading past releases — {period}{value ? ` ${value}` : ''}…</div>;
  if (error) return <div className="prs-error">Failed to load past releases: {error} <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div>;
  if (!data) return <div className="prs-loading">No past-releases data</div>;

  const releases = data.releases || [];
  const byRelease = data.byRelease || {};
  const jiraBaseUrl = data.jiraBaseUrl || 'https://jira.nutanix.com';

  // Filtering layer on top: search + hide-empty is default per user ask "if a release does not have features, then dont show that box"
  const [releaseFilter, setReleaseFilter] = useState('');
  const [hideEmpty] = useState(true);
  const visibleReleases = useMemo(() => {
    let list = releases;
    if (releaseFilter.trim()) {
      const q = releaseFilter.trim().toLowerCase();
      list = list.filter((r) => r.name.toLowerCase().includes(q));
    }
    if (hideEmpty) {
      list = list.filter((r) => {
        const b = byRelease[r.name];
        return b && (b.count || 0) > 0;
      });
    }
    return list;
  }, [releases, byRelease, releaseFilter, hideEmpty]);

  return (
    <section className="prs-section" aria-label="Past Releases">
      <div className="prs-header">
        <div>
          <h2 className="prs-title">Past Releases</h2>
          <p className="prs-subtitle">Releases in the selected period with PM Asks and Engineering Initiatives actually shipped — sourced from team fixVersions (NDB → ERA).</p>
        </div>
        <div className="prs-actions">
          <div className="ql-pills" role="tablist" aria-label="Past releases period">
            {pills.map((p) => {
              const active = period === p.period && (p.period === 'overall' ? true : value === p.value);
              return (
                <button key={`${p.period}-${p.value}`} type="button" role="tab" aria-selected={active} className={`ql-pill ${active ? 'active' : ''}`} onClick={() => handlePill(p)}>
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="ql-picker" aria-label="Past releases picker for date/quarter/year">
            <select className="ql-select" value={pickerType} onChange={(e) => setPickerType(e.target.value)} aria-label="Period type">
              <option value="month">Month</option>
              <option value="quarter">Quarter</option>
              <option value="year">Year</option>
              <option value="date">Date</option>
            </select>
            <input className="ql-input ql-input--picker" placeholder={pickerType === 'month' ? '2026-08' : pickerType === 'quarter' ? 'FY27-Q2' : pickerType === 'year' ? 'FY27' : '2026-08-15'} value={pickerValue} onChange={(e) => setPickerValue(e.target.value)} aria-label="Period value" />
            <button type="button" className="ql-btn-secondary" onClick={handlePickerGo}>Go</button>
          </div>
        </div>
      </div>

      <div className="prs-filter-bar" style={{display:'flex', gap:12, alignItems:'center', flexWrap:'wrap', margin:'12px 0', padding:'8px 12px', background:'#f8f9fa', border:'1px solid #e9ecef', borderRadius:6}}>
        <span style={{fontSize:11, fontWeight:600, color:'#555'}}>Filter:</span>
        <input className="ql-input" style={{minWidth:180}} placeholder="Release e.g. NDB-2.11" value={releaseFilter} onChange={(e)=>setReleaseFilter(e.target.value)} aria-label="Filter releases" />
        {releaseFilter && <button type="button" onClick={()=>setReleaseFilter('')} style={{fontSize:10, border:'none', background:'none', color:'#888', cursor:'pointer'}}>✕ clear</button>}
        <span style={{fontSize:11, color:'#888', marginLeft:'auto'}}>{visibleReleases.length} of {releases.length} releases {hideEmpty ? '(empty hidden)' : ''}</span>
      </div>

      <div className="prs-window-note">window: {data.window?.start || '—'} → {data.window?.end} · period: {data.window?.period} {data.window?.value || ''} · {visibleReleases.length} release(s) shown · {data.teamId} · <a href={jiraBaseUrl + '/projects/' + (data.projectKey || 'ERA') + '/versions'} target="_blank" rel="noreferrer">{data.projectKey || 'ERA'} versions ↗</a></div>

      {visibleReleases.length === 0 && (
        <div className="prs-empty-state">No released versions match filters in this period. Try Overall or clear filter.</div>
      )}

      {visibleReleases.map((rel) => {
        const bucket = byRelease[rel.name] || { pmAsks: [], engInitiatives: [], all: [] };
        const pmAsks = bucket.pmAsks || [];
        const eng = bucket.engInitiatives || [];
        return (
          <div key={rel.name} className="prs-release-card">
            <div className="prs-release-head">
              <h3 className="prs-release-name">{rel.name}</h3>
              <span className="prs-release-date">{formatDateShort(rel.effectiveDate || rel.releaseDate)} {rel.released ? '' : '(unreleased)'}</span>
              <span className="prs-release-count">{bucket.count ?? (pmAsks.length + eng.length)} items</span>
            </div>
            <GateStrip gates={rel.gates} />
            <CollapsibleSection title="PM Asks" count={pmAsks.length} defaultOpen>
              <ReleaseTicketsTable items={pmAsks} jiraBaseUrl={jiraBaseUrl} />
            </CollapsibleSection>
            <CollapsibleSection title="Engineering Initiatives" count={eng.length} defaultOpen>
              <ReleaseTicketsTable items={eng} jiraBaseUrl={jiraBaseUrl} />
            </CollapsibleSection>
            {bucket.other && bucket.other.length > 0 && (
              <CollapsibleSection title="Other" count={bucket.other.length} defaultOpen={false}>
                <ReleaseTicketsTable items={bucket.other} jiraBaseUrl={jiraBaseUrl} />
              </CollapsibleSection>
            )}
          </div>
        );
      })}
    </section>
  );
}
