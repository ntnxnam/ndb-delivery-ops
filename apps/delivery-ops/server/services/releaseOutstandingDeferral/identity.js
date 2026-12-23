const { loadCcConfig, loadReleaseGateEntry } = require('./constants');

/** Normalize email / username for DRI matching. */
function identityKey(value) {
  const s = String(value || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('@')) return s.split('@')[0];
  return s;
}

function authorKeys(author) {
  if (!author) return [];
  return [
    identityKey(author.name),
    identityKey(author.key),
    identityKey(author.emailAddress),
    identityKey(author.displayName),
  ].filter(Boolean);
}

/**
 * Dev DRIs: main Release Config (releaseGateDates.devDRIs),
 * else versionDRIs email CC list.
 */
function resolveDevDris(release, teamId) {
  const gate = loadReleaseGateEntry(release);
  if (Array.isArray(gate?.devDRIs) && gate.devDRIs.length) {
    return gate.devDRIs.map(identityKey).filter(Boolean);
  }
  const cc = loadCcConfig(teamId);
  const fromCc = cc.versionDRIs?.[release];
  if (Array.isArray(fromCc) && fromCc.length) {
    return fromCc.map(identityKey).filter(Boolean);
  }
  return [];
}

function resolveQaDris(release) {
  const gate = loadReleaseGateEntry(release);
  if (Array.isArray(gate?.qaDRIs) && gate.qaDRIs.length) {
    return gate.qaDRIs.map(identityKey).filter(Boolean);
  }
  return [];
}

function isDevDriAuthor(author, driKeys) {
  if (!driKeys.length) return null; // unknown — no list configured
  const keys = authorKeys(author);
  if (!keys.length) return false;
  return keys.some((k) => driKeys.includes(k));
}

/**
 * Find who last removed `release` from fixVersion (the kick / move off this release).
 */
function isFixVersionChangelogField(field) {
  // JIRA history uses "Fix Version" (space); never match "fixversion" alone.
  const n = String(field || '')
    .toLowerCase()
    .replace(/\s+/g, '');
  return n === 'fixversion' || n === 'fixversions';
}

function findFixVersionMoveOffAuthor(changelog, release) {
  const histories = changelog?.histories || [];
  for (let i = histories.length - 1; i >= 0; i -= 1) {
    const h = histories[i];
    for (const it of h.items || []) {
      if (!isFixVersionChangelogField(it.field)) continue;
      // JIRA often emits add/remove as separate items: from=NDB-2.12,to=null
      // (not a single from="…,NDB-2.12" → to="…,master" row).
      const from = String(it.fromString || '');
      const to = String(it.toString || '');
      const fromParts = from.split(/\s*,\s*/).filter(Boolean);
      const toParts = to.split(/\s*,\s*/).filter(Boolean);
      const had = fromParts.includes(release);
      const still = toParts.includes(release);
      if (had && !still) {
        return {
          author: h.author || null,
          when: h.created || null,
          fromVersions: from,
          toVersions: to,
        };
      }
    }
  }
  return null;
}

function classifyMustFixOrg(author, cfg) {
  if (!author) return { org: 'Other', author: '' };
  const name = String(author.name || author.key || '').toLowerCase();
  const display = String(author.displayName || author.name || author.key || '');
  const email = String(author.emailAddress || '').toLowerCase();
  const hay = `${name} ${display} ${email}`.toLowerCase();

  const map = cfg.mustFixOrgMap || {};
  for (const org of ['QA', 'Serv', 'PM']) {
    const list = map[org] || [];
    if (list.some((u) => hay.includes(String(u).toLowerCase()))) {
      return { org, author: display || name };
    }
  }
  const hints = cfg.mustFixOrgHints || {};
  for (const org of ['QA', 'Serv', 'PM']) {
    const words = hints[org] || [];
    if (words.some((w) => new RegExp(`\\b${String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hay))) {
      return { org, author: display || name };
    }
  }
  return { org: 'Other', author: display || name };
}

function findMustFixLabelAuthor(changelog, label) {
  const histories = changelog?.histories || [];
  for (let i = histories.length - 1; i >= 0; i -= 1) {
    const h = histories[i];
    const items = h.items || [];
    for (const it of items) {
      if (String(it.field || '').toLowerCase() !== 'labels') continue;
      const to = String(it.toString || '');
      const from = String(it.fromString || '');
      if (to.split(/\s+/).includes(label) && !from.split(/\s+/).includes(label)) {
        return h.author || null;
      }
    }
  }
  return null;
}

module.exports = {
  identityKey,
  authorKeys,
  resolveDevDris,
  resolveQaDris,
  isDevDriAuthor,
  isFixVersionChangelogField,
  findFixVersionMoveOffAuthor,
  classifyMustFixOrg,
  findMustFixLabelAuthor,
};
