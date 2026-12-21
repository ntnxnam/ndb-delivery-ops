const { EW_SPAN_RANK, getFieldValue } = require('./constants');
const { loadTeamBoardConfig } = require('./constants');

function spanCatalog(cfg) {
  return Array.isArray(cfg?.spans) && cfg.spans.length ? cfg.spans : DEFAULT_SPANS;
}

function spanRow(cfg, id) {
  return spanCatalog(cfg).find((s) => String(s.id) === String(id)) || null;
}

/**
 * Mode of operation from how the ticket entered the payload.
 * Dependency = JIRA issue link; Partnership = FEAT/Initiative → Epic hierarchy.
 * Legacy section sources still use partnership* / companion* keys — remap labels here.
 */
function resolveOperationMode(source) {
  const src = String(source || '');
  if (src.startsWith('partnership')) {
    return {
      id: 'dependency',
      label: 'Dependency',
      hint: 'JIRA issue link (blocks / is blocked by).',
    };
  }
  if (src.startsWith('companion')) {
    return {
      id: 'partnership',
      label: 'Partnership',
      hint: 'Multi-team delivery via FEAT / Initiative → Epic hierarchy (Parent Link).',
    };
  }
  if (src.startsWith('wishlist')) {
    return {
      id: 'wishlist',
      label: 'Wishlist',
      hint: 'NDB wishlist / linked partners — discovery, not Mode.',
    };
  }
  if (src === 'labels') {
    return {
      id: 'train_ask',
      label: 'Train ask',
      hint: 'Train ask label on their ticket (ndb-*-ask / -asks / -dependency). Not Mode, not project type.',
    };
  }
  return { id: 'unknown', label: 'Unknown', hint: '' };
}

/**
 * Span from EW JIRA labels only (not train ask / wishlist).
 * global-ew | nutanix-ew | ndb-ew | (none → team_internal).
 */
function classifyEwSpan(labels, cfg, source = 'jira_label') {
  const labelSet = new Set(
    (Array.isArray(labels) ? labels : []).map((l) => String(l || '').trim().toLowerCase())
  );
  const priority =
    Array.isArray(cfg?.spanTaxonomy?.priority) && cfg.spanTaxonomy.priority.length
      ? cfg.spanTaxonomy.priority
      : EW_LABEL_PRIORITY;

  for (const jiraLabel of priority) {
    if (!labelSet.has(String(jiraLabel).toLowerCase())) continue;
    const row = spanCatalog(cfg).find(
      (s) => String(s.jiraLabel || '').toLowerCase() === String(jiraLabel).toLowerCase()
    );
    if (row) {
      return {
        id: row.id,
        label: row.label,
        short: row.short || row.label,
        jiraLabel: row.jiraLabel || jiraLabel,
        hint: row.hint,
        source,
      };
    }
  }

  const team = spanRow(cfg, 'team_internal') || DEFAULT_SPANS[3];
  return {
    id: team.id,
    label: team.label,
    short: team.short || team.label || 'Team',
    jiraLabel: null,
    hint: team.hint,
    source: 'no_ew_label',
  };
}

function spanInfoFromRow(row, source) {
  if (!row) return null;
  return {
    id: row.id,
    label: row.label,
    short: row.short || row.label,
    jiraLabel: row.jiraLabel || null,
    hint: row.hint,
    source,
  };
}

function widerSpanInfo(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const ra = EW_SPAN_RANK[a.id] || 0;
  const rb = EW_SPAN_RANK[b.id] || 0;
  return ra >= rb ? a : b;
}

function projectKeyList(arr) {
  return (Array.isArray(arr) ? arr : []).map((s) => String(s).trim().toUpperCase()).filter(Boolean);
}

/** Per-product home check via cfg.homeProjects (from teamBoardConfig teams[].homeProjects). No hardcoded NDB literals. */
function isHomeProject(projectKey, cfg) {
  const pk = String(projectKey || '').trim().toUpperCase();
  if (!pk) return false;
  if (Array.isArray(cfg?.homeProjects) && cfg.homeProjects.length) {
    const set = new Set(cfg.homeProjects.map((s) => String(s).trim().toUpperCase()).filter(Boolean));
    return set.has(pk);
  }
  return false;
}

/**
 * Park by JIRA project key.
 * ERA / NDB home → peer NDB; ENG, NCN, and any other non-ERA project → nutanix-ew.
 */
function spanFromProjectKey(projectKey, cfg) {
  const pk = String(projectKey || '').trim().toUpperCase();
  if (!pk) return null;
  const hints = cfg.projectSpanHints || {};
  const globalKeys = projectKeyList(hints.global);

  if (globalKeys.includes(pk)) {
    return spanInfoFromRow(spanRow(cfg, 'global_ew'), 'inferred_project');
  }
  if (isHomeProject(pk, cfg)) {
    return spanInfoFromRow(spanRow(cfg, 'ndb_ew'), 'inferred_project');
  }
  // ENG, NCN, and anything other than ERA/NDB home → Nutanix EW
  return spanInfoFromRow(spanRow(cfg, 'nutanix_ew'), 'inferred_project');
}

/**
 * Group payload issues by epic (epic link, or the Epic ticket itself).
 * Collect every project key on the epic and on children under that epic.
 */

module.exports = {
  spanCatalog, spanRow, resolveOperationMode, classifyEwSpan, spanInfoFromRow,
  widerSpanInfo, projectKeyList, isHomeProject, spanFromProjectKey,
};
