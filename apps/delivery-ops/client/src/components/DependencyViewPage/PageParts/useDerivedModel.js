import { useMemo } from 'react';
import { EW_SCOPES_WE, EW_SCOPES_THEY } from './constants';
import {
  filterByEwScope,
  filterByComponent,
  uniqueComponentNames,
  withComponentClause,
  jiraUrlForJql,
  countByEwScope,
  isHomeIssue,
} from './helpers';
import { buildHygieneItems } from '../../../shared/utils/hygiene.js';

export function useDerivedModel({
  selectedTeam,
  data,
  release,
  tab,
  ewScope,
  componentFilter,
  loading,
  refreshing,
}) {
  const releases = data?.releases?.length ? data.releases : [];
  const jiraBaseUrl = data?.jiraBaseUrl || 'https://jira.nutanix.com';
  const train = data?.alignedTrain || {};
  const sections = useMemo(() => data?.sections || {}, [data?.sections]);
  const selectedRelease = release || data?.release || '';
  const fetching =
    Boolean(loading || refreshing) ||
    Boolean(selectedRelease && data?.release && data.release !== selectedRelease);

  /** Unfiltered direction lists — main tab badges use these. */
  const iWaitAll = useMemo(
    () => sections.partnershipBlockedBy?.issues || [],
    [sections.partnershipBlockedBy]
  );
  const theyWaitAll = useMemo(
    () => sections.partnershipBlocks?.issues || [],
    [sections.partnershipBlocks]
  );

  /** EW-scoped before component filter — drives component dropdown options. */
  const iWaitByEw = useMemo(
    () => filterByEwScope(iWaitAll, ewScope, EW_SCOPES_WE),
    [iWaitAll, ewScope]
  );
  const homeProjects = useMemo(() => selectedTeam?.homeProjects || [], [selectedTeam?.homeProjects]);
  /** They wait EW scope: never list home tickets (those are We-wait / Peer NDB). */
  const theyWaitByEw = useMemo(() => {
    const scoped = filterByEwScope(theyWaitAll, ewScope, EW_SCOPES_THEY);
    return scoped.filter((t) => !isHomeIssue(t, homeProjects));
  }, [theyWaitAll, ewScope, homeProjects]);

  /** EW + component — used inside We wait / They wait panels. */
  const iWait = useMemo(
    () => filterByComponent(iWaitByEw, componentFilter),
    [iWaitByEw, componentFilter]
  );
  const theyWait = useMemo(
    () => filterByComponent(theyWaitByEw, componentFilter),
    [theyWaitByEw, componentFilter]
  );

  const componentOptions = useMemo(
    () => uniqueComponentNames(tab === 'they_wait' ? theyWaitByEw : iWaitByEw),
    [tab, iWaitByEw, theyWaitByEw]
  );

  const iWaitJql = useMemo(
    () => withComponentClause(sections.partnershipBlockedBy?.jql, componentFilter),
    [sections.partnershipBlockedBy?.jql, componentFilter]
  );
  const iWaitJiraUrl = useMemo(
    () =>
      componentFilter
        ? jiraUrlForJql(jiraBaseUrl, iWaitJql)
        : sections.partnershipBlockedBy?.jiraUrl || '',
    [componentFilter, jiraBaseUrl, iWaitJql, sections.partnershipBlockedBy?.jiraUrl]
  );
  const theyWaitJql = useMemo(
    () => withComponentClause(sections.partnershipBlocks?.jql, componentFilter),
    [sections.partnershipBlocks?.jql, componentFilter]
  );
  const theyWaitJiraUrl = useMemo(
    () =>
      componentFilter
        ? jiraUrlForJql(jiraBaseUrl, theyWaitJql)
        : sections.partnershipBlocks?.jiraUrl || '',
    [componentFilter, jiraBaseUrl, theyWaitJql, sections.partnershipBlocks?.jiraUrl]
  );

  const trainAsks = useMemo(
    () => sections.trainLabels?.issues || [],
    [sections.trainLabels]
  );
  const wishlist = useMemo(() => sections.wishlist?.issues || [], [sections.wishlist]);
  /**
   * NDB-side *wait roots* (Project column) — not the FEAT/ENG blockers themselves.
   * Includes wishlist + server waitRoots (e.g. ERA-49565) + home keys linked from blockers.
   */
  const projectIssues = useMemo(() => {
    const blockerKeys = new Set([...(iWait || []), ...(theyWait || [])].map((i) => i.key));
    const byKey = new Map();
    const add = (iss) => {
      if (!iss?.key || blockerKeys.has(iss.key)) return;
      byKey.set(iss.key, iss);
    };
    (wishlist || []).forEach(add);
    (sections.waitRoots?.issues || []).forEach(add);
    // Home tickets referenced on blocker links (via ProductService.getHomeProjects)
    (iWait || []).forEach((blocker) => {
      (blocker.links || []).forEach((link) => {
        if (!link?.key || blockerKeys.has(link.key)) return;
        const pk = String(link.project || String(link.key).split('-')[0] || '').toUpperCase();
        if (!homeProjects.map((s) => String(s).trim().toUpperCase()).includes(pk)) return;
        const stub = {
          key: link.key,
          summary: link.summary || link.key,
          project: pk,
          status: link.status || '',
          issueType: link.issueType || '',
          links: [],
          labels: link.labels || [],
        };
        const existing = byKey.get(link.key);
        if (!existing) {
          byKey.set(link.key, stub);
          return;
        }
        // Never let a thin link stub wipe status/type from a fetched issue
        byKey.set(link.key, {
          ...stub,
          ...existing,
          status: existing.status || stub.status,
          issueType: existing.issueType || stub.issueType,
          summary: existing.summary || stub.summary,
        });
      });
    });
    return [...byKey.values()];
  }, [wishlist, iWait, theyWait, sections.waitRoots, homeProjects]);

  const chainExtras = useMemo(
    () => [...(sections.blockerHops?.issues || []), ...(sections.waitRoots?.issues || [])],
    [sections.blockerHops, sections.waitRoots]
  );
  const wishlistUnlinked = useMemo(
    () => sections.wishlistUnlinked?.issues || [],
    [sections.wishlistUnlinked]
  );
  const orphans = useMemo(
    () => sections.partnerOrphans?.issues || [],
    [sections.partnerOrphans]
  );

  const earlyCalls = useMemo(() => {
    const raw = data?.earlyCalls || sections.earlyCalls || [];
    return (raw || []).map((bundle) => {
      const s = bundle.sections || {};
      return {
        ...bundle,
        trainAsks: s.trainLabels?.issues || [],
        wishlistItems: s.wishlist?.issues || [],
        wishlistUnlinkedItems: s.wishlistUnlinked?.issues || [],
        orphanAsks: s.partnerOrphans?.issues || [],
      };
    });
  }, [data?.earlyCalls, sections.earlyCalls]);

  const hygiene = useMemo(
    () =>
      buildHygieneItems({
        iWaitIssues: iWaitAll,
        theyWaitIssues: theyWaitAll,
        wishlistCount: wishlist.length,
        wishlistUnlinked,
        partnerOrphans: orphans,
        sections,
        jiraBaseUrl,
        trainName: train.train,
      }),
    [
      iWaitAll,
      theyWaitAll,
      wishlist.length,
      wishlistUnlinked,
      orphans,
      sections,
      jiraBaseUrl,
      train.train,
    ]
  );

  const companions = sections.companions || [];

  const theyWaitOutsideCount = useMemo(
    () => theyWaitAll.filter((t) => !isHomeIssue(t, homeProjects)).length,
    [theyWaitAll, homeProjects]
  );

  const tabCounts = useMemo(
    () => ({
      i_wait: iWaitAll.length,
      they_wait: theyWaitOutsideCount,
      hygiene: hygiene.length,
      wishlist: wishlist.length,
      train_asks: trainAsks.length,
      early_calls: earlyCalls.reduce(
        (n, b) => n + (b.trainAsks?.length || 0) + (b.wishlistItems?.length || 0),
        0
      ),
      partnership: companions.length,
    }),
    [
      iWaitAll.length,
      theyWaitOutsideCount,
      hygiene.length,
      wishlist.length,
      trainAsks.length,
      earlyCalls,
      companions.length,
    ]
  );

  const showIWait = tab === 'i_wait';
  const showTheyWait = tab === 'they_wait';
  const showHygiene = tab === 'hygiene';
  const showTrain = tab === 'train_asks';
  const showWishlist = tab === 'wishlist';
  const showEarlyCalls = tab === 'early_calls';
  const showPartnership = tab === 'partnership';
  const showEwScopes = showIWait || showTheyWait;
  const ewScopesForTab = showTheyWait ? EW_SCOPES_THEY : EW_SCOPES_WE;

  const ewScopeCounts = useMemo(() => {
    // They wait: Outside + FYI only; never surface a Peer NDB “1” from home tickets
    if (showTheyWait) {
      const c = countByEwScope(theyWaitAll, { excludeHome: true, homeProjects });
      return { outside: c.outside, fyi: c.fyi };
    }
    return countByEwScope(iWaitAll, { homeProjects });
  }, [showTheyWait, iWaitAll, theyWaitAll, homeProjects]);

  return {
    releases,
    jiraBaseUrl,
    train,
    sections,
    selectedRelease,
    fetching,
    iWaitAll,
    theyWaitAll,
    iWaitByEw,
    theyWaitByEw,
    homeProjects,
    iWait,
    theyWait,
    componentOptions,
    iWaitJql,
    iWaitJiraUrl,
    theyWaitJql,
    theyWaitJiraUrl,
    trainAsks,
    wishlist,
    projectIssues,
    chainExtras,
    wishlistUnlinked,
    orphans,
    earlyCalls,
    hygiene,
    companions,
    theyWaitOutsideCount,
    tabCounts,
    showIWait,
    showTheyWait,
    showHygiene,
    showTrain,
    showWishlist,
    showEarlyCalls,
    showPartnership,
    showEwScopes,
    ewScopesForTab,
    ewScopeCounts,
  };
}
