import React from 'react';

/**
 * Deferred -> Fixed comparison matrix.
 * Rows = Deferred in release (2.8, 2.9 ...). Cols = Fixed in (2.9, 2.10 ...).
 * Cell = two chips: Closed (dev done) vs Pending QA (Resolved, QA pending).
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

  // Compute column totals for footer (sum across rows)
  const colTotals = {};
  cols.forEach((c) => { colTotals[c] = c === 'Total' ? { total: 0 } : { closed: 0, pendingQA: 0, devPending: 0 }; });
  rows.forEach((row) => {
    cols.forEach((c) => {
      const v = row.counts[c];
      if (c === 'Total') {
        colTotals[c].total += v?.total ?? row.total ?? 0;
        return;
      }
      if (v && typeof v === 'object') {
        colTotals[c].closed += v.closed ?? 0;
        colTotals[c].pendingQA += v.pendingQA ?? v.pending ?? 0;
        colTotals[c].devPending += v.devPending ?? 0;
      } else {
        colTotals[c].closed += v ?? 0;
      }
    });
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
                <th key={c} scope="col">{c}</th>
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
                  const raw = row.counts[col];
                  const closed = typeof raw === 'object' ? (raw.closed ?? 0) : (raw ?? 0);
                  const pendingQA = typeof raw === 'object' ? (raw.pendingQA ?? raw.pending ?? 0) : 0;
                  const devPending = typeof raw === 'object' ? (raw.devPending ?? 0) : 0;
                  const isTotal = col === 'Total';
                  const jqls = row.jqls?.[col];
                  const closedJql = jqls?.closed || jqls || row.jql;
                  const pendingQAJql = jqls?.pendingQA || jqls?.pending || jqls || row.jql;
                  const devPendingJql = jqls?.devPending || jqls || row.jql;
                  const totalJql = jqls?.total || jqls || row.jql;
                  const empty = isTotal ? (closed === 0 && pendingQA === 0 && devPending === 0 && (raw?.total ?? 0) === 0) : (closed === 0 && pendingQA === 0 && devPending === 0);
                  if (isTotal) {
                    const total = raw?.total ?? row.total ?? 0;
                    return (
                      <td key={col} className="di-matrix-cell di-matrix-total-cell">
                        <span className="di-matrix-chips">
                          {closed > 0 && <button type="button" className="di-chip di-chip-closed" onClick={() => onCellClick && onCellClick(row.deferredIn, col, closed, closedJql)} aria-label={`${row.deferredIn} total closed: ${closed}`} title={`${row.deferredIn} total closed: ${closed}`}>{closed} closed</button>}
                          {pendingQA > 0 && <button type="button" className="di-chip di-chip-pending-qa" onClick={() => onCellClick && onCellClick(row.deferredIn, col, pendingQA, pendingQAJql)} aria-label={`${row.deferredIn} total pending QA: ${pendingQA}`} title={`${row.deferredIn} total pending QA: ${pendingQA}`}>{pendingQA} pending QA</button>}
                          {devPending > 0 && <button type="button" className="di-chip di-chip-dev-pending" onClick={() => onCellClick && onCellClick(row.deferredIn, col, devPending, devPendingJql)} aria-label={`${row.deferredIn} total dev pending: ${devPending}`} title={`${row.deferredIn} total dev pending: ${devPending}`}>{devPending} dev pending</button>}
                          {closed === 0 && pendingQA === 0 && devPending === 0 && <button type="button" className="di-chip di-chip-total" onClick={() => onCellClick && onCellClick(row.deferredIn, col, total, totalJql)} aria-label={`${row.deferredIn} total deferred: ${total}`} title={`${row.deferredIn} total: ${total} — issuetype in (Bug, Improvement) ORDER BY priority DESC`}>{total} total</button>}
                        </span>
                      </td>
                    );
                  }
                  return (
                    <td key={col} className={empty ? 'di-matrix-empty' : 'di-matrix-cell'}>
                      {empty ? (
                        <span aria-hidden="true">—</span>
                      ) : (
                        <span className="di-matrix-chips">
                          {closed > 0 && (
                            <button
                              type="button"
                              className="di-chip di-chip-closed"
                              onClick={() => onCellClick && onCellClick(row.deferredIn, col, closed, closedJql)}
                              aria-label={`${row.deferredIn} deferred, closed in ${col}: ${closed}`}
                              title={`${row.deferredIn} → ${col} closed: ${closed} — click to view`}
                            >
                              {closed} closed
                            </button>
                          )}
                          {pendingQA > 0 && (
                            <button
                              type="button"
                              className="di-chip di-chip-pending-qa"
                              onClick={() => onCellClick && onCellClick(row.deferredIn, col, pendingQA, pendingQAJql)}
                              aria-label={`${row.deferredIn} deferred, pending QA for ${col}: ${pendingQA}`}
                              title={`${row.deferredIn} → ${col} pending QA: ${pendingQA} — click to view`}
                            >
                              {pendingQA} pending QA
                            </button>
                          )}
                          {devPending > 0 && (
                            <button
                              type="button"
                              className="di-chip di-chip-dev-pending"
                              onClick={() => onCellClick && onCellClick(row.deferredIn, col, devPending, devPendingJql)}
                              aria-label={`${row.deferredIn} deferred, dev pending for ${col}: ${devPending}`}
                              title={`${row.deferredIn} → ${col} dev pending: ${devPending} — click to view`}
                            >
                              {devPending} dev pending
                            </button>
                          )}
                        </span>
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
              {cols.map((c) => {
                const t = colTotals[c];
                const total = typeof t === 'object' ? (t.closed ?? 0) + (t.pendingQA ?? t.pending ?? 0) + (t.devPending ?? 0) + (t.total ?? 0) : (t ?? 0);
                const has = total > 0;
                return (
                  <td key={c} className={has ? 'di-matrix-foot-has' : 'di-matrix-empty'}>
                    {has ? (
                      <span className="di-matrix-chips">
                        {t.closed > 0 && <span className="di-chip di-chip-closed">{t.closed} closed</span>}
                        {(t.pendingQA ?? t.pending) > 0 && <span className="di-chip di-chip-pending-qa">{t.pendingQA ?? t.pending} pending QA</span>}
                        {t.devPending > 0 && <span className="di-chip di-chip-dev-pending">{t.devPending} dev pending</span>}
                        {t.total > 0 && <span className="di-chip di-chip-total">{t.total} total</span>}
                      </span>
                    ) : '—'}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="di-matrix-legend">Cell JQL respects “Open in JIRA” per cell / row drill. Filter chips above scope both heroes and matrix.</p>
    </div>
  );
}

export default DeferredMatrix;
