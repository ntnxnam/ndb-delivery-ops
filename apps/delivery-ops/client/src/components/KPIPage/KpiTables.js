import React from 'react';

export function KpiTables({ kpis, isAdmin, reorderingId, deleting, handleReorder, handleEdit, handleDelete }) {
  const standardKpis = kpis.filter((k) => k.locked);
  const teamKpis = kpis.filter((k) => !k.locked);
  const renderRows = (list) => list.map((k, index) => (
    <tr key={k.id} style={{ borderBottom: '1px solid #eee', ...(k.locked ? { background: '#f1f3f5', opacity: 0.85 } : {}) }}>
      {isAdmin && (
        <td style={{ padding: '0.6rem 0.75rem', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
          {k.locked ? (
            <span style={{ fontSize: '0.65rem', color: '#adb5bd' }} title="Standard KPI order is fixed">—</span>
          ) : (
            <>
              <button type="button" onClick={() => handleReorder(k.id, 'up')} disabled={index === 0 || reorderingId === k.id} title="Move up" style={{ padding: '2px 6px', fontSize: '0.7rem', marginRight: '2px', border: '1px solid #dee2e6', borderRadius: '4px', background: '#fff', cursor: index === 0 || reorderingId === k.id ? 'not-allowed' : 'pointer', opacity: index === 0 ? 0.5 : 1 }}>↑</button>
              <button type="button" onClick={() => handleReorder(k.id, 'down')} disabled={index === kpis.length - 1 || reorderingId === k.id} title="Move down" style={{ padding: '2px 6px', fontSize: '0.7rem', border: '1px solid #dee2e6', borderRadius: '4px', background: '#fff', cursor: index === kpis.length - 1 || reorderingId === k.id ? 'not-allowed' : 'pointer', opacity: index === kpis.length - 1 ? 0.5 : 1 }}>↓</button>
            </>
          )}
        </td>
      )}
      <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.875rem', ...(k.locked ? { color: '#868e96' } : {}) }}>{k.name}{k.locked && <span title="Company-standard — same JQL for every team, not editable. Team scope comes from team.baseFilter." style={{ marginLeft: '0.35rem', fontSize: '0.7rem', color: '#495057', border: '1px solid #adb5bd', borderRadius: '999px', padding: '0.1rem 0.4rem', background: '#e9ecef' }}>⛔ blocked — standard</span>}</td>
      <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.875rem', wordBreak: 'break-all', ...(k.locked ? { color: '#868e96', background: '#e9ecef' } : {}) }}>{k.baseQuery}</td>
      <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.875rem', ...(k.locked ? { color: '#868e96' } : {}) }}>{k.displayType === 'list' ? 'List' : 'Count'}</td>
      {isAdmin && (
        <td style={{ padding: '0.6rem 0.75rem', whiteSpace: 'nowrap' }}>
          {k.locked ? (
            <span style={{ fontSize: '0.7rem', color: '#868e96', background: '#e9ecef', border: '1px solid #ced4da', borderRadius: '4px', padding: '0.2rem 0.4rem' }} title="Standard KPI — JQL is fixed company-wide">⛔ Blocked</span>
          ) : (
            <>
              <button type="button" onClick={() => handleEdit(k)} style={{ padding: '4px 10px', fontSize: '0.75rem', marginRight: '6px', color: '#0d6efd', background: 'transparent', border: '1px solid #0d6efd', borderRadius: '6px', cursor: 'pointer' }}>Edit</button>
              <button type="button" onClick={() => handleDelete(k)} disabled={deleting === k.id} style={{ padding: '4px 10px', fontSize: '0.75rem', color: '#dc3545', background: 'transparent', border: '1px solid #dc3545', borderRadius: '6px', cursor: deleting === k.id ? 'not-allowed' : 'pointer' }}>{deleting === k.id ? '…' : 'Remove'}</button>
            </>
          )}
        </td>
      )}
    </tr>
  ));
  const renderTable = (list, title) => (
    <>
      <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem', fontWeight: 700, color: title === 'Standard' ? '#495057' : '#212529' }}>{title} <span style={{ fontWeight: 400, color: '#6c757d', fontSize: '0.75rem' }}>({list.length})</span>{title === 'Standard' && <span style={{ marginLeft: '0.5rem', fontSize: '0.65rem', background: '#e9ecef', border: '1px solid #ced4da', borderRadius: '999px', padding: '0.15rem 0.4rem', color: '#868e96' }}>⛔ blocked — read-only</span>}</h4>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', borderRadius: '8px', overflow: 'hidden' }}>
        <thead><tr style={{ background: title === 'Standard' ? '#e9ecef' : '#f8f9fa', borderBottom: '2px solid #dee2e6' }}>{isAdmin && <th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.875rem', width: '40px' }}>Order</th>}<th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.875rem' }}>KPI</th><th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.875rem' }}>Base Query</th><th style={{ textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.875rem' }}>Widget</th>{isAdmin && <th style={{ width: 200, padding: '0.6rem 0.75rem', fontSize: '0.875rem' }} />}</tr></thead>
        <tbody>{list.length === 0 ? (<tr><td colSpan={isAdmin ? 5 : 3} style={{ padding: '1.25rem', color: '#6c757d', fontSize: '0.875rem' }}>{title === 'Standard' ? 'No standard KPIs.' : (isAdmin ? 'No team KPIs. Add one below.' : 'No team KPIs.')}</td></tr>) : renderRows(list)}</tbody>
      </table>
    </>
  );
  return (<>{renderTable(standardKpis, 'Standard')}{renderTable(teamKpis, 'Team Specific')}</>);
}
export default KpiTables;
