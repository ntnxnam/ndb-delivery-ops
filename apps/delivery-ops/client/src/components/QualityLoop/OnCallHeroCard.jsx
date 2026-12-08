import React from 'react';

const PALETTE = ['#0ea5e9','#8b5cf6','#ec4899','#f59e0b','#10b981','#ef4444','#6366f1','#84cc16','#06b6d4','#f97316','#14b8a6','#a855f7'];
function colorForRelease(rel, idx) { return PALETTE[idx % PALETTE.length]; }

function PieChart({ segments, total, label }) {
  if (!segments || !segments.length || !total) return <div style={{ fontSize: 12, color: '#9ca3af' }}>No {label} in timeframe</div>;
  const R = 64, CX = 70, CY = 70;
  let angle = -90;
  const slices = segments.map((s, i) => {
    const pct = total ? (s.count / total) * 100 : 0;
    if (pct < 0.5) return null;
    const sweep = (s.count / total) * 360;
    const start = angle, end = angle + sweep;
    const rad = (a) => (a * Math.PI) / 180;
    const x1 = CX + R * Math.cos(rad(start)), y1 = CY + R * Math.sin(rad(start));
    const x2 = CX + R * Math.cos(rad(end)), y2 = CY + R * Math.sin(rad(end));
    const large = sweep > 180 ? 1 : 0;
    const d = `M ${CX} ${CY} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`;
    const mid = start + sweep/2, mx = CX + (R*0.65) * Math.cos(rad(mid)), my = CY + (R*0.65) * Math.sin(rad(mid));
    angle = end;
    return { s, pct, d, mx, my, color: colorForRelease(s.release, i) };
  }).filter(Boolean);
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <svg width={140} height={140} viewBox="0 0 140 140" role="img" aria-label={`${label} by release`}>
        {slices.map((sl) => (
          <g key={sl.s.release}>
            <path d={sl.d} fill={sl.color} stroke="white" strokeWidth={1} opacity={0.95}><title>{`${sl.s.release}: ${sl.s.count} (${sl.pct.toFixed(1)}%)`}</title></path>
            {sl.pct >= 6 && <text x={sl.mx} y={sl.my} textAnchor="middle" dominantBaseline="middle" fontSize="9" fontWeight={600} fill="white">{sl.s.count}</text>}
          </g>
        ))}
        <circle cx={CX} cy={CY} r={22} fill="white" stroke="#e5e7eb" strokeWidth={1} />
        <text x={CX} y={CY-2} textAnchor="middle" fontSize="11" fontWeight={700} fill="#111827">{total}</text>
        <text x={CX} y={CY+10} textAnchor="middle" fontSize="8" fill="#6b7280">{label}</text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
        {slices.map((sl) => (
          <span key={sl.s.release} title={`${sl.s.release}: ${sl.s.count} (${sl.pct.toFixed(1)}%)`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: sl.color, display: 'inline-block' }} aria-hidden="true" />
            {sl.s.release.replace(/^[A-Z]+-/, '')} <span style={{ color: '#6b7280' }}>{sl.s.count}</span> <span style={{ color: '#9ca3af' }}>({sl.pct.toFixed(1)}%)</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function TimeBars({ byTime, period, value, windowLabel }) {
  if (!byTime?.buckets?.length) return null;
  const maxVal = Math.max(1, ...byTime.buckets.map(b => Math.max(b.created, b.closed)));
  const W = 560, H = 160, padL = 32, padB = 30, padT = 14, padR = 12;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const n = byTime.buckets.length, gap = 10, barGap = 4;
  const groupW = innerW / n, barW = (groupW - gap - barGap) / 2;
  const y = v => padT + innerH - (v / maxVal) * innerH;
  const xFor = (idx, barIdx) => padL + gap/2 + idx * groupW + barIdx * (barW + barGap);
  const xcFor = (idx) => padL + gap/2 + idx * groupW + groupW/2;
  const createdPts = byTime.buckets.map((b,i) => `${xcFor(i)},${y(b.created)}`).join(' ');
  const closedPts = byTime.buckets.map((b,i) => `${xcFor(i)},${y(b.closed)}`).join(' ');
  const renderStack = (segments, x, yBase) => {
    if (!segments || !segments.length) return <g><rect x={x} y={yBase-2} width={barW} height={2} fill="#e5e7eb" rx={1} /><text x={x+barW/2} y={yBase-6} textAnchor="middle" fontSize="8" fill="#9ca3af">—</text></g>;
    let curY = yBase;
    return segments.map((seg, si) => {
      const h = (seg.count / maxVal) * innerH;
      if (h < 1) return null;
      const yy = curY - h; curY = yy;
      return <g key={seg.release+si}><rect x={x} y={yy} width={barW} height={h} fill={PALETTE[si%PALETTE.length]} opacity={0.95} stroke="white" strokeWidth={0.5}><title>{`${seg.release}: ${seg.count}`}</title></rect>{h >= 14 && <text x={x+barW/2} y={yy+h/2+3} textAnchor="middle" fontSize="8" fontWeight={600} fill="white" style={{ pointerEvents: 'none', textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}>{seg.count}</text>}</g>;
    });
  };
  const Chart = ({ title, subtitle, createdKey, closedKey }) => (
    <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #e5e7eb' }}>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{title}</div>
      <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 8 }}>{subtitle} <span style={{ color: '#374151' }}>{value || windowLabel || period} {byTime.buckets[0]?.start} → {byTime.buckets[byTime.buckets.length-1]?.end}</span> — {byTime.label.replace('by ','')} view</div>
      <div style={{ overflowX: 'auto' }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, display: 'block' }}>
          {[0, 0.5, 1].map(t => <line key={t} x1={padL} x2={W - padR} y1={padT + innerH*t} y2={padT + innerH*t} stroke="#e5e7eb" strokeDasharray="3 3" />)}
          {[maxVal, Math.round(maxVal/2), 0].map((v,i) => <text key={i} x={padL - 4} y={y(v)+3} textAnchor="end" fontSize="10" fill="#6b7280">{v}</text>)}
          {byTime.buckets.map((b,i) => {
            const x0 = xFor(i,0), x1 = xFor(i,1);
            const ca = b[createdKey] || [];
            const cl = b[closedKey] || [];
            const caSegs = ca.length ? ca : (b.created ? [{ release: 'Total', count: b.created }] : []);
            const clSegs = cl.length ? cl : (b.closed ? [{ release: 'Total', count: b.closed }] : []);
            return (
              <g key={b.label}>
                <g>{renderStack(caSegs, x0, padT+innerH)}</g>
                <g>{renderStack(clSegs, x1, padT+innerH)}</g>
                <text x={xcFor(i)} y={H - 8} textAnchor="middle" fontSize="9" fontWeight={600} fill="#111827">{b.label.split(' ').pop().replace('W','W')}</text>
                <text x={xcFor(i)} y={H - 18} textAnchor="middle" fontSize="8" fill="#6b7280">{b.created}/{b.closed}</text>
              </g>
            );
          })}
          <polyline fill="none" stroke="#0ea5e9" strokeWidth="1.8" strokeLinejoin="round" points={createdPts} opacity={0.9} />
          <polyline fill="none" stroke="#10b981" strokeWidth="1.8" strokeLinejoin="round" strokeDasharray="4 3" points={closedPts} opacity={0.9} />
          {byTime.buckets.map((b,i) => (
            <g key={`dot-${b.label}`}>
              <circle cx={xcFor(i)} cy={y(b.created)} r={3} fill="#0ea5e9" stroke="white" strokeWidth={1}><title>Created {b.created}</title></circle>
              <circle cx={xcFor(i)} cy={y(b.closed)} r={3} fill="#10b981" stroke="white" strokeWidth={1}><title>Closed {b.closed}</title></circle>
            </g>
          ))}
        </svg>
      </div>
      <div style={{ marginTop: 8, overflowX: 'auto' }}>
        <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse' }}>
          <thead><tr style={{ color: '#6b7280', borderBottom: '1px solid #e5e7eb', textAlign: 'left' }}><th style={{ padding: '4px 6px' }}>{byTime.label.replace('by ','')}</th><th style={{ padding: '4px 6px', textAlign: 'right' }}>New</th><th style={{ padding: '4px 6px' }}>Breakdown</th><th style={{ padding: '4px 6px', textAlign: 'right' }}>Closed</th><th style={{ padding: '4px 6px' }}>Breakdown</th></tr></thead>
          <tbody>
            {byTime.buckets.map(b => (
              <tr key={b.label} style={{ borderBottom: '1px solid #f3f4f6' }}>
                <td style={{ padding: '4px 6px', fontWeight: 500 }}>{b.label.split(' ').pop()}</td>
                <td style={{ padding: '4px 6px', textAlign: 'right', fontWeight: 600, color: '#0ea5e9' }}>{b.created}</td>
                <td style={{ padding: '4px 6px' }}>{(b[createdKey]||[]).map(s=>`${s.release.replace(/^[A-Z]+-/, '')} ${s.count}`).join(' · ') || `${b.created} total`}</td>
                <td style={{ padding: '4px 6px', textAlign: 'right', fontWeight: 600, color: '#10b981' }}>{b.closed}</td>
                <td style={{ padding: '4px 6px' }}>{(b[closedKey]||[]).map(s=>`${s.release.replace(/^[A-Z]+-/, '')} ${s.count}`).join(' · ') || `${b.closed} total`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
  return (
    <>
      <Chart title="Where did OnCalls come from?" subtitle="Which product version had the problem (affectedVersion)" createdKey="byAffectedCreated" closedKey="byAffectedClosed" />
      <Chart title="Where did they get fixed?" subtitle="Which version shipped the fix (fixVersion)" createdKey="byFixCreated" closedKey="byFixClosed" />
      <div style={{ marginTop: 8, fontSize: 10, color: '#9ca3af', textAlign: 'center' }}>Trend lines = total New (solid blue) / Closed (dashed green) over time</div>
    </>
  );
}

export default function OnCallHeroCard({ period, value, data }) {
  const stage = data?.stages?.find(s => s.id === 'oncall_th');
  const created = stage?.breakdown?.created ?? 0;
  const resolved = stage?.breakdown?.resolved ?? 0;
  const open = stage?.value ?? 0;
  const oncallByRelease = data?.oncallByRelease;
  const byRelease = oncallByRelease?.byRelease || [];
  const totals = oncallByRelease?.totals || { created, closed: resolved };
  const createdSegments = [...byRelease].filter(r=>r.created>0).sort((a,b)=>b.created-a.created).map(r=>({ release: r.release, count: r.created, jql: r.jqlCreated, url: r.jiraUrlCreated }));
  const closedSegments = [...byRelease].filter(r=>r.closed>0).sort((a,b)=>b.closed-a.created).map(r=>({ release: r.release, count: r.closed, jql: r.jqlClosed, url: r.jiraUrlClosed }));
  const byTime = oncallByRelease?.byTime;
  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 16, background: 'white', marginTop: 12 }}>
      <h3 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 600 }}>OnCalls that have cases linked</h3>
      <div style={{ display: 'flex', gap: 16, fontSize: 13, flexWrap: 'wrap' }}>
        <span>Created in timeframe: <strong>{totals.created ?? created}</strong></span>
        <span>Closed in timeframe: <strong>{totals.closed ?? resolved}</strong></span>
        <span>Open: <strong>{open}</strong></span>
      </div>
      {!oncallByRelease ? (
        <div style={{ marginTop: 12, height: 80, border: '1px dashed #d1d5db', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: 12 }}>
          Loading by-release breakdown…
        </div>
      ) : (
        <>
          <div style={{ marginTop: 12, display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 240px' }}>
              <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 6 }}>Created — by affected release</div>
              <PieChart segments={createdSegments} total={totals.created} label="Created" />
            </div>
            <div style={{ flex: '1 1 240px' }}>
              <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 6 }}>Closed — by affected release</div>
              <PieChart segments={closedSegments} total={totals.closed} label="Closed" />
            </div>
          </div>
          {byTime?.buckets?.length > 0 && <TimeBars byTime={byTime} totals={totals} period={period} value={value} windowLabel={data?.window?.label} />}
          <div style={{ marginTop: 6, fontSize: 10, color: '#6b7280' }}>4 bars per {byTime?.label?.replace('by ','') || 'bucket'}: Created×affected, Closed×affected, Created×fix, Closed×fix — each stacked by release</div>
        </>
      )}
      <div style={{ marginTop: 8, fontSize: 11, color: '#6b7280' }}>
        Affected release = `affectedVersion`. Priority = JIRA priority. Bars from `oncallByRelease` (oncallBase in window). Click Submit after picking CY/FY → Year → Quarter → Month.
      </div>
    </div>
  );
}
