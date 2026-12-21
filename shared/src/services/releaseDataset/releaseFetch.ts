import { JiraConnector } from '../../connectors/jiraConnector.js';
import {
  DEFERRED_COMPONENT,
  EXTENSION_COMPONENT,
  LONG_TERM_COMPONENT,
  LONG_TERM_EPICS_COMPONENT,
  LONG_TERM_PROJECTS_COMPONENT,
  LONG_TERM_WORK_COMPONENT,
  MOVED_OUT_COMPONENT,
  WISHLIST_COMPONENT,
  deriveReleaseSuffix,
  getComponentQueries,
  getDeferredQuery,
  getExtensionQuery,
  getLongTermFundedQuery,
  getLongTermProjectsQuery,
  getMovedOutQuery,
  getWishlistQuery,
  jqlEpicsByParentKeys,
  jqlWorkByEpicKeys,
} from '../payloadJqlService.js';
import type { FetchReleaseResult, FetchReleaseOptions } from './types.js';
import {
  emptyBucket,
  fetchKeyedChunks,
  keysFromIssues,
  recordResult,
  runNamedFetches,
  type FetchBucketOptions,
} from './bucketFetch.js';
import { assembleReleaseResult } from './assemble.js';

// ── Release-level orchestration ────────────────────────────────────────────

/**
 * Fetch all 3 groups (6 Group-1 buckets + Group-2 moved-out + Group-3
 * long-term funded) plus label sidecars for one release, dedup
 * within-release, and emit the processed ticket rows.
 *
 * Fetch strategy (`FETCH_STRATEGY` = indexed-parent-epic-v1):
 *
 *   Wave 1 — indexed / cheap JQL, one search at a time:
 *     top_level_projects, standalone_epics, direct_tickets,
 *     moved_out, long_term_projects, sidecars
 *   Wave 2 — Parent Link IN (feature keys), chunked:
 *     epics_of_projects, work_toward_standalone_epic, long_term_epics
 *   Wave 3 — Epic Link IN (epic keys), chunked:
 *     work_toward_project, long_term_work
 *
 * Nested ScriptRunner `portfolioChildrenOf` / `issuesInEpics` are NOT
 * executed at fetch time. Click-through JQL in getComponentQueries still
 * uses them for JIRA hyperlinks.
 *
 * Cell sync (`bucketFilter`) still walks the parent chain as key-only
 * precursor fetches so a Work cell does not need a full Projects refetch.
 */
export async function fetchReleaseData(
  jira: JiraConnector,
  release: string,
  options: FetchReleaseOptions
): Promise<FetchReleaseResult> {
  if (!release) throw new Error('fetchReleaseData: release is required');
  if (!options.labelPrefix) {
    throw new Error('fetchReleaseData: options.labelPrefix is required (D1)');
  }

  const catchAll = options.isCatchAllVersion ?? false;
  const buckets = getComponentQueries(release, catchAll);
  const sidecarOpts = { labelPrefix: options.labelPrefix };
  const labelSuffix = deriveReleaseSuffix(release, options.labelPrefix);
  const sidecarsSafe = !/\s/.test(labelSuffix);
  const allowBucket = options.bucketFilter && options.bucketFilter.length > 0
    ? new Set(options.bucketFilter)
    : null;
  const wants = (name: string): boolean => allowBucket === null || allowBucket.has(name);
  const hasFuture = !!(options.futureReleases && options.futureReleases.length > 0);
  const concurrency = 1;
  const baseOpts: FetchBucketOptions = {
    projectKey: options.projectKey,
    baseFilter: options.baseFilter,
    pageSize: options.pageSize,
    maxIssues: options.maxIssuesPerBucket,
    onProgress: options.onProgress,
    perPageTimeoutMs: options.perPageTimeoutMs,
  };

  const resultMap = new Map<string, import('./bucketFetch.js').FetchBucketResult>();
  const failedChild = (name: string, err: string): import('./bucketFetch.js').FetchBucketResult => ({
    bucketName: name,
    issues: [],
    error: err,
  });

  const wantTop = wants('top_level_projects');
  const wantEpics = wants('epics_of_projects');
  const wantWork = wants('work_toward_project');
  const wantSaEpics = wants('standalone_epics');
  const wantSaWork = wants('work_toward_standalone_epic');
  const wantDirect = wants('direct_tickets');
  const wantMoved = wants(MOVED_OUT_COMPONENT) && !catchAll;
  const wantLtProjects = wants(LONG_TERM_PROJECTS_COMPONENT) && hasFuture;
  const wantLtEpics = wants(LONG_TERM_EPICS_COMPONENT) && hasFuture;
  const wantLtWork = wants(LONG_TERM_WORK_COMPONENT) && hasFuture;

  // Precursors: a child cell still needs parent keys even if the parent
  // bucket is not being persisted this run.
  const needTopKeys = wantTop || wantEpics || wantWork;
  const needSaEpicKeys = wantSaEpics || wantSaWork;
  const needLtProjectKeys = wantLtProjects || wantLtEpics || wantLtWork;

  // ── Wave 1: independent indexed queries ─────────────────────────────────
  const wave1: Array<{ name: string; jql: string; fields?: string }> = [];
  if (needTopKeys) {
    wave1.push({
      name: 'top_level_projects',
      jql: buckets.top_level_projects,
      fields: wantTop ? undefined : 'key',
    });
  }
  if (needSaEpicKeys) {
    wave1.push({
      name: 'standalone_epics',
      jql: buckets.standalone_epics,
      fields: wantSaEpics ? undefined : 'key',
    });
  }
  if (wantDirect) {
    wave1.push({ name: 'direct_tickets', jql: buckets.direct_tickets });
  }
  if (wantMoved) {
    wave1.push({ name: MOVED_OUT_COMPONENT, jql: getMovedOutQuery(release) });
  }
  if (needLtProjectKeys) {
    wave1.push({
      name: LONG_TERM_PROJECTS_COMPONENT,
      jql: getLongTermProjectsQuery({ futureReleases: options.futureReleases! }),
      fields: wantLtProjects ? undefined : 'key',
    });
  }
  if (sidecarsSafe) {
    const sidecars = [
      { name: WISHLIST_COMPONENT, jql: getWishlistQuery(release, sidecarOpts) },
      { name: DEFERRED_COMPONENT, jql: getDeferredQuery(release, sidecarOpts) },
      { name: LONG_TERM_COMPONENT, jql: getLongTermFundedQuery(release, sidecarOpts) },
      { name: EXTENSION_COMPONENT, jql: getExtensionQuery(release, sidecarOpts) },
    ];
    for (const s of sidecars) {
      if (wants(s.name)) wave1.push(s);
    }
  }

  const wave1Results = await runNamedFetches(jira, release, wave1, baseOpts, concurrency);
  for (const r of wave1Results) {
    if (wants(r.bucketName)) recordResult(resultMap, r);
  }

  const topWave = wave1Results.find((r) => r.bucketName === 'top_level_projects');
  const saWave = wave1Results.find((r) => r.bucketName === 'standalone_epics');
  const ltWave = wave1Results.find((r) => r.bucketName === LONG_TERM_PROJECTS_COMPONENT);
  const topLevelKeys = keysFromIssues(topWave?.issues ?? []);
  const standaloneEpicKeys = keysFromIssues(saWave?.issues ?? []);
  const longTermProjectKeys = keysFromIssues(ltWave?.issues ?? []);
  const topErr = topWave?.error ?? null;
  const saErr = saWave?.error ?? null;
  const ltErr = ltWave?.error ?? null;

  // ── Wave 2: Parent Link / standalone-epic children (one search at a time)
  let projectEpicKeys: string[] = [];
  let longTermEpicKeys: string[] = [];

  if (wantEpics || wantWork) {
    if (topErr) {
      if (wantEpics) recordResult(resultMap, failedChild('epics_of_projects', topErr));
      if (wantWork) recordResult(resultMap, failedChild('work_toward_project', topErr));
    } else {
      const r = await fetchKeyedChunks(
        jira,
        release,
        'epics_of_projects',
        topLevelKeys,
        (chunk) => jqlEpicsByParentKeys(chunk),
        { ...baseOpts, fields: wantEpics ? undefined : 'key' }
      );
      projectEpicKeys = keysFromIssues(r.issues);
      if (wantEpics) recordResult(resultMap, r);
      else if (r.error && wantWork) {
        recordResult(resultMap, failedChild('work_toward_project', r.error));
      }
    }
  }

  if (wantSaWork) {
    if (saErr) {
      recordResult(resultMap, failedChild('work_toward_standalone_epic', saErr));
    } else {
      const extra = catchAll ? 'updated >= startOfYear(-1)' : '';
      const r = await fetchKeyedChunks(
        jira,
        release,
        'work_toward_standalone_epic',
        standaloneEpicKeys,
        (chunk) => jqlWorkByEpicKeys(chunk, extra),
        baseOpts
      );
      recordResult(resultMap, r);
    }
  }

  if (wantLtEpics || wantLtWork) {
    if (ltErr) {
      if (wantLtEpics) recordResult(resultMap, failedChild(LONG_TERM_EPICS_COMPONENT, ltErr));
      if (wantLtWork) recordResult(resultMap, failedChild(LONG_TERM_WORK_COMPONENT, ltErr));
    } else {
      const r = await fetchKeyedChunks(
        jira,
        release,
        LONG_TERM_EPICS_COMPONENT,
        longTermProjectKeys,
        (chunk) => jqlEpicsByParentKeys(chunk),
        { ...baseOpts, fields: wantLtEpics ? undefined : 'key' }
      );
      longTermEpicKeys = keysFromIssues(r.issues);
      if (wantLtEpics) recordResult(resultMap, r);
      else if (r.error && wantLtWork) {
        recordResult(resultMap, failedChild(LONG_TERM_WORK_COMPONENT, r.error));
      }
    }
  }

  if (wantEpics && !resultMap.has('epics_of_projects')) {
    recordResult(resultMap, emptyBucket('epics_of_projects'));
  }
  if (wantSaWork && !resultMap.has('work_toward_standalone_epic')) {
    recordResult(resultMap, emptyBucket('work_toward_standalone_epic'));
  }
  if (wantLtEpics && !resultMap.has(LONG_TERM_EPICS_COMPONENT)) {
    recordResult(resultMap, emptyBucket(LONG_TERM_EPICS_COMPONENT));
  }

  // ── Wave 3: work under project epics (one search at a time) ─────────────
  if (wantWork && !resultMap.has('work_toward_project')) {
    const r = await fetchKeyedChunks(
      jira,
      release,
      'work_toward_project',
      projectEpicKeys,
      (chunk) => jqlWorkByEpicKeys(chunk),
      baseOpts
    );
    recordResult(resultMap, r);
  }
  if (wantLtWork && !resultMap.has(LONG_TERM_WORK_COMPONENT)) {
    const r = await fetchKeyedChunks(
      jira,
      release,
      LONG_TERM_WORK_COMPONENT,
      longTermEpicKeys,
      (chunk) => jqlWorkByEpicKeys(chunk),
      baseOpts
    );
    recordResult(resultMap, r);
  }

  if (wantWork && !resultMap.has('work_toward_project')) {
    recordResult(resultMap, emptyBucket('work_toward_project'));
  }
  if (wantDirect && !resultMap.has('direct_tickets')) {
    recordResult(resultMap, emptyBucket('direct_tickets'));
  }

  return assembleReleaseResult(release, resultMap);
}
