import React from 'react';

/**
 * Deferred -> Fixed comparison matrix.
 * Rows = Deferred in release (2.8, 2.9 ...). Cols = Fixed in (2.9, 2.10 ... Pending).
 * Cell = count of issues. Clickable drill.
 */
export function DeferredMatrix({ matrix, onCellClick }) {
  if (!matrix?.rows?.length || !matrix?.cols?.length) {
    return (
      <div className="di-card di-matrix-card di-matrix-empty-state">
        <h3 className="di-chart-title">Deferred in → Fixed in</h3>
        <p className="di-chart-sub">Matrix maps where deferred bugs landed. No matrix data for current filter.</p>
      </div>
    );
  }
  const { cols, rows } = matrix;

  // Compute column totals for footer (sum across rows using counts)
  const colTotals = {};
  cols.forEach((c) => { colTotals[c] = 0; });
  rows.forEach((row) => {
    cols.forEach((c) => { colTotals[c] += row.counts[c] ?? 0; });
  });
  const grandTotal = rows.reduce((s, r) => s + (r.total || 0), 0);

  return (
    <div className="di-card di-matrix-card" data-testid="deferred-matrix">
      <div className="di-matrix-head">
        <div>
          <h3 className="di-chart-title">Deferred in → Fixed in</h3>
          <p className="di-chart-sub">Rows = release bugs were deferred from. Columns = release they got fixed in. Pending = still open. Click a count to drill.</p>
        </div>
        <span className="di-matrix-badge" title="Total deferred across filtered releases">{grandTotal} deferred</span>
      </div>
      <div className="di-matrix-wrap" role="region" aria-label="Deferred to Fixed matrix" tabIndex={0}>
        <table className="di-matrix">
          <thead>
            <tr>
              <th scope="col" className="di-matrix-corner">Deferred in \ Fixed in</th>
              {cols.map((c) => (
                <th key={c} scope="col" className={c === 'Pending' ? 'di-matrix-col-pending' : ''}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.deferredIn}>
                <th scope="row" className="di-matrix-rowhead">
                  {row.deferredIn} <span className="di-matrix-total">({row.total})</span>
                </th>
                {cols.map((col) => {
                  const v = row.counts[col] ?? 0;
                  const jql = row.jqls?.[col] || row.jql;
                  const empty = v === 0;
                  return (
                    <td key={col} className={empty ? 'di-matrix-empty' : 'di-matrix-cell'}>
                      {empty ? (
                        <span aria-hidden="true">—</span>
                      ) : (
                        <button
                          type="button"
                          className="di-matrix-btn"
                          onClick={() => onCellClick && onCellClick(row.deferredIn, col, v, jql)}
                          aria-label={`${row.deferredIn} deferred, fixed in ${col}: ${v}`}
                          title={`${row.deferredIn} → ${col}: ${v}  — click to view`}
                        >
                          {v}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="di-matrix-foot">
              <th scope="row">Total</th>
              {cols.map((c) => (
                <td key={c} className={colTotals[c] ? 'di-matrix-foot-has' : 'di-matrix-empty'}>{colTotals[c] || '—'}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="di-matrix-legend">Cell JQL respects “Open in JIRA” per cell / row drill. Filter chips above scope both heroes and matrix.</p>
    </div>
  );
}

export default DeferredMatrix;
