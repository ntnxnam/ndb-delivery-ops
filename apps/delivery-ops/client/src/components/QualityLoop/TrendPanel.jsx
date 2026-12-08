import React from 'react';

function maxY(data) {
  if (!data || !data.length) return 10;
  let mx = 0;
  for (const d of data) {
    mx = Math.max(mx, d.cameIn ?? d.leaked ?? 0, d.fixedShipped ?? 0);
  }
  return Math.max(10, Math.ceil(mx * 1.2));
}

export default function TrendPanel({ trend, burndown, windowLabel, gaMarkers, onReleaseClick, selectedRelease }) {
  const isBurndown = Array.isArray(burndown) && burndown.length > 0;
  const data = isBurndown ? burndown : (trend || []);
  const title = isBurndown
    ? `Burn-down from GA · ${selectedRelease || ''}`
    : 'CFD + CFI: came in vs fixed and shipped, per month';

  // summary line: Open backlog N, down/up D in 12 months. GA: …
  let summary = '';
  let caption = '';
  if (!isBurndown && data.length) {
    const last = data[data.length - 1];
    const first = data[0];
    const backlog = last?.outstanding ?? 0;
    const firstBacklog = first?.outstanding ?? backlog;
    const delta = backlog - firstBacklog;
    const dir = delta < 0 ? 'down' : delta > 0 ? 'up' : 'flat';
    const gaList = (gaMarkers || []).map(g => `${g.release} (${monthShort(g.month)})`).join(', ');
    summary = `Open backlog ${backlog}${delta !== 0 ? `, ${dir} ${Math.abs(delta)} in ${data.length} months` : ''}. GA: ${gaList || '—'}`;
    caption = `Units: ticket count · Window: ${windowLabel || ''} · Source: JIRA CFD/CFI KPIs`;
  } else if (isBurndown && data.length) {
    const last = data[data.length - 1];
    const first = data[0];
    const open = last?.open ?? 0;
    summary = `Open ${open} · from ${first?.month || ''} to ${last?.month || ''}`;
    caption = `Monthly cohort tickets leaked vs fixes shipped · Burn-down since GA`;
  }

  const yMax = maxY(data);

  return (
    <div>
      <h3 className="ql-panel-title">{title}</h3>
      {summary && <div className="ql-panel-summary">{summary}</div>}
      <div className="ql-trend-legend" aria-label="Legend">
        <span className="ql-legend-item"><span className="ql-legend-swatch camein" aria-hidden="true" /> {isBurndown ? 'Leaked' : 'Came in'}</span>
        <span className="ql-legend-item"><span className="ql-legend-swatch fixed" aria-hidden="true" /> Fixed & shipped</span>
        <span className="ql-legend-item"><span className="ql-legend-swatch ga" aria-hidden="true" /> GA</span>
      </div>
      <div className="ql-trend-chart" role="img" aria-label={title}>
        {data && data.length > 0 ? (
          <div className="ql-trend-bars">
            {data.map((d) => {
              const came = d.cameIn ?? d.leaked ?? 0;
              const fixed = d.fixedShipped ?? 0;
              const cameH = yMax ? Math.round((came / yMax) * 100) : 0;
              const fixedH = yMax ? Math.round((fixed / yMax) * 100) : 0;
              const gaForMonth = (gaMarkers || []).filter(g => g.month === d.month);
              const isGaMonth = gaForMonth.length > 0;
              const gaTitle = gaForMonth.map(g => g.release).join(', ');
              return (
                <div key={d.month} className="ql-trend-month">
                  <div className="ql-trend-bar-stack" aria-hidden="true">
                    <div className="ql-bar camein" title={`Came in ${came}${d.jiraUrl ? ' — click Open in JIRA below' : ''}`} style={{ height: `${Math.max(2, cameH)}%` }} />
                    <div className="ql-bar fixed" title={`Fixed ${fixed}`} style={{ height: `${Math.max(2, fixedH)}%` }} />
                  </div>
                  <div className="ql-trend-xlabel">
                    <span className="ql-trend-label" title={d.month}>{isGaMonth && gaForMonth[0]?.gaDate ? gaDateShort(gaForMonth[0].gaDate) : monthShort(d.month)}</span>
                    <span className="ql-trend-ga" aria-hidden={!isGaMonth} title={gaTitle ? `${gaTitle} · ${gaForMonth[0]?.gaDate || d.month}` : undefined}>{isGaMonth ? 'GA' : ''}</span>
                  </div>
                  {d.jiraUrl && (
                    <a href={d.jiraUrl} target="_blank" rel="noreferrer" className="ql-jira-link" style={{ fontSize: 9 }} onClick={(e) => e.stopPropagation()}>
                      Open in JIRA ↗
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, color: 'var(--muted)', fontSize: 'var(--fs-small)' }}>No trend data</div>
        )}
      </div>
      <div className="ql-trend-caption">{caption}</div>
      {gaMarkers && gaMarkers.length > 0 && (
        <div className="ql-ga-markers">
          {gaMarkers.map((g) => (
            <button
              key={`${g.release}-${g.month}`}
              type="button"
              className={`ql-ga-marker ${selectedRelease === g.release ? 'active' : ''}`}
              onClick={() => onReleaseClick && onReleaseClick(g.release)}
              aria-pressed={selectedRelease === g.release}
              title={`Re-scope to ${g.release}`}
            >
              {g.release} · {monthShort(g.month)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function monthShort(ym) {
  if (!ym || !ym.includes('-')) return ym || '';
  const [y, m] = ym.split('-');
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const idx = Number(m) - 1;
  return `${names[idx] || m} ${String(y).slice(2)}`;
}
function gaDateShort(iso) {
  if (!iso || !iso.includes('-')) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${names[Number(m[2])-1]} ${m[3]}`;
  }
  return iso;
}
