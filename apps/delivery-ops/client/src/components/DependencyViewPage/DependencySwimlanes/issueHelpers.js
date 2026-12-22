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

export function indexIssues(issueLists, homeProjects) {
  const byKey = new Map();
  const linkStubs = new Map(); // key → stub from someone's link

  issueLists.flat().forEach((iss) => {
    if (!iss?.key) return;
    byKey.set(iss.key, iss);
    (iss.links || []).forEach((link) => {
      if (!link?.key) return;
      if (!linkStubs.has(link.key)) linkStubs.set(link.key, stubFromLink(link, homeProjects));
    });
  });

  const resolve = (key) => byKey.get(key) || linkStubs.get(key) || null;
  return { byKey, resolve };
}

export function resolveOrStub(key, resolve, homeProjects) {
  return (
    resolve(key) || {
      key,
      summary: key,
      project: projectOfKey(key),
      links: [],
      _stub: true,
      span: isHomeKey(key, null, homeProjects) ? 'ndb_ew' : 'nutanix_ew',
      spanInfo: {
        id: isHomeKey(key, null, homeProjects) ? 'ndb_ew' : 'nutanix_ew',
        short: isHomeKey(key, null, homeProjects) ? 'Peer NDB' : 'Nutanix',
        source: 'inferred_link_stub',
      },
    }
  );
}
