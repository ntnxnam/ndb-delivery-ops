import React, { useState, useRef, useEffect } from 'react';
import JiraHandleAutocomplete from './JiraHandleAutocomplete';

const input = { width: '100%', boxSizing: 'border-box', padding: '6px 10px', fontSize: '13px', border: '1px solid #d1d5db', borderRadius: '4px' };
const inputError = { ...input, borderColor: '#fca5a5', backgroundColor: '#fef2f2' };
const label = { display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' };
const rowStyle = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' };
const fieldError = { fontSize: '11px', color: '#dc2626', marginTop: '4px' };
const fieldWarn = { fontSize: '11px', color: '#b45309', marginTop: '4px' };

const GROUP_LIKE_RE = /^Team-.+-Org$/;
function isGroupLike(v) {
  return GROUP_LIKE_RE.test(String(v || '').trim());
}

export default function LeaderNodeForm({ node, path = 'root', depth, onChange, onRemove, onValidate, validation, validations, isRoot = false, emptyNode, triedSave = false, teamId }) {
  const [validating, setValidating] = useState(false);
  const handleField = (field, value) => onChange({ ...node, [field]: value });
  const dotted = Boolean(node.dotted);
  const autoTimer = useRef(null);
  const makeEmptyNode = typeof emptyNode === 'function' ? emptyNode : () => ({ displayName: '', handle: '', orgGroup: '', responsibility: '', dotted: false, children: [] });

  useEffect(() => () => { if (autoTimer.current) clearTimeout(autoTimer.current); }, []);

  const resolvedValidation = validation || (validations ? validations[path] : undefined);

  const doValidate = async () => {
    if (!onValidate) return;
    setValidating(true);
    try { await onValidate(path, node); } finally { setValidating(false); }
  };

  const maybeAutoValidate = () => {
    if (!onValidate) return;
    if (!node.handle?.trim() || !node.orgGroup?.trim()) return;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = setTimeout(async () => {
      setValidating(true);
      try { await onValidate(path, node); } finally { setValidating(false); }
    }, 600);
  };

  const isDisabled = validating || !node.handle?.trim() || !node.orgGroup?.trim();
  const disableTitle = !node.handle?.trim() || !node.orgGroup?.trim() ? 'Enter handle + orgGroup to validate' : undefined;

  const groupLikeName = isGroupLike(node.displayName);
  const orgGroupError = triedSave && !String(node.orgGroup || '').trim() ? 'Org group is required (e.g., Team-Adil-Gul-Org)' : '';

  return (
    <div style={{ border: dotted ? '1px dashed #9ca3af' : '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: '#fff', marginBottom: '8px' }}>
      <div style={rowStyle}>
        <div>
          <label style={label}>Display Name *</label>
          <input style={input} value={node.displayName || ''} onChange={(e) => handleField('displayName', e.target.value)} placeholder="Ashish Mohindroo" aria-label="Display name" />
          {groupLikeName && (
            <div style={fieldWarn} role="alert">Name looks like a group — is Org group swapped? Move it to Org group.</div>
          )}
        </div>
        <div>
          <label style={label}>JIRA handle *</label>
          <JiraHandleAutocomplete
            value={node.handle || ''}
            onChange={(v) => handleField('handle', v)}
            placeholder="ashish.mohindroo"
            ariaLabel="JIRA handle"
            teamId={teamId}
            onBlur={maybeAutoValidate}
            onSelectSuggestion={(s) => {
              // Never fill displayName with a group-like string (e.g., Team-*-Org) — that belongs in Org group
              const candidateName = String(s.displayName || '').trim();
              const isGroupCandidate = isGroupLike(candidateName);
              const prev = String(node.displayName || '').trim();
              const handleLike = String(node.handle || '').trim().toLowerCase();
              const shouldFill = !prev || prev.toLowerCase() === handleLike || prev.toLowerCase().replace(/\./g, ' ') === handleLike.replace(/\./g, ' ');
              if (shouldFill && candidateName && !isGroupCandidate) {
                onChange({ ...node, handle: s.handle, displayName: candidateName });
                if (node.orgGroup?.trim() && onValidate) {
                  if (autoTimer.current) clearTimeout(autoTimer.current);
                  autoTimer.current = setTimeout(async () => {
                    setValidating(true);
                    try { await onValidate(path, { ...node, handle: s.handle, displayName: candidateName }); } finally { setValidating(false); }
                  }, 600);
                }
              } else if (candidateName && isGroupCandidate) {
                // If JIRA returned a group-like displayName (should not happen), only fill handle — never clobber name with group
                onChange({ ...node, handle: s.handle });
                if (node.orgGroup?.trim() && onValidate) {
                  if (autoTimer.current) clearTimeout(autoTimer.current);
                  autoTimer.current = setTimeout(async () => {
                    setValidating(true);
                    try { await onValidate(path, { ...node, handle: s.handle }); } finally { setValidating(false); }
                  }, 600);
                }
              } else if (node.orgGroup?.trim() && onValidate) {
                if (autoTimer.current) clearTimeout(autoTimer.current);
                autoTimer.current = setTimeout(async () => {
                  setValidating(true);
                  try { await onValidate(path, { ...node, handle: s.handle }); } finally { setValidating(false); }
                }, 600);
              } else {
                // Fallback: still update handle even if no auto-validate
                if (!shouldFill || !candidateName) onChange({ ...node, handle: s.handle });
              }
            }}
          />
        </div>
      </div>
      <div style={rowStyle}>
        <div>
          <label style={label}>Org group *</label>
          <input style={orgGroupError ? inputError : input} value={node.orgGroup || ''} onChange={(e) => handleField('orgGroup', e.target.value)} onBlur={maybeAutoValidate} placeholder="Team-Ashish-Mohindroo-Org" aria-label="Org group" aria-invalid={Boolean(orgGroupError)} aria-describedby={orgGroupError ? `${path}-orgGroup-error` : undefined} />
          {orgGroupError && <div id={`${path}-orgGroup-error`} style={fieldError}>{orgGroupError}</div>}
          {groupLikeName && !String(node.orgGroup || '').trim() && (
            <div style={fieldWarn}>Did you put Org group in Name field? Move &quot;{String(node.displayName).trim()}&quot; to Org group.</div>
          )}
        </div>
        <div>
          <label style={label}>Responsibility</label>
          <input style={input} value={node.responsibility || ''} onChange={(e) => handleField('responsibility', e.target.value)} placeholder="Provisioning and Copy Data" />
        </div>
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        {!isRoot && (
          <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input type="checkbox" checked={dotted} onChange={(e) => handleField('dotted', e.target.checked)} />
            Dotted
          </label>
        )}
        <button type="button" onClick={doValidate} disabled={isDisabled} title={disableTitle} style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '4px', border: '1px solid #d1d5db', background: validating ? '#f3f4f6' : '#fff', cursor: isDisabled ? 'not-allowed' : 'pointer' }}>
          {validating ? 'Validating…' : 'Validate'}
        </button>
        {onRemove && <button type="button" onClick={onRemove} style={{ padding: '4px 10px', fontSize: '12px', borderRadius: '4px', border: '1px solid #fca5a5', background: '#fef2f2', color: '#991b1b', cursor: 'pointer' }}>Remove</button>}
      </div>
      {resolvedValidation && (
        <div role="status" aria-live="polite" style={{ marginTop: '8px', fontSize: '11px', lineHeight: '1.4' }}>
          {resolvedValidation.success === false && resolvedValidation.error && !resolvedValidation.user && !resolvedValidation.group ? (
            <div style={{ color: resolvedValidation.status === 401 || resolvedValidation.status === 403 ? '#991b1b' : '#92400e' }}>
              {resolvedValidation.error}
            </div>
          ) : (
            <>
              <div style={{ color: resolvedValidation.user?.ok ? '#065f46' : '#92400e' }}>
                {resolvedValidation.user?.ok ? `✓ User: ${resolvedValidation.user.displayName}${resolvedValidation.user.active ? ' (active)' : ' (inactive)'}` : `✗ User not found: ${resolvedValidation.user?.error || 'pending'}`}
              </div>
              <div style={{ color: resolvedValidation.group?.ok ? '#065f46' : '#92400e' }}>
                {resolvedValidation.group?.ok ? `✓ Group: ${resolvedValidation.group.memberTicketCount} ticket(s)` : `✗ Group: ${resolvedValidation.group?.error || 'pending'}`}
              </div>
              {resolvedValidation.error && <div style={{ color: '#92400e', marginTop: '2px' }}>{resolvedValidation.error}</div>}
            </>
          )}
        </div>
      )}
      {depth > 0 && (
        <div style={{ marginTop: '8px' }}>
          <button type="button" onClick={() => onChange({ ...node, children: [...(node.children || []), makeEmptyNode()] })} style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '6px', border: '1px solid #d1d5db', background: '#fff', cursor: 'pointer' }}>
            {node.displayName ? `Add report under ${node.displayName}` : 'Add report'}
          </button>
        </div>
      )}
      {depth > 0 && node.children && node.children.length > 0 && (
        <div style={{ marginLeft: '16px', marginTop: '8px', borderLeft: '2px solid #e5e7eb', paddingLeft: '8px' }}>
          {node.children.map((ch, idx) => {
            const childPath = `${path}.children[${idx}]`;
            const childValidation = validations ? validations[childPath] : undefined;
            return (
              <LeaderNodeForm
                key={idx}
                node={ch}
                path={childPath}
                depth={depth - 1}
                isRoot={false}
                teamId={teamId}
                onChange={(next) => {
                  const nextChildren = [...node.children]; nextChildren[idx] = next; onChange({ ...node, children: nextChildren });
                }}
                onRemove={() => { const nextChildren = node.children.filter((_, i) => i !== idx); onChange({ ...node, children: nextChildren }); }}
                onValidate={onValidate}
                validations={validations}
                validation={childValidation}
                emptyNode={makeEmptyNode}
                triedSave={triedSave}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
