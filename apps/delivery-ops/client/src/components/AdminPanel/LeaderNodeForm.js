import React, { useState } from 'react';

const input = { width: '100%', boxSizing: 'border-box', padding: '6px 10px', fontSize: '13px', border: '1px solid #d1d5db', borderRadius: '4px' };
const label = { display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' };
const rowStyle = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' };

export default function LeaderNodeForm({ node, depth, onChange, onRemove, onValidate, validation, isRoot = false }) {
  const [validating, setValidating] = useState(false);
  const handle = (field, value) => onChange({ ...node, [field]: value });
  const dotted = Boolean(node.dotted);

  const doValidate = async () => {
    if (!onValidate) return;
    setValidating(true);
    try { await onValidate(node); } finally { setValidating(false); }
  };

  return (
    <div style={{ border: dotted ? '1px dashed #9ca3af' : '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: '#fff', marginBottom: '8px' }}>
      <div style={rowStyle}>
        <div>
          <label style={label}>Display Name *</label>
          <input style={input} value={node.displayName || ''} onChange={(e) => handle('displayName', e.target.value)} placeholder="Ashish Mohindroo" />
        </div>
        <div>
          <label style={label}>JIRA handle *</label>
          <input style={input} value={node.handle || ''} onChange={(e) => handle('handle', e.target.value)} placeholder="ashish.mohindroo" />
        </div>
      </div>
      <div style={rowStyle}>
        <div>
          <label style={label}>Org group *</label>
          <input style={input} value={node.orgGroup || ''} onChange={(e) => handle('orgGroup', e.target.value)} placeholder="Team-Ashish-Mohindroo-Org" />
        </div>
        <div>
          <label style={label}>Responsibility</label>
          <input style={input} value={node.responsibility || ''} onChange={(e) => handle('responsibility', e.target.value)} placeholder="Provisioning and Copy Data" />
        </div>
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        {!isRoot && (
          <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input type="checkbox" checked={dotted} onChange={(e) => handle('dotted', e.target.checked)} />
            Dotted
          </label>
        )}
        <button type="button" onClick={doValidate} disabled={validating || !node.handle || !node.orgGroup} style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '4px', border: '1px solid #d1d5db', background: validating ? '#f3f4f6' : '#fff', cursor: 'pointer' }}>
          {validating ? 'Validating…' : 'Validate'}
        </button>
        {onRemove && <button type="button" onClick={onRemove} style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '4px', border: '1px solid #fca5a5', background: '#fef2f2', color: '#991b1b', cursor: 'pointer' }}>Remove</button>}
        {validation && <span style={{ fontSize: '11px', color: validation.user?.ok && validation.group?.ok ? '#065f46' : '#92400e' }}>
          {validation.user?.ok ? `✓ ${validation.user.displayName}` : `✗ User: ${validation.user?.error || 'pending'}`} · {validation.group?.ok ? `✓ group ${validation.group.memberTicketCount}` : `✗ Group: ${validation.group?.error || 'pending'}`}
        </span>}
      </div>
      {depth > 0 && node.children && node.children.length > 0 && (
        <div style={{ marginLeft: '16px', marginTop: '8px', borderLeft: '2px solid #e5e7eb', paddingLeft: '8px' }}>
          {node.children.map((ch, idx) => (
            <LeaderNodeForm
              key={idx}
              node={ch}
              depth={depth - 1}
              isRoot={false}
              onChange={(next) => {
                const nextChildren = [...node.children]; nextChildren[idx] = next; onChange({ ...node, children: nextChildren });
              }}
              onRemove={() => { const nextChildren = node.children.filter((_, i) => i !== idx); onChange({ ...node, children: nextChildren }); }}
              onValidate={onValidate}
              validation={validation?.children?.[idx]}
            />
          ))}
        </div>
      )}
    </div>
  );
}
