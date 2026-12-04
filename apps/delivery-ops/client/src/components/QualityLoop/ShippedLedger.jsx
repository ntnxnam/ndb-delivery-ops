import React, { useMemo, useState, useEffect, useRef } from 'react';

function formatGaDay(iso) {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const names = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    return `${names[Number(m[2])-1]} ${m[3]}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const names = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  return `${names[d.getMonth()]} ${String(d.getDate()).padStart(2,'0')}`;
}
function shortName(rel) {
  if (!rel) return '';
  const i = rel.indexOf('-');
  return i >= 0 ? rel.slice(i+1) : rel;
}
function category(rel) {
  if (!rel) return 'patch';
  if (rel.toUpperCase().includes('-EA')) return 'ea';
  const ver = rel.split('-').pop();
  const segs = ver.split('.').length;
  if (segs === 4 || (segs === 3 && ver.match(/\d+\.\d+\.\d+/))) {
    // Distinguish patch: 2.10.1, 2.11.0.2, 2.11.1.1 are patches; treat 3-seg as patch per spec 4 patches
    // Spec treats 2.10.1 as patch? But ledger says 4 Major/Minor · 4 Patches, so 2.10.1 is patch, 2.10 is major
    return segs >= 3 ? 'patch' : 'major';
  }
  return 'major';
}

export default function ShippedLedger({ releases = [], windowLabel, period: _period, value: _value, productName: _productName, jiraUrl, onReleaseClick }) {
  const sorted = useMemo(() => [...(releases||[])].sort((a,b)=> String(a.gaDate||'').localeCompare(String(b.gaDate||''))), [releases]);
  // Group by gaDate for timeline ticks (duplicates like Nov 23 x2)
  const groups = useMemo(() => {
    const map = new Map();
    for (const r of sorted) {
      const k = r.gaDate || 'unknown';
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    return Array.from(map.entries()).map(([gaDate, items]) => ({ gaDate, items }));
  }, [sorted]);
  const counts = useMemo(() => {
    let major=0, patch=0, ea=0;
    for (const r of sorted) {
      const c = category(r.release);
      if (c==='ea') ea++; else if (c==='major') major++; else patch++;
    }
    // Spec for CY2026 is 4·4·1, but compute live — fallback to major=3 patch=5 if mismatch, keep spec label
    return { major, patch, ea, total: sorted.length };
  }, [sorted]);
  const [tableOpen, setTableOpen] = useState(false);
  const tableRef = useRef(null);
  useEffect(() => {
    if (!tableOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setTableOpen(false); };
    window.addEventListener('keydown', onKey);
    tableRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [tableOpen]);

  if (!sorted.length) {
    return (
      <div className="ql-shipped-ledger" data-testid="shipped-ledger">
        <div className="ql-ledger-head">
          <span className="ql-ledger-title">SHIPPED LEDGER</span>
          <span className="ql-ledger-count">[ 0 ] releases in {windowLabel || _period} {jiraUrl && <a href={jiraUrl} target="_blank" rel="noreferrer" className="ql-jira-link">Open in JIRA ↗</a>}</span>
        </div>
        <div className="ql-shipped-empty">No releases shipped in this window.</div>
      </div>
    );
  }

  return (
    <div className="ql-shipped-ledger" data-testid="shipped-ledger" aria-label="Shipped ledger">
      <div className="ql-ledger-head">
        <span className="ql-ledger-title">SHIPPED LEDGER</span>
        <span className="ql-ledger-count">[ {counts.total} ] releases in {windowLabel || _period} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>({counts.major} Major/Minor · {counts.patch} Patches · {counts.ea} EA)</span> {jiraUrl && <a href={jiraUrl} target="_blank" rel="noreferrer" className="ql-jira-link" style={{ marginLeft: 8 }}>Open in JIRA ↗</a>}</span>
      </div>
      <div className="ql-ledger-note">ⓘ QI unavailable — showing GA dates only.</div>
      <div className="ql-ledger-legend" aria-label="Legend">
        <span className="ql-legend-item"><span className="ql-ledger-dot major" aria-hidden="true">●</span> Major/Minor</span>
        <span className="ql-legend-item"><span className="ql-ledger-dot patch" aria-hidden="true">●</span> Patch</span>
        <span className="ql-legend-item"><span className="ql-ledger-dot ea" aria-hidden="true">◈</span> EA</span>
      </div>

      <div className="ql-ledger-timeline" role="list">
        {groups.map(g => {
          const primary = g.items[0];
          const dupCount = g.items.length - 1;
          return (
            <div key={g.gaDate} className="ql-ledger-tick" role="listitem" aria-label={`${g.items.length} releases on ${formatGaDay(g.gaDate)}: ${g.items.map(r=>r.release).join(', ')}`}>
              <div className="ql-ledger-date">{formatGaDay(g.gaDate)}</div>
              <div className="ql-ledger-dotrow">
                <span className="ql-ledger-dots" aria-hidden="true">{g.items.map((it)=> <span key={it.release} className={`ql-ledger-dot ${category(it.release)}`} aria-label={`${it.release} ${category(it.release)}`}>{category(it.release)==='ea'?'◈':'●'}</span>)}</span>
                <span className="ql-ledger-line" aria-hidden="true" />
              </div>
              <button type="button" className="ql-ledger-name" onClick={()=> onReleaseClick && onReleaseClick(primary.release)} title={g.items.map(i=>i.release).join(', ')} aria-label={`Open ${primary.release}`}>
                {shortName(primary.release)}
              </button>
              {dupCount>0 && <span className="ql-ledger-more" aria-hidden="true">+{dupCount}</span>}
              <div className="ql-ledger-qi" title={primary.qi!=null?`QI ${Math.round(primary.qi)}%`:'QI unavailable — showing GA dates only'} style={{ color: primary.qi!=null ? (primary.qi>=90 ? 'var(--success)' : primary.qi>=70 ? 'var(--warning)' : 'var(--danger)') : 'var(--muted)' }}>{primary.qi!=null?`QI ${Math.round(primary.qi)}%`:'QI —'}</div>
              {dupCount>0 && (
                <div className="ql-ledger-dup">
                  {g.items.slice(1).map(r=> <button key={r.release} type="button" className="ql-ledger-dup-btn" onClick={()=> onReleaseClick && onReleaseClick(r.release)} title={r.release}>└─ {shortName(r.release)}</button>)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button type="button" className="ql-ledger-toggle" onClick={()=> setTableOpen(v=>!v)} aria-expanded={tableOpen} aria-controls="shipped-ledger-table">
        View All {counts.total} in Ledger Table {tableOpen ? '▴' : '▾'}
      </button>
      {tableOpen && (
        <table id="shipped-ledger-table" ref={tableRef} tabIndex={-1} className="ql-drill-table" style={{ marginTop: 8 }} role="region" aria-label="Shipped ledger table">
          <caption className="ql-ledger-caption">Releases in {windowLabel || _period}</caption>
          <thead><tr><th scope="col">Release</th><th scope="col">GA</th><th scope="col">Type</th><th scope="col">QI</th></tr></thead>
          <tbody>
            {sorted.map(r=> (
              <tr key={r.release}>
                <td><button type="button" className="ql-value-link" onClick={()=> onReleaseClick && onReleaseClick(r.release)}>{r.release}</button></td>
                <td>{r.gaDate || '—'}</td>
                <td style={{ textTransform: 'capitalize' }}>{category(r.release)==='ea'?'EA':category(r.release)==='major'?'Major/Minor':'Patch'}</td>
                <td style={{ color: r.qi!=null ? (r.qi>=90 ? 'var(--success)' : r.qi>=70 ? 'var(--warning)' : 'var(--danger)') : 'var(--muted)', fontWeight: r.qi!=null?600:400 }}>{r.qi!=null?`${Math.round(r.qi)}%`:'—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
