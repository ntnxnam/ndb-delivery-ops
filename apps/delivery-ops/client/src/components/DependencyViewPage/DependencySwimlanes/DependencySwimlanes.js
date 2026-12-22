import React, { useMemo } from 'react';
import PreviouslyLinkedBlock from '../PreviouslyLinkedBlock';
import { useTeam } from '../../../contexts/TeamContext';
import { EW_LANES, MAX_DEPTH } from './constants';
import { indexIssues } from './issueHelpers';
import { buildWeWaitTrees, buildTheyWaitTrees } from './treeBuilders';
import { groupProjectTreesByEw, EdgeLane } from './viewComponents';

/**
 * Who waits on whom — clear multi-hop chains:
 * Project → waits on → them → waits on → someone → …
 */
export default function DependencySwimlanes({
  iWaitIssues,
  theyWaitIssues,
  projectIssues,
  chainExtras,
  jiraBaseUrl,
  iWaitJiraUrl,
  iWaitJql,
  theyWaitJiraUrl,
  theyWaitJql,
  showIWait = true,
  showTheyWait = true,
  title = 'Who waits on whom',
  story = null,
  legend = null,
  sectionClassName = '',
  weWaitHeading = 'We wait on them (and who they wait on)',
  previouslyLinked = null,
}) {
  const { selectedTeam } = useTeam();
  const homeProjects = useMemo(() => selectedTeam?.homeProjects || [], [selectedTeam?.homeProjects]);
  const model = useMemo(() => {
    const lists = [
      iWaitIssues || [],
      theyWaitIssues || [],
      projectIssues || [],
      chainExtras || [],
    ];
    const { resolve } = indexIssues(lists, homeProjects);
    const weBlockerKeys = new Set((iWaitIssues || []).map((i) => i?.key).filter(Boolean));
    const we = buildWeWaitTrees(iWaitIssues, projectIssues, resolve, homeProjects);
    const they = buildTheyWaitTrees(theyWaitIssues, resolve, weBlockerKeys, homeProjects);
    // Count only roots that survived Peer NDB / Q3-blocker filtering
    const theyRootCount = they.length;
    return {
      we,
      they,
      weByEw: groupProjectTreesByEw(we, 'we'),
      theyByEw: groupProjectTreesByEw(they, 'they'),
      iCount: (iWaitIssues || []).length,
      theyCount: theyRootCount,
    };
  }, [iWaitIssues, theyWaitIssues, projectIssues, chainExtras, homeProjects]);

  if (!showIWait && !showTheyWait) return null;

  const storyText =
    story ||
    'Read left → right. If one ticket waits on several, they stack under the same "waits on" arrow (up to ' +
      MAX_DEPTH +
      ' hops).';
  const legendNode = legend || (
    <>
      <strong>Project</strong>
      <span className="dv-edge-arrow-line">→ waits on (N) →</span>
      <strong>Them…</strong>
    </>
  );

  return (
    <section
      className={`dv-swimlanes${sectionClassName ? ` ${sectionClassName}` : ''}`}
      aria-label={typeof title === 'string' ? title : 'Who waits on whom'}
    >
      <header className="dv-swim-head">
        <h2>{title}</h2>
        <p className="dv-swim-story">{storyText}</p>
        <p className="dv-swim-legend" aria-hidden="true">
          {legendNode}
        </p>
      </header>
      {!homeProjects.length ? (
        <div className="dv-banner dv-banner--warning" role="note" style={{ marginBottom: '0.75rem' }}>
          Home projects not configured — set them in Admin
        </div>
      ) : null}

      {showIWait ? (
        <div className="dv-edge-section">
          <div className="dv-edge-section-head">
            <h3>{weWaitHeading}</h3>
            <span className="dv-meta">
              {iWaitJiraUrl ? (
                <a href={iWaitJiraUrl} target="_blank" rel="noopener noreferrer" title={iWaitJql || ''}>
                  {model.iCount} direct blockers
                </a>
              ) : (
                `${model.iCount} direct blockers`
              )}
            </span>
          </div>
          {!model.we.length ? (
            <p className="dv-empty" style={{ padding: '0.5rem 0.75rem' }}>
              No wait chains for the current filters.
            </p>
          ) : (
            EW_LANES.filter((l) => (model.weByEw[l.id] || []).length > 0).map((lane) => (
              <EdgeLane
                key={`we-${lane.id}`}
                lane={lane}
                items={model.weByEw[lane.id]}
                jiraBaseUrl={jiraBaseUrl}
                mode="we"
              />
            ))
          )}
          <PreviouslyLinkedBlock
            previouslyLinked={previouslyLinked}
            jiraBaseUrl={jiraBaseUrl}
            directionFilter="i_wait_on_them"
          />
        </div>
      ) : null}

      {showTheyWait ? (
        <div className="dv-edge-section">
          <div className="dv-edge-section-head">
            <h3>They wait on us (and who we wait on)</h3>
            <span className="dv-meta">
              {theyWaitJiraUrl ? (
                <a
                  href={theyWaitJiraUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={theyWaitJql || ''}
                >
                  {model.theyCount} tickets
                </a>
              ) : (
                `${model.theyCount} tickets`
              )}
            </span>
          </div>
          {!model.they.length ? (
            <p className="dv-empty" style={{ padding: '0.5rem 0.75rem' }}>
              No partner → us chains for the current filters.
            </p>
          ) : (
            EW_LANES.filter((l) => (model.theyByEw[l.id] || []).length > 0).map((lane) => (
              <EdgeLane
                key={`they-${lane.id}`}
                lane={lane}
                items={model.theyByEw[lane.id]}
                jiraBaseUrl={jiraBaseUrl}
                mode="they"
              />
            ))
          )}
          <PreviouslyLinkedBlock
            previouslyLinked={previouslyLinked}
            jiraBaseUrl={jiraBaseUrl}
            directionFilter="they_wait_on_me"
          />
        </div>
      ) : null}
    </section>
  );
}
