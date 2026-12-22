// ── Phase 2: label helpers + derived columns + processMaster ───────────────
//
// Ports `_is_deferred_label`, `_is_wishlist_label`,
// `extract_deferred_source_releases`, `_priority_band`, and
// `process_master` from data_layer.py. All product-agnostic via
// explicit `labelPrefix` / `productPrefix` / `sprintCalendar` inputs.

export interface LabelOptions {
  /**
   * Label prefix used to derive the wishlist / deferred label.
   * The Python original baked in `'ndb'`. Required (D1).
   */
  labelPrefix: string;
}

function deriveReleaseSuffix(release: string, labelPrefix: string): string {
  const lower = release.toLowerCase();
  const stripped = lower.startsWith(`${labelPrefix.toLowerCase()}-`)
    ? lower.slice(labelPrefix.length + 1)
    : lower;
  // JQL label values cannot contain spaces — collapse whitespace to hyphens.
  return stripped.replace(/[\s]+/g, '-');
}

/**
 * True iff the comma-joined `labels` string contains
 * `<labelPrefix>-<rel>-deferred` for `release`. Mirrors Python
 * `_is_deferred_label`.
 */
export function isDeferredLabel(
  labels: string,
  release: string,
  options: LabelOptions
): boolean {
  if (!labels) return false;
  const suffix = deriveReleaseSuffix(release, options.labelPrefix);
  const needle = `${options.labelPrefix.toLowerCase()}-${suffix}-deferred`;
  return labels.toLowerCase().includes(needle);
}

/**
 * True iff the comma-joined `labels` string contains
 * `<labelPrefix>-<rel>-wishlist` for `release`. Mirrors Python
 * `_is_wishlist_label`.
 */
export function isWishlistLabel(
  labels: string,
  release: string,
  options: LabelOptions
): boolean {
  if (!labels) return false;
  const suffix = deriveReleaseSuffix(release, options.labelPrefix);
  const needle = `${options.labelPrefix.toLowerCase()}-${suffix}-wishlist`;
  return labels.toLowerCase().includes(needle);
}

/**
 * Return every release referenced by a `<labelPrefix>-<rel>-deferred`
 * label in the comma-joined `labels` string. Inverse of the
 * lower/strip mapping used by `isDeferredLabel`.
 *
 * Mirrors Python `extract_deferred_source_releases`:
 *
 *   `'ndb-2.10-deferred'`    → `'NDB-2.10'`
 *   `'ndb-2.10.3-deferred'`  → `'NDB-2.10.3'`
 *   `'ndb-3.0-ea-deferred'`  → `'NDB-3.0-EA'`
 *
 * Returns first-occurrence-order, de-duplicated.
 *
 * D1: requires both `labelPrefix` (matches the label scheme) AND
 * `productPrefix` (the canonical release name prefix, e.g. `'NDB-'`).
 * Often `labelPrefix.toUpperCase() + '-' === productPrefix` but we
 * accept them separately so weird tenant naming schemes still work.
 */
export interface ExtractDeferredOptions {
  labelPrefix: string;
  /** Canonical release name prefix used when restoring lineage. e.g. `'NDB-'`. */
  productPrefix: string;
}

export function extractDeferredSourceReleases(
  labels: string,
  options: ExtractDeferredOptions
): string[] {
  if (!labels) return [];
  // Build a regex on the fly so we honour the tenant's labelPrefix.
  // Pattern matches `<prefix>-<rel>-deferred` where `<rel>` may contain
  // digits, dots, hyphens, and lower-case letters (covers `3.0-ea`).
  // Word boundaries on both ends prevent accidental partial matches.
  const prefix = options.labelPrefix.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let pattern: RegExp;
  try {
    pattern = new RegExp(
      `\\b${prefix}-([0-9][0-9a-z.\\-]*?)-deferred\\b`,
      'gi'
    );
  } catch {
    return [];
  }
  const out: string[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(labels)) !== null) {
    const relPart = m[1]!;
    // Restore canonical name. If a hyphen is present, split once and
    // upper-case the suffix portion (which carries the pre-release
    // token like `ea` → `EA`).
    let canonical: string;
    if (relPart.includes('-')) {
      const dashIdx = relPart.indexOf('-');
      const base = relPart.slice(0, dashIdx);
      const suffix = relPart.slice(dashIdx + 1).toUpperCase();
      canonical = `${options.productPrefix}${base}-${suffix}`;
    } else {
      canonical = `${options.productPrefix}${relPart}`;
    }
    if (!seen.has(canonical)) {
      seen.add(canonical);
      out.push(canonical);
    }
  }
  return out;
}

/**
 * Extract the P-band (`P0`..`P4`) from a raw JIRA priority string.
 * Mirrors Python `_priority_band`.
 *
 * Returns `'Unknown'` when the priority is empty or doesn't match the
 * canonical `Px` token. Empty band is preferred over a wrong band —
 * closure-regime metrics filter by exact band membership and silently
 * misclassifying would be worse than missing.
 */
const PRIORITY_BAND_RE = /P([0-4])\b/i;

export function priorityBand(priority: string | null | undefined): string {
  if (priority === null || priority === undefined) return 'Unknown';
  const s = String(priority);
  if (!s) return 'Unknown';
  const m = PRIORITY_BAND_RE.exec(s);
  return m ? `P${m[1]}` : 'Unknown';
}
