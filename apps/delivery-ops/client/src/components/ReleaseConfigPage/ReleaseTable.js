import React from 'react';
import { GATE_COLUMNS } from './gateColumns';
import { fmt, formatDriInput } from './utils';
import QuickDateInput from './QuickDateInput';

function ReleaseTable({
  versions,
  releases,
  pendingEdits,
  editingRow,
  saving,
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
  if (!versions.length) return null;
  return (
    <div className="rc-table-wrap">
      <table className="rc-table">
        <thead>
          <tr>
            <th className="col-version">Release</th>
            {GATE_COLUMNS.map(col => (
              <th key={col.key} className={col.isGA ? 'col-ga' : ''}>{col.label}</th>
            ))}
            <th className="col-dri">Dev DRIs</th>
            <th className="col-dri">QA DRIs</th>
            <th className="col-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {versions.map(version => {
            const cfg     = releases[version] || {};
            const draft   = pendingEdits[version] || cfg;
            const editing = editingRow === version;

            return (
              <tr key={version} className={editing ? 'row-editing' : ''}>
                <td className="col-version">
                  <span>{version}</span>
                  <button
                    className={`info-btn${(cfg.notes || cfg.releaseNotes || cfg.info) ? ' has-notes' : ''}`}
                    onClick={() => onOpenInfo(version, cfg)}
                    aria-label={`More info for ${version}`}
                    title={cfg.notes || cfg.releaseNotes || cfg.info ? 'Has notes — click to view/edit' : 'JIRA details & notes'}
                  >
                    *
                  </button>
                </td>

                {GATE_COLUMNS.map(col => {
                  const allEntries = col.getAll(cfg);
                  const prevEntries = allEntries.slice(0, -1);
                  const currentEntry = allEntries[allEntries.length - 1];

                  return (
                    <td key={col.key} className={`date-cell${col.isGA ? ' col-ga' : ''}`}>
                      {editing ? (
                        <input
                          type="date"
                          className="cell-input"
                          value={col.getCurrent(draft)}
                          onChange={e => onUpdateCell(version, col, e.target.value)}
                        />
                      ) : (
                        <div className="date-stack">
                          {prevEntries.map((entry, i) => (
                            <div key={i} className="date-entry">
                              <s className="date-prev">{fmt(entry.date)}</s>
                              {entry.reason && <s className="date-reason">{entry.reason}</s>}
                            </div>
                          ))}
                          {currentEntry ? (
                            <div className="date-entry">
                              <span className="date-current">{fmt(currentEntry.date)}</span>
                              {currentEntry.reason && (
                                <span className="date-reason current-reason">{currentEntry.reason}</span>
                              )}
                            </div>
                          ) : (
                            <QuickDateInput
                              onCommit={v => {
                                onStartEdit(version);
                                onUpdateCell(version, col, v);
                              }}
                            />
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}

                <td className="col-dri">
                  {editing ? (
                    <input
                      className="dri-input"
                      placeholder="user1, user2"
                      value={formatDriInput(draft.devDRIs)}
                      onChange={(e) => onUpdateDriField(version, 'devDRIs', e.target.value)}
                      title="Comma-separated usernames (Dev DRI)"
                    />
                  ) : (
                    <span className="dri-text">
                      {Array.isArray(cfg.devDRIs) && cfg.devDRIs.length
                        ? cfg.devDRIs.join(', ')
                        : <span className="date-empty">—</span>}
                    </span>
                  )}
                </td>
                <td className="col-dri">
                  {editing ? (
                    <input
                      className="dri-input"
                      placeholder="user1, user2"
                      value={formatDriInput(draft.qaDRIs)}
                      onChange={(e) => onUpdateDriField(version, 'qaDRIs', e.target.value)}
                      title="Comma-separated usernames (QA DRI)"
                    />
                  ) : (
                    <span className="dri-text">
                      {Array.isArray(cfg.qaDRIs) && cfg.qaDRIs.length
                        ? cfg.qaDRIs.join(', ')
                        : <span className="date-empty">—</span>}
                    </span>
                  )}
                </td>

                <td className="col-actions">
                  {editing ? (
                    <>
                      <button className="btn-save"   onClick={() => onRequestSave(version)} disabled={saving}>Save</button>
                      <button className="btn-cancel" onClick={() => onCancelEdit(version)}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button className="btn-edit"   onClick={() => onStartEdit(version)}>Edit</button>
                      {!cfg.released && (
                        <button className="btn-release" onClick={() => onOpenReleasePreview(version)} disabled={saving} title={cfg._jira?.released ? 'Repair lighthouse — JIRA already released' : 'Mark as Released — JIRA + email + move open tickets'}>{cfg._jira?.released ? 'Repair' : 'Release'}</button>
                      )}
                      {cfg.released && <span className="released-badge">● Released</span>}
                      <button className="btn-announce" onClick={() => onOpenAnnouncement(version)} title="Preview & send announcement draft to you (editable)">Announce</button>
                      <button className="btn-delete" onClick={() => onDelete(version)} disabled={saving}>Del</button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default ReleaseTable;
