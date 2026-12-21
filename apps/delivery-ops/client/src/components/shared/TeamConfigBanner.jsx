import React from 'react';
import { teamConfigMissingMessage } from '../../utils/teamConfigMissing';

export default function TeamConfigBanner({ error, teamId }) {
  if (!error) return null;
  const msg = teamConfigMissingMessage(error, null);
  if (!msg) return null;
  return (
    <div role="alert" style={{ marginBottom: '12px', padding: '10px 12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#991b1b', fontSize: '13px' }}>
      {msg} {teamId ? `(${teamId})` : null}
      <span style={{ marginLeft: '8px', color: '#b91c1c' }}>— fix in Admin → Teams</span>
    </div>
  );
}
