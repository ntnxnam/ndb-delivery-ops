const { fs, quote, RELEASE_EMAIL_CONFIG_PATH } = require('./constants');

function priorityBand(priorityName) {
  const p = String(priorityName || '').toUpperCase().trim();
  if (/\bP0\b/.test(p) || p.startsWith('P0') || p.includes('BLOCKER')) return 'P0';
  if (/\bP1\b/.test(p) || p.startsWith('P1') || p.includes('CRITICAL')) return 'P1';
  if (/\bP2\b/.test(p) || p.startsWith('P2') || p.includes('MAJOR')) return 'P2';
  if (p.includes('MINOR') || p.includes('TRIVIAL') || /\bP[3-5]\b/.test(p)) return 'P3+';
  return 'P3+';
}

/**
 * Rulebook: P0/P1 → next immediate dot release; >P2 → next major.
 * Does not create versions — caller checks existence.
 */
function suggestTargetName(release) {
  const raw = String(release || '').trim();
  if (!raw) return null;
  const m = raw.match(/^([A-Za-z]+)-(.+)$/);
  const prefix = m ? `${m[1]}-` : '';
  const rest = m ? m[2] : raw;
  let base = rest;
  let suffix = null;
  if (rest.includes('-')) {
    const idx = rest.indexOf('-');
    const maybe = rest.slice(idx + 1);
    if (/^(EA|RC\d*|BETA|ALPHA|SNAPSHOT)$/i.test(maybe)) {
      base = rest.slice(0, idx);
      suffix = maybe;
    }
  }
  const parts = base.split('.').map((n) => Number(n));
  if (parts.some((n) => !Number.isInteger(n))) return null;
  return { prefix, parts, suffix };
}

function nextDotName(release) {
  const parsed = suggestTargetName(release);
  if (!parsed) return null;
  const { prefix, parts } = parsed;
  const next = [...parts];
  next[next.length - 1] = (next[next.length - 1] || 0) + 1;
  // If major/minor (2 parts), next "dot" release is maintenance: X.Y.1
  if (parts.length === 2) {
    return `${prefix}${parts[0]}.${parts[1]}.1`;
  }
  return `${prefix}${next.join('.')}`;
}

function nextMajorName(release) {
  const parsed = suggestTargetName(release);
  if (!parsed) return null;
  const { prefix, parts } = parsed;
  if (parts.length < 2) return null;
  return `${prefix}${parts[0]}.${parts[1] + 1}`;
}

function versionTuple(name) {
  const parsed = suggestTargetName(name);
  if (!parsed?.parts?.length) return null;
  return parsed.parts;
}

function cmpTuples(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x - y;
  }
  return 0;
}

function versionNamesList(versions) {
  return (versions || [])
    .map((v) => (typeof v === 'string' ? v : v?.name))
    .filter(Boolean);
}

function versionExists(versions, name) {
  if (!name) return false;
  return mergeVersionUniverse(versions).includes(name);
}

/** Release names from Release Config (releaseGateDates) — fill gaps if JIRA list is thin. */
function configuredReleaseNames() {
  try {
    const raw = fs.readFileSync(RELEASE_EMAIL_CONFIG_PATH, 'utf8');
    const emailConfig = raw && raw.trim() ? JSON.parse(raw) : {};
    return Object.keys(emailConfig.releaseGateDates || {});
  } catch {
    return [];
  }
}

function mergeVersionUniverse(versions) {
  const names = new Set([
    ...versionNamesList(versions),
    ...configuredReleaseNames(),
  ]);
  return [...names];
}

/**
 * Next major/minor that exists after this release's base
 * (e.g. NDB-2.12 → NDB-3.0). Never invents a name that is not in the universe.
 */
function nextExistingMajor(release, versions) {
  const cur = versionTuple(release);
  if (!cur || cur.length < 2) return null;
  const universe = mergeVersionUniverse(versions);
  const majors = universe
    .map((name) => {
      const parsed = suggestTargetName(name);
      return { name, t: parsed?.parts, suffix: parsed?.suffix || null };
    })
    // Major/minor only (one dot), no EA/RC suffix — prefer GA line like NDB-3.0
    .filter(
      (x) =>
        x.t &&
        x.t.length === 2 &&
        !x.suffix &&
        cmpTuples(x.t, cur.slice(0, 2)) > 0
    )
    .sort((a, b) => cmpTuples(a.t, b.t));
  return majors[0]?.name || null;
}

function nextExistingDot(release, versions) {
  const universe = mergeVersionUniverse(versions);
  const synthetic = nextDotName(release);
  if (synthetic && universe.includes(synthetic)) return synthetic;
  const cur = versionTuple(release);
  if (!cur) return null;
  const candidates = universe
    .map((name) => ({ name, t: versionTuple(name) }))
    .filter((x) => x.t && cmpTuples(x.t, cur) > 0)
    .filter((x) => {
      if (cur.length === 2) return x.t[0] === cur[0] && x.t[1] === cur[1] && x.t.length > 2;
      return x.t[0] === cur[0] && x.t[1] === cur[1];
    })
    .sort((a, b) => cmpTuples(a.t, b.t));
  return candidates[0]?.name || null;
}

function rulebookTarget(release, priorityName, versions = []) {
  const band = priorityBand(priorityName);
  if (band === 'P0' || band === 'P1') {
    const target = nextExistingDot(release, versions);
    return {
      band,
      reason: 'P0/P1 (Critical) → next immediate dot release',
      target,
    };
  }
  const target = nextExistingMajor(release, versions);
  return {
    band,
    reason: '>P2 (Major+) → next major/minor that exists (not invented)',
    target,
  };
}

module.exports = {
  priorityBand,
  suggestTargetName,
  nextDotName,
  nextMajorName,
  versionTuple,
  cmpTuples,
  versionNamesList,
  versionExists,
  configuredReleaseNames,
  mergeVersionUniverse,
  nextExistingMajor,
  nextExistingDot,
  rulebookTarget,
};
