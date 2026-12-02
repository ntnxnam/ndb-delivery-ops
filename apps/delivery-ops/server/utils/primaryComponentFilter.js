function parseInvalidPrimaryComponentNames(errorText) {
  const re = /The option '([^']+)' for field 'primary component' does not exist/gi;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = re.exec(errorText)) !== null) {
    const name = m[1];
    if (!seen.has(name)) { seen.add(name); out.push(name); }
  }
  return out;
}

function rewritePrimaryComponentClauses(jql, invalidNames) {
  const invalid = new Set(invalidNames);
  const unrewritable = [];
  let changed = false;

  let result = jql;

  result = result.replace(/"Primary Component"\s+in\s*\(([^)]*)\)/gi, (match, inside) => {
    const raw = inside.split(',').map((s) => s.trim()).filter(Boolean);
    const names = raw.map((s) => s.replace(/^"/, '').replace(/"$/, ''));
    const bad = names.filter((n) => invalid.has(n));
    const good = names.filter((n) => !invalid.has(n));
    if (bad.length === 0) return match;
    changed = true;
    const q = (n) => `"${n}"`;
    if (good.length === 0) return `component in (${bad.map(q).join(', ')})`;
    return `("Primary Component" in (${good.map(q).join(', ')}) OR component in (${bad.map(q).join(', ')}))`;
  });

  result = result.replace(/"Primary Component"\s*=\s*"([^"]*)"/gi, (match, value) => {
    if (!invalid.has(value)) return match;
    changed = true;
    return `component = "${value}"`;
  });

  // Detect unrewritable: invalid names inside clauses we don't rewrite
  // Check for !=, not in, is, ~, cf[...] patterns containing invalid names
  if (invalidNames.length > 0) {
    for (const name of invalidNames) {
      if (result.includes(name)) {
        // If the name is still inside an unrewritten clause type, it's unrewritable
        const patterns = [
          new RegExp(`"Primary Component"\\s*!=\\s*"${escapeRegExp(name)}"`, 'i'),
          new RegExp(`"Primary Component"\\s+not\\s+in\\s*\\([^)]*${escapeRegExp(name)}[^)]*\\)`, 'i'),
          new RegExp(`"Primary Component"\\s+is\\b[^"]*${escapeRegExp(name)}`, 'i'),
          new RegExp(`"Primary Component"\\s*~\\s*"${escapeRegExp(name)}"`, 'i'),
          new RegExp(`cf\\[\\d+\\][^\\n]*${escapeRegExp(name)}`, 'i'),
        ];
        for (const pat of patterns) {
          if (pat.test(jql)) {
            if (!unrewritable.includes(name)) unrewritable.push(name);
            break;
          }
        }
      }
    }
  }

  // Also detect: invalid names that appear in jql but the rewrite didn't change anything for them
  // This handles cases like 'not in' where the regex above may not catch all forms
  if (!changed && invalidNames.length > 0) {
    for (const name of invalidNames) {
      // Check if name appears in a non-IN/non-EQ clause
      const notInRe = new RegExp(`"Primary Component"\\s+not\\s+in\\b`, 'i');
      const neqRe = new RegExp(`"Primary Component"\\s*!=`, 'i');
      const isRe = new RegExp(`"Primary Component"\\s+is\\b`, 'i');
      const tildeRe = new RegExp(`"Primary Component"\\s*~`, 'i');
      if ((notInRe.test(jql) || neqRe.test(jql) || isRe.test(jql) || tildeRe.test(jql)) && jql.includes(name)) {
        if (!unrewritable.includes(name)) unrewritable.push(name);
      }
    }
  }

  return { jql: result, changed: changed || result !== jql, unrewritable };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isSavedFilterReference(jql) {
  return /^\s*filter\s*=/i.test(jql);
}

module.exports = {
  parseInvalidPrimaryComponentNames,
  rewritePrimaryComponentClauses,
  isSavedFilterReference,
};
