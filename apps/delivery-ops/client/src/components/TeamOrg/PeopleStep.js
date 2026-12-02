import React, { useState, useEffect } from 'react';

function PeopleStep({ org, onSave, rollupJql }) {
  const [links, setLinks] = useState(org?.links || []);

  useEffect(() => { setLinks(org?.links || []); }, [org]);

  const toggleDotted = (id) => setLinks((prev) => prev.map((l) => l.id === id ? { ...l, dotted: !l.dotted, includeInRollup: l.dotted ? false : l.includeInRollup } : l));
  const toggleRollup = (id) => setLinks((prev) => prev.map((l) => l.id === id ? { ...l, includeInRollup: !l.includeInRollup } : l));

  return (
    <div>
      <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>Links</h3>
      {links.length === 0 && <div style={{ fontSize: '13px', color: '#9ca3af' }}>No links yet.</div>}
      {links.map((link) => (
        <div key={link.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '6px 0', borderBottom: '1px solid #f3f4f6', minHeight: '2rem' }}>
          <span style={{ fontSize: '13px', flex: 1 }}>{link.parentType}:{link.parentId} → {link.childType}:{link.childId}</span>
          <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input type="checkbox" checked={!!link.dotted} onChange={() => toggleDotted(link.id)} /> Dotted line
          </label>
          {link.dotted && (
            <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <input type="checkbox" checked={!!link.includeInRollup} onChange={() => toggleRollup(link.id)} /> Include in rollup
            </label>
          )}
        </div>
      ))}
      <button type="button" onClick={() => onSave({ ...org, links })} style={{ marginTop: '12px', padding: '6px 14px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '6px', fontSize: '14px', cursor: 'pointer', minHeight: '2rem' }}>Save</button>
      {rollupJql !== undefined && (
        <div style={{ marginTop: '12px', padding: '8px 10px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '6px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Rollup JQL</div>
          <code style={{ fontSize: '12px', wordBreak: 'break-all' }}>{rollupJql || '(empty — no solid teams)'}</code>
        </div>
      )}
    </div>
  );
}

export default PeopleStep;
