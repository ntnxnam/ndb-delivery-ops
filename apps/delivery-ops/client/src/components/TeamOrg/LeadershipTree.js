import React, { useMemo } from 'react';
import { useLeadershipTree } from '../../hooks/useLeadershipTree';
import PersonCard from './PersonCard';

const headerBtn = (bg, color = 'white') => ({
  padding: '6px 14px',
  minHeight: '2rem',
  backgroundColor: bg,
  color,
  border: 'none',
  borderRadius: '6px',
  fontSize: '14px',
  cursor: 'pointer',
});

function childrenOf(links, parentId) {
  return links.filter((l) => l.parentId === parentId);
}

function TreeNode({
  personId,
  level,
  maxDepth,
  peopleById,
  links,
  headId,
  resolvingId,
  updatePerson,
  setLinkDotted,
  resolvePerson,
  removePerson,
  addChild,
}) {
  const person = peopleById.get(personId);
  if (!person) return null;
  const link = links.find((l) => l.childId === personId);
  const dotted = Boolean(link?.dotted);
  const kids = childrenOf(links, personId);
  const canNest = level < maxDepth;

  return (
    <div style={{ marginLeft: level > 0 ? 20 : 0 }}>
      <PersonCard
        person={person}
        dotted={dotted}
        isHead={personId === headId}
        resolving={resolvingId === personId}
        onChange={(patch) => updatePerson(personId, patch)}
        onValidate={() => resolvePerson(personId)}
        onToggleDotted={(value) => setLinkDotted(personId, value)}
        onRemove={() => removePerson(personId)}
        onAddChild={() => addChild(personId)}
        canAddChild={canNest}
      />
      {canNest && kids.map((l) => (
        <TreeNode
          key={l.childId}
          personId={l.childId}
          level={level + 1}
          maxDepth={maxDepth}
          peopleById={peopleById}
          links={links}
          headId={headId}
          resolvingId={resolvingId}
          updatePerson={updatePerson}
          setLinkDotted={setLinkDotted}
          resolvePerson={resolvePerson}
          removePerson={removePerson}
          addChild={addChild}
        />
      ))}
    </div>
  );
}

function LeadershipTree({ teamId }) {
  const {
    draft,
    headId,
    loading,
    saving,
    error,
    saveMsg,
    resolvingId,
    updatePerson,
    setLinkDotted,
    setDepth,
    resolvePerson,
    addChild,
    removePerson,
    save,
  } = useLeadershipTree(teamId);

  const peopleById = useMemo(
    () => new Map(draft.people.map((p) => [p.id, p])),
    [draft.people]
  );

  if (loading) {
    return (
      <div style={{ marginTop: '16px', padding: '16px', color: '#6b7280', fontSize: '14px' }}>
        Loading leadership tree…
      </div>
    );
  }

  return (
    <div style={{ marginTop: '16px', backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, margin: 0 }}>Leadership tree</h3>
          <p style={{ fontSize: '12px', color: '#6b7280', margin: '4px 0 0' }}>
            Enter JIRA handles for the head of department, then Dev / QA / PM leaders. Validate fills name, email and Org DL.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '13px', color: '#374151' }}>
            Depth{' '}
            <select
              aria-label="Leadership tree depth"
              value={draft.depth}
              onChange={(e) => setDepth(e.target.value)}
              style={{ padding: '4px 8px', fontSize: '13px', borderRadius: '4px', border: '1px solid #d1d5db' }}
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          </label>
          <button type="button" onClick={save} disabled={saving} style={headerBtn(saving ? '#9ca3af' : '#16a34a')}>
            {saving ? 'Saving…' : 'Save tree'}
          </button>
        </div>
      </div>

      {error && <div role="alert" style={{ color: '#dc2626', fontSize: '13px', marginBottom: '8px' }}>{error}</div>}
      {saveMsg && <div role="status" style={{ color: '#065f46', fontSize: '13px', marginBottom: '8px' }}>{saveMsg}</div>}

      {headId && (
        <TreeNode
          personId={headId}
          level={0}
          maxDepth={draft.depth}
          peopleById={peopleById}
          links={draft.links}
          headId={headId}
          resolvingId={resolvingId}
          updatePerson={updatePerson}
          setLinkDotted={setLinkDotted}
          resolvePerson={resolvePerson}
          removePerson={removePerson}
          addChild={addChild}
        />
      )}
    </div>
  );
}

export default LeadershipTree;
