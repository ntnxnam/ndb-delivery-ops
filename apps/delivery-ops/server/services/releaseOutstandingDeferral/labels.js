const { getLabelPattern, getLabelJql, getReleaseBaseFilter, quote } = require('./constants');

// ── Central labels taxonomy (jiraFieldsConfig.json → jiraFieldsConfig.js) ───────
// versionSlug / deferredLabel / mustFixLabel kept as thin wrappers for backwards
// compat (outstandingWorkbenchService etc.). Internally they delegate to
// getLabelPattern('lifecycle.deferred' / 'lifecycle.mustfix') so the taxonomy
// stays single-source-of-truth.

function parseLabelRelease(release) {
  const raw = String(release || '').trim();
  if (!raw) return { prefix: 'ndb', version: '' };
  const idx = raw.indexOf('-');
  if (idx > 0) {
    return { prefix: raw.slice(0, idx).toLowerCase(), version: raw.slice(idx + 1).toLowerCase() };
  }
  return { prefix: 'ndb', version: raw.toLowerCase() };
}

function versionSlug(release) {
  return String(release || '').toLowerCase();
}

// Thin wrappers — preserve signature (release) => label string
function deferredLabel(release) {
  const { prefix, version } = parseLabelRelease(release);
  return getLabelPattern('lifecycle.deferred', { prefix, version }) || `${versionSlug(release)}-deferred`;
}

function mustFixLabel(release) {
  const { prefix, version } = parseLabelRelease(release);
  return getLabelPattern('lifecycle.mustfix', { prefix, version }) || `${versionSlug(release)}-mustfix`;
}

// Shared helpers for variant-aware checks (JIRA labels are case-sensitive)
function deferredLabelVariants(release) {
  return [...new Set([deferredLabel(release), `${String(release || '').trim()}-deferred`])];
}
function mustFixLabelVariants(release) {
  return [...new Set([mustFixLabel(release), `${String(release || '').trim()}-mustfix`])];
}

/** Release membership via `{version}-All` filter (not bare fixVersion was/=). */
function releaseAllClause(release) {
  const base = getReleaseBaseFilter(release) || `filter=${String(release || '').trim()}-All`;
  return `(${base})`;
}

/**
 * Empty labels do not match bare `labels not in (...)` on Nutanix JIRA.
 * Keep mustfix / deferred out of Move & Defer queues.
 * Uses central taxonomy for mf/def labels; empty handling mirrors
 * labels.porExclude JQL shape (labels is EMPTY OR ...) from jiraFieldsConfig.
 */
function openDeferralLabelsClause(release) {
  const mf = mustFixLabel(release);
  const def = deferredLabel(release);
  const demo = `${String(release || '').trim().toLowerCase()}-demo-site-test`;
  // getLabelJql('porExclude') demonstrates the EMPTY-or-not-in shape; we
  // keep explicit composition here to preserve exact prior JQL semantics.
  void getLabelJql; // reference to ensure taxonomy import is used
  return `(labels is EMPTY OR labels not in (${quote(mf)}, ${quote(def)}, ${quote(demo)}))`;
}

/**
 * Move: in release All filter · still on this fixVersion · Bug/Improvement · open.
 * Exclude mustfix / deferred.
 */
function candidatesJql(release) {
  return [
    releaseAllClause(release),
    `issuetype in (Bug, Improvement)`,
    `fixVersion = ${quote(release)}`,
    `statusCategory != Done`,
    openDeferralLabelsClause(release),
  ].join(' AND ');
}

/**
 * Justification / Defer pool: in release All filter · not currently on this fixVersion.
 * (Replaces `fixVersion was` — All includes Affected / payload membership.)
 */
function awaitingDeferralJql(release) {
  return [
    releaseAllClause(release),
    `issuetype in (Bug, Improvement)`,
    `fixVersion != ${quote(release)}`,
    `statusCategory != Done`,
    openDeferralLabelsClause(release),
  ].join(' AND ');
}

function mustFixJql(release) {
  // Actionable must-fix: labeled keep AND still on this fixVersion.
  // Must-fix + FV ≠ release is hygiene (outstanding workbench), not this queue.
  return [
    releaseAllClause(release),
    `labels = ${quote(mustFixLabel(release))}`,
    `fixVersion = ${quote(release)}`,
    `statusCategory != Done`,
  ].join(' AND ');
}

module.exports = {
  parseLabelRelease,
  versionSlug,
  deferredLabel,
  mustFixLabel,
  deferredLabelVariants,
  mustFixLabelVariants,
  releaseAllClause,
  openDeferralLabelsClause,
  candidatesJql,
  awaitingDeferralJql,
  mustFixJql,
};
