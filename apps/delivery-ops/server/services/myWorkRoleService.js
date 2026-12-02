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
  // 2. fallback orgDirectory
  if (jira) {
    try {
      const users = await fetchUserGroups(jira, [norm]);
      const entry = users[norm];
      if (entry && entry.groups && entry.groups.length) {
        const dir = buildOrgDirectory(users, { weights: {}, leaderMaxShare: 0.7 });
        const byUser = dir.byUser[norm];
        if (byUser) {
          if (byUser.manager && byUser.managerGroup) {
            // owns DirectReports implies manager; but fetchUserGroups only gives membership, not ownership
            // heuristic: if user has an Org group, treat as leader fallback
            const hasOrg = entry.groups.some((g) => /^Team-.+-Org$/.test(g));
            const hasDR = entry.groups.some((g) => /^Team-.+-DirectReports$/.test(g));
            if (hasOrg) { const g = entry.groups.filter((gg) => /^Team-.+-Org$/.test(gg)).sort(); return { role: 'leader', source: 'groups', orgGroups: g, deptGroups: g, byUser }; }
            if (hasDR) { const g = entry.groups.filter((gg) => /^Team-.+-DirectReports$/.test(gg)).sort(); return { role: 'manager', source: 'groups', orgGroups: g, deptGroups: g, byUser }; }
          }
          if (byUser.leaderGroup) return { role: 'leader', source: 'groups', orgGroups: [byUser.leaderGroup], deptGroups: [byUser.leaderGroup], byUser };
          if (byUser.managerGroup) return { role: 'manager', source: 'groups', orgGroups: [byUser.managerGroup], deptGroups: [byUser.managerGroup], byUser };
        }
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
