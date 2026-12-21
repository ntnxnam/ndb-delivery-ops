const { getFieldValue, getFieldId } = require('./constants');
const { loadTeamBoardConfig } = require('./constants');

function buildCompanionHierarchyJql(rootKey) {
  return [
    `key = ${rootKey}`,
    `OR "Parent Link" = ${rootKey}`,
    `OR issueFunction in issuesInEpics("\\"Parent Link\\" = ${rootKey} and type = Epic")`,
  ].join('\n');
}

/** Q2 — External / non-NDB-owned slice */
function buildCompanionExternalJql(rootKey, scopeGroups) {
  const members = (scopeGroups || [])
    .map((g) => `membersOf("${g}")`)
    .join(', ');
  return [
    '(',
    `  key = ${rootKey}`,
    `  OR "Parent Link" = ${rootKey}`,
    `  OR issueFunction in issuesInEpics("\\"Parent Link\\" = ${rootKey} and type = Epic")`,
    ')',
    'AND (',
    '  project != ERA',
    `  OR assignee not in (${members})`,
    ')',
  ].join('\n');
}

/** Q3 — Partnership: I wait on them */
function buildPartnershipBlockedByJql(release) {
  return `issueFunction in linkedIssuesOf("fixVersion = ${release}", "is blocked by")`;
}

/** Q4 — Partnership: they wait on me */
function buildPartnershipBlocksJql(release) {
  return `issueFunction in linkedIssuesOf("fixVersion = ${release}", "blocks")`;
}

/** Q5 — Train label discovery — delegated to taxonomy (labels.longTermFunded pattern) */
function buildTrainLabelsJql(trainSlug, labelPrefix = 'ndb') {
  const prefix = resolveLabelPrefix(labelPrefix);
  const slug = String(trainSlug || '').trim().toLowerCase();
  let depLabel = null;
  let askLabel = null;
  try {
    // eslint-disable-next-line global-require
    const { getLabelPattern } = require('../utils/jiraFieldsConfig');
    depLabel = getLabelPattern('dependency.trainAsk', { prefix, train: slug });
  } catch {}
  if (!depLabel) depLabel = `${prefix}-${slug}-dependency`;
  // No taxonomy entry for asks variant yet — derive via second label manually
  askLabel = `${prefix}-${slug}-asks`;
  // Prefer taxonomy JQL if available; otherwise construct labels in (...)
  try {
    // eslint-disable-next-line global-require
    const { getLabelJql } = require('../utils/jiraFieldsConfig');
    const jql = getLabelJql('dependency.trainAsk', { prefix, train: slug });
    if (jql) {
      // jql is `labels in ("{prefix}-{train}-dependency")` single-value; expand to 2 values
      return `labels in ("${depLabel}", "${askLabel}")`;
    }
  } catch {}
  return `labels in ("${depLabel}", "${askLabel}")`;
}

/** Release slug for wishlist labels: NDB-3.1 → 3.1 */
function releaseToWishlistSlug(release) {
  return String(release || '')
    .replace(/^NDB-/i, '')
    .trim()
    .toLowerCase();
}

function resolveLabelPrefix(prefix) {
  if (prefix && String(prefix).trim()) {
    // Accept team object, string prefix, or {labelPrefix}
    if (typeof prefix === 'object') {
      if (typeof prefix.labelPrefix === 'string' && prefix.labelPrefix.trim()) return prefix.labelPrefix.trim().toLowerCase().replace(/-+$/, '');
      if (typeof prefix.id === 'string' && prefix.id.trim()) prefix = prefix.id;
      else if (typeof prefix.productId === 'string' && prefix.productId.trim()) prefix = prefix.productId;
      else return 'ndb';
    }
    const v = String(prefix).trim().toLowerCase().replace(/-+$/, '');
    if (v) {
      // If it looks like a team id, try to resolve via teamBoardConfig labelPrefix
      try {
        const cfg = loadTeamBoardConfig();
        const t = (cfg.teams || []).find((x) => x.id === v);
        if (t && typeof t.labelPrefix === 'string' && t.labelPrefix.trim()) return t.labelPrefix.trim().toLowerCase().replace(/-+$/, '');
      } catch {}
      return v;
    }
  }
  return 'ndb';
}

function wishlistLabel(releaseSlug, suffix = 'wishlist', prefix = 'ndb') {
  const p = resolveLabelPrefix(prefix);
  // Prefer central taxonomy when available
  try {
    // eslint-disable-next-line global-require
    const { getLabelPattern } = require('../utils/jiraFieldsConfig');
    const pat = getLabelPattern('lifecycle.wishlist', { prefix: p, version: String(releaseSlug || '').trim() });
    if (pat) return pat;
  } catch {}
  return `${p}-${String(releaseSlug || '').trim()}-${String(suffix || 'wishlist').trim()}`;
}

function partnerDepLabels(trainSlug, suffixes = ['dependency'], prefix = 'ndb') {
  const p = resolveLabelPrefix(prefix);
  const list = (suffixes || ['dependency']);
  return list.map((s) => `"${p}-${String(trainSlug || '').trim()}-${String(s || '').trim()}"`);
}

/**
 * Q7a — Wishlist items (NDB side, pre-commit).
 * labels = "ndb-{releaseSlug}-wishlist"
 */
function buildWishlistJql(releaseSlug, labelSuffix = 'wishlist') {
  return `labels = "${wishlistLabel(releaseSlug, labelSuffix)}"`;
}

/**
 * Q7b — Issues linked from wishlist (any / configurable link type).
 * linkTypeFilter null/empty → omit 2nd arg (all link types — easy to tighten later).
 */
function buildWishlistLinkedJql(releaseSlug, { labelSuffix = 'wishlist', linkTypeFilter = null } = {}) {
  const inner = `labels = \\"${wishlistLabel(releaseSlug, labelSuffix)}\\"`;
  const type = linkTypeFilter && String(linkTypeFilter).trim();
  if (type) {
    return `issueFunction in linkedIssuesOf("${inner}", "${type}")`;
  }
  return `issueFunction in linkedIssuesOf("${inner}")`;
}

/**
 * Q7c — Wishlist with no issue links (forgotten link).
 */
function buildWishlistUnlinkedJql(releaseSlug, labelSuffix = 'wishlist') {
  return `${buildWishlistJql(releaseSlug, labelSuffix)} AND issueFunction not in hasLinks()`;
}

/**
 * Q7d — Partner train-dep labeled but not linked to any wishlist item.
 */
function buildPartnerOrphanJql(
  releaseSlug,
  trainSlug,
  { wishlistSuffix = 'wishlist', partnerSuffixes = ['dependency'] } = {}
) {
  const partnerIn = partnerDepLabels(trainSlug, partnerSuffixes).join(', ');
  const wl = wishlistLabel(releaseSlug, wishlistSuffix);
  return `labels in (${partnerIn}) AND issueFunction not in linkedIssuesOf("labels = \\"${wl}\\"")`;
}

function selectOptionValue(field) {
  if (field == null) return '';
  if (typeof field === 'string') return field;
  if (typeof field === 'object') return String(field.value || field.name || '');
  return String(field);
}

/**
 * Q6 — commitment nature + hygiene (dependency_rule.md §§5–6).
 * Clean ⇔ Release Commit ∈ {Commit, Stretch} AND real fixVersion (not denylist).
 * @returns {{
 *   state: 'clean'|'ask',
 *   nature: 'Commit'|'Stretch'|null,
 *   via: 'fixVersion'|'release_commit_field'|'both'|null,
 *   fixVersions: string[],
 *   releaseCommit: string|null,
 *   hygiene: 'partner_missing_fixversion'|'partner_missing_release_commit'|null
 * }}
 */
function classifyCommit(issue, nonCommitFixVersions) {
  const denylist = new Set(
    (nonCommitFixVersions || []).map((v) => String(v).trim().toLowerCase())
  );
  const fvs = issue.fixVersions || [];
  const names = (Array.isArray(fvs) ? fvs : [])
    .map((v) => (typeof v === 'string' ? v : v?.name))
    .filter(Boolean);
  const commitFixVersions = names.filter((n) => !denylist.has(String(n).trim().toLowerCase()));
  const hasRealFv = commitFixVersions.length > 0;
  const releaseCommitRaw = selectOptionValue(issue[RELEASE_COMMIT_FIELD]);
  const releaseCommit = releaseCommitRaw.trim() || null;
  let nature = null;
  if (/^commit$/i.test(releaseCommit || '')) nature = 'Commit';
  else if (/^stretch$/i.test(releaseCommit || '')) nature = 'Stretch';
  const hasNature = Boolean(nature);
  let via = null;
  if (hasRealFv && hasNature) via = 'both';
  else if (hasRealFv) via = 'fixVersion';
  else if (hasNature) via = 'release_commit_field';
  let hygiene = null;
  if (hasNature && !hasRealFv) hygiene = 'partner_missing_fixversion';
  else if (hasRealFv && !hasNature) hygiene = 'partner_missing_release_commit';
  return {
    state: hasRealFv && hasNature ? 'clean' : 'ask',
    nature,
    via,
    fixVersions: commitFixVersions,
    releaseCommit,
    hygiene,
  };
}

function isCommitted(issue, nonCommitFixVersions) {
  return classifyCommit(issue, nonCommitFixVersions).state === 'clean';
}

const DEFAULT_SPANS = [
  {
    id: 'global_ew',
    label: 'Global EW',
    jiraLabel: 'global-ew',
    short: 'Global',
    hint: 'Type of project: Global engineering work (label global-ew).',
  },
  {
    id: 'nutanix_ew',
    label: 'Nutanix EW',
    jiraLabel: 'nutanix-ew',
    short: 'Nutanix',
    hint: 'Type of project: Within Nutanix, outside NDB (label nutanix-ew).',
  },
  {
    id: 'ndb_ew',
    label: 'Peer NDB',
    jiraLabel: 'ndb-ew',
    short: 'Peer NDB',
    hint: 'Peer NDB teams (still NDB) — cross-team within NDB; label ndb-ew.',
  },
  {
    id: 'team_internal',
    label: 'Team internal',
    jiraLabel: null,
    short: 'Team',
    hint: 'No global-ew / nutanix-ew / ndb-ew label — treated as team-internal.',
  },
];

/** Widest EW label wins if multiple are present. */
const EW_LABEL_PRIORITY = ['global-ew', 'nutanix-ew', 'ndb-ew'];


module.exports = {
  buildCompanionHierarchyJql, buildCompanionExternalJql, buildPartnershipBlockedByJql,
  buildPartnershipBlocksJql, buildTrainLabelsJql, releaseToWishlistSlug, resolveLabelPrefix,
  wishlistLabel, partnerDepLabels, buildWishlistJql, buildWishlistLinkedJql,
  buildWishlistUnlinkedJql, buildPartnerOrphanJql, selectOptionValue, classifyCommit, isCommitted,
};
