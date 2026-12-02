const { normalizeToUsername, findNodeByHandle, flattenTree } = require('../utils/leadershipTree');
const { fetchUserGroups, buildOrgDirectory } = require('../utils/orgDirectory');

function findRoleInTree(leadership, handle) {
  if (!leadership || !leadership.root) return null;
  const want = normalizeToUsername(handle);
  const root = leadership.root;
  // BFS to find node and its depth/children status
  const stack = [{ node: root, level: 1, parent: null }];
  while (stack.length) {
    const { node, level, parent } = stack.pop();
    if (normalizeToUsername(node.handle) === want) {
      const hasChildren = Array.isArray(node.children) && node.children.length > 0;
      const hasGrandChildren = hasChildren && node.children.some((c) => Array.isArray(c.children) && c.children.length > 0);
      if (level === 1 && hasChildren) return { role: hasGrandChildren ? 'org-leader' : 'leader', node, level, source: 'tree' };
      if (hasChildren) return { role: hasGrandChildren ? 'org-leader' : 'leader', node, level, source: 'tree' };
      return { role: 'leader', node, level, source: 'tree', isLeaf: true };
    }
    for (const ch of node.children || []) stack.push({ node: ch, level: level + 1, parent: node });
  }
  return null;
}

async function resolveRole({ team, handle, jira }) {
  const norm = normalizeToUsername(handle);
  // 1. tree-first
  const treeHit = findRoleInTree(team.leadership, norm);
  if (treeHit) {
    const { orgGroups, deptGroups } = collectOrgGroups(treeHit);
    return { role: treeHit.role, source: 'tree', node: treeHit.node, orgGroups, deptGroups, isLeaf: treeHit.isLeaf || false };
  }
  // 2. fallback orgDirectory — only if user owns a group (not merely a member)
  // For now, without ownership proof, non-tree users are IC to avoid noisy MY PEOPLE
  // To re-enable manager/leader via groups, pass groupOwners and check owner active.
  if (jira) {
    try {
      const users = await fetchUserGroups(jira, [norm]);
      const entry = users[norm];
      if (entry && entry.groups && entry.groups.length) {
        // Intentionally do not promote member-only Org/DirectReports to leader/manager
        // This keeps IC (like namratha.singh) from seeing MY PEOPLE until leadership tree is set
      }
    } catch (_) {}
  }
  return { role: 'ic', source: 'ic', orgGroups: [], deptGroups: [] };
}

function collectOrgGroups(treeHit) {
  if (!treeHit || !treeHit.node) return { orgGroups: [], deptGroups: [] };
  const node = treeHit.node;
  const own = [node.orgGroup].filter(Boolean).sort();
  const childGroups = (node.children || []).map((c) => c.orgGroup).filter(Boolean).sort();
  if (treeHit.role === 'org-leader') {
    // org-leader: orgGroups=own (single), deptGroups=child orgGroups
    return { orgGroups: own, deptGroups: childGroups.length ? childGroups : own };
  }
  if (treeHit.role === 'leader') {
    // leader: orgGroups=own, deptGroups=child orgGroups or fallback own
    return { orgGroups: own, deptGroups: childGroups.length ? childGroups : own };
  }
  return { orgGroups: [], deptGroups: [] };
}

module.exports = { resolveRole, findRoleInTree };
