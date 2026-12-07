import React from 'react';

function monthLong(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${names[d.getMonth()]} ${d.getFullYear()}`;
}

export default function CohortStrip({ releases, selectedRelease, onReleaseClick }) {
  const list = Array.isArray(releases) ? releases.slice(-12).reverse() : [];
  // Show most recent first? Spec: cohort cards: name, GA Mon YYYY · QI n%, fixed-share bar, line
  // Keep order by GA descending for readability
  const sorted = [...list].sort((a,b) => (b.gaDate||'').localeCompare(a.gaDate||''));

  return (
    <div>
      <h3 className="ql-panel-title">Release cohorts</h3>
      <div className="ql-panel-summary">QI at ship, what leaked to the field, how much is fixed and shipped</div>
      <div className="ql-cohorts">
        {sorted.length === 0 && <div style={{ fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>No releases</div>}
        {sorted.map((r) => {
          const pct = r.leaked ? Math.round((r.fixedShipped / r.leaked) * 100) : 0;
          const active = selectedRelease === r.release;
          return (
            <div
              key={r.release}
              role="button"
              tabIndex={0}
              className={`ql-cohort-card ${active ? 'active' : ''}`}
              onClick={() => onReleaseClick && onReleaseClick(r.release)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onReleaseClick && onReleaseClick(r.release); } }}
              aria-pressed={active}
            >
              <div className="ql-cohort-head">
                <span className="ql-cohort-name">{r.release}</span>
                <span className="ql-cohort-meta">GA {r.gaDate ? monthLong(r.gaDate) : '—'} · QI {r.qi != null ? `${r.qi}%` : '—'}</span>
              </div>
              <div className="ql-usage-bar" aria-hidden="true">
                <div className="ql-usage-fill" style={{ width: `${Math.min(100, pct)}%` }} />
                <div className="ql-usage-remain" />
              </div>
              <div className="ql-cohort-line">
                {r.leaked} leaked · {r.fixedShipped} fixed ({pct}%)
                {r.fixedIn && r.fixedIn.length ? (
                  <>
                    {' · in '}
                    {r.fixedIn.map((f, idx) => (
                      <span key={f.fixRelease}>
                        {idx > 0 ? ', ' : ''}
                        {f.fixRelease} ({f.count})
                        {f.jiraUrl && (
                          <>
                            {' '}
                            <a
                              href={f.jiraUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="ql-jira-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Open in JIRA ↗
                            </a>
                          </>
                        )}
                      </span>
                    ))}
                  </>
                ) : r.fixedShipped ? null : ' · not yet'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
