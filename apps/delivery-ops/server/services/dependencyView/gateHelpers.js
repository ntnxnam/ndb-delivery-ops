const { fs, path, getJiraBaseUrl, runSearchByJql, getJira, getTeamById, loadTeamBoardConfig, RELEASE_CFG_PATH } = require('./constants');
const { isoDay, addDaysIso } = require('./utils');
const { getWishlistConfig, loadReleaseGates } = require('./config');
const { buildWishlistJql, buildWishlistLinkedJql, buildWishlistUnlinkedJql, buildPartnerOrphanJql, buildTrainLabelsJql, releaseToWishlistSlug, resolveLabelPrefix, wishlistLabel } = require('./jqlBuilders');
const { tagSectionEw } = require('./spanEnrich');
const { searchSection } = require('./issueMapping');

function pickNdbGates(releaseCfg, release) {
  const entry = releaseCfg?.versions?.[release] || releaseCfg?.[release] || {};
  // releaseVersionsEmailConfig nests under top-level keys that are release names
  const gate = releaseCfg?.[release] || entry;
  if (!gate || typeof gate !== 'object') return {};
  const pick = (obj, keys) => {
    const out = {};
    keys.forEach((k) => {
      if (obj[k] != null) out[k] = obj[k];
    });
    return out;
  };
  return pick(gate, [
    'ecDate',
    'ccm1Gate',
    'ccm2Gate',
    'commitGate1',
    'commitGate2',
    'promotionGate1',
    'promotionGate2',
    'ga1',
    'ga2',
    'codeComplete',
    'gaDate',
  ]);
}

function resolveAlignedTrain(cfg, release) {
  const row = cfg.alignedTrains?.[release];
  if (!row) {
    return {
      train: null,
      trainSlug: null,
      displayName: null,
      status: 'unknown',
      statusLabel: 'No aligned train configured',
      notes: 'Add this release under alignedTrains in dependencyViewConfig.json',
      partnerVersions: [],
      confluenceUrl: null,
      askLabelHint: null,
    };
  }
  const trainSlug = row.trainSlug || null;
  return {
    ...row,
    displayName: row.displayName || (row.train ? `${row.train} — platform partner train` : null),
    statusLabel: row.statusLabel || row.status || null,
    askLabelHint: trainSlug
      ? `ndb-${trainSlug}-ask / ndb-${trainSlug}-asks / ndb-${trainSlug}-dependency`
      : null,
  };
}

/**
 * Upcoming / pre-CC releases to surface as early label-based calls
 * (e.g. viewing NDB-3.0 → also show NDB-3.1 ↔ Leto asks/wishlist).
 * Uses existing Q5/Q7 only — no fixVersion partnership (gates may not exist yet).
 */
function listEarlyCallReleases(cfg, selectedRelease) {
  const releases = Array.isArray(cfg.releases) ? cfg.releases : [];
  const out = [];
  releases.forEach((r) => {
    if (r === selectedRelease) return;
    const train = resolveAlignedTrain(cfg, r);
    // Only planned trains (pre-CC/EC) — e.g. NDB-3.1 ↔ Leto while viewing NDB-3.0
    if (String(train.status || '').toLowerCase() !== 'planned') return;
    out.push({
      release: r,
      train: train.train || null,
      trainSlug: train.trainSlug || releaseToWishlistSlug(r),
      displayName: train.displayName || train.train || null,
      status: train.status || null,
      statusLabel: train.statusLabel || train.status || null,
      notes: train.notes || null,
      askLabelHint: train.askLabelHint || null,
    });
  });
  return out;
}

/**
 * Fetch train asks + wishlist for one early/future release (reuse Q5 / Q7a–d).
 */
async function fetchEarlyCallBundle(token, early, cfg, jiraBaseUrl, wlCfg, orphanOpts) {
  const releaseSlug = releaseToWishlistSlug(early.release);
  const trainSlug = early.trainSlug;
  const gates = pickNdbGates(loadReleaseGates(), early.release);
  const releaseCtx = {
    ecDate: gates.ecDate || null,
    gaDate: gates.gaDate || gates.ga2?.date || gates.ga1?.date || null,
  };
  const wlOpts = {
    labelSuffix: wlCfg.labelSuffix,
    linkTypeFilter: wlCfg.linkTypeFilter,
  };

  const trainLabels = await searchSection(
    token,
    buildTrainLabelsJql(trainSlug),
    { source: 'labels', direction: null },
    cfg,
    jiraBaseUrl,
    releaseCtx
  );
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

  tagSectionEw(trainLabels, cfg);
  tagSectionEw(wishlist, cfg);
  tagSectionEw(wishlistLinked, cfg);
  tagSectionEw(wishlistUnlinked, cfg);
  tagSectionEw(partnerOrphans, cfg);

  return {
    release: early.release,
    train: early.train,
    trainSlug,
    displayName: early.displayName || early.train || null,
    status: early.status,
    statusLabel: early.statusLabel || early.status || null,
    notes: early.notes,
    askLabelHint: early.askLabelHint || null,
    releaseSlug,
    wishlistLabel: wishlistLabel(releaseSlug, wlOpts.labelSuffix),
    trainAskLabels: (() => {
      const p = resolveLabelPrefix(cfg.defaultTeamId || 'ndb');
      try {
        // eslint-disable-next-line global-require
        const { getLabelPattern } = require('../utils/jiraFieldsConfig');
        const dep = getLabelPattern('dependency.trainAsk', { prefix: p, train: trainSlug });
        if (dep) return [dep, `${p}-${trainSlug}-asks`];
      } catch {}
      return [`${p}-${trainSlug}-dependency`, `${p}-${trainSlug}-asks`];
    })(),
    ndbGates: {
      ecDate: releaseCtx.ecDate,
      gaDate: releaseCtx.gaDate,
    },
    sections: {
      trainLabels,
      wishlist,
      wishlistLinked,
      wishlistUnlinked,
      partnerOrphans,
    },
  };
}

module.exports = {
  pickNdbGates, resolveAlignedTrain, listEarlyCallReleases, fetchEarlyCallBundle,
};
