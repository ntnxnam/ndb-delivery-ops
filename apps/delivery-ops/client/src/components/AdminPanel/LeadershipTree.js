import React, { useState, useCallback } from 'react';
import LeaderNodeForm from './LeaderNodeForm';

function emptyNode() {
  return { displayName: '', handle: '', orgGroup: '', responsibility: '', dotted: false, children: [] };
}

export default function LeadershipTree({ value, onChange, validateLeader }) {
  const depth = value?.depth || 1;
  const root = value?.root || emptyNode();

  const setDepth = (d) => {
    const n = Number(d);
    onChange({ depth: n, root });
  };

  const updateRoot = (nextRoot) => onChange({ depth, root: nextRoot });

  const addChild = () => {
    updateRoot({ ...root, children: [...(root.children || []), emptyNode()] });
  };

  const [validations, setValidations] = useState({});

  const doValidate = useCallback(async (node) => {
    if (!validateLeader) return { user: { ok: false }, group: { ok: false } };
    const res = await validateLeader({ handle: node.handle, orgGroup: node.orgGroup });
    return res;
  }, [validateLeader]);

  const onValidateNode = async (node) => {
    const res = await doValidate(node);
    // simple flat validation storage
    setValidations((prev) => ({ ...prev, [node.handle]: res }));
    return res;
  };

  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px', background: '#f9fafb', marginBottom: '12px' }}>
      <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '6px' }}>Leadership tree — for My Work roles and follow-up escalation — not used in team JQL</div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
        <label style={{ fontSize: '12px', fontWeight: 600 }}>Depth (levels below top):</label>
        <select value={depth} onChange={(e) => setDepth(e.target.value)} style={{ padding: '4px 8px', fontSize: '13px', border: '1px solid #d1d5db', borderRadius: '4px' }}>
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
        </select>
        <span style={{ fontSize: '11px', color: '#6b7280' }}>1–3 levels below top leader (ending ~Sr Dir.)</span>
      </div>
      <LeaderNodeForm node={root} depth={depth} isRoot onChange={updateRoot} onValidate={onValidateNode} validation={validations[root.handle]} />
      {depth > 0 && (
        <div style={{ marginTop: '8px' }}>
          <button type="button" onClick={addChild} style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '6px', border: '1px solid #d1d5db', background: '#fff', cursor: 'pointer' }}>Add direct report</button>
        </div>
      )}
      <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '8px' }}>Each node: display name, JIRA handle, Org group, responsibility. Tick Dotted on reports for soft-line escalation. JQL does not use this tree.</div>
    </div>
  );
}
