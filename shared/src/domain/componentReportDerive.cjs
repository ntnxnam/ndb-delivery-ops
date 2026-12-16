/**
 * componentReportDerive — browser-safe SoT for component report (D41, D1, D40).
 * No Node builtins. Shared by Express, bundleDerive, kpiJqlService, and React.
 * CJS SoT — server requires this directly. TS wrapper is shared/src/domain/componentReportDerive.ts
 * Keep both in sync.
 */

const WORK_TYPES = ['Bug', 'TaskUnit', 'Improvement', 'Test', 'Other'];

const PRIORITY_ORDER = {
  'Blocker - P0': 0,
  'Critical - P1': 1,
  'Major - P2': 2,
  'Minor - P3': 3,
  'Trivial - P4': 4,
};

// ── helpers ────────────────────────────────────────────────────────────────

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getFieldValue(issue, fieldKey) {
  if (!issue) return undefined;
  if (issue[fieldKey] !== undefined) return issue[fieldKey];
  if (issue.fields && issue.fields[fieldKey] !== undefined) return issue.fields[fieldKey];
  // fallback: check jiraFieldsConfig mapping if getFieldValue not available
  return undefined;
}

// Product-agnostic primaryFixVersion: uses releasePrefix + activeVersionNames via opts
function primaryFixVersion(issue, opts = {}) {
  const releasePrefix = opts.releasePrefix || '';
  const activeVersionNames = opts.activeVersionNames || ['master'];
  const fvs = Array.isArray(issue.fixVersions)
    ? issue.fixVersions.map(v => v.name)
    : (issue.fixVersions ? String(issue.fixVersions).split(',').map(s => s.trim()) : []);
  const activeLc = activeVersionNames.map(v => String(v).toLowerCase());
  const releaseRe = releasePrefix ? new RegExp(`^${escapeRegExp(releasePrefix)}\\d`) : null;
  const preferred = fvs.find(v => (releaseRe ? releaseRe.test(v) : false) || activeLc.includes(v.toLowerCase()));
  return preferred || fvs[0] || 'Unknown';
}

function isDirectTicketRelevant(fv, opts = {}) {
  const releasePrefix = opts.releasePrefix || '';
  const activeVersionNames = opts.activeVersionNames || ['master'];
  const activeLc = activeVersionNames.map(v => String(v).toLowerCase());
  const releaseRe = releasePrefix ? new RegExp(`^${escapeRegExp(releasePrefix)}\\d`) : null;
  return (releaseRe ? releaseRe.test(fv) : false) || activeLc.includes(fv.toLowerCase());
}

function classifyIssueType(issuetype) {
  const t = (issuetype || '').toLowerCase();
  if (t === 'bug') return 'Bug';
  if (t === 'improvement') return 'Improvement';
  if (t === 'task' || t === 'unit test') return 'TaskUnit';
  if (t === 'test') return 'Test';
  return 'Other';
}

function hasMismatch(parentFV, descendants) {
  if (!parentFV || parentFV === 'Unknown') return false;
  return descendants.some(d => {
    const dfvs = Array.isArray(d.fixVersions)
      ? d.fixVersions.map(v => v.name)
      : (d.fixVersions ? String(d.fixVersions).split(',').map(s => s.trim()) : []);
    return dfvs.length > 0 && !dfvs.includes(parentFV);
  });
}

function hasAffectedVersionAnomaly(issue) {
  const avs = Array.isArray(issue.versions)
    ? issue.versions.map(v => (v.name || '').toLowerCase())
    : [];
  return avs.some(v => v.includes('era future') || v === 'triage');
}

function isDone(issue) {
  return issue.status?.statusCategory?.key === 'done' || String(issue['Status Category'] || '').toLowerCase() === 'done';
}

function ageInDays(createdStr) {
  if (!createdStr) return 0;
  return Math.floor((Date.now() - new Date(createdStr).getTime()) / 86400000);
}

function normaliseIssue(issue) {
  const priorityName = issue.priority?.name || issue['Priority'] || 'Unprioritised';
  return {
    key: issue.key || issue['Issue Key'] || '',
    summary: issue.summary || issue['Summary'] || '',
    assignee: issue.assignee?.displayName || issue['Assignee'] || 'Unassigned',
    status: issue.status?.name || issue['Status'] || '',
    statusCategory: issue.status?.statusCategory?.key || String(issue['Status Category'] || '').toLowerCase() || '',
    priority: priorityName,
    priorityOrder: PRIORITY_ORDER[priorityName] ?? 5,
    fixVersions: Array.isArray(issue.fixVersions)
      ? issue.fixVersions.map(v => v.name).join(', ')
      : (issue.fixVersions || issue['All Fix Versions'] || ''),
    issuetype: issue.issuetype?.name || issue['Issue Type'] || '',
    age: ageInDays(issue.created || issue['Created Date']),
    created: issue.created || issue['Created Date'],
    parentKey: issue.parent?.key || issue['Parent Key'] || null,
  };
}

function buildOutstandingList(payload) {
  const allIssues = [
    ...(payload.topLevelProjects || []),
    ...(payload.portfolioChildren || []),
    ...(payload.epicChildren || []),
    ...(payload.standaloneEpics || []),
    ...(payload.standaloneEpicChildren || []),
    ...(payload.directTickets || []),
  ];
  const seen = new Set();
  return allIssues
    .filter(issue => {
      if (seen.has(issue.key)) return false;
      seen.add(issue.key);
      return !isDone(issue);
    })
    .map(normaliseIssue)
    .sort((a, b) => {
      if (a.priorityOrder !== b.priorityOrder) return a.priorityOrder - b.priorityOrder;
      return b.age - a.age;
    });
}

function sortFixVersions(a, b, opts = {}) {
  const releasePrefix = opts.releasePrefix || '';
  let ndbA = null, ndbB = null;
  if (releasePrefix) {
    const releaseRe = new RegExp(`^${escapeRegExp(releasePrefix)}(\\d+)\\.(\\d+)`);
    ndbA = releaseRe.exec(a);
    ndbB = releaseRe.exec(b);
  }
  if (ndbA && ndbB) return parseInt(ndbB[1]) - parseInt(ndbA[1]) || parseInt(ndbB[2]) - parseInt(ndbA[2]);
  if (ndbA) return -1;
  if (ndbB) return 1;
  const lcA = a.toLowerCase();
  const lcB = b.toLowerCase();
  if (lcA === 'master') return -1;
  if (lcB === 'master') return 1;
  return a.localeCompare(b);
}

function buildProjectBreakdown(payload, opts = {}, getFieldValueFn) {
  const fieldLookup = getFieldValueFn || getFieldValue;
  const childrenOf = {};
  const addChild = (issue, parentKey) => {
    if (!parentKey) return;
    if (!childrenOf[parentKey]) childrenOf[parentKey] = [];
    childrenOf[parentKey].push(issue);
  };

  (payload.portfolioChildren || []).forEach(issue => {
    const parentLink = fieldLookup(issue, 'parentLink');
    const pk = typeof parentLink === 'string' ? parentLink : parentLink?.key;
    addChild(issue, pk);
  });

  (payload.epicChildren || []).forEach(issue => {
    const epicLinkRaw = fieldLookup(issue, 'epicLink') ?? fieldLookup(issue.fields, 'epicLink');
    const epicLink = typeof epicLinkRaw === 'string' ? epicLinkRaw : epicLinkRaw?.key ?? null;
    addChild(issue, epicLink || issue.parent?.key || issue.fields?.parent?.key);
  });

  (payload.standaloneEpicChildren || []).forEach(issue => {
    addChild(issue, issue.parent?.key);
  });

  function collectDescendants(key, visited = new Set()) {
    if (visited.has(key)) return [];
    visited.add(key);
    const direct = childrenOf[key] || [];
    const deeper = direct.flatMap(c => collectDescendants(c.key, visited));
    return [...direct, ...deeper];
  }

  function computeBreakdown(issues) {
    const counts = {};
    WORK_TYPES.forEach(t => { counts[t] = { outstanding: 0, done: 0, p0: 0, p1: 0 }; });
    counts.Bug.assignees = {};
    issues.forEach(issue => {
      const t = classifyIssueType(issue.issuetype?.name || issue.issuetype || issue['Issue Type'] || '');
      const done = isDone(issue);
      if (done) counts[t].done++;
      else {
        counts[t].outstanding++;
        const prio = issue.priority?.name || issue['Priority'] || '';
        if (prio === 'Blocker - P0') counts[t].p0++;
        else if (prio === 'Critical - P1') counts[t].p1++;
        if (t === 'Bug') {
          const name = issue.assignee?.displayName || issue['Assignee'] || 'Unassigned';
          counts.Bug.assignees[name] = (counts.Bug.assignees[name] || 0) + 1;
        }
      }
    });
    const topBugAssignees = Object.entries(counts.Bug.assignees || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => ({ name, count }));
    return { counts, topBugAssignees };
  }

  function totalOutstanding(breakdown) {
    return WORK_TYPES.reduce((s, t) => s + (breakdown.counts[t]?.outstanding || 0), 0);
  }

  function mapRow(issue, descendants, rowType) {
    const fv = primaryFixVersion(issue, opts);
    const breakdown = computeBreakdown(descendants);
    const p0Total = WORK_TYPES.reduce((s, t) => s + breakdown.counts[t].p0, 0);
    const p0Bugs = breakdown.counts.Bug?.p0 || 0;
    const p1Bugs = breakdown.counts.Bug?.p1 || 0;
    let health = 'green';
    if (p0Bugs > 3 || p0Total > 5) health = 'red';
    else if (p0Bugs > 0 || p1Bugs > 5) health = 'yellow';
    return {
      key: issue.key,
      summary: issue.summary || '',
      issuetype: issue.issuetype?.name || issue.issuetype || '',
      status: issue.status?.name || issue.status || '',
      statusCategory: issue.status?.statusCategory?.key || '',
      fixVersion: fv,
      fixVersions: Array.isArray(issue.fixVersions) ? issue.fixVersions.map(v => v.name).join(', ') : (issue.fixVersions || ''),
      health, rowType,
      mismatch: hasMismatch(fv, descendants),
      affectedVersionAnomaly: hasAffectedVersionAnomaly(issue),
      breakdown, openChildCount: totalOutstanding(breakdown),
    };
  }

  function mapDirectRow(issue) {
    const fv = primaryFixVersion(issue, opts);
    if (!isDirectTicketRelevant(fv, opts)) return null;
    const t = classifyIssueType(issue.issuetype?.name || issue.issuetype || '');
    const prio = issue.priority?.name || '';
    const counts = {};
    WORK_TYPES.forEach(wt => { counts[wt] = { outstanding: 0, done: 0, p0: 0, p1: 0 }; });
    counts.Bug.assignees = {};
    counts[t].outstanding++;
    if (prio === 'Blocker - P0') counts[t].p0++;
    else if (prio === 'Critical - P1') counts[t].p1++;
    if (t === 'Bug') {
      const name = issue.assignee?.displayName || 'Unassigned';
      counts.Bug.assignees[name] = 1;
    }
    const topBugAssignees = t === 'Bug' ? [{ name: issue.assignee?.displayName || 'Unassigned', count: 1 }] : [];
    return {
      key: issue.key,
      summary: issue.summary || '',
      issuetype: issue.issuetype?.name || issue.issuetype || '',
      status: issue.status?.name || issue.status || '',
      statusCategory: issue.status?.statusCategory?.key || '',
      fixVersion: fv,
      fixVersions: Array.isArray(issue.fixVersions) ? issue.fixVersions.map(v => v.name).join(', ') : (issue.fixVersions || ''),
      health: counts[t]?.p0 > 0 ? 'red' : 'green',
      rowType: 'direct',
      mismatch: false,
      affectedVersionAnomaly: hasAffectedVersionAnomaly(issue),
      breakdown: { counts, topBugAssignees },
      openChildCount: 1,
    };
  }

  const activeRows = [
    ...(payload.topLevelProjects || []).map(f => mapRow(f, collectDescendants(f.key), 'feature')),
    ...(payload.standaloneEpics || []).map(e => mapRow(e, collectDescendants(e.key), 'epic')),
    ...(payload.directTickets || []).map(d => mapDirectRow(d)).filter(Boolean),
  ];

  const staleRows = [
    ...(payload.staleTopLevel || []).map(f => mapRow(f, collectDescendants(f.key), 'feature')).filter(r => r.openChildCount > 0),
    ...(payload.staleEpics || []).map(e => mapRow(e, collectDescendants(e.key), 'epic')).filter(r => r.openChildCount > 0),
  ];

  const byRelease = {};
  activeRows.forEach(row => {
    const fv = row.fixVersion;
    if (!byRelease[fv]) byRelease[fv] = { features: [], epics: [], directTickets: [] };
    if (row.rowType === 'feature') byRelease[fv].features.push(row);
    else if (row.rowType === 'epic') byRelease[fv].epics.push(row);
    else byRelease[fv].directTickets.push(row);
  });
  const releaseOrder = Object.keys(byRelease).sort((a, b) => sortFixVersions(a, b, opts));
  return { byRelease, releaseOrder, staleProjects: staleRows };
}

function deriveAvailableReleases(payload, opts = {}) {
  const releasePrefix = opts.releasePrefix || '';
  const activeVersionNames = opts.activeVersionNames || ['master'];
  const releaseRe = releasePrefix ? new RegExp(`^${escapeRegExp(releasePrefix)}\\d`) : null;
  const activeLc = activeVersionNames.map(v => String(v).toLowerCase());
  const activeIssues = [
    ...(payload.topLevelProjects || []),
    ...(payload.portfolioChildren || []),
    ...(payload.epicChildren || []),
    ...(payload.standaloneEpics || []),
    ...(payload.standaloneEpicChildren || []),
    ...(payload.directTickets || []),
  ];
  const versionSet = new Set();
  activeIssues.forEach(issue => {
    const fvs = issue.fixVersions;
    const names = Array.isArray(fvs) ? fvs.map(v => v.name) : (fvs ? String(fvs).split(',').map(s => s.trim()) : []);
    names.forEach(n => {
      if (!n) return;
      if ((releaseRe ? releaseRe.test(n) : false) || activeLc.includes(n.toLowerCase())) versionSet.add(n);
    });
  });
  return [...versionSet].sort((a, b) => sortFixVersions(a, b, opts));
}

// ── health ─────────────────────────────────────────────────────────────────

function deriveComponentHealth({ componentName, tickets }) {
  const outstanding = tickets.filter(t => String(t['Status Category'] ?? t.statusCategory ?? t.status?.statusCategory?.name ?? '').toLowerCase() !== 'done' && t.status?.statusCategory?.key !== 'done');
  // Fallback to statusCategory check via isDone helper for JIRA-shaped issues
  const outstanding2 = tickets.filter(t => !isDone(t));
  // Use isDone-aware list when tickets are JIRA-shaped; for bundle tickets use outstanding2
  const out = tickets.length && tickets[0].status?.statusCategory ? outstanding2 : outstanding;
  const p0 = out.filter(t => String(t['Priority'] ?? t.priority?.name ?? '') === 'Blocker - P0');
  const p1 = out.filter(t => String(t['Priority'] ?? t.priority?.name ?? '') === 'Critical - P1');
  let status = 'green';
  let verdict = 'ON TRACK';
  if (p0.length > 3 || p1.length > 8) { status = 'red'; verdict = 'CRITICAL'; }
  else if (p0.length > 0 || p1.length > 5) { status = 'yellow'; verdict = 'AT RISK'; }
  const ages = out.map(t => {
    const v = t['Created Date'] || t.created;
    if (!v) return 0;
    return ageInDays(v);
  });
  const avgAge = ages.length ? Math.round(ages.reduce((s, a) => s + a, 0) / ages.length) : 0;
  const total = tickets.length;
  const deferralPercent = total ? Math.floor(((total - out.length) / total) * 100) : 0;
  const actions = p0.length ? [{ severity: 'critical', key: String(p0[0]['Issue Key'] || p0[0].key || ''), summary: String(p0[0]['Summary'] || p0[0].summary || ''), detail: `P0, ${p0.length} total unresolved`, actions: ['Review', 'Escalate'] }] : [];
  return { health: { componentName, status, verdict, p0Count: p0.length, p1Count: p1.length, outstandingCount: out.length, deferralPercent, avgAge }, actions };
}

// ── component ownership resolution ─────────────────────────────────────────

function normalizeName(v) {
  return String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function findInLeadershipTree(node, want) {
  if (!node || typeof node !== 'object') return null;
  const n = node;
  const display = String(n.displayName || n.name || '').trim();
  if (display && normalizeName(display) === normalizeName(want)) return n;
  const handle = String(n.handle || n.username || '').trim().toLowerCase();
  if (handle && handle === want.toLowerCase()) return n;
  const children = Array.isArray(n.children) ? n.children : [];
  for (const ch of children) {
    const hit = findInLeadershipTree(ch, want);
    if (hit) return hit;
  }
  const altChildren = Array.isArray(n.managers) ? n.managers : Array.isArray(n.reports) ? n.reports : [];
  for (const ch of altChildren) {
    const hit = findInLeadershipTree(ch, want);
    if (hit) return hit;
  }
  return null;
}

function findDirectorForOwner(ownerName, leadership) {
  if (!leadership || !ownerName) return null;
  const leaders = leadership.leaders;
  if (Array.isArray(leaders)) {
    for (const leader of leaders) {
      const managers = Array.isArray(leader.managers) ? leader.managers : [];
      for (const mgr of managers) {
        if (normalizeName(String(mgr.displayName || '')) === normalizeName(ownerName)) {
          return { displayName: String(leader.displayName || leader.id || ''), role: String(leader.role || ''), cite: `ndbLeaderOrgConfig.json leaders[${leader.id}]` };
        }
        const reports = Array.isArray(mgr.reports) ? mgr.reports : [];
        for (const rep of reports) {
          if (normalizeName(String(rep.displayName || '')) === normalizeName(ownerName)) {
            return { displayName: String(mgr.displayName || leader.displayName || ''), role: String(mgr.role || leader.role || ''), cite: `ndbLeaderOrgConfig.json managers[${mgr.displayName}]` };
          }
        }
      }
    }
  }
  const root = leadership.root || leadership;
  const node = findInLeadershipTree(root, ownerName);
  if (node) return { displayName: ownerName, role: node.role };
  return null;
}

function findExec(leadership) {
  if (!leadership || typeof leadership !== 'object') return null;
  const root = leadership.root;
  if (root && root.displayName) return { displayName: String(root.displayName), handle: String(root.handle || ''), cite: 'teamBoardConfig.json leadership.root' };
  if (leadership.root && typeof leadership.root === 'string') return { displayName: String(leadership.root), cite: 'ndbLeaderOrgConfig.json root' };
  return null;
}

function matchComponentOwnership(component, componentOwnership) {
  if (!componentOwnership || typeof componentOwnership !== 'object') return null;
  const comp = String(component || '').trim();
  if (!comp) return null;
  // exact match first
  if (componentOwnership[comp]) return componentOwnership[comp];
  // regex match: try each key as regex
  for (const [pattern, val] of Object.entries(componentOwnership)) {
    if (pattern === comp) continue;
    let isRegex = false;
    let re = null;
    if (pattern.startsWith('/') && pattern.endsWith('/') && pattern.length > 2) {
      try { re = new RegExp(pattern.slice(1, -1)); isRegex = true; } catch {}
    } else if (/[*+?^${}()|[\]\\]/.test(pattern)) {
      try { re = new RegExp(pattern); isRegex = true; } catch {}
      // also try as literal regex without escaping — if pattern contains regex meta, treat as regex
      if (!isRegex) {
        // check if pattern is meant as regex vs literal — we treat meta-containing keys as regex attempt
      }
    }
    if (re && re.test(comp)) return val;
  }
  // case-insensitive exact fallback
  const lc = comp.toLowerCase();
  for (const [k, v] of Object.entries(componentOwnership)) {
    if (k.toLowerCase() === lc) return v;
  }
  return null;
}

function resolveComponentOwner(component, jiraLead, componentOwnership, leadership) {
  const comp = String(component || '').trim();
  const override = matchComponentOwnership(comp, componentOwnership);
  const overrideName = override ? String(override.ownerDisplayName || override.owner || '').trim() : '';
  const overrideHandle = override ? String(override.owner || '').trim() : '';
  if (overrideName) {
    return {
      component: comp,
      owner: { displayName: overrideName, handle: overrideHandle, source: 'componentOwnership', cite: `teamBoardConfig.json componentOwnership[${comp}]` },
      director: findDirectorForOwner(overrideName, leadership),
      exec: findExec(leadership),
      rawLead: jiraLead || null,
    };
  }
  const leadName = String(jiraLead?.displayName || jiraLead?.name || '').trim();
  if (leadName) {
    return {
      component: comp,
      owner: { displayName: leadName, handle: String(jiraLead?.name || jiraLead?.key || ''), source: 'jiraLead', cite: `GET /rest/api/2/project/{key}/components lead.displayName` },
      director: findDirectorForOwner(leadName, leadership),
      exec: findExec(leadership),
      rawLead: jiraLead,
    };
  }
  return {
    component: comp,
    owner: { displayName: 'Unassigned', source: 'unassigned', cite: `fetchComponentsFromERA lead=null` },
    director: null,
    exec: findExec(leadership),
    rawLead: null,
  };
}

// ── JQL helpers ─────────────────────────────────────────────────────────────

function escapeJqlString(v) {
  return String(v).replace(/"/g, '\\"');
}

function normalizeTypeField(jql) {
  return jql.replace(/\btype\s*=/gi, 'issuetype=');
}

function buildComponentKpiJql(params) {
  const { component, kpiBaseQuery, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels } = params;
  const comp = String(component || '').trim();
  if (!comp) return null;
  const esc = escapeJqlString(comp);
  const componentClause = `(component = "${esc}" OR "Primary Component" = "${esc}")`;
  let kpiClause = null;
  const rawKpi = String(kpiBaseQuery || '').trim();
  if (rawKpi) {
    const lower = rawKpi.toLowerCase();
    if (lower === 'deferred' || lower === '*_deferred' || lower === '*-deferred') {
      if (Array.isArray(deferredLabels)) {
        if (deferredLabels.length > 0) {
          const quoted = deferredLabels.map((l) => `"${String(l).replace(/"/g, '\\"')}"`).join(',');
          kpiClause = `labels in (${quoted})`;
        } else {
          kpiClause = `labels = "__no_deferred_labels__"`;
        }
      } else {
        const rawPrefix = labelPrefix ? String(labelPrefix).trim() : '';
        const prefix = rawPrefix.replace(/-+$/, '') || '*';
        kpiClause = `labels = "${prefix}-deferred"`;
      }
    } else {
      kpiClause = `(${normalizeTypeField(rawKpi)})`;
    }
  }
  const parts = [componentClause];
  if (teamBaseFilter && String(teamBaseFilter).trim()) parts.push(`(${String(teamBaseFilter).trim()})`);
  if (kpiClause) parts.push(kpiClause);
  if (fixVersionScope && String(fixVersionScope).trim()) parts.push(`(${String(fixVersionScope).trim()})`);
  return parts.join(' AND ');
}

async function buildComponentKpiJqlAsync(params) {
  const { component, kpiBaseQuery, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels, resolveKpiJql } = params;
  let resolved = String(kpiBaseQuery || '').trim() || null;
  if (resolveKpiJql && resolved) {
    try { resolved = await resolveKpiJql(resolved); } catch {}
  }
  return buildComponentKpiJql({ component, kpiBaseQuery: resolved, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels });
}

module.exports = {
  WORK_TYPES,
  PRIORITY_ORDER,
  ageInDays,
  classifyIssueType,
  primaryFixVersion,
  hasMismatch,
  hasAffectedVersionAnomaly,
  isDone,
  normaliseIssue,
  buildOutstandingList,
  buildProjectBreakdown,
  deriveAvailableReleases,
  sortFixVersions,
  deriveComponentHealth,
  resolveComponentOwner,
  matchComponentOwnership,
  buildComponentKpiJql,
  buildComponentKpiJqlAsync,
};
