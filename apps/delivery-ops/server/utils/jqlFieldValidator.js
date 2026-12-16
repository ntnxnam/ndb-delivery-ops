/**
 * JQL field option validator — checks whether a field value exists in JIRA
 * before including it in generated JQL.
 *
 * Primary use: "primary component" (customfield_15160, cascading select)
 * rejects unknown options with:
 *   "The option 'NDB Databases' for field 'primary component' does not exist."
 * Component field is more forgiving (unknown just yields 0 results) but we
 * can still filter for hygiene.
 *
 * Approach: try a probe JQL via jira.searchCount(field in (values)).
 * If JIRA 400s, parse errorMessages for invalid options, remove them, retry.
 * Returns { valid: string[], invalid: string[] }.
 */

const INVALID_OPTION_RE = /The option '([^']+)' for field '[^']+' does not exist\.?/gi;

// Blacklisted primary component values — JIRA rejects these for "primary component" field
// Evidence: L41-125 filterValidFieldValues: "The option 'NDB Databases' for field 'primary component' does not exist."
const BLACKLISTED_PRIMARY_VALUES = ['NDB Databases', 'NDB Service'];
const BLACKLISTED_PRIMARY_LOWER = new Set(BLACKLISTED_PRIMARY_VALUES.map((v) => v.toLowerCase()));

function extractPrimaryValuesFromJql(jql) {
  if (!jql || typeof jql !== 'string') return null;
  const m = jql.match(/"primary component"\s+in\s*\(([^)]+)\)/i);
  if (!m) return null;
  return m[1].split(',').map((s) => s.trim().replace(/^"|"$/g, '').replace(/\\"/g, '"')).filter(Boolean);
}

function containsBlacklistedPrimaryInJql(jql) {
  if (!jql || typeof jql !== 'string') return false;
  const vals = extractPrimaryValuesFromJql(jql);
  if (vals && vals.length) {
    for (const v of vals) {
      if (BLACKLISTED_PRIMARY_LOWER.has(String(v).toLowerCase().trim())) return true;
    }
  }
  for (const b of BLACKLISTED_PRIMARY_VALUES) {
    const esc = b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`"primary component"\\s+in\\s*\\([^)]*${esc}[^)]*\\)`, 'i');
    if (re.test(jql)) return true;
  }
  return false;
}

function extractInvalidOptions(error) {
  const msgs = [
    ...(error?.response?.data?.errorMessages || []),
    ...(error?.response?.data?.errors ? Object.values(error.response.data.errors) : []),
    error?.message || '',
  ].join(' | ');
  const invalid = [];
  let m;
  // global regex needs reset per call
  const re = new RegExp(INVALID_OPTION_RE.source, 'gi');
  while ((m = re.exec(msgs)) !== null) {
    if (m[1]) invalid.push(m[1]);
  }
  return [...new Set(invalid)];
}

/**
 * Probe JIRA for which field values are valid.
 * @param {object} jira - JiraConnector (or fake with searchCount)
 * @param {string} fieldJql - JQL field name, e.g. '"primary component"' or 'component'
 * @param {string[]} candidates - values to test
 * @returns {Promise<{valid:string[], invalid:string[]}>}
 */
async function filterValidFieldValues(jira, fieldJql, candidates) {
  if (!candidates || candidates.length === 0) return { valid: [], invalid: [] };
  if (!jira || typeof jira.searchCount !== 'function') {
    // No JIRA handle — cannot validate; assume all valid (save will be tested later)
    return { valid: [...candidates], invalid: [] };
  }

  // Single probe with all candidates — JIRA lists all invalids in one go when possible
  const q = `${fieldJql} in (${candidates.map((v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(', ')})`;
  try {
    await jira.searchCount(q);
    return { valid: [...candidates], invalid: [] };
  } catch (err) {
    const bad = extractInvalidOptions(err);
    if (bad.length === 0) {
      // Unknown error shape — don't silently swallow; caller decides
      // For safety, treat as all invalid only if error is field-specific; else rethrow-ish: mark all as valid and let caller surface error
      // Heuristic: if error message mentions field name, it's field validation; else pass through
      const msg = (err?.response?.data?.errorMessages || []).join(' ') + (err?.message || '');
      if (/does not exist/i.test(msg) && fieldJql.toLowerCase().includes('primary component')) {
        // Unknown parse but clearly field-related — be conservative: keep only first candidate? No, better to return all as valid and let caller handle
        return { valid: [...candidates], invalid: [], error: err };
      }
      return { valid: [...candidates], invalid: [], error: err };
    }
    // Filter out invalids and retry once to confirm remainder is valid
    const badLower = new Set(bad.map((s) => s.toLowerCase()));
    const remaining = candidates.filter((c) => !badLower.has(String(c).toLowerCase()));
    if (remaining.length === 0) return { valid: [], invalid: bad };

    // Verify remaining are actually valid (handles case where error listed only subset)
    try {
      const q2 = `${fieldJql} in (${remaining.map((v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(', ')})`;
      await jira.searchCount(q2);
      return { valid: remaining, invalid: bad };
    } catch (err2) {
      const bad2 = extractInvalidOptions(err2);
      if (bad2.length === 0) return { valid: remaining, invalid: bad, error: err2 };
      const bad2Lower = new Set(bad2.map((s) => s.toLowerCase()));
      const remaining2 = remaining.filter((c) => !bad2Lower.has(String(c).toLowerCase()));
      return { valid: remaining2, invalid: [...bad, ...bad2] };
    }
  }
}

async function filterValidPrimaryComponents(jira, candidates) {
  return filterValidFieldValues(jira, '"primary component"', candidates);
}

async function filterValidComponents(jira, candidates) {
  return filterValidFieldValues(jira, 'component', candidates);
}

/**
 * Sanitize a full base-filter JQL that already contains primary/component clauses
 * with potentially invalid values. Extracts the primary/component lists, validates
 * them, and reconstructs JQL without invalid entries (omits clause entirely if empty).
 * Used as a runtime fallback when JIRA rejects a saved baseFilter.
 */
async function sanitizeBaseFilterJql(jira, jql) {
  if (!jql || typeof jql !== 'string' || !jira) return { jql, sanitized: false, invalid: [] };
  const primaryMatch = jql.match(/"primary component"\s+in\s*\(([^)]+)\)/i);
  const compMatch = jql.match(/(?<!"primary component"\s+in\s*\([^)]*\)\s*OR\s*)component\s+in\s*\(([^)]+)\)/i);
  // Simpler: extract all quoted and unquoted tokens inside primary in (...)
  let primaryVals = null;
  if (primaryMatch) {
    const raw = primaryMatch[1];
    primaryVals = raw.split(',').map((s) => s.trim().replace(/^"|"$/g, '').replace(/\\"/g, '"')).filter(Boolean);
  }
  if (!primaryVals || primaryVals.length === 0) return { jql, sanitized: false, invalid: [] };

  const { valid, invalid } = await filterValidPrimaryComponents(jira, primaryVals);
  if (invalid.length === 0) return { jql, sanitized: false, invalid: [] };

  if (valid.length === 0) {
    // Drop primary clause entirely (keep surrounding OR well-formed)
    let next = jql.replace(/\s*OR\s*"primary component"\s+in\s*\([^)]+\)/i, '');
    next = next.replace(/"primary component"\s+in\s*\([^)]+\)\s*OR\s*/i, '');
    next = next.replace(/"primary component"\s+in\s*\([^)]+\)/i, '');
    return { jql: next, sanitized: true, invalid };
  }
  const validClause = `"primary component" in (${valid.map((v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(', ')})`;
  const next = jql.replace(/"primary component"\s+in\s*\([^)]+\)/i, validClause);
  return { jql: next, sanitized: true, invalid, valid };
}

module.exports = {
  filterValidFieldValues,
  filterValidPrimaryComponents,
  filterValidComponents,
  sanitizeBaseFilterJql,
  extractInvalidOptions,
  BLACKLISTED_PRIMARY_VALUES,
  BLACKLISTED_PRIMARY_LOWER,
  extractPrimaryValuesFromJql,
  containsBlacklistedPrimaryInJql,
};
