import React from 'react';
import { browseUrl, labelChipFlags, formatIssueAge } from './helpers';

export function OrgChip({ org, count, active, onClick }) {
  const o = org || 'Other';
  return (
    <button
      type="button"
      className={`dwb__chip dwb__chip--${o}${active ? ' dwb__chip--active' : ''}`}
      onClick={onClick}
    >
      {o}
      {count != null ? ` ${count}` : ''}
    </button>
  );
}

export function CommentBar({ value, onChange, onPost, posting, disabled, lastComment }) {
  const hasText = Boolean((value || '').trim());
  return (
    <div className="dwb__card-side">
      {lastComment?.body ? (
        <div className="dwb__last-comment" title={lastComment.created || undefined}>
          <div className="dwb__last-comment-meta">
            Last comment
            {lastComment.author ? ` · ${lastComment.author}` : ''}
            {lastComment.age ? ` · ${lastComment.age}` : ''}
          </div>
          <div className="dwb__last-comment-body">{lastComment.body}</div>
        </div>
      ) : lastComment === null ? (
        <div className="dwb__last-comment dwb__last-comment--empty">No comments yet</div>
      ) : null}
      <textarea
        className="dwb__comment"
        rows={2}
        placeholder="JIRA comment (optional)…"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="dwb__actions" style={{ justifyContent: 'flex-start' }}>
        <button
          type="button"
          className="dwb__btn dwb__btn--ghost"
          disabled={!hasText || posting || disabled}
          onClick={onPost}
        >
          {posting ? 'Posting…' : 'Post comment'}
        </button>
      </div>
    </div>
  );
}

export function TicketHead({ jiraBase, row, release, showJustification = true }) {
  const justification = (row.deferralJustification || '').trim();
  const missing = Boolean(row.missingJustification) || !justification;
  const { isMustFix, isDeferred } = labelChipFlags(row, release);
  return (
    <div>
      <a
        className="dwb__key"
        href={browseUrl(jiraBase, row.key)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {row.key}
      </a>
      {isMustFix ? (
        <span className="dwb__label-chip dwb__label-chip--mustfix">Must-fix</span>
      ) : null}
      {isDeferred ? (
        <span className="dwb__label-chip dwb__label-chip--deferred">Allowed deferral</span>
      ) : null}
      {row.cfdCfiCategory ? (
        <span className="dwb__label-chip dwb__label-chip--cfdcfi">{row.cfdCfiCategory}</span>
      ) : null}
      <span className="dwb__sum">{row.summary}</span>
      {showJustification ? (
        missing ? (
          <div className="dwb__justification dwb__justification--miss">
            <span className="dwb__justification-label">Justification</span>
            <span className="dwb__justification-body">
              Not filled (empty or default preset)
              {row.assignee || row.assigneeManager
                ? ` · ${row.assignee || '—'}${row.assigneeManager ? ` / ${row.assigneeManager}` : ''}`
                : ''}
            </span>
          </div>
        ) : (
          <div className="dwb__justification">
            <span className="dwb__justification-label">Justification</span>
            <span className="dwb__justification-body">{justification}</span>
          </div>
        )
      ) : null}
    </div>
  );
}

export function ChaseJustificationBtn({ row, busy, onChase }) {
  if (!row.missingJustification) return null;
  const nudgeHint = row.lastNudgeAt
    ? `Last nudge ${row.lastNudgeAge || ''}`.trim()
    : 'Never nudged';
  return (
    <div className="dwb__chase">
      <button
        type="button"
        className="dwb__btn dwb__btn--chase"
        disabled={!row.canChaseJustification || busy}
        title={
          row.canChaseJustification
            ? `${nudgeHint}. Tags assignee, manager, Dev/QA DRIs, and always CCs you.`
            : 'No assignee or Assignee Manager to tag'
        }
        onClick={onChase}
      >
        {busy ? 'Tagging…' : 'Tag for justification'}
      </button>
      <span
        className="dwb__nudge-age"
        title={row.lastNudgeAt ? `Last nudge at ${row.lastNudgeAt}` : 'No prior nudge comment found'}
      >
        {nudgeHint}
      </span>
    </div>
  );
}

export function ChaseStatusUpdateBtn({ row, busy, onChase }) {
  const hours = row.statusStaleHours || 12;
  const activityHint = row.lastActivityAge
    ? `Last activity ${row.lastActivityAge}`
    : 'No recent activity';
  const nudgeHint = row.lastStatusNudgeAt
    ? `Last status ask ${row.lastStatusNudgeAge || ''}`.trim()
    : 'Never asked for status';
  if (!row.needsStatusUpdate) {
    return (
      <div className="dwb__chase">
        <span className="dwb__chip dwb__chip--fresh" title={row.lastActivityAt || undefined}>
          Fresh · {activityHint}
        </span>
        <span className="dwb__nudge-age">Chase after {hours}h silence</span>
      </div>
    );
  }
  return (
    <div className="dwb__chase">
      <span
        className="dwb__chip dwb__chip--stale"
        title={row.lastActivityAt || undefined}
      >
        &gt;{hours}h no update
      </span>
      <button
        type="button"
        className="dwb__btn dwb__btn--chase"
        disabled={!row.canChaseStatusUpdate || busy}
        title={
          row.canChaseStatusUpdate
            ? `${activityHint}. Asks assignee for a status-update comment; CCs manager + DRIs.`
            : 'No assignee or Assignee Manager to tag'
        }
        onClick={onChase}
      >
        {busy ? 'Asking…' : 'Ask for status update'}
      </button>
      <span
        className="dwb__nudge-age"
        title={
          row.lastStatusNudgeAt
            ? `Last status ask at ${row.lastStatusNudgeAt}`
            : 'No prior status-ask comment'
        }
      >
        {nudgeHint}
      </span>
    </div>
  );
}

export function IssueMetaPills({ row, extra }) {
  const created = row.created || null;
  const age = row.createdAge || formatIssueAge(created);
  return (
    <div className="dwb__meta">
      <span className="dwb__pill">
        <strong>Pri</strong> {row.priority || '—'}
      </span>
      <span className="dwb__pill" title={created ? `Created ${created}` : undefined}>
        <strong>Age</strong> {age || '—'}
      </span>
      <span className="dwb__pill">
        <strong>Affected</strong>{' '}
        {(row.affectedVersions || []).join(', ') || '—'}
      </span>
      <span className="dwb__pill">
        <strong>Assignee</strong> {row.assignee || '—'}
      </span>
      <span className="dwb__pill">
        <strong>QA</strong> {row.qaContact || '—'}
      </span>
      {extra}
    </div>
  );
}
