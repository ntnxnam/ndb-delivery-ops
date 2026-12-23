const { fs, getTeamById, loadTeamBoardConfig, RELEASE_CFG_PATH, getJiraBaseUrl } = require('./constants');
const { loadReleaseGates, getWishlistConfig, normalizeWishlistConfig } = require('./config');
const { buildPartnershipBlockedByJql, buildPartnershipBlocksJql, buildTrainLabelsJql, buildWishlistJql, buildWishlistLinkedJql, buildWishlistUnlinkedJql, buildPartnerOrphanJql, buildCompanionHierarchyJql, buildCompanionExternalJql, releaseToWishlistSlug, wishlistLabel, partnerDepLabels } = require('./jqlBuilders');
const { spanCatalog } = require('./spanCatalog');
const { enrichSpansFromLinksAndProjects, tagSectionEw } = require('./spanEnrich');
const { mapIssue, searchSection, fetchChainContext, enrichIssuesWithSprintEnds, isHomeProject } = require('./issueMapping');
const { enrichAncestorChains } = require('./linkedHelpers');
const { pickNdbGates, resolveAlignedTrain, listEarlyCallReleases, fetchEarlyCallBundle } = require('./gateHelpers');
const { fetchPreviouslyLinked } = require('../../utils/previouslyLinkedDeps');

/**
 * @param {{ token: string, teamId?: string, release?: string }} opts
 */
async function getOverview({ token, teamId, release } = {}) {
  const { loadConfigForTeam } = require('./config');
  const board = loadTeamBoardConfig();
  const preTeamId = normalizeTeamId(teamId) || normalizeTeamId(board.defaultTeamId) || 'ndb';
  const cfg = loadConfigForTeam(preTeamId);
  const requested =
    normalizeTeamId(teamId) ||
    normalizeTeamId(cfg.defaultTeamId) ||
    normalizeTeamId(board.defaultTeamId) ||
    'ndb';
  const team = getTeamById(requested) || getTeamById(cfg.defaultTeamId) || getTeamById(board.defaultTeamId);
  const effectiveTeamId = (team && team.id) || requested;
  // Per-product home projects via ProductService.getHomeProjects equivalent — no hardcoded NDB literals
  if (team && Array.isArray(team.homeProjects)) {
    cfg.homeProjects = team.homeProjects.map((k) => String(k).trim().toUpperCase()).filter(Boolean);
  } else {
    cfg.homeProjects = [];
  }
  const { getGateGaDate } = require('../utils/releaseGateDateResolver');
  const { pickNextUpcomingGaVersion } = require('../utils/teamScope');
  let effectiveRelease = (release || cfg.defaultRelease || '').trim();
  if (!effectiveRelease) {
    // Derive from gate config SoT if static default missing — prevents hardcoded NDB-3.0
    const gateDates = (() => { try { return JSON.parse(fs.readFileSync(RELEASE_CFG_PATH, 'utf8')).releaseGateDates || {}; } catch (_) { return {}; } })();
    const syntheticVersions = Object.keys(gateDates).map((n) => ({ name: n, released: false, releaseDate: getGateGaDate(n) }));
    effectiveRelease = pickNextUpcomingGaVersion(syntheticVersions) || '';
  }
  const jiraBaseUrl = process.env.JIRA_BASE_URL || cfg.jiraBaseUrlDefault || getJiraBaseUrl();
  const releaseGatesCfg = loadReleaseGates();
  const ndbGates = pickNdbGates(releaseGatesCfg, effectiveRelease);
  const releaseCtx = {
    ecDate: ndbGates.ecDate || null,
    gaDate: ndbGates.gaDate || ndbGates.ga2?.date || ndbGates.ga1?.date || null,
  };
  const alignedTrain = resolveAlignedTrain(cfg, effectiveRelease);
  const trainSlug = alignedTrain.trainSlug || String(effectiveRelease).replace(/^NDB-/i, '').toLowerCase();

  const partnershipBlockedBy = await searchSection(
    token,
    buildPartnershipBlockedByJql(effectiveRelease),
    { direction: 'i_wait_on_them', source: 'partnership' },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
  const partnershipBlocks = await searchSection(
    token,
    buildPartnershipBlocksJql(effectiveRelease),
    { direction: 'they_wait_on_me', source: 'partnership' },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
  const trainLabels = await searchSection(
    token,
    buildTrainLabelsJql(trainSlug, team?.labelPrefix || effectiveTeamId),
    { source: 'labels' },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );

  const wlCfg = normalizeWishlistConfig(cfg.wishlist || {});
  const releaseSlug = releaseToWishlistSlug(effectiveRelease);
  const wlOpts = {
    labelSuffix: wlCfg.labelSuffix,
    linkTypeFilter: wlCfg.linkTypeFilter,
  };
  const orphanOpts = {
    wishlistSuffix: wlCfg.labelSuffix,
    partnerSuffixes: wlCfg.partnerLabelSuffixes,
  };

  const wishlist = await searchSection(
    token,
    buildWishlistJql(releaseSlug, wlOpts.labelSuffix),
    { source: 'wishlist', direction: 'i_wait_on_them' },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
  const wishlistLinked = await searchSection(
    token,
    buildWishlistLinkedJql(releaseSlug, wlOpts),
    { source: 'wishlist_linked', direction: 'i_wait_on_them' },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
  const wishlistUnlinked = await searchSection(
    token,
    buildWishlistUnlinkedJql(releaseSlug, wlOpts.labelSuffix),
    { source: 'wishlist_unlinked', direction: 'i_wait_on_them' },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
  const partnerOrphans = await searchSection(
    token,
    buildPartnerOrphanJql(releaseSlug, trainSlug, orphanOpts),
    { source: 'wishlist_partner_orphan' },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );

  // Partnership roots must be real FEAT/Initiative keys — skip empty / placeholder stubs
  const companionDefs = (cfg.companionRoots || []).filter((r) => {
    if (!r?.rootKey) return false;
    const label = String(r.label || '').toLowerCase();
    if (label.includes('example') || label.includes('replace in config') || label.includes('placeholder')) {
      return false;
    }
    if (!Array.isArray(r.releases) || !r.releases.length) return true;
    return r.releases.includes(effectiveRelease);
  });

  const companions = [];
  for (const root of companionDefs) {
    const hierarchy = await searchSection(
      token,
      buildCompanionHierarchyJql(root.rootKey),
      { source: 'companion' },
      cfg,
      jiraBaseUrl,
      releaseCtx
    );
    const external = await searchSection(
      token,
      buildCompanionExternalJql(root.rootKey, cfg.scopeGroups),
      { source: 'companion_external' },
      cfg,
      jiraBaseUrl,
      releaseCtx
    );
    tagSectionEw(hierarchy, cfg);
    tagSectionEw(external, cfg);
    companions.push({
      rootKey: root.rootKey,
      label: root.label || root.rootKey,
      operationMode: resolveOperationMode('companion'),
      hierarchy,
      external,
    });
  }

  tagSectionEw(partnershipBlockedBy, cfg);
  tagSectionEw(partnershipBlocks, cfg);
  tagSectionEw(trainLabels, cfg);
  tagSectionEw(wishlist, cfg);
  tagSectionEw(wishlistLinked, cfg);
  tagSectionEw(wishlistUnlinked, cfg);
  tagSectionEw(partnerOrphans, cfg);

  const chainCtx = await fetchChainContext(
    token,
    partnershipBlockedBy,
    partnershipBlocks,
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
  tagSectionEw(chainCtx.waitRoots, cfg);
  tagSectionEw(chainCtx.blockerHops, cfg);

  const earlyDefs = listEarlyCallReleases(cfg, effectiveRelease);
  const earlyCalls = [];
  for (const early of earlyDefs) {
    try {
      const bundle = await fetchEarlyCallBundle(
        token,
        early,
        cfg,
        jiraBaseUrl,
        wlCfg,
        orphanOpts
      );
      earlyCalls.push(bundle);
    } catch (err) {
      console.warn('[dependencyView] early call bundle failed for', early.release, err.message || err);
      earlyCalls.push({ release: early.release, train: early.train, trainSlug: early.trainSlug, displayName: early.displayName || early.train || null, status: early.status, statusLabel: early.statusLabel || early.status || null, notes: early.notes, askLabelHint: early.askLabelHint || null, error: err.message || String(err), sections: {} });
    }
  }

  const sections = {
    partnershipBlockedBy,
    partnershipBlocks,
    trainLabels,
    wishlist,
    wishlistLinked,
    wishlistUnlinked,
    partnerOrphans,
    companions,
    waitRoots: chainCtx.waitRoots,
    blockerHops: chainCtx.blockerHops,
    earlyCalls,
  };
  enrichSpansFromLinksAndProjects(sections, cfg);
  await enrichIssuesWithSprintEnds(token, sections);
  await enrichAncestorChains(token, sections, cfg, jiraBaseUrl, releaseCtx);

  const issueIndexByKey = new Map();
  const indexIssue = (iss) => {
    if (iss?.key) issueIndexByKey.set(String(iss.key).toUpperCase(), iss);
  };
  [
    partnershipBlockedBy,
    partnershipBlocks,
    trainLabels,
    wishlist,
    wishlistLinked,
    wishlistUnlinked,
    partnerOrphans,
    chainCtx.waitRoots,
    chainCtx.blockerHops,
  ].forEach((sec) => (sec?.issues || []).forEach(indexIssue));
  (companions || []).forEach((c) => {
    (c.hierarchy?.issues || []).forEach(indexIssue);
    (c.external?.issues || []).forEach(indexIssue);
  });
  earlyCalls.forEach((bundle) => {
    Object.values(bundle.sections || {}).forEach((sec) => {
      (sec?.issues || []).forEach(indexIssue);
    });
  });

  let previouslyLinked = {
    count: 0,
    jql: null,
    jiraUrl: null,
    pairs: [],
    seedCount: 0,
  };
  try {
    previouslyLinked = await fetchPreviouslyLinked({
      token,
      sections,
      issueIndexByKey,
      jiraBaseUrl,
      ecDate: releaseCtx.ecDate,
      isHomeProject,
      cfg,
    });
  } catch (err) {
    console.warn('[dependencyView] previouslyLinked failed:', err.message || err);
    previouslyLinked = {
      ...previouslyLinked,
      error: err.message || String(err),
    };
  }

  return { teamId: effectiveTeamId, teamName: team?.name || effectiveTeamId, release: effectiveRelease, releases: cfg.releases || [], jiraBaseUrl, asOf: new Date().toISOString(), alignedTrain, earlyCalls, ndbGates, partnerCatalog: cfg.partnerCatalog || [], spans: spanCatalog(cfg), modesOfOperation: { dependency: 'JIRA issue links (blocks / is blocked by)', partnership: 'FEAT / Initiative → Epic hierarchy (Parent Link)' }, spanTaxonomy: cfg.spanTaxonomy || null, previouslyLinked, sections, wishlistMeta: { releaseSlug, wishlistLabel: wishlistLabel(releaseSlug, wlOpts.labelSuffix), partnerLabels: partnerDepLabels(trainSlug, orphanOpts.partnerSuffixes).map((s) => s.replace(/^"|"$/g, '')), linkTypeFilter: wlCfg.linkTypeFilter, labelSuffix: wlCfg.labelSuffix, partnerLabelSuffixes: wlCfg.partnerLabelSuffixes, linkTypePresets: wlCfg.linkTypePresets, ignoredLinkTypePatterns: wlCfg.ignoredLinkTypePatterns }, jqlBuilders: { companionHierarchy: 'Q1', companionExternal: 'Q2', partnershipBlockedBy: 'Q3', partnershipBlocks: 'Q4', trainLabels: 'Q5', commitSignal: 'Q6', wishlist: 'Q7a', wishlistLinked: 'Q7b', wishlistUnlinked: 'Q7c', partnerOrphans: 'Q7d' } };
}

module.exports = { getOverview };
