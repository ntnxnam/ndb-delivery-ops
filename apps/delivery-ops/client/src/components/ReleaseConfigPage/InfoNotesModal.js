import React, { useState } from 'react';

function InfoNotesModal({ version, cfg, onSave, onClose }) {
  const jiraMeta = cfg?._jira || cfg?.jiraMeta || null;
  const [notes, setNotes] = useState(cfg?.notes || cfg?.releaseNotes || cfg?.info || '');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try { await onSave(version, notes); } finally { setSaving(false); }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box info-notes-modal" role="dialog" aria-modal="true" aria-labelledby="info-notes-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="info-notes-title">{version} — Details</h3>
        <div className="info-meta">
          {jiraMeta ? (
            <table className="info-meta-table">
              <tbody>
                <tr><td>Project</td><td>{jiraMeta.projectKey || '—'}</td></tr>
                <tr><td>Released</td><td>{jiraMeta.released ? 'Yes' : 'No'}</td></tr>
                {jiraMeta.releaseDate && <tr><td>JIRA releaseDate</td><td>{jiraMeta.releaseDate}</td></tr>}
                {jiraMeta.id && <tr><td>JIRA id</td><td>{jiraMeta.id}</td></tr>}
                {jiraMeta.syncedAt && <tr><td>Synced</td><td>{new Date(jiraMeta.syncedAt).toLocaleString()}</td></tr>}
              </tbody>
            </table>
          ) : (
            <p className="info-meta-hint">No JIRA sync data — will appear after next Test Connection.</p>
          )}
          {jiraMeta?.projectKey && (
            <a
              href={`https://jira.nutanix.com/issues/?jql=${encodeURIComponent(`fixVersion = "${version}"`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="info-jira-link"
            >
              Open in JIRA
            </a>
          )}
        </div>
        <label htmlFor="info-notes-input" className="info-notes-label">Notes</label>
        <textarea
          id="info-notes-input"
          className="reason-textarea"
          placeholder="Free-form notes for this release…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={5}
          maxLength={2000}
          autoFocus
        />
        <div className="modal-actions">
          <button className="btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export default InfoNotesModal;
