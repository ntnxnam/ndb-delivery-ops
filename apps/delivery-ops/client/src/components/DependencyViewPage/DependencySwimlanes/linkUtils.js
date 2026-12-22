export function spanIdOf(iss) {
  return String(iss?.spanInfo?.id || iss?.span || 'team_internal');
}

export function projectOfKey(key) {
  const m = String(key || '').match(/^([A-Z][A-Z0-9_]+)-/i);
  return m ? m[1].toUpperCase() : '';
}

export function isHomeKey(key, project, homeProjects) {
  const pk = String(project || projectOfKey(key) || '').toUpperCase();
  if (!pk) return false;
  if (!Array.isArray(homeProjects) || !homeProjects.length) return false;
  const set = new Set(homeProjects.map((s) => String(s).trim().toUpperCase()).filter(Boolean));
  return set.has(pk);
}

export function shortSummary(summary, max = 56) {
  const s = String(summary || '').trim();
  if (!s) return '(no summary)';
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function fixVersionLabel(issue) {
  if (!issue) return null;
  const real = issue.commitFixVersions;
  if (Array.isArray(real) && real.length) return real.join(', ');
  const raw = issue.fixVersions;
  if (Array.isArray(raw) && raw.length) return raw.join(', ');
  return null;
}

export function linkLooksLikeBlocks(link) {
  const t = `${link?.type || ''} ${link?.typeName || ''}`.toLowerCase();
  if (t.includes('clone') || t.includes('duplicat') || t.includes('relates')) return false;
  if (t.includes('blocked by') || t.includes('is blocked by')) return true;
  if (t.includes('blocks')) return true;
  if (t.includes('depend')) return true;
  if (t.includes('needed for') || t.includes('has to be done')) return true;
  return false;
}

export function linkTypeText(link) {
  return `${link?.type || ''} ${link?.typeName || ''}`.toLowerCase();
}

export function isBlockedByWording(t) {
  return t.includes('blocked by') || t.includes('is blocked by');
}

export function isBlocksWording(t) {
  // "blocks" but not "blocked by"
  return t.includes('blocks') && !isBlockedByWording(t);
}

/** Keys that this ticket waits on (upstream blockers). */
export function upstreamKeysFromIssue(issue) {
  const keys = [];
  (issue?.links || []).forEach((link) => {
    if (!link?.key || !linkLooksLikeBlocks(link)) return;
    const t = linkTypeText(link);
    // Outward "is blocked by" X, or inward "blocks" from X, or depend/needed-for wording
    const waitsOn =
      (link.direction === 'outward' &&
        (isBlockedByWording(t) || t.includes('depend') || t.includes('needed for') || t.includes('has to be done after'))) ||
      (link.direction === 'inward' && (isBlocksWording(t) || t.includes('has to be done before')));
    if (waitsOn) keys.push(link.key);
  });
  return [...new Set(keys)];
}

/** Any dependency-like linked key (direction-agnostic fallback for non-home only). */
export function allDependencyLinkKeys(issue) {
  return [
    ...new Set(
      (issue?.links || [])
        .filter((l) => l?.key && linkLooksLikeBlocks(l))
        .map((l) => l.key)
    ),
  ];
}

export function stubFromLink(link, homeProjects) {
  return {
    key: link.key,
    summary: link.summary || link.key,
    project: link.project || projectOfKey(link.key),
    labels: link.labels || [],
    status: link.status || '',
    issueType: link.issueType || '',
    links: [],
    span: isHomeKey(link.key, link.project, homeProjects) ? 'ndb_ew' : 'nutanix_ew',
    spanInfo: {
      id: isHomeKey(link.key, link.project, homeProjects) ? 'ndb_ew' : 'nutanix_ew',
      short: isHomeKey(link.key, link.project, homeProjects) ? 'Peer NDB' : 'Nutanix',
      source: 'inferred_link_stub',
    },
    _stub: true,
  };
}

/** Prefer a fully fetched issue over a thin link stub. */
export function pickRicherIssue(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const score = (iss) => {
    let n = 0;
    if (iss.status) n += 4;
    if (iss.issueType) n += 2;
    if (iss.targetDate || iss.endDate) n += 1;
    if (Array.isArray(iss.fixVersions) && iss.fixVersions.length) n += 1;
    if (!iss._stub) n += 3;
    if (Array.isArray(iss.links) && iss.links.length) n += 1;
    if (Array.isArray(iss.ancestorChain) && iss.ancestorChain.length > 1) n += 2;
    return n;
  };
  const primary = score(b) > score(a) ? b : a;
  const secondary = primary === a ? b : a;
  const chain =
    (Array.isArray(primary.ancestorChain) && primary.ancestorChain.length
      ? primary.ancestorChain
      : null) ||
    (Array.isArray(secondary.ancestorChain) && secondary.ancestorChain.length
      ? secondary.ancestorChain
      : null);
  return {
    ...secondary,
    ...primary,
    status: primary.status || secondary.status || '',
    issueType: primary.issueType || secondary.issueType || '',
    summary: primary.summary || secondary.summary || '',
    ancestorChain: chain,
    _stub: Boolean(primary._stub && secondary._stub),
  };
}
