import React, { useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
export default function QualityLoopPage() {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [period, setPeriod] = useState('overall');
  const [value, setValue] = useState('');
  useEffect(() => {
    let url = `/api/quality-loop?period=${period}`;
    if (period !== 'overall' && value) url += `&value=${encodeURIComponent(value)}`;
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(r => r.json().then(j => ({ ok: r.ok, j })))
      .then(({ ok, j }) => { if (!ok) throw new Error(j.error || 'failed'); setData(j.data); setErr(null); })
      .catch(e => setErr(e.message));
  }, [token, period, value]);
  if (err) return <div style={{ padding: 24 }}><h2>Quality Loop — API error</h2><pre>{err}</pre><p>Route: <code>/api/quality-loop?period={period}{value ? `&value=${value}` : ''}</code></p></div>;
  if (!data) return <div style={{ padding: 24 }}>Loading Quality Loop — {period}{value ? ` ${value}` : ''}…</div>;
  return (
    <div style={{ padding: 16, maxWidth: 1200, margin: '0 auto', fontFamily: 'system-ui' }}>
      <h2>Quality Loop <small style={{ fontWeight: 400, color: '#626262' }}>{data.window.label} — from release to field and back</small></h2>
      <p style={{ background: '#f4f5f7', padding: 12, borderRadius: 6 }}>{data.storyLine}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 16 }}>
        {data.stages.map(s => (
          <div key={s.id} style={{ border: '1px solid #dfe1e6', borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 12, color: '#626262' }}>{s.label} — <span style={{ background: s.status==='healthy'?'#79f2c0':s.status==='monitoring'?'#ffe380':s.status==='off_track'?'#ff8b8b':'#dfe1e6', padding:'2px 6px', borderRadius: 4 }}>{s.status}</span></div>
            <div style={{ fontSize: 22, fontWeight: 700 }}><a href={s.jiraUrl || '#'} target="_blank" rel="noreferrer">{s.value}</a></div>
            <div style={{ fontSize: 12, color: '#626262' }}>{JSON.stringify(s.breakdown)}</div>
            {s.jql && <div style={{ fontSize: 11, marginTop: 4 }}><a href={s.jiraUrl} target="_blank" rel="noreferrer">Open in JIRA ↗</a></div>}
          </div>
        ))}
      </div>
      {data.trend && <div><h3>Trend — came in vs fixed</h3><pre style={{ fontSize: 12 }}>{JSON.stringify(data.trend.slice(-6), null, 2)}</pre></div>}
      {data.burndown && <div><h3>Burndown from GA — {data.release}</h3><pre style={{ fontSize: 12 }}>{JSON.stringify(data.burndown.slice(0,6), null, 2)}</pre></div>}
      <div><h3>Releases (cohort cards)</h3><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{data.releases.slice(-6).map(r => <div key={r.release} style={{ border: '1px solid #dfe1e6', padding: 8, borderRadius: 6, minWidth: 160 }}><b>{r.release}</b><div>GA {r.gaDate} · QI {r.qi ?? '-'}%</div><div>{r.leaked} leaked · {r.fixedShipped} fixed</div></div>)}</div></div>
      <div><h3>Scorecard — {data.window.label}</h3><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}><thead><tr><th>Metric</th><th>Status</th><th>Value</th><th>Target</th><th>Breakdown</th></tr></thead><tbody>{data.scorecard.map(r => <tr key={r.id}><td>{r.label}</td><td>{r.status}</td><td><a href={r.jiraUrl || '#'} target="_blank" rel="noreferrer">{r.value}</a></td><td>{r.target ? `${r.target.operator}${r.target.value}` : ''}</td><td>{r.breakdown}</td></tr>)}</tbody></table></div>
      <div style={{ marginTop: 12 }}><label>Period: </label><select value={period} onChange={e => setPeriod(e.target.value)}><option value="overall">Overall</option><option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option></select>{period !== 'overall' && <input placeholder="2026-08 or FY27-Q2 or FY27" value={value} onChange={e => setValue(e.target.value)} style={{ marginLeft: 8 }} />}<span style={{ marginLeft: 12, fontSize: 12, color: '#626262' }}>window: {data.window.start || '—'} → {data.window.end}</span></div>
      <p style={{ fontSize: 12, color: '#626262', marginTop: 16 }}>API: <code>apps/delivery-ops/server/routes/qualityLoop.js:1</code> • Config: <code>apps/delivery-ops/server/config/qualityLoopConfig.json:1</code></p>
    </div>
  );
}
