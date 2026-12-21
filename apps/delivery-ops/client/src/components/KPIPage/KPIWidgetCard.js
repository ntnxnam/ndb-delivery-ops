import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { usePublicConfig } from '../../contexts/PublicConfigContext';
import { CARD_STYLES, LIST_PAGE_SIZE } from './constants';

export { CARD_STYLES } from './constants';

export function KPIWidgetCard({ kpi, data, onRefresh, isRefreshing }) {
  const { jiraBaseUrl: publicJiraBaseUrl } = usePublicConfig();
  const isSuperImportant = kpi.isSuperImportant === true;
  const displayType = kpi.displayType === 'list' ? 'list' : 'count';
  const [listPage, setListPage] = useState(1);
  const jiraBase = publicJiraBaseUrl || '';
  const err = data && data.error;
  const hasData = data && !data.error;
  const loading = isRefreshing;
  const noDataYet = data === undefined && !isRefreshing;
  // Prefer combined JQL (team base + KPI query) for link so JIRA opens the same query as the widget count
  const combinedJql = data && data.combinedJql;
  const jiraSearchUrl = combinedJql
    ? `${jiraBase}/issues/?jql=${encodeURIComponent(combinedJql)}`
    : null;
  const isOnCallsKpi = /oncalls?/i.test(kpi?.name || '');
  const isCfdCfiKpi = /CFD|CFI/i.test(kpi?.name || '') && !isOnCallsKpi;
  const deepLink = isOnCallsKpi ? '/oncalls' : isCfdCfiKpi ? `/cfdcfi?kpi=${encodeURIComponent(kpi?.id || '')}` : null;

  const issues = hasData && displayType === 'list' && data.issues ? data.issues : [];
  const totalCount = hasData && displayType === 'list' && data.total != null ? data.total : issues.length;
  const totalListPages = Math.max(1, Math.ceil(issues.length / LIST_PAGE_SIZE));
  const safeListPage = Math.min(listPage, totalListPages);
  const pageStart = (safeListPage - 1) * LIST_PAGE_SIZE;
  const pageIssues = issues.slice(pageStart, pageStart + LIST_PAGE_SIZE);
  useEffect(() => {
    if (displayType === 'list' && hasData) setListPage((p) => Math.min(p, totalListPages));
  }, [displayType, hasData, totalListPages]);

  return (
    <div style={isSuperImportant ? { ...CARD_STYLES.card, borderColor: '#ff9800', borderWidth: '2px', boxShadow: '0 4px 14px rgba(255,152,0,0.18)' } : CARD_STYLES.card}>
      <div style={CARD_STYLES.cardHeader}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, flexWrap: 'wrap' }}>"

          {deepLink ? (
            <Link
              to={deepLink}
              title={isOnCallsKpi ? 'Open OnCalls info page' : 'Open CFD/CFI pulse page'}
              style={{ color: '#0d6efd', textDecoration: 'none', fontWeight: 600 }}
            >
              {kpi.name}
            </Link>
          ) : jiraSearchUrl ? (
            <a
              href={jiraSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open query in JIRA (team base + KPI filter)"
              style={{ color: '#0d6efd', textDecoration: 'none', fontWeight: 600 }}
            >
              {kpi.name}
            </a>
          ) : (
            <span>{kpi.name}</span>
          )}
        </span>
        {isSuperImportant && (
          <span
            title="Super-important — E-W projects in release (labels ndb-ew / global-ew / nutanix-ew)"
            style={{
              fontSize: '0.65rem',
              fontWeight: 700,
              color: '#e65100',
              background: '#fff3e0',
              border: '1px solid #ffcc80',
              borderRadius: '999px',
              padding: '0.1rem 0.4rem',
              whiteSpace: 'nowrap',
              letterSpacing: '0.02em',
            }}
          >
            🔶 Super-important
          </span>
        )}
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>"

          {deepLink && (
            <Link
              to={deepLink}
              title={isOnCallsKpi ? 'OnCalls info page' : 'CFD/CFI pulse page'}
              style={{ fontSize: '0.7rem', color: '#0f766e', textDecoration: 'none' }}
            >
              Info
            </Link>
          )}
          {jiraSearchUrl && (
            <a
              href={jiraSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in JIRA"
              style={{ fontSize: '0.7rem', color: '#6c757d', textDecoration: 'none' }}
            >
              JIRA
            </a>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={() => onRefresh(kpi.id)}
              disabled={isRefreshing}
              title="Refresh this widget"
              style={{
                padding: '0.15rem 0.4rem',
                fontSize: '0.7rem',
                background: '#fff',
                color: '#495057',
                border: '1px solid #ced4da',
                borderRadius: '4px',
                cursor: isRefreshing ? 'not-allowed' : 'pointer'
              }}
            >
              {isRefreshing ? '…' : 'Refresh'}
            </button>
          )}
        </span>
      </div>
      <div style={CARD_STYLES.cardBody}>
        {loading && <div style={CARD_STYLES.loading}>Loading…</div>}
        {noDataYet && <div style={{ ...CARD_STYLES.loading, color: '#6c757d' }}>No data — click Load widgets to load</div>}
        {err && !noDataYet && <div style={CARD_STYLES.error}>{err}</div>}
        {hasData && displayType === 'count' && (
          <div style={CARD_STYLES.countBig}>{data.total != null ? data.total : 0}</div>
        )}
        {hasData && displayType === 'list' && (
          <>
            <div style={{ marginBottom: '0.5rem', fontSize: '0.8rem', color: '#6c757d' }}>
              {issues.length === 0
                ? '0 issues'
                : totalCount <= LIST_PAGE_SIZE
                  ? `${totalCount} of ${totalCount}`
                  : `Showing ${pageStart + 1}-${pageStart + pageIssues.length} of ${totalCount}`}
            </div>
            {issues.length === 0 ? (
              <div style={CARD_STYLES.loading}>No issues</div>
            ) : (
              <>
                <div style={{ overflowX: 'auto', margin: '0 -0.25rem', minWidth: 0 }}>
                  <table style={CARD_STYLES.table}>
                    <thead>
                      <tr>
                        <th style={CARD_STYLES.th}>Key</th>
                        <th style={CARD_STYLES.th}>Summary</th>
                        <th style={CARD_STYLES.th}>Priority</th>
                        <th style={CARD_STYLES.th}>Assignee</th>
                        <th style={CARD_STYLES.th}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageIssues.map((row, i) => (
                        <tr key={row.key || i}>
                          <td style={CARD_STYLES.td}>
                            <a href={`${jiraBase}/browse/${row.key}`} target="_blank" rel="noopener noreferrer" style={CARD_STYLES.keyLink}>
                              {row.key}
                            </a>
                          </td>
                          <td style={CARD_STYLES.td}>{row.summary || '—'}</td>
                          <td style={CARD_STYLES.td}>{row.priority || '—'}</td>
                          <td style={CARD_STYLES.td}>{row.assignee || '—'}</td>
                          <td style={CARD_STYLES.td}>{row.status || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalListPages > 1 && (
                  <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem' }}>
                    <span style={{ fontSize: '0.75rem', color: '#6c757d' }}>
                      Page {safeListPage} of {totalListPages}
                    </span>
                    <span style={{ display: 'flex', gap: '0.25rem' }}>
                      <button
                        type="button"
                        onClick={() => setListPage((p) => Math.max(1, p - 1))}
                        disabled={safeListPage <= 1}
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', border: '1px solid #dee2e6', borderRadius: '4px', background: '#fff', cursor: safeListPage <= 1 ? 'not-allowed' : 'pointer', opacity: safeListPage <= 1 ? 0.6 : 1 }}
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        onClick={() => setListPage((p) => Math.min(totalListPages, p + 1))}
                        disabled={safeListPage >= totalListPages}
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', border: '1px solid #dee2e6', borderRadius: '4px', background: '#fff', cursor: safeListPage >= totalListPages ? 'not-allowed' : 'pointer', opacity: safeListPage >= totalListPages ? 0.6 : 1 }}
                      >
                        Next
                      </button>
                    </span>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default KPIWidgetCard;
