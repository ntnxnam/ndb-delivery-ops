const { fs, path, CONFIG_PATH, getTeamById, loadTeamBoardConfig } = require('./constants');

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}
function loadConfigForTeam(teamId) {
  try {
    const { getDependencyView } = require('../../utils/teamConfig');
    if (teamId) {
      const dv = getDependencyView(teamId);
      const global = loadConfig();
      const hasAny = dv && (dv.ndbProjects.length || dv.releases.length || Object.keys(dv.alignedTrains).length || Object.keys(dv.projectSpanHints).length);
      if (hasAny) return { ...global, ...(dv.ndbProjects.length ? { ndbProjects: dv.ndbProjects } : {}), ...(dv.releases.length ? { releases: dv.releases } : {}), ...(Object.keys(dv.alignedTrains).length ? { alignedTrains: dv.alignedTrains } : {}), projectSpanHints: Object.keys(dv.projectSpanHints).length ? dv.projectSpanHints : global.projectSpanHints };
    }
  } catch {}
  return loadConfig();
}

function writeConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
}

const DEFAULT_LINK_TYPE_PRESETS = [
  '',
  'is blocked by',
  'blocks',
  'relates to',
  'has to be done after',
  'is needed for',
  'depends on',
  'is depended by',
];

/** Substrings matched case-insensitively against link type name / inward / outward */
const DEFAULT_IGNORED_LINK_TYPE_PATTERNS = ['clone', 'cloner', 'duplicat'];

function normalizeWishlistConfig(raw = {}) {
  const labelSuffix = String(raw.labelSuffix || 'wishlist').trim() || 'wishlist';
  let partnerLabelSuffixes = Array.isArray(raw.partnerLabelSuffixes)
    ? raw.partnerLabelSuffixes.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  if (!partnerLabelSuffixes.length) partnerLabelSuffixes = ['dependency'];
  const linkRaw = raw.linkTypeFilter;
  const linkTypeFilter =
    linkRaw == null || String(linkRaw).trim() === '' ? null : String(linkRaw).trim();
  let linkTypePresets = Array.isArray(raw.linkTypePresets)
    ? raw.linkTypePresets.map((s) => (s == null ? '' : String(s)))
    : [...DEFAULT_LINK_TYPE_PRESETS];
  if (!linkTypePresets.includes('')) linkTypePresets = ['', ...linkTypePresets];
  let ignoredLinkTypePatterns = Array.isArray(raw.ignoredLinkTypePatterns)
    ? raw.ignoredLinkTypePatterns.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
    : [...DEFAULT_IGNORED_LINK_TYPE_PATTERNS];
  if (!ignoredLinkTypePatterns.length) {
    ignoredLinkTypePatterns = [...DEFAULT_IGNORED_LINK_TYPE_PATTERNS];
  }
  return {
    labelSuffix,
    partnerLabelSuffixes,
    linkTypeFilter,
    linkTypePresets,
    ignoredLinkTypePatterns,
    notes: raw.notes != null ? String(raw.notes) : undefined,
  };
}

/**
 * Persist wishlist settings to dependencyViewConfig.json.
 * Only wishlist keys are patched; rest of config unchanged.
 * @param {{ linkTypeFilter?: string|null, labelSuffix?: string, partnerLabelSuffixes?: string[] }} patch
 */
function saveWishlistConfig(patch = {}) {
  const cfg = loadConfig();
  const current = normalizeWishlistConfig(cfg.wishlist || {});
  const next = normalizeWishlistConfig({
    ...current,
    ...(patch.linkTypeFilter !== undefined ? { linkTypeFilter: patch.linkTypeFilter } : {}),
    ...(patch.labelSuffix !== undefined ? { labelSuffix: patch.labelSuffix } : {}),
    ...(patch.partnerLabelSuffixes !== undefined
      ? { partnerLabelSuffixes: patch.partnerLabelSuffixes }
      : {}),
    ...(patch.ignoredLinkTypePatterns !== undefined
      ? { ignoredLinkTypePatterns: patch.ignoredLinkTypePatterns }
      : {}),
    notes: current.notes,
  });
  cfg.wishlist = {
    ...next,
    ...(next.notes ? { notes: next.notes } : {}),
  };
  writeConfig(cfg);
  return next;
}

function getWishlistConfig() {
  return normalizeWishlistConfig(loadConfig().wishlist || {});
}

function loadReleaseGates() {
  try {
    return JSON.parse(fs.readFileSync(RELEASE_CFG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function jiraSearchUrl(base, jql) {
  const root = String(base || getJiraBaseUrl()).replace(/\/+$/, '');
  return `${root}/issues/?jql=${encodeURIComponent(jql)}`;
}


module.exports = {
  loadConfig, loadConfigForTeam, writeConfig, normalizeWishlistConfig, saveWishlistConfig, getWishlistConfig,
  loadReleaseGates, jiraSearchUrl,
};
