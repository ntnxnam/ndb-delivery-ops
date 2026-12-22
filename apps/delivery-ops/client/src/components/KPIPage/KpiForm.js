import React from 'react';
export function KpiForm({ addName, setAddName, addQuery, setAddQuery, addDisplayType, setAddDisplayType, editingKpiId, saving, handleAddOrUpdate, handleCancelEdit }) {
  return (
    <form onSubmit={handleAddOrUpdate} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end', marginBottom: '2rem' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.875rem' }}>KPI name<input type="text" value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="e.g. CFDs" style={{ padding: '0.5rem 0.6rem', minWidth: '120px', border: '1px solid #ced4da', borderRadius: '6px' }} /></label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.875rem', flex: '1 1 200px' }}>Base query<input type="text" value={addQuery} onChange={(e) => setAddQuery(e.target.value)} placeholder="e.g. filter=142539" style={{ padding: '0.5rem 0.6rem', width: '100%', border: '1px solid #ced4da', borderRadius: '6px' }} /></label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.875rem' }}>Widget display<select value={addDisplayType} onChange={(e) => setAddDisplayType(e.target.value)} style={{ padding: '0.5rem 0.6rem', minWidth: '100px', border: '1px solid #ced4da', borderRadius: '6px' }}><option value="count">Count</option><option value="list">List</option></select></label>
      <button type="submit" disabled={saving || !addName.trim() || !addQuery.trim()} style={{ padding: '0.5rem 1.25rem', background: '#0d6efd', color: '#fff', border: 'none', borderRadius: '6px', cursor: saving ? 'not-allowed' : 'pointer', fontSize: '0.875rem', fontWeight: 500 }}>{saving ? (editingKpiId ? 'Updating…' : 'Adding…') : (editingKpiId ? 'Update KPI' : 'Add KPI')}</button>
      {editingKpiId && (<button type="button" onClick={handleCancelEdit} disabled={saving} style={{ padding: '0.5rem 1rem', background: '#6c757d', color: '#fff', border: 'none', borderRadius: '6px', cursor: saving ? 'not-allowed' : 'pointer', fontSize: '0.875rem' }}>Cancel</button>)}
    </form>
  );
}
export default KpiForm;
