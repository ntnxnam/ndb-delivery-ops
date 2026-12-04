import React, { useMemo, useState } from 'react';

function formatGaDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${names[d.getMonth()]} ${d.getFullYear()}`;
}

function qiDisplay(qi) {
  if (qi == null || qi === '' || Number.isNaN(Number(qi))) return 'N/A';
  const n = Number(qi);
  if (Number.isNaN(n)) return String(qi);
  return `${Math.round(n)}%`;
}

function periodLabel(period, value, windowLabel) {
  if (windowLabel) return windowLabel;
  if (period === 'overall') return 'Overall';
  if (!value) return period || 'Overall';
  // FY and CY already human readable; month gets long label elsewhere
  return String(value).replace(/^FY/i, 'FY ');
}

/**
 * ShippedHeroCard — Quality Loop hero card for Shipped releases.
 * Shows count of NDB* releases shipped in timeframe and for each release
 * what was the QI when we shipped.
 *
 * Minimal-architecture: renders only, no fetch. Data comes from parent
 * via `data` (the merged quality-loop payload). QI is `releases[].qi`
 * or `stages[shipped].breakdown.releases[].qi` populated from tcmsService.
 * If TCMS unavailable, qi is null -> shown as N/A.
 *
 * Props: period, value, data, onReleaseClick?, selectedRelease?
 */
export default function ShippedHeroCard({ period, value, data, onReleaseClick, selectedRelease }) {
  const windowLabel = data?.window?.label || periodLabel(period, value, null);

  const shippedStage = useMemo(() => {
    if (!data?.stages) return null;
    return data.stages.find(s => s.id === 'shipped') || null;
  }, [data]);

  // Prefer shipped breakdown releases (canonical shipped filter: GA in window <= today),
  // fallback to data.releases (cohort cards) which also are shipped-only.
  const releases = useMemo(() => {
    const fromBreakdown = shippedStage?.breakdown?.releases;
    if (Array.isArray(fromBreakdown) && fromBreakdown.length) {
      return fromBreakdown.map(r => ({
        release: r.release,
        gaDate: r.gaDate,
        qi: r.qi,
      }));
    }
    const list = Array.isArray(data?.releases) ? data.releases : [];
    // releases are already filtered to shipped in window by backend; keep as-is
    // Ensure CY/FY window correctness is handled server-side via resolvePeriodWindow.
    return list.map(r => ({
      release: r.release,
      gaDate: r.gaDate,
      qi: r.qi,
    }));
  }, [shippedStage, data]);

  const count = shippedStage?.value ?? releases.length;

  const productName = useMemo(() => {
    if (data?.config?.productDisplayName) return data.config.productDisplayName;
    if (data?.window?.productDisplayName) return data.window.productDisplayName;
    const first = releases[0]?.release || data?.releases?.[0]?.release || '';
    if (first && first.includes('-')) return first.split('-')[0];
    return null;
  }, [data, releases]);

  const hasReleases = releases.length > 0;
  // Show count + QI per release (user wants number + QI for each)
  const sorted = useMemo(() => [...releases].sort((a, b) => String(b.gaDate || '').localeCompare(String(a.gaDate || ''))), [releases]);
  const [expanded, setExpanded] = useState(false);
  const CAP = 4;
  const visible = expanded ? sorted : sorted.slice(0, CAP);
  const hiddenCount = Math.max(0, sorted.length - CAP);

  return (
    <div className="ql-shipped" data-testid="shipped-hero-card" aria-label="Shipped releases">
      <div className="ql-shipped-head">
        <h3 className="ql-panel-title">Shipped</h3>
        <span className="ql-shipped-window">{windowLabel}{productName ? ` · ${productName}` : ''}</span>
      </div>
      <div className="ql-shipped-count-row">
        <span className="ql-shipped-count" data-testid="shipped-count">{count}</span>
        <span className="ql-shipped-count-label">{count === 1 ? 'release shipped' : 'releases shipped'}</span>
        <span className="ql-shipped-subline">GA in window · shipped stage</span>
      </div>

      {!hasReleases ? (
        <div className="ql-shipped-empty">No releases shipped in this window.</div>
      ) : (
        <>
          <ul className="ql-shipped-list" aria-label="Shipped releases with QI at ship">
            {visible.map((r) => {
              const active = selectedRelease === r.release;
              const qi = r.qi;
              const qiText = qiDisplay(qi);
              const isNA = qi == null;
              return (
                <li key={r.release} className={`ql-shipped-item ${active ? 'active' : ''}`}>
                  <button
                    type="button"
                    className="ql-shipped-item-btn"
                    onClick={() => onReleaseClick && onReleaseClick(r.release)}
                    aria-pressed={active}
                    aria-label={`${r.release} GA ${formatGaDate(r.gaDate)} QI ${qiText}`}
                  >
                    <span className="ql-shipped-name">{r.release}</span>
                    <span className="ql-shipped-ga">GA {formatGaDate(r.gaDate)}</span>
                    <span className={`ql-shipped-qi ${isNA ? 'na' : ''}`} title={isNA ? 'TCMS unavailable — QI not recorded' : `QI at ship: ${qiText}`}>
                      QI {qiText}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hiddenCount > 0 && (
            <button type="button" className="ql-btn-ghost" onClick={() => setExpanded(v => !v)} aria-expanded={expanded} style={{ marginTop: 8, fontSize: 12 }}>
              {expanded ? `Show less` : `Show +${hiddenCount} more`}
            </button>
          )}
        </>
      )}

      <div className="ql-shipped-footnote">
        QI at ship from TCMS Quality Index at GA date; N/A when TCMS unavailable. Window: {data?.window?.start || '—'} → {data?.window?.end || '—'} · period: {period}{value ? ` ${value}` : ''}.
      </div>
    </div>
  );
}
