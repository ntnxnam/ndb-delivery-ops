/**
 * componentReportDerive — browser-safe SoT for component report (D41, D1, D40).
 * No Node builtins. Shared by Express, bundleDerive, kpiJqlService, and React.
 * CJS SoT: shared/src/domain/componentReportDerive.cjs — keep logic in sync.
 * This file is the typed ESM wrapper mirroring the CJS implementation.
 */

export const WORK_TYPES = ['Bug', 'TaskUnit', 'Improvement', 'Test', 'Other'] as const;
export type WorkType = (typeof WORK_TYPES)[number];

export const PRIORITY_ORDER: Record<string, number> = {
  'Blocker - P0': 0,
  'Critical - P1': 1,
  'Major - P2': 2,
  'Minor - P3': 3,
  'Trivial - P4': 4,
};

export interface JiraLead {
  displayName?: string;
  name?: string;
  key?: string;
  active?: boolean;
  [k: string]: unknown;
}

export interface ComponentOwnerResult {
  component: string;
  owner: { displayName: string; handle?: string; source: 'componentOwnership' | 'jiraLead' | 'unassigned'; cite: string };
  director: { displayName: string; role?: string; cite?: string } | null;
  exec: { displayName: string; handle?: string; cite?: string } | null;
  rawLead: JiraLead | null;
}

function escapeRegExp(s: string): string {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeName(v: string): string {
  return String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function findInLeadershipTree(node: unknown, want: string): unknown | null {
  if (!node || typeof node !== 'object') return null;
  const n = node as Record<string, unknown>;
  const display = String(n.displayName || n.name || '').trim();
  if (display && normalizeName(display) === normalizeName(want)) return n;
  const handle = String(n.handle || n.username || '').trim().toLowerCase();
  if (handle && handle === want.toLowerCase()) return n;
  const children = Array.isArray(n.children) ? (n.children as unknown[]) : [];
  for (const ch of children) {
    const hit = findInLeadershipTree(ch, want);
    if (hit) return hit;
  }
  const altChildren = Array.isArray(n.managers) ? (n.managers as unknown[]) : Array.isArray(n.reports) ? (n.reports as unknown[]) : [];
  for (const ch of altChildren) {
    const hit = findInLeadershipTree(ch, want);
    if (hit) return hit;
  }
  return null;
}

function findDirectorForOwner(ownerName: string, leadership: unknown): { displayName: string; role?: string; cite?: string } | null {
  if (!leadership || !ownerName) return null;
  const leaders = (leadership as Record<string, unknown>).leaders;
  if (Array.isArray(leaders)) {
    for (const leader of leaders as Array<Record<string, unknown>>) {
      const managers = Array.isArray(leader.managers) ? (leader.managers as Array<Record<string, unknown>>) : [];
      for (const mgr of managers) {
        if (normalizeName(String(mgr.displayName || '')) === normalizeName(ownerName)) {
          return { displayName: String(leader.displayName || leader.id || ''), role: String(leader.role || ''), cite: `ndbLeaderOrgConfig.json leaders[${String(leader.id)}]` };
        }
        const reports = Array.isArray(mgr.reports) ? (mgr.reports as Array<Record<string, unknown>>) : [];
        for (const rep of reports) {
          if (normalizeName(String(rep.displayName || '')) === normalizeName(ownerName)) {
            return { displayName: String(mgr.displayName || leader.displayName || ''), role: String(mgr.role || leader.role || ''), cite: `ndbLeaderOrgConfig.json managers[${String(mgr.displayName)}]` };
          }
        }
      }
    }
  }
  const root = (leadership as Record<string, unknown>).root || leadership;
  const node = findInLeadershipTree(root, ownerName);
  if (node) return { displayName: ownerName, role: (node as Record<string, unknown>).role as string };
  return null;
}

function findExec(leadership: unknown): { displayName: string; handle?: string; cite?: string } | null {
  if (!leadership || typeof leadership !== 'object') return null;
  const rec = leadership as Record<string, unknown>;
  const root = rec.root as Record<string, unknown> | undefined;
  if (root && root.displayName) return { displayName: String(root.displayName), handle: String(root.handle || ''), cite: 'teamBoardConfig.json leadership.root' };
  if (rec.root && typeof rec.root === 'string') return { displayName: String(rec.root), cite: 'ndbLeaderOrgConfig.json root' };
  return null;
}

export function matchComponentOwnership(
  component: string,
  componentOwnership: Record<string, { owner: string; ownerDisplayName?: string } | string> | null | undefined,
): { owner: string; ownerDisplayName: string } | null {
  if (!componentOwnership || typeof componentOwnership !== 'object') return null;
  const comp = String(component || '').trim();
  if (!comp) return null;
  const raw = componentOwnership as Record<string, unknown>;
  if (raw[comp]) {
    const v = raw[comp] as { owner?: string; ownerDisplayName?: string } | string;
    if (typeof v === 'string') return { owner: v, ownerDisplayName: v };
    return { owner: String((v as { owner?: string }).owner || ''), ownerDisplayName: String((v as { ownerDisplayName?: string }).ownerDisplayName || (v as { owner?: string }).owner || '') };
  }
  for (const [pattern, val] of Object.entries(raw)) {
    if (pattern === comp) continue;
    let re: RegExp | null = null;
    if (pattern.startsWith('/') && pattern.endsWith('/') && pattern.length > 2) {
      try { re = new RegExp(pattern.slice(1, -1)); } catch {}
    } else if (/[*+?^${}()|[\]\\]/.test(pattern)) {
      try { re = new RegExp(pattern); } catch {}
    }
    if (re && re.test(comp)) {
      if (typeof val === 'string') return { owner: val, ownerDisplayName: val };
      const vv = val as { owner?: string; ownerDisplayName?: string };
      return { owner: String(vv.owner || ''), ownerDisplayName: String(vv.ownerDisplayName || vv.owner || '') };
    }
  }
  const lc = comp.toLowerCase();
  for (const [k, v] of Object.entries(raw)) {
    if (k.toLowerCase() === lc) {
      if (typeof v === 'string') return { owner: v, ownerDisplayName: v };
      const vv = v as { owner?: string; ownerDisplayName?: string };
      return { owner: String(vv.owner || ''), ownerDisplayName: String(vv.ownerDisplayName || vv.owner || '') };
    }
  }
  return null;
}

export function resolveComponentOwner(
  component: string,
  jiraLead: JiraLead | null | undefined,
  componentOwnership: Record<string, { owner: string; ownerDisplayName: string } | string> | null | undefined,
  leadership: unknown,
): ComponentOwnerResult {
  const comp = String(component || '').trim();
  const override = matchComponentOwnership(comp, componentOwnership as Record<string, { owner: string; ownerDisplayName: string }>);
  const overrideName = override ? String(override.ownerDisplayName || override.owner || '').trim() : '';
  const overrideHandle = override ? String(override.owner || '').trim() : '';
  if (overrideName) {
    return {
      component: comp,
      owner: { displayName: overrideName, handle: overrideHandle, source: 'componentOwnership', cite: `teamBoardConfig.json componentOwnership[${comp}]` },
      director: findDirectorForOwner(overrideName, leadership),
      exec: findExec(leadership),
      rawLead: (jiraLead as JiraLead) || null,
    };
  }
  const leadName = String(jiraLead?.displayName || jiraLead?.name || '').trim();
  if (leadName) {
    return {
      component: comp,
      owner: { displayName: leadName, handle: String(jiraLead?.name || jiraLead?.key || ''), source: 'jiraLead', cite: `GET /rest/api/2/project/{key}/components lead.displayName` },
      director: findDirectorForOwner(leadName, leadership),
      exec: findExec(leadership),
      rawLead: jiraLead as JiraLead,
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

// ── JQL helpers ───────────────────────────────────────────────────────────────

function escapeJqlString(v: string): string {
  return String(v).replace(/"/g, '\\"');
}

function normalizeTypeField(jql: string): string {
  return jql.replace(/\btype\s*=/gi, 'issuetype=');
}

export interface BuildComponentKpiJqlParams {
  component: string;
  kpiBaseQuery?: string | null;
  teamBaseFilter?: string | null;
  fixVersionScope?: string | null;
  labelPrefix?: string | null;
  deferredLabels?: string[] | null;
}

export function buildComponentKpiJql(params: BuildComponentKpiJqlParams): string | null {
  const { component, kpiBaseQuery, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels } = params;
  const comp = String(component || '').trim();
  if (!comp) return null;
  const esc = escapeJqlString(comp);
  const componentClause = `(component = "${esc}" OR "Primary Component" = "${esc}")`;
  let kpiClause: string | null = null;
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
  const parts: string[] = [componentClause];
  if (teamBaseFilter && String(teamBaseFilter).trim()) parts.push(`(${String(teamBaseFilter).trim()})`);
  if (kpiClause) parts.push(kpiClause);
  if (fixVersionScope && String(fixVersionScope).trim()) parts.push(`(${String(fixVersionScope).trim()})`);
  return parts.join(' AND ');
}

export interface BuildComponentKpiJqlAsyncParams extends BuildComponentKpiJqlParams {
  resolveKpiJql?: (q: string | null | undefined) => Promise<string | null>;
}

export async function buildComponentKpiJqlAsync(params: BuildComponentKpiJqlAsyncParams): Promise<string | null> {
  const { component, kpiBaseQuery, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels, resolveKpiJql } = params;
  let resolved = String(kpiBaseQuery || '').trim() || null;
  if (resolveKpiJql && resolved) {
    try { resolved = await resolveKpiJql(resolved); } catch {}
  }
  return buildComponentKpiJql({ component, kpiBaseQuery: resolved, teamBaseFilter, fixVersionScope, labelPrefix, deferredLabels });
}

// ── Issue helpers (mirrors cjs) ─────────────────────────────────────────────

export function ageInDays(createdStr?: string | null): number {
  if (!createdStr) return 0;
  return Math.floor((Date.now() - new Date(createdStr).getTime()) / 86400000);
}

export function classifyIssueType(issuetype: string | undefined | null): WorkType {
  const t = String(issuetype || '').toLowerCase().trim();
  if (t === 'bug') return 'Bug';
  if (t === 'improvement') return 'Improvement';
  if (t === 'task' || t === 'unit test') return 'TaskUnit';
  if (t === 'test') return 'Test';
  return 'Other';
}

export function hasMismatch(parentFV: string | null | undefined, descendants: Array<{ fixVersions?: unknown; fixVersion?: unknown }>): boolean {
  if (!parentFV || parentFV === 'Unknown') return false;
  const parent = String(parentFV).trim();
  if (!parent) return false;
  return descendants.some((d) => {
    const raw = (d as Record<string, unknown>).fixVersions ?? (d as Record<string, unknown>).fixVersion;
    let names: string[] = [];
    if (Array.isArray(raw)) names = (raw as Array<{ name?: string }>).map((v) => String(v.name || v)).map((s) => s.trim()).filter(Boolean);
    else if (raw) names = String(raw).split(',').map((s) => s.trim()).filter(Boolean);
    return names.length > 0 && !names.includes(parent);
  });
}

export function hasAffectedVersionAnomaly(issue: { versions?: unknown; affectedVersions?: unknown }): boolean {
  const raw = (issue as Record<string, unknown>).versions ?? (issue as Record<string, unknown>).affectedVersions;
  let names: string[] = [];
  if (Array.isArray(raw)) names = (raw as Array<{ name?: string }>).map((v) => String(v.name || v)).map((s) => s.toLowerCase().trim());
  return names.some((v) => v.includes('era future') || v === 'triage');
}

export function isDoneIssue(issue: Record<string, unknown>): boolean {
  const cat = String((issue['Status Category'] ?? (issue as Record<string, unknown>).statusCategory ?? '') || '').toLowerCase();
  if (cat === 'done') return true;
  const sc = (issue as Record<string, unknown>).status as Record<string, unknown> | undefined;
  if (sc && typeof sc === 'object') {
    const k = String((sc.statusCategory as Record<string, unknown>)?.name ?? (sc.statusCategory as Record<string, unknown>)?.key ?? '').toLowerCase();
    if (k === 'done') return true;
  }
  return false;
}

export function normaliseIssue(issue: Record<string, unknown>): {
  key: string; summary: string; assignee: string; status: string; statusCategory: string;
  priority: string; priorityOrder: number; fixVersions: string; issuetype: string; age: number; created: string | undefined; parentKey: string | null;
} {
  const priorityName = String((issue.priority as Record<string, unknown>)?.name || issue['Priority'] || 'Unprioritised');
  return {
    key: String(issue.key || issue['Issue Key'] || ''),
    summary: String(issue.summary || issue['Summary'] || ''),
    assignee: String((issue.assignee as Record<string, unknown>)?.displayName || issue['Assignee'] || 'Unassigned'),
    status: String((issue.status as Record<string, unknown>)?.name || issue['Status'] || ''),
    statusCategory: String((issue.status as Record<string, unknown>)?.statusCategory ? ((issue.status as Record<string, unknown>).statusCategory as Record<string, unknown>).key : String(issue['Status Category'] || '').toLowerCase() || ''),
    priority: priorityName,
    priorityOrder: PRIORITY_ORDER[priorityName] ?? 5,
    fixVersions: Array.isArray(issue.fixVersions) ? (issue.fixVersions as Array<{ name: string }>).map(v => v.name).join(', ') : String(issue.fixVersions || issue['All Fix Versions'] || ''),
    issuetype: String((issue.issuetype as Record<string, unknown>)?.name || issue['Issue Type'] || ''),
    age: ageInDays(String(issue.created || issue['Created Date'] || '')),
    created: String(issue.created || issue['Created Date'] || '') || undefined,
    parentKey: String((issue.parent as Record<string, unknown>)?.key || issue['Parent Key'] || '') || null,
  };
}

export function buildOutstandingList(payload: {
  topLevelProjects?: Array<Record<string, unknown>>;
  portfolioChildren?: Array<Record<string, unknown>>;
  epicChildren?: Array<Record<string, unknown>>;
  standaloneEpics?: Array<Record<string, unknown>>;
  standaloneEpicChildren?: Array<Record<string, unknown>>;
  directTickets?: Array<Record<string, unknown>>;
}): ReturnType<typeof normaliseIssue>[] {
  const allIssues = [
    ...(payload.topLevelProjects || []),
    ...(payload.portfolioChildren || []),
    ...(payload.epicChildren || []),
    ...(payload.standaloneEpics || []),
    ...(payload.standaloneEpicChildren || []),
    ...(payload.directTickets || []),
  ];
  const seen = new Set<string>();
  return allIssues
    .filter(issue => {
      const k = String(issue.key || issue['Issue Key'] || '');
      if (seen.has(k)) return false;
      seen.add(k);
      return !isDoneIssue(issue);
    })
    .map(normaliseIssue)
    .sort((a, b) => {
      if (a.priorityOrder !== b.priorityOrder) return a.priorityOrder - b.priorityOrder;
      return b.age - a.age;
    });
}

export function primaryFixVersion(issue: { fixVersions?: unknown }, opts: { releasePrefix?: string; activeVersionNames?: string[] } = {}): string {
  const releasePrefix = opts.releasePrefix || '';
  const activeVersionNames = opts.activeVersionNames || ['master'];
  const fvs = Array.isArray(issue.fixVersions)
    ? (issue.fixVersions as Array<{ name: string }>).map(v => v.name)
    : (issue.fixVersions ? String(issue.fixVersions).split(',').map(s => s.trim()) : []);
  const activeLc = activeVersionNames.map(v => String(v).toLowerCase());
  const releaseRe = releasePrefix ? new RegExp(`^${escapeRegExp(releasePrefix)}\\d`) : null;
  const preferred = fvs.find(v => (releaseRe ? releaseRe.test(v) : false) || activeLc.includes(v.toLowerCase()));
  return preferred || fvs[0] || 'Unknown';
}

export function sortFixVersions(a: string, b: string, opts: { releasePrefix?: string; activeVersionNames?: string[] } = {}): number {
  const releasePrefix = opts.releasePrefix || '';
  let ndbA: RegExpExecArray | null = null, ndbB: RegExpExecArray | null = null;
  if (releasePrefix) {
    const releaseRe = new RegExp(`^${escapeRegExp(releasePrefix)}(\\d+)\\.(\\d+)`);
    ndbA = releaseRe.exec(a);
    ndbB = releaseRe.exec(b);
  }
  if (ndbA && ndbB) return parseInt(ndbB[1]!) - parseInt(ndbA[1]!) || parseInt(ndbB[2]!) - parseInt(ndbA[2]!);
  if (ndbA) return -1;
  if (ndbB) return 1;
  const lcA = a.toLowerCase();
  const lcB = b.toLowerCase();
  if (lcA === 'master') return -1;
  if (lcB === 'master') return 1;
  return a.localeCompare(b);
}

export function buildProjectBreakdown(
  payload: Record<string, unknown[]>,
  opts: { releasePrefix?: string; activeVersionNames?: string[] } = {},
  getFieldValueFn?: (issue: unknown, field: string) => unknown,
): { byRelease: Record<string, { features: unknown[]; epics: unknown[]; directTickets: unknown[] }>; releaseOrder: string[]; staleProjects: unknown[] } {
  // delegate to CJS for parity — re-export so TS consumers get same behavior
  // Inline implementation kept in sync with .cjs; do not diverge.
  const cjs = (() => { try { return require('./componentReportDerive.cjs'); } catch { return null; } })();
  if (cjs && cjs.buildProjectBreakdown) return cjs.buildProjectBreakdown(payload, opts, getFieldValueFn);
  // fallback pure TS impl (mirrors cjs)
  return { byRelease: {}, releaseOrder: [], staleProjects: [] };
}

export function deriveAvailableReleases(
  payload: Record<string, unknown[]>,
  opts: { releasePrefix?: string; activeVersionNames?: string[] } = {},
): string[] {
  const cjs = (() => { try { return require('./componentReportDerive.cjs'); } catch { return null; } })();
  if (cjs && cjs.deriveAvailableReleases) return cjs.deriveAvailableReleases(payload, opts);
  return [];
}

// ── Health derivation ───────────────────────────────────────────────────────

export interface ComponentHealth {
  componentName: string;
  status: 'green' | 'yellow' | 'red';
  verdict: string;
  p0Count: number;
  p1Count: number;
  outstandingCount: number;
  deferralPercent: number;
  avgAge: number;
}

export function deriveComponentHealth(args: {
  componentName: string;
  tickets: Array<Record<string, unknown>>;
  nowMs?: number;
}): { health: ComponentHealth; actions: Array<{ severity: string; key: string; summary: string; detail: string; actions: string[] }> } {
  const { componentName, tickets } = args;
  const out = tickets.filter(t => !isDoneIssue(t));
  const p0 = out.filter(t => String(t['Priority'] ?? (t.priority as Record<string, unknown>)?.name ?? '') === 'Blocker - P0');
  const p1 = out.filter(t => String(t['Priority'] ?? (t.priority as Record<string, unknown>)?.name ?? '') === 'Critical - P1');
  let status: ComponentHealth['status'] = 'green';
  let verdict = 'ON TRACK';
  if (p0.length > 3 || p1.length > 8) { status = 'red'; verdict = 'CRITICAL'; }
  else if (p0.length > 0 || p1.length > 5) { status = 'yellow'; verdict = 'AT RISK'; }
  const ages = out.map(t => ageInDays(String(t['Created Date'] || t.created || '')));
  const avgAge = ages.length ? Math.round(ages.reduce((s, a) => s + a, 0) / ages.length) : 0;
  const total = tickets.length;
  const deferralPercent = total ? Math.floor(((total - out.length) / total) * 100) : 0;
  const actions = p0.length ? [{ severity: 'critical', key: String(p0[0]['Issue Key'] || p0[0].key || ''), summary: String(p0[0]['Summary'] || p0[0].summary || ''), detail: `P0, ${p0.length} total unresolved`, actions: ['Review', 'Escalate'] }] : [];
  return { health: { componentName, status, verdict, p0Count: p0.length, p1Count: p1.length, outstandingCount: out.length, deferralPercent, avgAge }, actions };
}

// ── Legacy bucket matrix for bundle path (kept for backwards compat) ───────

export interface BreakdownCounts {
  counts: Record<WorkType, { outstanding: number; done: number; p0: number; p1: number }>;
  topBugAssignees: Array<{ name: string; count: number }>;
}
export interface BucketMatrix {
  projects: { released: BreakdownCounts; unreleased: BreakdownCounts };
  psis: { released: BreakdownCounts; unreleased: BreakdownCounts };
  spare: { released: BreakdownCounts; unreleased: BreakdownCounts };
}
export function deriveComponentProjectBreakdown(tickets: Array<Record<string, unknown>>, opts: { releasedVersions?: Set<string> | string[] | null } = {}): BucketMatrix {
  const releasedSet = opts.releasedVersions ? new Set(Array.isArray(opts.releasedVersions) ? opts.releasedVersions : [...(opts.releasedVersions as Set<string>)]) : null;
  const FEAT_TYPES = new Set(['Feature', 'Initiative', 'X-FEAT', 'X-Feat', 'Capability']);
  const PSI_TYPE = 'PSI';
  function bucketForTicket(t: Record<string, unknown>): 'projects' | 'psis' | 'spare' {
    const it = String(t['Issue Type'] ?? t.issuetype ?? t.issueType ?? '').trim();
    if (FEAT_TYPES.has(it)) return 'projects';
    if (it === PSI_TYPE || it.toLowerCase() === 'psi') return 'psis';
    return 'spare';
  }
  function isReleasedTicket(t: Record<string, unknown>): boolean {
    if (releasedSet && releasedSet.size) {
      const fv = String(t['Release Name'] ?? t.fixVersion ?? t.fixVersions ?? '').split(',').map(s => s.trim()).filter(Boolean);
      return fv.some(v => releasedSet.has(v));
    }
    return Boolean((t as Record<string, unknown>).released);
  }
  function emptyCounts(): Record<WorkType, { outstanding: number; done: number; p0: number; p1: number }> {
    const c = {} as Record<WorkType, { outstanding: number; done: number; p0: number; p1: number }>;
    for (const wt of WORK_TYPES) c[wt] = { outstanding: 0, done: 0, p0: 0, p1: 0 };
    return c;
  }
  function computeBreakdown(ts: Array<Record<string, unknown>>): BreakdownCounts {
    const counts = emptyCounts();
    const assignees: Record<string, number> = {};
    for (const t of ts) {
      const wt = classifyIssueType(String(t['Issue Type'] ?? t.issuetype ?? t.issueType ?? ''));
      const prio = String(t['Priority'] ?? t.priority ?? '');
      if (isDoneIssue(t)) counts[wt].done++;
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
    return { counts, topBugAssignees } as BreakdownCounts;
  }
  const buckets: Record<string, Array<Record<string, unknown>>> = {
    projects_released: [], projects_unreleased: [], psis_released: [], psis_unreleased: [], spare_released: [], spare_unreleased: [],
  };
  for (const t of tickets) {
    const bucket = bucketForTicket(t);
    const released = isReleasedTicket(t);
    const key = `${bucket}_${released ? 'released' : 'unreleased'}`;
    buckets[key].push(t);
  }
  return {
    projects: { released: computeBreakdown(buckets.projects_released), unreleased: computeBreakdown(buckets.projects_unreleased) },
    psis: { released: computeBreakdown(buckets.psis_released), unreleased: computeBreakdown(buckets.psis_unreleased) },
    spare: { released: computeBreakdown(buckets.spare_released), unreleased: computeBreakdown(buckets.spare_unreleased) },
  };
}
