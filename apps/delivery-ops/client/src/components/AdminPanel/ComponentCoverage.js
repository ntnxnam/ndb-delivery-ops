import React from 'react';

const cell = (status) => {
  if (status === true) return { bg: '#d1fae5', label: '✓', title: 'Present' };
  if (status === false) return { bg: '#fee2e2', label: '✗', title: 'Missing' };
  return { bg: '#f3f4f6', label: '?', title: 'No access' };
};

function ComponentCoverage({ coverage, loading, error, onCheck, disabled }) {
  return (
    <div style={{ marginTop: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px', backgroundColor: '#f9fafb' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#374151' }}>Companion component coverage</div>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>
            Warn-only: same component name should exist in companion projects.
          </div>
        </div>
        <button
          type="button"
          onClick={onCheck}
          disabled={disabled || loading}
          style={{
            padding: '5px 12px',
            minHeight: '2rem',
            backgroundColor: disabled || loading ? '#9ca3af' : '#2563eb',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            fontSize: '13px',
            cursor: disabled || loading ? 'default' : 'pointer',
          }}
        >
          {loading ? 'Checking…' : 'Check coverage'}
        </button>
      </div>

      {error && <div role="alert" style={{ fontSize: '12px', color: '#dc2626', marginBottom: '6px' }}>{error}</div>}

      {coverage && (
        <>
          <div style={{ fontSize: '12px', marginBottom: '6px', color: coverage.missingCount ? '#b45309' : '#065f46' }}>
            {coverage.missingCount
              ? `${coverage.missingCount} missing component×project pair(s)`
              : 'All selected components found in companion projects'}
          </div>
          {coverage.projects?.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', fontSize: '11px', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '4px 6px', borderBottom: '1px solid #e5e7eb' }}>Component</th>
                    {coverage.projects.map((p) => (
                      <th key={p} style={{ padding: '4px 6px', borderBottom: '1px solid #e5e7eb' }}>{p}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(coverage.coverage || {}).map(([name, row]) => (
                    <tr key={name}>
                      <td style={{ padding: '4px 6px', borderBottom: '1px solid #f3f4f6' }}>{name}</td>
                      {coverage.projects.map((p) => {
                        const c = cell(row[p]);
                        return (
                          <td
                            key={p}
                            title={c.title}
                            style={{
                              textAlign: 'center',
                              padding: '4px 6px',
                              borderBottom: '1px solid #f3f4f6',
                              backgroundColor: c.bg,
                            }}
                          >
                            {c.label}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {coverage.projects?.length === 0 && (
            <div style={{ fontSize: '12px', color: '#6b7280' }}>
              No companionComponentProjects configured for this team.
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default ComponentCoverage;
