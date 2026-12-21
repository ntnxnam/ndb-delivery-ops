import React from 'react';
import { jiraSearchUrl } from '../../release/services/releaseBriefService';
import { OrgChip, TicketHead, CommentBar, ChaseStatusUpdateBtn, IssueMetaPills } from './IssueCards';

export function MustFixPanel({ data, release, jiraBase, mustFixRows, orgFilter, setOrgFilter, comments, setComment, runWithComment, actionKey, postComment, chaseStatusUpdate }) {
  return (
    <section className="dwb__panel" role="tabpanel">
      <div className="dwb__panel-head">
        <div>
          <h2>Must-fix</h2>
          <p className="dwb__panel-hint">
            Label <code>{data.labels.mustFix}</code> — Dev DRI, QA DRI, or QA team
            member. Keep in release. No deferral justification. Ask for a status-update
            comment when silent ≥
            {(data.mustFix[0] && data.mustFix[0].statusStaleHours) || 12}h. Chip = who
            added the label.
          </p>
        </div>
        <a
          className="dwb__tab-link"
          href={jiraSearchUrl(jiraBase, data.jql.mustFix)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in JIRA ↗
        </a>
      </div>

      <div className="dwb__chips">
        <button
          type="button"
          className={`dwb__chip${orgFilter === 'All' ? ' dwb__chip--active' : ''}`}
          onClick={() => setOrgFilter('All')}
        >
          All {data.mustFix.length}
        </button>
        {['QA', 'Serv', 'PM', 'Other'].map((o) => (
          <OrgChip
            key={o}
            org={o}
            count={data.orgCounts?.[o] ?? 0}
            active={orgFilter === o}
            onClick={() => setOrgFilter(o)}
          />
        ))}
      </div>

      {mustFixRows.length === 0 ? (
        <p className="dwb__empty">No open must-fix tickets for this filter.</p>
      ) : (
        <div className="dwb__list">
          {mustFixRows.map((row) => (
            <article
              key={row.key}
              className={`dwb__card${row.needsStatusUpdate ? ' dwb__card--miss' : ''}`}
            >
              <div className="dwb__card-main">
                <TicketHead
                  jiraBase={jiraBase}
                  row={row}
                  release={release}
                  showJustification={false}
                />
                <IssueMetaPills
                  row={row}
                  extra={
                    <>
                      <span className="dwb__pill">
                        <strong>fixVersion</strong>{' '}
                        {(row.fixVersions || []).join(', ') || '—'}
                      </span>
                      <span
                        className={`dwb__pill${
                          row.needsStatusUpdate ? ' dwb__pill--warn' : ''
                        }`}
                        title={row.lastActivityAt || undefined}
                      >
                        <strong>Last activity</strong> {row.lastActivityAge || '—'}
                      </span>
                      {row.needsStatusUpdate ? (
                        <span
                          className="dwb__chip dwb__chip--stale"
                          title={row.lastActivityAt || undefined}
                        >
                          &gt;{row.statusStaleHours || 12}h no update
                        </span>
                      ) : null}
                      <span className="dwb__pill">
                        <strong>Added by</strong> {row.mustFixAuthor || '—'}
                      </span>
                      <span className={`dwb__chip dwb__chip--${row.mustFixOrg || 'Other'}`}>
                        {row.mustFixOrg || 'Other'}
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
                <ChaseStatusUpdateBtn
                  row={row}
                  busy={actionKey === `status:${row.key}`}
                  onChase={() => chaseStatusUpdate(row.key)}
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
