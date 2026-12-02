const { normalizeToUsername } = require('../utils/leadershipTree');

const ND = 'statusCategory != Done';

function esc(v) { return String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }

function identityClause(tab, handle, orgGroups, deptGroupsOrCtx, ctx = {}) {
  const h = esc(handle);
  // Normalize args: support legacy (tab, handle, orgGroups, ctx) and new (tab, handle, orgGroups, deptGroups, ctx)
  let org = orgGroups;
  let dept = deptGroupsOrCtx;
  // If orgGroups is wrapper object {orgGroups, deptGroups}
  if (org && !Array.isArray(org) && typeof org === 'object' && ('orgGroups' in org || 'deptGroups' in org)) {
    const w = org;
    org = w.orgGroups || [];
    dept = w.deptGroups || dept;
    // deptGroupsOrCtx may actually be ctx in wrapper call
    if (dept && typeof dept === 'object' && !Array.isArray(dept) && ('ownedComponents' in dept || 'managedComponents' in dept)) {
      ctx = dept;
      dept = org;
    }
  } else if (dept && typeof dept === 'object' && !Array.isArray(dept)) {
    // deptGroupsOrCtx is ctx (legacy 4-arg call)
    if ('ownedComponents' in dept || 'managedComponents' in dept || Object.keys(dept).length === 0) {
      ctx = dept;
      dept = org;
    }
  }
  if (!Array.isArray(org)) org = [];
  if (!Array.isArray(dept)) dept = org ? org.slice() : [];

  switch (tab) {
    case 'assignee': return `assignee = "${h}"`;
    case 'reporter': return `reporter = "${h}"`;
    case 'qa': return `(customfield_10860 = "${h}" OR customfield_11065 = "${h}")`;
    case 'all-roles':
    case 'all_my_roles':
    case 'allmyroles': return `(assignee = "${h}" OR reporter = "${h}" OR customfield_10860 = "${h}" OR customfield_11065 = "${h}" OR customfield_19262 = "${h}")`;
    case 'org':
    case 'leader':
    case 'my_org': {
      const groups = (org || []).slice().sort();
      if (!groups.length) return `assignee in membersOf("Team-Unknown-Org")`;
      return `assignee in (${groups.map((g) => `membersOf("${esc(g)}")`).join(', ')})`;
    }
    case 'dept': {
      const groups = (dept || org || []).slice().sort();
      if (!groups.length) return `assignee in membersOf("Team-Unknown-Org")`;
      return `assignee in (${groups.map((g) => `membersOf("${esc(g)}")`).join(', ')})`;
    }
    case 'components_lead': return `component in (${(ctx.ownedComponents || []).map((c) => `"${esc(c)}"`).join(', ')})`;
    case 'components_managed': return `component in (${(ctx.managedComponents || []).map((c) => `"${esc(c)}"`).join(', ')})`;
    case 'direct': return `assignee = "${h}"`;
    default: return `assignee = "${h}"`;
  }
}

function statusClause(card) {
  switch (card) {
    case 'open': return `statusCategory = "To Do"`;
    case 'in_progress': return `statusCategory = "In Progress" AND status != Resolved`;
    case 'tbv': return `status = Resolved`;
    case 'overdue': return `(duedate < startOfDay() OR (${gateMissedJql()}))`;
    case 'stale': return `updated < -14d`;
    default: return null;
  }
}

function gateMissedJql() {
  // Feature tier types from config — hardcode known NDB types for now (config-driven later)
  const types = `"Feature","Initiative","X-FEAT","Capability"`;
  return `issuetype in (${types}) AND (customfield_11067 < startOfDay() OR customfield_35863 < startOfDay() OR customfield_35864 < startOfDay())`;
}

function buildMyWorkJql({ team, tab, card, handle, orgGroups, deptGroups, ctx }) {
  const base = team.baseFilter || team.base_jql || '';
  const B = `(${base})`;
  const effectiveDept = deptGroups || orgGroups;
  const I = `(${identityClause(tab, normalizeToUsername(handle), orgGroups, effectiveDept, ctx || {})})`;
  const S = statusClause(card);
  const parts = [B, `(${I})`, ND];
  if (S) parts.push(`(${S})`);
  // For kpi/release buckets, add external clauses via kpiService/buildReleasePayloadJql — not here
  return `${parts.join(' AND ')} ORDER BY updated DESC`;
}

function buildForPreview({ team, tab, handle, orgGroups, deptGroups }) {
  return buildMyWorkJql({ team, tab, handle, orgGroups, deptGroups, ctx: {} });
}

module.exports = { buildMyWorkJql, buildForPreview, identityClause, ND };
