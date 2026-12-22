/**
 * DateMoverForm — move a gate date and audit to Confluence.
 * Reason is required; each move adds a row to the audit table.
 * Gate field IDs are team-scoped (CC, CG, PG) via productService.
 */

import React, { useState } from 'react';
import { authenticatedPost } from '../../shared/services/apiService';
import './DateMoverForm.css';

// Gate options — JIRA field IDs for CC/CG/PG, team-scoped via productService on the server.
const GATE_DATE_OPTIONS = [
  { id: 'customfield_11067', label: 'Code Complete (CC)', short: 'CC' },
  { id: 'customfield_35863', label: 'Commit Gate (CG)', short: 'CG' },
  { id: 'customfield_35864', label: 'Promotion Gate (PG)', short: 'PG' },
];

export default function DateMoverForm({
  productId,
  defaultTicketKey = '',
  defaultFieldId = 'customfield_11067',
  defaultConfluencePageId = '',
  defaultTableAnchorId = '',
  onSuccess,
}) {
  const [ticketKey, setTicketKey] = useState(defaultTicketKey);
  const [fieldId, setFieldId] = useState(defaultFieldId);
  const [newDate, setNewDate] = useState('');
  const [reason, setReason] = useState('');
  const [confluencePageId, setConfluencePageId] = useState(defaultConfluencePageId);
  const [tableAnchorId, setTableAnchorId] = useState(defaultTableAnchorId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);
  const [authHint, setAuthHint] = useState('');

  const D30_BANNER = 'Reason required — every gate move is audited to Confluence.';

  const validate = () => {
    if (!ticketKey.trim()) return 'Ticket key is required (e.g. FEAT-1234)';
    if (!GATE_DATE_OPTIONS.some((o) => o.id === fieldId)) return 'Pick a gate (CC / CG / PG)';
    if (!newDate) return 'New date is required (YYYY-MM-DD)';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return 'Date must be YYYY-MM-DD';
    if (!reason.trim()) return 'Reason is required';
    if (!confluencePageId.trim()) return 'Confluence page ID is required for the audit row';
    if (!tableAnchorId.trim()) return 'Table anchor ID is required for the audit row';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setAuthHint('');
    setSuccess(null);
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        ticketKey: ticketKey.trim(),
        fieldId,
        newDate,
        reason: reason.trim(),
        audit: {
          confluencePageId: confluencePageId.trim(),
          tableAnchorId: tableAnchorId.trim(),
        },
        // Pass productId when team-scoped (server resolves via productService D34);
        // omit or null falls back to default product on server.
        ...(productId ? { productId } : {}),
      };
      const res = await authenticatedPost('/api/date-mover/move-gate-date', body);
      // authenticatedPost returns axios response; success payload at res.data.data
      const payload = res.data?.data || res.data;
      setSuccess(payload);
      if (onSuccess) onSuccess(payload);
    } catch (errObj) {
      const status = errObj.response?.status;
      const data = errObj.response?.data;
      if (status === 403) {
        const hint = 'Requires RM or TPM role';
        setAuthHint(hint);
        setError(data?.error || data?.message || `Forbidden (${status}): ${hint}`);
      } else if (data?.code === 'empty_reason') {
        setError(data.message || 'Reason is required');
      } else if (data?.code) {
        setError(`${data.code}: ${data.message || data.error || 'Move failed'}`);
      } else {
        setError(
          data?.error ||
            data?.message ||
            errObj.message ||
            'Move failed — check inputs and try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="date-mover-form" data-testid="date-mover-form">
      <div className="date-mover-banner" role="note" aria-label="Audit requirement">
        <span className="date-mover-banner-icon" aria-hidden="true">
          &#9673;
        </span>
        <span className="date-mover-banner-text">{D30_BANNER}</span>
        <span className="date-mover-banner-detail">
          Reason is saved to the Confluence audit table.
        </span>
      </div>

      <h2 className="date-mover-title">Move gate date</h2>
      <p className="date-mover-subtitle">
        Gate dates by team{productId ? <> — team {productId}</> : <> (default team when none selected)</>}.
      </p>

      <form onSubmit={handleSubmit} className="date-mover-fields" noValidate>
        <div className="date-mover-row">
          <div className="date-mover-field">
            <label htmlFor="dm-ticketKey">Ticket key *</label>
            <input
              id="dm-ticketKey"
              type="text"
              value={ticketKey}
              onChange={(e) => setTicketKey(e.target.value)}
              placeholder="FEAT-1234 or ERA-5678"
              autoComplete="off"
              className="date-mover-input"
            />
          </div>
          <div className="date-mover-field">
            <label htmlFor="dm-gate">Gate *</label>
            <select
              id="dm-gate"
              value={fieldId}
              onChange={(e) => setFieldId(e.target.value)}
              className="date-mover-input"
            >
              {GATE_DATE_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label} — {o.id}
                </option>
              ))}
            </select>
            <span className="date-mover-help">Gate field depends on team</span>
          </div>
          <div className="date-mover-field">
            <label htmlFor="dm-newDate">New date *</label>
            <input
              id="dm-newDate"
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="date-mover-input"
            />
          </div>
        </div>

        <div className="date-mover-field date-mover-field--full">
          <label htmlFor="dm-reason">Reason *</label>
          <textarea
            id="dm-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this gate moving? This text is audited to Confluence."
            rows={3}
            className="date-mover-input date-mover-textarea"
            required
            aria-required="true"
          />
          <span className="date-mover-help">Empty or whitespace-only reasons are rejected.</span>
        </div>

        <div className="date-mover-row">
          <div className="date-mover-field">
            <label htmlFor="dm-pageId">Confluence page ID *</label>
            <input
              id="dm-pageId"
              type="text"
              value={confluencePageId}
              onChange={(e) => setConfluencePageId(e.target.value)}
              placeholder="e.g. 123456789"
              className="date-mover-input"
            />
            <span className="date-mover-help">Audit table lives on this page</span>
          </div>
          <div className="date-mover-field">
            <label htmlFor="dm-anchorId">Table anchor ID *</label>
            <input
              id="dm-anchorId"
              type="text"
              value={tableAnchorId}
              onChange={(e) => setTableAnchorId(e.target.value)}
              placeholder="e.g. gate-audit-log"
              className="date-mover-input"
            />
            <span className="date-mover-help">Marker id of the audit table on the page</span>
          </div>
        </div>

        <div className="date-mover-actions">
          <button type="submit" disabled={submitting} className="date-mover-submit">
            {submitting ? 'Moving…' : 'Move gate date'}
          </button>
          <span className="date-mover-actions-hint">
            RM or TPM role required
          </span>
        </div>
      </form>

      {error && (
        <div className="date-mover-error" role="alert">
          {error}
          {authHint && <span className="date-mover-error-hint"> — {authHint}</span>}
        </div>
      )}
      {authHint && !error.includes(authHint) && (
        <div className="date-mover-hint" role="status">
          {authHint}. Move requires RM or TPM.
        </div>
      )}
      {success && (
        <div className="date-mover-success" role="status">
          Moved <strong>{success.ticketKey}</strong> {success.fieldLabel || fieldId} from{' '}
          <code>{success.previousValue ?? '(unset)'}</code> → <code>{success.newValue}</code>.
          {success.audit && (
            <span>
              {' '}
              Audited to Confluence page <code>{success.audit.pageId}</code> v{success.audit.confluenceVersion}.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
