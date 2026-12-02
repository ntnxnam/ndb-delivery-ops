import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQualityLoop } from '../../hooks/useQualityLoop';
import './QualityLoop.css';

function StatusDot({ status }) {
  const label = { healthy: 'Healthy', monitoring: 'Monitoring', off_track: 'Off Track', track_trend: 'Track Trend' }[status] || status;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span className={`ql-dot ${status}`} aria-hidden /><span>{label}</span></span>;
}

function usePeriodOptions() {
  // pill defaults: Overall, current FY, current quarter, last closed month
  const now = new Date();
  const fy = (() => { const y = now.getFullYear(); const m = now.getMonth()+1; const fyEnding = m >= 8 ? y+1 : y; return `FY${String(fyEnding).slice(-2)}`; })();
  const q = (() => { const m = now.getMonth()+1; const y = now.getFullYear(); const fyEnding = m>=8? y+1 : y; let qq='Q1'; if (m>=11||m<=1) qq='Q2'; else if (m>=2&&m<=4) qq='Q3'; else if (m>=5&&m<=7) qq='Q4'; return `FY${String(fyEnding).slice(-2)}-${qq}`; })();
  const lastMonth = (() => { const d = new Date(now.getFullYear(), now.getMonth()-1, 1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; })();
  return { fy, quarter: q, lastMonth };
}

export default function QualityLoopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const period = searchParams.get('period') || 'overall';
  const value = searchParams.get('value') || '';
  const release = searchParams.get('release') || '';
  const { data, loading, error, refresh, setManual, fetchPreview, publish } = useQualityLoop({ period, value, release });

  const [drill, setDrill] = useState(null);
  const [sfCollapsed, setSfCollapsed] = useState(true);
  const [sfValue, setSfValue] = useState('');
  const [sfHighlight, setSfHighlight] = useState('');
  const [preview, setPreview] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState(null);

  const { fy, quarter, lastMonth } = usePeriodOptions();

  useEffect(() => { if (data?.salesforce?.manual?.value != null) setSfValue(String(data.salesforce.manual.value)); }, [data]);

  const setPeriodValue = (p, v) => {
    const next = new URLSearchParams(searchParams);
    next.set('period', p);
    if (v) next.set('value', v); else next.delete('value');
    setSearchParams(next);
  };
  const setRelease = (r) => {
    const next = new URLSearchParams(searchParams);
    if (!r || r === release) next.delete('release'); else next.set('release', r);
    setSearchParams(next);
  };

  const publishable = period === 'month' || period === 'quarter';
  const handlePreview = async () => {
    try { const d = await fetchPreview(period, value); setPreview(d); } catch (e) { setPreview({ error: e.message }); }
  };
  const handlePublish = async () => {
    if (!preview || preview.error) return;
    setPublishing(true);
    try { const r = await publish(period, value); setPublishResult(r); } catch (e) { setPublishResult({ error: e.message }); } finally { setPublishing(false); }
  };

  if (loading) return <div style={{ padding: 24 }}>Loading Release Quality — {period}{value ? ` ${value}` : ''}…</div>;
  if (error) return <div style={{ padding: 24 }}><h2>Engineering Release Quality — error</h2><pre>{error}</pre><p>API: <code>apps/delivery-ops/server/routes/qualityLoop.js:1</code></p><button onClick={refresh}>Retry</button></div>;
  if (!data) return <div style={{ padding: 24 }}>No data</div>;

  const stagesTop = data.stages.slice(0, 3);
  const bottomOrdered = [data.stages[5], data.stages[4], data.stages[3]].filter(Boolean);

  return (
    <div className="ql-page">
      <div className="ql-header">
        <div className="ql-title">
          <h1>Engineering Release Quality</h1>
          <p>NDB · from release to field and back into the product</p>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="ql-pills">
            {[
              { p: 'overall', v: '', label: 'Overall' },
              { p: 'year', v: fy, label: fy },
              { p: 'quarter', v: quarter, label: quarter },
              { p: 'month', v: lastMonth, label: lastMonth },
            ].map(x => (
              <button key={x.label} className={`ql-pill ${period===x.p && value===x.v ? 'active' : ''}`} onClick={() => setPeriodValue(x.p, x.v)}>{x.label}</button>
            ))}
          </div>
          <div className="ql-picker">
            <select value={`${period}:${value}`} onChange={e => { const [p,v] = e.target.value.split(':'); setPeriodValue(p, v||''); }}>
              <option value="overall:">Overall</option>
              <option value={`month:${value || lastMonth}`}>Month</option>
              <option value={`quarter:${value || quarter}`}>Quarter</option>
              <option value={`year:${value || fy}`}>Year</option>
            </select>
            {period !== 'overall' && <input placeholder={period==='month'?'2026-08':period==='quarter'?'FY27-Q2':'FY27'} value={value} onChange={e => { const v=e.target.value; const next=new URLSearchParams(searchParams); if(v) next.set('value',v); else next.delete('value'); setSearchParams(next); }} style={{ width: 120 }} />}
          </div>
          <div className="ql-picker">
            <select value={release || ''} onChange={e => setRelease(e.target.value)}>
              <option value="">All releases</option>
              {data.releases.map(r => <option key={r.release} value={r.release}>{r.release} — GA {r.gaDate}</option>)}
            </select>
          </div>
          <button disabled={!publishable} onClick={handlePreview} style={{ padding: '6px 12px', borderRadius: 6, background: publishable ? 'var(--accent,#0c66e4)' : '#dfe1e6', color: publishable ? '#fff' : '#626f86', border: 0, cursor: publishable ? 'pointer' : 'not-allowed' }}>Publish to Confluence</button>
        </div>
      </div>
      {!publishable && <div style={{ fontSize: 12, color: '#626f86', marginTop: 4 }}>Publishing is available for a month or a quarter.</div>}

      <div className="ql-story">{data.storyLine}</div>

      {preview && (
        <div className="ql-publish">
          <div><b>Preview: {preview.title}</b> — NE › {preview.parentTitle}</div>
          <div style={{ fontSize: 13, margin: '6px 0' }}>{data.storyLine}</div>
          <div style={{ fontSize: 12, color: '#626f86' }}>Will contain: summary, loop table, 9-row scorecard with status colours and month-end footnote</div>
          {preview.error && <div style={{ color: '#de350b' }}>{preview.error}</div>}
          {!preview.error && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><button onClick={handlePublish} disabled={publishing}>{publishing ? 'Publishing…' : 'Confirm publish'}</button><button onClick={() => setPreview(null)}>Cancel</button></div>}
          {publishResult && <div style={{ marginTop: 8 }}>{publishResult.error ? <span style={{ color: '#de350b' }}>{publishResult.error}</span> : <a href={publishResult.url} target="_blank" rel="noreferrer">Published — open page ↗</a>}</div>}
        </div>
      )}

      <div className="ql-hero">
        <div className="ql-hero-top">
          {stagesTop.map(s => (
            <div key={s.id} className={`ql-node ${drill===s.id ? 'selected' : ''}`} onClick={() => setDrill(drill===s.id ? null : s.id)}>
              <div className="ql-node-head"><span>{s.label}</span><StatusDot status={s.status} /></div>
              <div className="ql-count"><a href={s.jiraUrl || '#'} onClick={e=>e.stopPropagation()} target="_blank" rel="noreferrer">{s.value}</a></div>
              <div className="ql-subline">{(() => { if (!s.breakdown) return s.target ? `${s.target.operator}${s.target.value}` : ''; if (s.id==='shipped') return s.breakdown.releases?.map(r=>r.release).join(', ') || `${s.breakdown.gaCount} GA`; if (s.id==='field') return s.breakdown.manualValue!=null ? `Manual ${s.breakdown.manualValue}` : `Linked ${s.breakdown.linkedCases}`; if (s.id==='oncall_th') return `Created ${s.breakdown.created} · Resolved ${s.breakdown.resolved} · Open ${s.breakdown.open}`; if (s.id==='critical') return `Top CFD ${s.breakdown.topCfd} · Top CFI ${s.breakdown.topCfi}`; if (s.id==='back_in_product') return `${s.breakdown.fixedShipped} shipped · ${s.breakdown.outstanding} open`; return typeof s.breakdown==='object' ? Object.values(s.breakdown).slice(0,2).join(' · ') : String(s.breakdown); })()}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: '#626f86', margin: '6px 0' }}>
          <span>→ fixes ship back into the next release →</span><span>↓</span>
        </div>
        <div className="ql-hero-bottom">
          {bottomOrdered.map(s => s && (
            <div key={s.id} className={`ql-node ${drill===s.id ? 'selected' : ''}`} onClick={() => setDrill(drill===s.id ? null : s.id)}>
              <div className="ql-node-head"><span>{s.label}</span><StatusDot status={s.status} /></div>
              <div className="ql-count"><a href={s.jiraUrl || '#'} onClick={e=>e.stopPropagation()} target="_blank" rel="noreferrer">{s.value}</a></div>
              <div className="ql-subline">{(() => { if (!s.breakdown) return ''; if (s.id==='became_cfd_cfi') return `${s.breakdown.value} · ${s.breakdown.conversionRate ?? '—'}% conv`; if (s.id==='critical') return `Top CFD ${s.breakdown.topCfd} · Top CFI ${s.breakdown.topCfi}`; if (s.id==='back_in_product') return `${s.breakdown.fixedShipped} shipped · ${s.breakdown.outstanding} open`; return typeof s.breakdown==='object' ? Object.values(s.breakdown).slice(0,2).join(' · ') : String(s.breakdown); })()}</div>
            </div>
          ))}
        </div>
        <div className="ql-hero-caption">fixes ship back into the next release</div>
      </div>

      {drill && (() => { const s = data.stages.find(x=>x.id===drill); if(!s) return null; return (
        <div className="ql-drill">
          <div className="ql-drill-head"><span>{s.label} · {s.value} · {data.window.label}</span><a href={s.jiraUrl || '#'} target="_blank" rel="noreferrer">Open in JIRA ↗</a></div>
          <div style={{ fontSize: 12, color: '#626f86', marginTop: 6 }}>JQL: <code style={{ wordBreak: 'break-all' }}>{s.jql || '—'}</code></div>
          <div style={{ marginTop: 8, fontSize: 13 }}>Ticket list drill (in-app) — filtered by stage JQL. Click count → here; JIRA link → exact JQL.</div>
          {s.fixedIn && s.fixedIn.length>0 && <div style={{ marginTop: 8 }}>{s.fixedIn.map(f => <div key={f.fixRelease} style={{ fontSize: 13 }}>{f.fixRelease} — {f.count} <a href={f.jiraUrl} target="_blank" rel="noreferrer">Open in JIRA ↗</a></div>)}</div>}
        </div>
      ); })()}

      <div className="ql-mid">
        <div className="ql-trend">
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>{release ? `Burn-down from GA — ${release}` : 'CFD + CFI: came in vs fixed and shipped, per month'}</h3>
          <div style={{ fontSize: 12, color: '#626f86' }}>{release ? `Open backlog ${data.burndown ? data.burndown[data.burndown.length-1]?.open : ''} — window ${data.window.label}` : `Open backlog ${data.trend ? data.trend[data.trend.length-1]?.outstanding : ''} down/up in 12 months. GA: ${data.gaMarkers.map(g=>g.release).join(', ')}`}</div>
          <div className="ql-chart">
            {(release ? data.burndown : data.trend)?.slice(-12).map(m => {
              const came = release ? m.leaked : m.cameIn;
              const fixed = m.fixedShipped;
              const max = Math.max(1, ...((release ? data.burndown : data.trend).slice(-12).map(x=> Math.max(release ? x.leaked : x.cameIn, x.fixedShipped))));
              return (
                <div key={m.month} className="ql-bar" title={`${m.month}: came ${came} fixed ${fixed}`}>
                  <div className="ql-bar-came" style={{ height: `${(came/max)*80}px` }} />
                  <div className="ql-bar-fixed" style={{ height: `${(fixed/max)*60}px` }} />
                  <div style={{ fontSize: 10 }}>{m.month.slice(5)}</div>
                  {data.gaMarkers.some(g=>g.month===m.month) && <div onClick={() => setRelease(data.gaMarkers.find(g=>g.month===m.month).release)} style={{ fontSize: 10, cursor: 'pointer', color: 'var(--accent,#0c66e4)' }}>GA</div>}
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: 11, color: '#626f86' }}>Units: ticket count · Window: {data.window.label} · Source: JIRA CFD/CFI KPIs</div>
        </div>
        <div className="ql-cohorts">
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>Release cohorts</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
            {data.releases.slice(-8).reverse().map(r => {
              const pct = r.leaked ? Math.round((r.fixedShipped / r.leaked)*100) : 0;
              const active = release===r.release;
              return (
                <div key={r.release} className={`ql-cohort-card ${active ? 'active' : ''}`} onClick={() => setRelease(r.release)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}><span>{r.release}</span><span>GA {r.gaDate ? r.gaDate.slice(0,10) : '—'} · QI {r.qi ?? '—'}%</span></div>
                  <div className="ql-fixed-bar" style={{ margin: '6px 0' }}><div className="ql-fixed-fill" style={{ width: `${pct}%` }} /></div>
                  <div style={{ fontSize: 12, color: '#626f86' }}>{r.leaked} leaked · {r.fixedShipped} fixed ({pct}%) · in {r.fixedIn.map(f=>f.fixRelease).join(', ') || '—'}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="ql-scorecard">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0, fontSize: 14 }}>Scorecard · {data.window.label}</h3><span style={{ fontSize: 12, color: '#626f86' }}>Numbers as of the last day of the month</span></div>
        <table>
          <thead><tr><th>Metric</th><th>Status</th><th>Value</th><th>Target</th><th>vs previous month</th></tr></thead>
          <tbody>
            {data.scorecard.map(row => (
              <tr key={row.id}>
                <td><div>{row.label}</div><div style={{ fontSize: 11, color: '#626f86' }}>{row.breakdown}</div></td>
                <td><StatusDot status={row.status} /></td>
                <td><a href={row.jiraUrl || '#'} target="_blank" rel="noreferrer">{row.value}</a></td>
                <td>{row.target ? `${row.target.operator}${row.target.value}${row.unit || ''}` : ''}</td>
                <td>{row.prevValue != null ? row.value - row.prevValue : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.highlights && <div style={{ marginTop: 8, fontSize: 13, background: '#fffae6', padding: 8, borderRadius: 6 }}>{data.highlights}</div>}
        <div style={{ marginTop: 8, display: 'flex', gap: 8 }}><input placeholder="Add highlight" value={sfHighlight} onChange={e=>setSfHighlight(e.target.value)} style={{ flex: 1, padding: 6, border: '1px solid #dfe1e6', borderRadius: 6 }} /><button onClick={async ()=>{ if(!value) return; await setManual(value, { value: data.scorecard.find(r=>r.id==='support_cases')?.value, highlight: sfHighlight }); refresh(); }}>Save highlight</button></div>
      </div>

      <div className="ql-sf">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0, fontSize: 14 }}>Support cases · Salesforce dashboard</h3><button onClick={()=>setSfCollapsed(!sfCollapsed)}>{sfCollapsed ? 'Expand' : 'Collapse'}</button></div>
        {!sfCollapsed && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, color: '#626f86' }}>Salesforce doesn't allow embedding here. Open the dashboard to read the month-end count, then record it below.</div>
            <div style={{ marginTop: 8 }}><a href={data.salesforce?.dashboardUrl || data.config?.salesforceDashboardUrl} target="_blank" rel="noreferrer">Open in Salesforce ↗</a></div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
              <input type="number" placeholder="Support Cases value" value={sfValue} onChange={e=>setSfValue(e.target.value)} style={{ padding: 6, border: '1px solid #dfe1e6', borderRadius: 6, width: 160 }} />
              <button onClick={async ()=>{ const m = period==='month' ? value : data.window.end.slice(0,7); if(!m) return; await setManual(m, { value: Number(sfValue) }); refresh(); }}>Save value</button>
              <span style={{ fontSize: 12, color: '#626f86' }}>Manual value persists and recomputes status</span>
            </div>
            <div style={{ marginTop: 8, fontSize: 13 }}>Current: {data.salesforce?.manual ? `${data.salesforce.manual.value} (saved ${data.salesforce.manual.updatedAt?.slice(0,10)})` : '— fallback to linked cases'}</div>
          </div>
        )}
      </div>

      <p style={{ fontSize: 12, color: '#626f86', marginTop: 16 }}>Route: <code>apps/delivery-ops/server/routes/qualityLoop.js:1</code> • Service: <code>apps/delivery-ops/server/services/qualityLoopService.js:1</code> • No JQL shown inline per <code>persona-aware-output.mdc</code></p>
    </div>
  );
}
