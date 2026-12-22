import React from 'react';
import JiraHandleAutocomplete from '../AdminPanel/JiraHandleAutocomplete';

const fieldLabel = { display: 'block', fontSize: '12px', fontWeight: 500, marginBottom: '2px', color: '#374151' };
const input = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '5px 8px',
  fontSize: '13px',
  border: '1px solid #d1d5db',
  borderRadius: '4px',
};
const btn = (bg, color = 'white') => ({
  padding: '5px 12px',
  minHeight: '2rem',
  backgroundColor: bg,
  color,
  border: 'none',
  borderRadius: '6px',
  fontSize: '13px',
  cursor: 'pointer',
});

const DL_HINT = {
  found: { color: '#065f46', text: 'Org DL found in JIRA groups' },
  derived: { color: '#92400e', text: 'Org DL derived — confirm in JIRA' },
  not_found: { color: '#b45309', text: 'Org DL not found — enter manually' },
  skipped_ic: { color: '#6b7280', text: 'IC — Org DL skipped' },
};

function PersonCard({
  person,
  dotted = false,
  isHead = false,
  resolving = false,
  onChange,
  onValidate,
  onToggleDotted,
  onRemove,
  onAddChild,
  canAddChild = false,
}) {
  const hint = person.orgDlStatus ? DL_HINT[person.orgDlStatus] : null;

  return (
    <div
      style={{
        border: dotted ? '1px dashed #9ca3af' : '1px solid #e5e7eb',
        borderRadius: '8px',
        padding: '12px',
        backgroundColor: 'white',
        marginBottom: '10px',
      }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
        <div>
          <label style={fieldLabel}>Display Name*</label>
          <input
            style={input}
            value={person.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="Full name"
            aria-label="Display name"
          />
        </div>
        <div>
          <label style={fieldLabel}>JIRA handle*</label>
          <JiraHandleAutocomplete
            value={person.jiraHandle}
            onChange={(v) => onChange({ jiraHandle: v })}
            placeholder="first.last"
            ariaLabel="JIRA handle"
            onSelectSuggestion={(s) => {
              const candidateName = String(s.displayName || '').trim();
              const isGroupCandidate = /^Team-.+-Org$/.test(candidateName);
              const prev = String(person.name || '').trim();
              const handleLike = String(person.jiraHandle || '').trim().toLowerCase();
              const shouldFill = !prev || prev.toLowerCase() === handleLike || prev.toLowerCase().replace(/\./g, ' ') === handleLike.replace(/\./g, ' ');
              if (shouldFill && candidateName && !isGroupCandidate) onChange({ name: candidateName, jiraHandle: s.handle });
              else if (candidateName && isGroupCandidate) onChange({ jiraHandle: s.handle });
              else onChange({ jiraHandle: s.handle });
            }}
          />
          {person.email && (
            <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>{person.email}</div>
          )}
        </div>
        <div>
          <label style={fieldLabel}>Org group{person.ic ? '' : '*'}</label>
          <input
            style={{ ...input, backgroundColor: person.ic ? '#f3f4f6' : 'white' }}
            value={person.orgDl}
            onChange={(e) => onChange({ orgDl: e.target.value })}
            placeholder="Team-First-Last-Org"
            disabled={person.ic}
            aria-label="Org group"
          />
          {hint && <div style={{ fontSize: '11px', color: hint.color, marginTop: '2px' }}>{hint.text}</div>}
        </div>
        <div>
          <label style={fieldLabel}>Responsibility</label>
          <input
            style={input}
            value={person.responsibility}
            onChange={(e) => onChange({ responsibility: e.target.value })}
            placeholder="e.g. Sr Director"
            aria-label="Responsibility"
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '10px', flexWrap: 'wrap' }}>
        {!isHead && (
          <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input
              type="checkbox"
              checked={dotted}
              onChange={(e) => onToggleDotted(e.target.checked)}
            />
            Dotted
          </label>
        )}
        <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <input
            type="checkbox"
            checked={Boolean(person.ic)}
            onChange={(e) => onChange({ ic: e.target.checked, orgDl: e.target.checked ? '' : person.orgDl, orgDlStatus: e.target.checked ? 'skipped_ic' : null })}
          />
          IC
        </label>
        <div style={{ flex: 1 }} />
        <button type="button" onClick={onValidate} disabled={resolving || !person.jiraHandle.trim()} style={btn(resolving ? '#9ca3af' : '#2563eb')}>
          {resolving ? 'Validating…' : 'Validate'}
        </button>
        {!isHead && (
          <button type="button" onClick={onRemove} style={btn('#f3f4f6', '#374151')}>Remove</button>
        )}
        {canAddChild && !person.ic && (
          <button type="button" onClick={onAddChild} style={btn('#f3f4f6', '#374151')}>+ Add person</button>
        )}
      </div>
    </div>
  );
}

export default PersonCard;
