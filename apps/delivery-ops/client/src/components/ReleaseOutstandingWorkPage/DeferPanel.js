import React from 'react';
import { jiraSearchUrl } from '../../release/services/releaseBriefService';
import { TicketHead, CommentBar, IssueMetaPills } from './IssueCards';

export function DeferPanel({ data, release, jiraBase, comments, setComment, runWithComment, actionKey, postComment, defer }) {
  return (
    <section className="dwb__panel" role="tabpanel">
      <div className="dwb__panel-head">
        <div>
          <h2>QA DRI — Deferral Label</h2>
          <p className="dwb__panel-hint">
            Justification filled · in {release}-All · not on {release} · still need{' '}
            <code>{data.labels.deferred}</code>. Blue edge = someone other than Dev DRI
            moved it off — Defer still allowed.
            {data.qaDRIs?.length ? ` QA DRIs: ${data.qaDRIs.join(', ')}.` : ''}
          </p>
        </div>
        <a
          className="dwb__tab-link"
          href={jiraSearchUrl(jiraBase, data.jql.awaitingDeferral)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in JIRA ↗
        </a>
      </div>

      {(data.awaitingDeferral || []).length === 0 ? (
        <p className="dwb__empty">Nothing waiting for a deferral label.</p>
      ) : (
        <div className="dwb__list">
          {data.awaitingDeferral.map((row) => (
            <article
              key={row.key}
              className={`dwb__card${
                row.highlightNonDriMove ? ' dwb__card--nondri' : ''
              }`}
            >
              <div className="dwb__card-main">
                <TicketHead jiraBase={jiraBase} row={row} release={release} />
                <IssueMetaPills
                  row={row}
                  extra={
                    <>
                      <span className="dwb__pill">
                        <strong>In</strong> {release}-All
                      </span>
                      <span className="dwb__pill">
                        <strong>Not on</strong> {release} · now{' '}
                        {(row.fixVersions || []).join(', ') || '—'}
                      </span>
                      <span
                        className={`dwb__pill${
                          row.highlightNonDriMove ? ' dwb__pill--accent' : ''
                        }`}
                      >
                        <strong>Moved off by</strong> {row.movedBy || '—'}
                        {row.highlightNonDriMove ? ' · not Dev DRI' : ''}
                        {row.movedByDevDri === true ? ' · Dev DRI' : ''}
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
                <button
                  type="button"
                  className="dwb__btn"
                  disabled={actionKey === `defer:${row.key}`}
                  onClick={() => runWithComment(row.key, (c) => defer(row.key, c))}
                >
                  {actionKey === `defer:${row.key}` ? 'Labeling…' : 'Defer'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
