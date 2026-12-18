const { normalizeToUsername } = require('../utils/leadershipTree');
const { getFieldId } = require('../utils/jiraFieldsConfig');

const ND = 'statusCategory != Done';

// Resolve config-driven field IDs with literal fallback (same values, behaviour unchanged)
let QA_CONTACT_FIELD;
let TEST_LEAD_FIELD;
let ASSIGNEE_MANAGER_FIELD;
let CODE_COMPLETE_FIELD;
let COMMIT_GATE_FIELD;
let PROMOTION_GATE_FIELD;
try {
  QA_CONTACT_FIELD = getFieldId('qaContact') || 'customfield_10860';
  TEST_LEAD_FIELD = getFieldId('testLead') || 'customfield_11065';
  ASSIGNEE_MANAGER_FIELD = getFieldId('assigneeManager') || 'customfield_19262';
  CODE_COMPLETE_FIELD = getFieldId('codeComplete') || 'customfield_11067';
  COMMIT_GATE_FIELD = getFieldId('commitGate') || 'customfield_35863';
  PROMOTION_GATE_FIELD = getFieldId('promotionGate') || 'customfield_35864';
} catch {
  QA_CONTACT_FIELD = 'customfield_10860';
  TEST_LEAD_FIELD = 'customfield_11065';
  ASSIGNEE_MANAGER_FIELD = 'customfield_19262';
  CODE_COMPLETE_FIELD = 'customfield_11067';
  COMMIT_GATE_FIELD = 'customfield_35863';
  PROMOTION_GATE_FIELD = 'customfield_35864';
}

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
    case 'qa': return `(${QA_CONTACT_FIELD} = "${h}" OR ${TEST_LEAD_FIELD} = "${h}")`;
    case 'all-roles':
    case 'all_my_roles':
    case 'allmyroles': return `(assignee = "${h}" OR reporter = "${h}" OR ${QA_CONTACT_FIELD} = "${h}" OR ${TEST_LEAD_FIELD} = "${h}" OR ${ASSIGNEE_MANAGER_FIELD} = "${h}")`;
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
  return `issuetype in (${types}) AND (${CODE_COMPLETE_FIELD} < startOfDay() OR ${COMMIT_GATE_FIELD} < startOfDay() OR ${PROMOTION_GATE_FIELD} < startOfDay())`;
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
