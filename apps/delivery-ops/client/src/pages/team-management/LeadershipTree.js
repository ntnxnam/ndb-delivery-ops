import React, { useState, useCallback, useMemo } from 'react';
import LeaderNodeForm from './LeaderNodeForm';

export function emptyNode() {
  return { displayName: '', handle: '', orgGroup: '', responsibility: '', dotted: false, children: [] };
}

function collectAllPaths(leadership) {
  const nodes = [];
  function walk(node, path) {
    if (!node) return;
    nodes.push({ path, node });
    const children = Array.isArray(node.children) ? node.children : [];
    children.forEach((c, idx) => walk(c, `${path}.children[${idx}]`));
  }
  if (leadership?.root) walk(leadership.root, 'root');
  return nodes;
}

export default function LeadershipTree({ value, onChange, validateLeader, triedSave = false, teamId }) {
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

  const doValidate = useCallback(async (path, node) => {
    if (!validateLeader) return { user: { ok: false }, group: { ok: false } };
    const res = await validateLeader({ handle: node.handle, orgGroup: node.orgGroup });
    return res;
  }, [validateLeader]);

  const onValidateNode = async (path, node) => {
    const res = await doValidate(path, node);
    setValidations((prev) => ({ ...prev, [path]: res }));
    return res;
  };

  const allNodes = useMemo(() => collectAllPaths(value), [value]);
  const validatedCount = useMemo(() => {
    let ok = 0;
    for (const { path } of allNodes) {
      const v = validations[path];
      if (v && v.success !== false && v.user?.ok && v.group?.ok) ok += 1;
    }
    return ok;
  }, [allNodes, validations]);
  const hasAnyValidation = Object.keys(validations).length > 0;

  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px', background: '#f9fafb', marginBottom: '12px' }}>
      <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '6px' }}>Leadership tree — for My Work roles and follow-up escalation — not used in team JQL</div>
      {hasAnyValidation && allNodes.length > 0 && (
        <div role="status" aria-live="polite" style={{ fontSize: '11px', fontWeight: 600, color: validatedCount === allNodes.length ? '#065f46' : '#374151', background: validatedCount === allNodes.length ? '#ecfdf5' : '#f3f4f6', border: '1px solid #e5e7eb', borderRadius: '4px', padding: '4px 8px', marginBottom: '8px', display: 'inline-block' }}>
          {validatedCount}/{allNodes.length} leaders validated
        </div>
      )}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
        <label style={{ fontSize: '12px', fontWeight: 600 }}>Depth (levels below top):</label>
        <select value={depth} onChange={(e) => setDepth(e.target.value)} style={{ padding: '4px 8px', fontSize: '13px', border: '1px solid #d1d5db', borderRadius: '4px' }}>
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
          <option value={4}>4 — L5 (Ashish→Ramesh→Dir→Mgr→Lead)</option>
          <option value={5}>5 — L6</option>
        </select>
        <span style={{ fontSize: '11px', color: '#6b7280' }}>1–5 levels below top (L5 = Ashish→Ramesh→Dir→Mgr→Lead/Shurya)</span>
      </div>
      <LeaderNodeForm node={root} path="root" depth={depth} isRoot onChange={updateRoot} onValidate={onValidateNode} validations={validations} validation={validations['root']} emptyNode={emptyNode} triedSave={triedSave} teamId={teamId} />
      {depth > 0 && (
        <div style={{ marginTop: '8px' }}>
          <button type="button" onClick={addChild} style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '6px', border: '1px solid #d1d5db', background: '#fff', cursor: 'pointer' }}>Add direct report</button>
        </div>
      )}
      <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '8px' }}>Each node: display name, JIRA handle, Org group, responsibility. Tick Dotted on reports for soft-line escalation. JQL does not use this tree.</div>
    </div>
  );
}
