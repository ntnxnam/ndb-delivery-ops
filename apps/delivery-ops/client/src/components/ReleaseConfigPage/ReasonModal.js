import React, { useState } from 'react';

function ReasonModal({ version, changedCols, onConfirm, onCancel }) {
  const [reason, setReason] = useState('');
  const hasGA = changedCols.some(c => c.isGA);
  return (
    <div className="modal-backdrop">
      <div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="reason-modal-title">
        <h3 id="reason-modal-title">Why are these dates changing? — {version}</h3>
        <p className="modal-subtitle">Changed: {changedCols.map(c => c.label).join(', ')}.</p>
        {hasGA && (
          <p className="modal-warning">
            GA change will update JIRA (FEAT + ERA) and notify the team by email.
          </p>
        )}
        <label htmlFor="reason-input" className="reason-label">Reason</label>
        <textarea
          id="reason-input"
          className="reason-textarea"
          placeholder="Explain why (e.g. dependency slip, scope change, QA bandwidth)…"
          value={reason}
          onChange={e => setReason(e.target.value)}
          rows={4}
          autoFocus
        />
        <div className="modal-actions">
          <button className="btn-primary" onClick={() => onConfirm(reason)} disabled={!reason.trim()}>Save</button>
          <button className="btn-secondary" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export default ReasonModal;
