import React, { useState } from 'react';

function OrgView({ org, teams }) {
  const [selectedPerson, setSelectedPerson] = useState(null);
  if (!org) return <div style={{ color: '#6b7280', padding: '16px' }}>No org data for this product.</div>;

  const teamsById = new Map((teams || []).map((t) => [t.id, t]));
  const peopleById = new Map((org.people || []).map((p) => [p.id, p]));

  // Group teams by charter via links
  const charterTeams = new Map();
  for (const link of org.links || []) {
    if (link.parentType === 'charter' && link.childType === 'team') {
      if (!charterTeams.has(link.parentId)) charterTeams.set(link.parentId, []);
      charterTeams.get(link.parentId).push(link);
    }
  }

  const personTeams = selectedPerson
    ? (org.teamContacts || []).filter((tc) => tc.personId === selectedPerson.id).map((tc) => teamsById.get(tc.teamId)?.name || tc.teamId)
    : [];

  // Person→person leadership links for a simple tree preview
  const headCandidates = (org.people || []).filter((p) => p.title === 'svp' || p.title === 'eng_leader');
  const head = headCandidates[0] || (org.people || [])[0] || null;
  const childLinks = (org.links || []).filter((l) => l.parentType === 'person' && l.childType === 'person');

  return (
    <div>
      {head && (
        <div style={{ marginBottom: '16px', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px', backgroundColor: 'white' }}>
          <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '8px' }}>Leadership</div>
          <PersonChip person={head} onSelect={setSelectedPerson} />
          <div style={{ marginLeft: '16px', marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {childLinks.filter((l) => l.parentId === head.id).map((link) => {
              const child = peopleById.get(link.childId);
              if (!child) return null;
              return (
                <div key={link.id}>
                  <PersonChip person={child} dotted={link.dotted} onSelect={setSelectedPerson} />
                  <div style={{ marginLeft: '16px' }}>
                    {childLinks.filter((l) => l.parentId === child.id).map((sub) => {
                      const grand = peopleById.get(sub.childId);
                      return grand ? <PersonChip key={sub.id} person={grand} dotted={sub.dotted} onSelect={setSelectedPerson} /> : null;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '8px' }}>
        {(org.charters || []).map((charter) => {
          const director = peopleById.get(charter.directorId);
          const links = charterTeams.get(charter.id) || [];
          return (
            <div key={charter.id} style={{ minWidth: '220px', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px', backgroundColor: 'white' }}>
              <div style={{ fontWeight: 600, fontSize: '14px' }}>{charter.name}</div>
              {director && <div style={{ fontSize: '12px', color: '#6b7280' }}>Director: <button type="button" onClick={() => setSelectedPerson(director)} style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', padding: 0, fontSize: '12px' }}>{director.name}</button></div>}
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {links.length === 0 && <span style={{ fontSize: '12px', color: '#9ca3af' }}>No teams</span>}
                {links.map((link) => {
                  const team = teamsById.get(link.childId);
                  const contacts = (org.teamContacts || []).filter((tc) => tc.teamId === link.childId);
                  return (
                    <div key={link.id} style={{ border: link.dotted ? '1px dashed #9ca3af' : '1px solid #d1d5db', borderRadius: '6px', padding: '6px 8px', fontSize: '13px' }}>
                      <div style={{ fontWeight: 500 }}>{team?.name || link.childId} {link.dotted && <span style={{ fontSize: '11px', color: '#6b7280' }}>dotted</span>}</div>
                      {contacts.map((tc) => {
                        const person = peopleById.get(tc.personId);
                        return person ? <div key={`${tc.teamId}-${tc.personId}`} style={{ fontSize: '11px', color: '#6b7280' }}><button type="button" onClick={() => setSelectedPerson(person)} style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', padding: 0, fontSize: '11px' }}>{person.name}</button> — {tc.role}</div> : null;
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {selectedPerson && (
        <div style={{ marginTop: '12px', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px', backgroundColor: '#f9fafb' }}>
          <div style={{ fontWeight: 600 }}>
            {selectedPerson.name}{' '}
            {selectedPerson.title && <span style={{ fontWeight: 400, color: '#6b7280' }}>— {selectedPerson.title}</span>}
            {selectedPerson.ic && <span style={{ marginLeft: '6px', fontSize: '11px', backgroundColor: '#e5e7eb', borderRadius: '4px', padding: '1px 6px' }}>IC</span>}
          </div>
          {selectedPerson.email && <div style={{ fontSize: '12px', color: '#6b7280' }}>{selectedPerson.email}</div>}
          {selectedPerson.orgDl && <div style={{ fontSize: '12px', color: '#6b7280' }}>DL: {selectedPerson.orgDl}</div>}
          {selectedPerson.jiraHandle && <div style={{ fontSize: '12px', color: '#6b7280' }}>JIRA: {selectedPerson.jiraHandle}</div>}
          {selectedPerson.responsibility && <div style={{ fontSize: '12px', marginTop: '2px' }}>{selectedPerson.responsibility}</div>}
          {personTeams.length > 0 && <div style={{ fontSize: '12px', marginTop: '4px' }}>Teams: {personTeams.join(', ')}</div>}
          <button type="button" onClick={() => setSelectedPerson(null)} style={{ marginTop: '6px', fontSize: '12px', color: '#6b7280', background: 'none', border: 'none', cursor: 'pointer' }}>Close</button>
        </div>
      )}
      {org.updatedAt && <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '8px' }}>Last updated by {org.updatedBy} on {org.updatedAt}</div>}
    </div>
  );
}

function PersonChip({ person, dotted, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(person)}
      style={{
        display: 'block',
        textAlign: 'left',
        background: 'none',
        border: dotted ? '1px dashed #9ca3af' : '1px solid transparent',
        borderRadius: '4px',
        padding: '2px 4px',
        cursor: 'pointer',
        fontSize: '13px',
        color: '#2563eb',
      }}
    >
      {person.name || person.jiraHandle || person.id}
      {person.ic && <span style={{ marginLeft: '6px', fontSize: '10px', color: '#6b7280' }}>IC</span>}
      {dotted && <span style={{ marginLeft: '6px', fontSize: '10px', color: '#6b7280' }}>dotted</span>}
    </button>
  );
}

export default OrgView;
