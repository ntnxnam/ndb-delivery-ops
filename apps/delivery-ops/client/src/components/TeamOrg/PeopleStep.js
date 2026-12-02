import React, { useState, useEffect } from 'react';

function PeopleStep({ org, onSave }) {
  const [links, setLinks] = useState(org?.links || []);

  useEffect(() => { setLinks(org?.links || []); }, [org]);

  const toggleDotted = (id) => setLinks((prev) => prev.map((l) => l.id === id ? { ...l, dotted: !l.dotted } : l));

  return (
    <div>
      <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>Links (hierarchy — directory only, not used in team JQL)</h3>
      {links.length === 0 && <div style={{ fontSize: '13px', color: '#9ca3af' }}>No links yet.</div>}
      {links.map((link) => (
        <div key={link.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '6px 0', borderBottom: '1px solid #f3f4f6', minHeight: '2rem' }}>
          <span style={{ fontSize: '13px', flex: 1 }}>{link.parentType}:{link.parentId} → {link.childType}:{link.childId}</span>
          <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input type="checkbox" checked={!!link.dotted} onChange={() => toggleDotted(link.id)} /> Dotted line
          </label>
        </div>
      ))}
      <button type="button" onClick={() => onSave({ ...org, links })} style={{ marginTop: '12px', padding: '6px 14px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '6px', fontSize: '14px', cursor: 'pointer', minHeight: '2rem' }}>Save</button>
    </div>
  );
}

export default PeopleStep;
