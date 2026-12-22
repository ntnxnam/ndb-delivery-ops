import React from 'react';
import ReleaseGantt from '../ReleaseGantt';
import ReleaseTable from './ReleaseTable';

function ReleaseConfigLayout({
  releases,
  versions,
  pendingEdits,
  editingRow,
  saving,
  showNewForm,
  newVersion,
  setNewVersion,
  setShowNewForm,
  onSaveNewRelease,
  onStartEdit,
  onCancelEdit,
  onRequestSave,
  onUpdateCell,
  onUpdateDriField,
  onOpenInfo,
  onOpenReleasePreview,
  onOpenAnnouncement,
  onDelete,
}) {
  return (
    <>
      <div className="rc-header">
        <div>
          <h1>Release Configuration</h1>
          <p>
            Struck-out dates show previous revisions with their reasons. GA changes update JIRA and notify the team.
            Set Dev / QA DRIs per release (usernames) for Release Outstanding Work and email CC.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setShowNewForm(true)} disabled={saving}>
          + New Release
        </button>
      </div>

      {showNewForm && (
        <div className="new-release-bar">
          <input
            className="new-release-input"
            placeholder="e.g. NDB-2.13"
            value={newVersion}
            onChange={e => setNewVersion(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && onSaveNewRelease()}
            autoFocus
          />
          <button className="btn-primary" onClick={onSaveNewRelease} disabled={saving}>Add</button>
          <button className="btn-secondary" onClick={() => { setShowNewForm(false); setNewVersion(''); }}>Cancel</button>
        </div>
      )}

      {versions.length === 0 && !showNewForm ? (
        <div className="rc-empty">
          <p>No releases configured yet.</p>
          <button className="btn-primary" onClick={() => setShowNewForm(true)}>Create First Release</button>
        </div>
      ) : (
        <>
          <ReleaseGantt releases={releases} />
          <ReleaseTable
            versions={versions}
            releases={releases}
            pendingEdits={pendingEdits}
            editingRow={editingRow}
            saving={saving}
            onStartEdit={onStartEdit}
            onCancelEdit={onCancelEdit}
            onRequestSave={onRequestSave}
            onUpdateCell={onUpdateCell}
            onUpdateDriField={onUpdateDriField}
            onOpenInfo={onOpenInfo}
            onOpenReleasePreview={onOpenReleasePreview}
            onOpenAnnouncement={onOpenAnnouncement}
            onDelete={onDelete}
          />
        </>
      )}
    </>
  );
}

export default ReleaseConfigLayout;
