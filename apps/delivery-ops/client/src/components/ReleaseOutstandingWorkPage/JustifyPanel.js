import React from 'react';
import { jiraSearchUrl } from '../../release/services/releaseBriefService';
import { TicketHead, CommentBar, ChaseJustificationBtn, IssueMetaPills } from './IssueCards';

export function JustifyPanel({ data, release, jiraBase, needsJustification, comments, setComment, runWithComment, actionKey, postComment, chaseJustification }) {
  return (
    <section className="dwb__panel" role="tabpanel">
      <div className="dwb__panel-head">
        <div>
          <h2>Dev — Justification</h2>
          <p className="dwb__panel-hint">
            In {release}-All, not currently on {release}, still missing the deferred label
            and a real justification. Dev fills why deferred; Tag assignee (and manager)
            to chase. After it is filled, the ticket moves to QA Deferral Label.
            {data.devDRIs?.length ? ` Dev DRIs (CC): ${data.devDRIs.join(', ')}.` : ''}
          </p>
        </div>
        <a
          className="dwb__tab-link"
          href={jiraSearchUrl(jiraBase, data.jql.needsJustification)}
          target="_blank"
          rel="noopener noreferrer"
          title={`Full ${release}-All · not on ${release} pool in JIRA. This tab lists unanswered/default justification only.`}
        >
          Open in JIRA ↗
        </a>
      </div>

      {needsJustification.length === 0 ? (
        <p className="dwb__empty">No tickets missing a real deferral justification.</p>
      ) : (
        <>
          {(data.awaitingDeferral || []).length + needsJustification.length >
          needsJustification.length ? (
            <p className="dwb__panel-hint">
              Showing {needsJustification.length} unanswered/default of{' '}
              {needsJustification.length + (data.awaitingDeferral || []).length} in the{' '}
              {release}-All · not on {release} pool (Open in JIRA ↗).
            </p>
          ) : null}
        <div className="dwb__list">
          {needsJustification.map((row) => (
            <article key={row.key} className="dwb__card dwb__card--nondri">
              <div className="dwb__card-main">
                <TicketHead jiraBase={jiraBase} row={row} release={release} />
                <IssueMetaPills
                  row={row}
                  extra={
                    <>
                      <span className="dwb__pill dwb__pill--accent">
                        <strong>In</strong> {release}-All
                      </span>
                      <span className="dwb__pill">
                        <strong>Not on</strong> {release} · now{' '}
                        {(row.fixVersions || []).join(', ') || '—'}
                      </span>
                      <span className="dwb__pill">
                        <strong>Moved off by</strong> {row.movedBy || '—'}
                        {row.movedByDevDri === true ? ' · Dev DRI' : ''}
                        {row.highlightNonDriMove ? ' · not Dev DRI' : ''}
                      </span>
                    </>
                  }
                />
              </div>

              <CommentBar
                value={comments[row.key]}
                onChange={(v) => setComment(row.key, v)}
                posting={actionKey === `comment:${row.key}`}
                lastComment={row.lastComment}
                onPost={() =>
                  runWithComment(row.key, (c) => postComment(row.key, c))
                }
              />

              <div className="dwb__actions">
                <ChaseJustificationBtn
                  row={row}
                  busy={actionKey === `chase:${row.key}`}
                  onChase={() => chaseJustification(row.key)}
                />
              </div>
            </article>
          ))}
        </div>
        </>
      )}
    </section>
  );
}
