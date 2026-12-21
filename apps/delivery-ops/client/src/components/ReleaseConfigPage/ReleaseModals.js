import React from 'react';

export function ReleaseConfirmModal({ releaseConfirm, releasing, onConfirm, onClose }) {
  if (!releaseConfirm) return null;
  return (
    <div className="modal-backdrop" onClick={() => !releasing && onClose()}>
      <div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="release-confirm-title" onClick={e=>e.stopPropagation()} style={{ width: 560 }}>
        <h3 id="release-confirm-title">Mark {releaseConfirm.version} as Released?</h3>
        {releaseConfirm.loading ? <p>Loading preview…</p> : releaseConfirm.preview?.error ? <p className="modal-warning">{releaseConfirm.preview.error}</p> : (
          <>
            <p className="modal-subtitle">This will:</p>
            <ol style={{ fontSize: 13, lineHeight: '1.7' }}>
              <li>Set lighthouse flag <code>released=true</code> for {releaseConfirm.version}</li>
              <li>Mark JIRA version as <b>Released</b> in {releaseConfirm.preview?.projectKey}{releaseConfirm.preview?.jiraVersions?.length ? ` + ${(releaseConfirm.preview.jiraVersions||[]).map(v=>v.projectKey).join(', ')}` : ''}</li>
              <li>Send email to <b>ndb-tpms@nutanix.com</b></li>
              <li>Move <b>{releaseConfirm.preview?.openCount ?? '?'}</b> open tickets (status NOT IN Done, Complete, Closed, Cancelled, Fixed) to <b>master</b></li>
              <li>Add comment tagging <b>assignee + assignee manager (assigneeManager)</b> asking to update fixVersion</li>
            </ol>
            <p className="modal-hint">Announcement is separate — use <b>Announce</b> on the release row to preview, edit, and send the draft.</p>
            {releaseConfirm.preview?.alreadyReleased && <p className="modal-warning">Already marked released in lighthouse — action will be rejected.</p>}
            {releaseConfirm.preview?.jiraAlreadyReleased && !releaseConfirm.preview?.alreadyReleased && <p className="modal-warning">JIRA already marked Released — will complete lighthouse + email + ticket move (repair).</p>}
            {releaseConfirm.preview?.jql && <p style={{ fontSize: 11, color: '#6c757d', wordBreak: 'break-all' }}>JQL: <code>{releaseConfirm.preview.jql}</code></p>}
            {releaseConfirm.preview?.sample?.length > 0 && <p style={{ fontSize: 11 }}>Sample: {releaseConfirm.preview.sample.map(s=>s.key).join(', ')}</p>}
          </>
        )}
        <div className="modal-actions">
          <button className="btn-primary" onClick={onConfirm} disabled={releasing || releaseConfirm.loading}>{releasing ? 'Releasing…' : 'Confirm Mark Released'}</button>
          <button className="btn-secondary" onClick={onClose} disabled={releasing}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function AnnounceModal({ announce, announceHtml, announceSubject, announceTo, onChangeHtml, onChangeSubject, onChangeTo, onSend, onClose }) {
  if (!announce) return null;
  return (
    <div className="modal-backdrop" onClick={() => !announce.sending && onClose()}>
      <div className="modal-box announce-modal" role="dialog" aria-modal="true" aria-labelledby="announce-title" onClick={e=>e.stopPropagation()}>
        <h3 id="announce-title">Announcement Draft — {announce.version}</h3>
        {announce.loading ? <p>Generating preview…</p> : announce.error ? (
          <><p className="modal-warning">{announce.error}</p><div className="modal-actions"><button className="btn-secondary" onClick={onClose}>Close</button></div></>
        ) : (
          <>
            <div className="announce-fields">
              <label className="announce-label">To (draft recipient — edit to redirect)
                <input className="announce-input" value={announceTo} onChange={e=>onChangeTo(e.target.value)} placeholder="you@nutanix.com" />
              </label>
              <label className="announce-label">Subject
                <input className="announce-input" value={announceSubject} onChange={e=>onChangeSubject(e.target.value)} />
              </label>
              <p className="announce-meta">AI: {announce.aiUsed ? 'generated' : 'fallback template'} • {announce.featureCount} feature(s) • GA {announce.gaDate || 'TBD'}</p>
            </div>
            <div className="announce-review">
              <div className="announce-preview-pane">
                <div className="announce-pane-title">Preview (how it will look)</div>
                <div className="announce-preview" dangerouslySetInnerHTML={{ __html: announceHtml }} />
              </div>
              <div className="announce-edit-pane">
                <div className="announce-pane-title">Edit HTML (changes reflect after send)
                </div>
                <textarea className="announce-textarea" value={announceHtml} onChange={e=>onChangeHtml(e.target.value)} rows={10} placeholder="Edit announcement HTML here..." />
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn-primary" onClick={onSend} disabled={announce.sending || !announceHtml.trim()}>{announce.sending ? 'Sending…' : 'Send Draft'}</button>
              <button className="btn-secondary" onClick={onClose} disabled={announce.sending}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
