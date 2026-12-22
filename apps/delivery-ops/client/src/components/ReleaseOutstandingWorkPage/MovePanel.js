import React from 'react';
import { jiraSearchUrl } from '../../release/services/releaseBriefService';
import { TicketHead, CommentBar, IssueMetaPills } from './IssueCards';

export function MovePanel({ data, release, jiraBase, comments, setComment, runWithComment, actionKey, postComment, move, mustFix }) {
  return (
    <section className="dwb__panel" role="tabpanel">
      <div className="dwb__panel-head">
        <div>
          <h2>Dev DRI — Move</h2>
          <p className="dwb__panel-hint">
            Still on {release} · no mustfix / deferred. P0/P1 → next dot · else → next
            major/minor that exists.
            {data.devDRIs?.length ? ` Dev DRIs: ${data.devDRIs.join(', ')}.` : ''}
          </p>
        </div>
        <a
          className="dwb__tab-link"
          href={jiraSearchUrl(jiraBase, data.jql.candidates)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in JIRA ↗
        </a>
      </div>

      {(data.candidates || []).length === 0 ? (
        <p className="dwb__empty">No open Bug/Improvement candidates on {release}.</p>
      ) : (
        <div className="dwb__list">
          {data.candidates.map((row) => (
            <article
              key={row.key}
              className={`dwb__card${!row.targetExists ? ' dwb__card--miss' : ''}`}
            >
              <div className="dwb__card-main">
                <TicketHead jiraBase={jiraBase} row={row} release={release} />
                <IssueMetaPills
                  row={row}
                  extra={
                    <>
                      <span className="dwb__pill">
                        <strong>Now</strong>{' '}
                        {(row.fixVersions || []).join(', ') || '—'}
                      </span>
                      <span
                        className={`dwb__pill${!row.targetExists ? ' dwb__pill--warn' : ''}`}
                      >
                        <strong>Expected target</strong> {row.rulebook?.target || '—'}
                      </span>
                      {!row.targetExists ? (
                        <span className="dwb__pill dwb__pill--warn">
                          Create version in JIRA first
                        </span>
                      ) : (
                        <span className="dwb__muted">{row.rulebook?.reason}</span>
                      )}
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
                  disabled={!row.canMove || actionKey === `move:${row.key}`}
                  onClick={() => runWithComment(row.key, (c) => move(row.key, c))}
                >
                  {actionKey === `move:${row.key}` ? 'Moving…' : 'Move'}
                </button>
                <button
                  type="button"
                  className="dwb__btn dwb__btn--must"
                  disabled={actionKey === `mustfix:${row.key}`}
                  onClick={() => runWithComment(row.key, (c) => mustFix(row.key, c))}
                  title={`Add ${data.labels.mustFix}`}
                >
                  Must-fix
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
