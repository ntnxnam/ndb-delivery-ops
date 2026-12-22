import React from 'react';
import { getFieldValue } from '../../utils/jiraFields';

export function renderTeamContacts(item) {
  const contacts = [
    { label: 'Assignee', value: item.assignee },
    { label: 'QA Contact', value: getFieldValue(item, 'qaContact') },
    { label: 'Test Lead', value: getFieldValue(item, 'testLead') },
    { label: 'PM Owner', value: getFieldValue(item, 'pmOwner') },
    { label: 'Program Mgr', value: getFieldValue(item, 'tpmOwner') }
  ];
  const formatUserValue = (userValue) => {
    if (!userValue) return null;
    if (Array.isArray(userValue)) {
      const names = userValue.map(u => {
        if (!u) return null;
        if (typeof u === 'string') return u.trim() || null;
        return u.displayName || u.name || u.emailAddress || u.email || u.key || null;
      }).filter(Boolean).filter(v => v !== 'N/A');
      return names.length ? names.join(', ') : null;
    }
    if (typeof userValue === 'string') {
      const t = userValue.trim();
      if (!t || t === 'N/A') return null;
      return t;
    }
    if (userValue.displayName) return userValue.displayName;
    if (userValue.name) return userValue.name;
    if (userValue.emailAddress) return userValue.emailAddress;
    return null;
  };
  return (
    <div style={{ lineHeight: '1.8', fontSize: '11px' }}>
      {contacts.map((contact, index) => {
        const userValue = formatUserValue(contact.value);
        return (
          <div key={contact.label} style={{ marginBottom: index < contacts.length - 1 ? '8px' : '0' }}>
            <div style={{ fontWeight: 600, color: '#495057', marginBottom: '2px', fontSize: '10px' }}>{contact.label}:</div>
            <div style={{ paddingLeft: '4px' }}>{userValue ? (<span>{userValue}</span>) : (<span style={{ color: '#999', fontStyle: 'italic' }}>Not Set</span>)}</div>
          </div>
        );
      })}
    </div>
  );
}
