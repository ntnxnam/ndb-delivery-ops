import React from 'react';
import DirectionColumn from '../DirectionColumn';
import DependencySwimlanes from '../DependencySwimlanes';

export function IWaitPanel({
  showIWait,
  data,
  iWait,
  projectIssues,
  chainExtras,
  jiraBaseUrl,
  iWaitJiraUrl,
  iWaitJql,
  activeEwMeta,
  componentFilter,
}) {
  if (!showIWait || !data) return null;
  return (
    <div
      role="tabpanel"
      id="dv-panel-i_wait"
      aria-labelledby="dv-tab-i_wait"
      className="dv-tab-panel"
    >
      <DependencySwimlanes
        iWaitIssues={iWait}
        theyWaitIssues={[]}
        projectIssues={projectIssues}
        chainExtras={chainExtras}
        jiraBaseUrl={jiraBaseUrl}
        iWaitJiraUrl={iWaitJiraUrl}
        iWaitJql={iWaitJql}
        showIWait
        showTheyWait={false}
        title={`We wait on them — ${activeEwMeta.label}${
          componentFilter ? ` · ${componentFilter}` : ''
        }`}
        weWaitHeading="Our project → waits on → partner"
        previouslyLinked={data.previouslyLinked}
      />
      <details className="dv-drill">
        <summary>Full ticket list (drill-in) — {activeEwMeta.label}</summary>
        <DirectionColumn
          title={`We wait on them (${activeEwMeta.label}${
            componentFilter ? ` · ${componentFilter}` : ''
          })`}
          subtitle={
            componentFilter
              ? `Partner tickets with component ${componentFilter}`
              : activeEwMeta.hint
          }
          issues={iWait}
          jiraBaseUrl={jiraBaseUrl}
          jiraUrl={iWaitJiraUrl}
          jql={iWaitJql}
          emptyHint={`No “we wait on them” tickets in ${activeEwMeta.label} for current filters.`}
        />
      </details>
    </div>
  );
}

export function TheyWaitPanel({
  showTheyWait,
  data,
  iWaitAll,
  theyWait,
  projectIssues,
  chainExtras,
  jiraBaseUrl,
  theyWaitJiraUrl,
  theyWaitJql,
  activeEwMeta,
  componentFilter,
}) {
  if (!showTheyWait || !data) return null;
  return (
    <div
      role="tabpanel"
      id="dv-panel-they_wait"
      aria-labelledby="dv-tab-they_wait"
      className="dv-tab-panel"
    >
      <DependencySwimlanes
        iWaitIssues={iWaitAll}
        theyWaitIssues={theyWait}
        projectIssues={projectIssues}
        chainExtras={chainExtras}
        jiraBaseUrl={jiraBaseUrl}
        theyWaitJiraUrl={theyWaitJiraUrl}
        theyWaitJql={theyWaitJql}
        showIWait={false}
        showTheyWait
        title={`They wait on us — ${activeEwMeta.label}${
          componentFilter ? ` · ${componentFilter}` : ''
        }`}
        previouslyLinked={data.previouslyLinked}
        story={
          <>
            Outside partners waiting on our NDB tickets. Read left → right:{' '}
            <strong>Partner</strong>
            <span className="dv-edge-arrow-line"> → waits on → </span>
            <strong>Our ticket</strong>. Peer NDB pairs are not listed here.
            {componentFilter ? (
              <>
                {' '}
                Showing component <strong>{componentFilter}</strong>.
              </>
            ) : null}
          </>
        }
        legend={
          <>
            <strong>Partner (outside NDB)</strong>
            <span className="dv-edge-arrow-line">→ waits on →</span>
            <strong>Our ticket</strong>
          </>
        }
      />
      {theyWait.length > 0 ? (
        <details className="dv-drill">
          <summary>Full ticket list (drill-in) — {activeEwMeta.label}</summary>
          <DirectionColumn
            title={`They wait on us (${activeEwMeta.label}${
              componentFilter ? ` · ${componentFilter}` : ''
            })`}
            subtitle={
              componentFilter
                ? `Partner tickets with component ${componentFilter}`
                : activeEwMeta.hint
            }
            issues={theyWait}
            jiraBaseUrl={jiraBaseUrl}
            jiraUrl={theyWaitJiraUrl}
            jql={theyWaitJql}
            emptyHint="None for this filter."
            hideEmptyBuckets
          />
        </details>
      ) : (
        <p className="dv-empty">
          {componentFilter
            ? `No partners with component ${componentFilter} waiting on us in ${activeEwMeta.label}.`
            : `No outside-NDB partners waiting on us in ${activeEwMeta.label}. For ERA↔ERA (Peer NDB) deps, open We wait on them → Peer NDB.`}
        </p>
      )}
    </div>
  );
}
