import React, { useEffect, useRef, useState } from 'react';
import { authenticatedGet } from '../../shared/services/apiService';
import { adminAuth } from '../../hooks/useTeamAdmin';

const JIRA_BASE = 'https://jira.nutanix.com';

function jiraHref(base, jql) {
  if (!jql) return null;
  return `${String(base || JIRA_BASE).replace(/\/+$/, '')}/issues/?jql=${encodeURIComponent(jql)}`;
}

function ticketHref(base, key) {
  return `${String(base || JIRA_BASE).replace(/\/+$/, '')}/browse/${key}`;
}

export default function MyWorkDrill({ open, onClose, title, jql, issues, total, jiraBase }) {
  const closeRef = useRef(null);
  const [lazyIssues, setLazyIssues] = useState(null);
  const [lazyLoading, setLazyLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setLazyIssues(null);
      return;
    }
    const hasSample = Array.isArray(issues) && issues.length > 0;
    const needsFetch = !hasSample && jql && (total == null || total > 0);
    if (!needsFetch) {
      setLazyIssues(null);
      return;
    }
    let cancelled = false;
    setLazyLoading(true);
    authenticatedGet(`/api/my-work/drill-sample?jql=${encodeURIComponent(jql)}`, {}, adminAuth())
      .then((res) => {
        if (!cancelled) setLazyIssues(res.data?.issuesSample || []);
      })
      .catch(() => {
        if (!cancelled) setLazyIssues([]);
      })
      .finally(() => {
        if (!cancelled) setLazyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, jql, issues, total]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const rows = lazyIssues != null ? lazyIssues : (Array.isArray(issues) ? issues : []);
  const count = typeof total === 'number' ? total : rows.length;
  const truncated = typeof total === 'number' ? rows.length < total : false;
  const jiraUrl = jiraHref(jiraBase, jql);
  const lead = count === 0
    ? 'No issues in this scope.'
    : `${count} issue${count === 1 ? '' : 's'} in this scope — oldest and most recent in panel sample.`;

  return (
    <div
      className="oc-drill-overlay open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mwd-drill-title"
      aria-describedby="mwd-drill-lead"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="oc-drill-panel">
        <div className="oc-drill-head">
          <div>
            <h3 id="mwd-drill-title">
              {title} · {count}
            </h3>
            <p id="mwd-drill-lead" className="oc-story oc-story-tight oc-drill-lead">
              {lead}
            </p>
          </div>
          <button type="button" className="oc-btn" ref={closeRef} onClick={onClose} aria-label="Close drill panel">
            Close ✕
          </button>
        </div>

        <p className="oc-drill-stats">
          {lazyLoading ? <span className="oc-muted">Loading sample… · </span> : null}
          {truncated ? (
            <span className="oc-muted">Showing {rows.length} of {count} in-panel · </span>
          ) : null}
          {jiraUrl ? (
            <a href={jiraUrl} target="_blank" rel="noopener noreferrer">
              Open in JIRA ↗
            </a>
          ) : null}
        </p>

        {lazyLoading ? (
          <p className="oc-muted">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="oc-muted">No issues</p>
        ) : (
          <div className="oc-table-wrap oc-drill-table-wrap">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">Key</th>
                  <th scope="col">Issue Type</th>
                  <th scope="col">Summary</th>
                  <th scope="col">Status</th>
                  <th scope="col">Priority</th>
                  <th scope="col">Assignee</th>
                  <th scope="col">Age</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((iss) => (
                  <tr key={iss.key}>
                    <td>
                      <a href={ticketHref(jiraBase, iss.key)} target="_blank" rel="noopener noreferrer">
                        {iss.key}
                      </a>
                    </td>
                    <td>{iss.issueType || '—'}</td>
                    <td className="oc-table-summary">{iss.summary || '—'}</td>
                    <td>
                      <span className="oc-badge oc-badge-oncall-status">{iss.status || '—'}</span>
                    </td>
                    <td>{iss.priority || '—'}</td>
                    <td>{iss.assignee || '—'}</td>
                    <td>{iss.ageDays != null ? `${iss.ageDays}d` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
