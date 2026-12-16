/**
 * componentReportDerive — browser-safe SoT for component report (D41, D1, D40).
 * No Node builtins. Shared by Express, bundleDerive, kpiJqlService, and React.
 * JS mirror of componentReportDerive.ts — keep in sync (see README.md).
 */

export const WORK_TYPES = ['Bug', 'TaskUnit', 'Improvement', 'Test', 'Other'];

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
  const root = leadership.root || leadership;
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
  const node = findInLeadershipTree(root, ownerName);
  if (node) return { displayName: ownerName, role: node.role };
  return null;
}

function findExec(leadership) {
  if (!leadership || typeof leadership !== 'object') return null;
  const rec = leadership;
  const root = rec.root;
  if (root && root.displayName) return { displayName: String(root.displayName), handle: String(root.handle || ''), cite: 'teamBoardConfig.json leadership.root' };
  if (rec.root && typeof rec.root === 'string') return { displayName: String(rec.root), cite: 'ndbLeaderOrgConfig.json root' };
  return null;
}

export function resolveComponentOwner(component, jiraLead, componentOwnership, leadership) {
  const comp = String(component || '').trim();
  const overrideName = componentOwnership && comp ? String(componentOwnership[comp] || '').trim() : '';
  if (overrideName) {
    return {
      component: comp,
      owner: { displayName: overrideName, source: 'componentOwnership', cite: `teamBoardConfig.json componentOwnership[${comp}]` },
      director: findDirectorForOwner(overrideName, leadership),
      exec: findExec(leadership),
      rawLead: jiraLead || null,
    };
  }
  const leadName = String(jiraLead?.displayName || jiraLead?.name || '').trim();
  if (leadName) {
    return {
      component: comp,
      owner: { displayName: leadName, source: 'jiraLead', cite: `GET /rest/api/2/project/{key}/components lead.displayName` },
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

function escapeJqlString(v) {
  return String(v).replace(/"/g, '\\"');
}
function normalizeTypeField(jql) {
  return jql.replace(/\btype\s*=/gi, 'issuetype=');
}

export function buildComponentKpiJql(params) {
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

export async function buildComponentKpiJqlAsync(params) {
  const { component, kpiBaseQuery, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels, resolveKpiJql } = params;
  let resolved = String(kpiBaseQuery || '').trim() || null;
  if (resolveKpiJql && resolved) {
    try { resolved = await resolveKpiJql(resolved); } catch { /* keep raw */ }
  }
  return buildComponentKpiJql({ component, kpiBaseQuery: resolved, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels });
}

export function classifyIssueType(issuetype) {
  const t = String(issuetype || '').toLowerCase().trim();
  if (t === 'bug') return 'Bug';
  if (t === 'improvement') return 'Improvement';
  if (t === 'task' || t === 'unit test') return 'TaskUnit';
  if (t === 'test') return 'Test';
  return 'Other';
}

export function hasMismatch(parentFV, descendants) {
  if (!parentFV || parentFV === 'Unknown') return false;
  const parent = String(parentFV).trim();
  if (!parent) return false;
  return descendants.some((d) => {
    const raw = d.fixVersions ?? d.fixVersion;
    let names = [];
    if (Array.isArray(raw)) names = raw.map((v) => String(v.name || v)).map((s) => s.trim()).filter(Boolean);
    else if (raw) names = String(raw).split(',').map((s) => s.trim()).filter(Boolean);
    return names.length > 0 && !names.includes(parent);
  });
}

export function hasAffectedVersionAnomaly(issue) {
  const raw = issue.versions ?? issue.affectedVersions;
  let names = [];
  if (Array.isArray(raw)) names = raw.map((v) => String(v.name || v)).map((s) => s.toLowerCase().trim());
  return names.some((v) => v.includes('era future') || v === 'triage');
}

function isDoneStatusCategory(issue) {
  const cat = String(issue['Status Category'] ?? issue.statusCategory ?? issue.statusCategory || '').toLowerCase();
  if (cat === 'done') return true;
  const sc = issue.status;
  if (sc && typeof sc === 'object') {
    const k = String(sc.statusCategory?.name ?? sc.statusCategory?.key ?? '').toLowerCase();
    if (k === 'done') return true;
  }
  return false;
}

export function deriveComponentHealth(args) {
  const { componentName, tickets, nowMs } = args;
  const now = nowMs ?? Date.now();
  const outstanding = tickets.filter((t) => !isDoneStatusCategory(t));
  const p0 = outstanding.filter((t) => String(t['Priority'] ?? t.priority ?? '') === 'Blocker - P0');
  const p1 = outstanding.filter((t) => String(t['Priority'] ?? t.priority ?? '') === 'Critical - P1');
  let status = 'green';
  let verdict = 'ON TRACK';
  if (p0.length > 3 || p1.length > 8) { status = 'red'; verdict = 'CRITICAL'; }
  else if (p0.length > 0 || p1.length > 5) { status = 'yellow'; verdict = 'AT RISK'; }
  const ages = outstanding.map((t) => {
    const v = t['Created Date'] ?? t.created ?? null;
    if (!v) return 0;
    const ms = new Date(v).getTime();
    return Number.isNaN(ms) ? 0 : Math.floor((now - ms) / 86400000);
  });
  const avgAge = ages.length ? Math.round(ages.reduce((s, a) => s + a, 0) / ages.length) : 0;
  const total = tickets.length;
  const deferralPercent = total ? Math.floor(((total - outstanding.length) / total) * 100) : 0;
  const actions = p0.length ? [{ severity: 'critical', key: String(p0[0]['Issue Key'] ?? p0[0].key ?? ''), summary: String(p0[0]['Summary'] ?? p0[0].summary ?? ''), detail: `P0, ${p0.length} total unresolved`, actions: ['Review', 'Escalate'] }] : [];
  return { health: { componentName, status, verdict, p0Count: p0.length, p1Count: p1.length, outstandingCount: outstanding.length, deferralPercent, avgAge }, actions };
}

const FEAT_TYPES = new Set(['Feature', 'Initiative', 'X-FEAT', 'X-Feat', 'Capability']);
const PSI_TYPE = 'PSI';
function isReleasedTicket(t, releasedSet) {
  if (releasedSet && releasedSet.size) {
    const fv = String(t['Release Name'] ?? t.fixVersion ?? t.fixVersions ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    return fv.some((v) => releasedSet.has(v));
  }
  const rel = t.released;
  if (typeof rel === 'boolean') return rel;
  return false;
}
function bucketForTicket(t) {
  const it = String(t['Issue Type'] ?? t.issuetype ?? t.issueType ?? '').trim();
  if (FEAT_TYPES.has(it)) return 'projects';
  if (it === PSI_TYPE || it.toLowerCase() === 'psi') return 'psis';
  const parentKey = t['Parent Key'] ?? t.parentKey;
  const epicLink = t['Epic Link Key'] ?? t.epicLinkKey;
  if (!parentKey && !epicLink) return 'spare';
  if (it === 'Epic') return 'spare';
  return 'spare';
}
function emptyCounts() {
  const c = {};
  for (const wt of WORK_TYPES) c[wt] = { outstanding: 0, done: 0, p0: 0, p1: 0 };
  return c;
}
function computeBreakdown(tickets) {
  const counts = emptyCounts();
  const assignees = {};
  for (const t of tickets) {
    const wt = classifyIssueType(String(t['Issue Type'] ?? t.issuetype ?? t.issueType ?? ''));
    const prio = String(t['Priority'] ?? t.priority ?? '');
    if (isDoneStatusCategory(t)) counts[wt].done++;
    else {
      counts[wt].outstanding++;
      if (prio === 'Blocker - P0') counts[wt].p0++;
      else if (prio === 'Critical - P1') counts[wt].p1++;
      if (wt === 'Bug') {
        const name = String(t['Assignee'] ?? t.assignee ?? 'Unassigned');
        assignees[name] = (assignees[name] || 0) + 1;
      }
    }
  }
  const topBugAssignees = Object.entries(assignees).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => ({ name, count }));
  return { counts, topBugAssignees };
}
export function deriveComponentProjectBreakdown(tickets, opts = {}) {
  const releasedSet = opts.releasedVersions ? new Set(Array.isArray(opts.releasedVersions) ? opts.releasedVersions : [...opts.releasedVersions]) : null;
  const buckets = { projects_released: [], projects_unreleased: [], psis_released: [], psis_unreleased: [], spare_released: [], spare_unreleased: [] };
  for (const t of tickets) {
    const bucket = bucketForTicket(t);
    const released = isReleasedTicket(t, releasedSet);
    const key = `${bucket}_${released ? 'released' : 'unreleased'}`;
    buckets[key].push(t);
  }
  return {
    projects: { released: computeBreakdown(buckets.projects_released), unreleased: computeBreakdown(buckets.projects_unreleased) },
    psis: { released: computeBreakdown(buckets.psis_released), unreleased: computeBreakdown(buckets.psis_unreleased) },
    spare: { released: computeBreakdown(buckets.spare_released), unreleased: computeBreakdown(buckets.spare_unreleased) },
  };
}
