/**
 * Leadership tree helpers — admin-defined tree for My Work role resolution.
 * Separate from leader_outlook_dls/contacts which feed team JQL.
 * Schema: { depth: 1|2|3, root: LeadershipNode }
 * LeadershipNode: { displayName, handle, orgGroup, responsibility, dotted?, children: LeadershipNode[] }
 */

const HANDLE_ALIAS = { bharat: 'bharath' };

function normalizeToUsername(v) {
  const raw = String(v || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase().replace('@nutanix.com', '').replace(/\s+/g, '.');
  const base = lower.replace(/[^a-z0-9._-]/g, '');
  return HANDLE_ALIAS[base] || base;
}

function sortedByDisplayName(nodes) {
  return [...nodes].sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')));
}

function countNodes(node) {
  if (!node) return 0;
  let c = 1;
  for (const ch of node.children || []) c += countNodes(ch);
  return c;
}

function maxDepth(node, cur = 1) {
  if (!node || !node.children || node.children.length === 0) return cur;
  return Math.max(...node.children.map((ch) => maxDepth(ch, cur + 1)));
}

function normalizeLeadership(raw, depth) {
  if (raw == null) return null;
  if (typeof raw !== 'object') throw new Error('leadership must be an object');
  const d = Number(raw.depth);
  if (![1, 2, 3].includes(d)) throw new Error('leadership.depth must be 1, 2, or 3');
  if (depth != null && d !== depth) {
    // allow caller to enforce depth; if mismatch throw
    // if caller didn't pass depth, accept d
  }
  const rootRaw = raw.root || raw;
  // support both {depth, root} and direct root for backwards compat
  const root = normalizeNode(rootRaw, 1, d + 1);
  const total = countNodes(root);
  if (total > 50) throw new Error('leadership tree exceeds 50 nodes');
  const actualDepth = maxDepth(root);
  if (actualDepth > d + 1) throw new Error(`leadership tree depth ${actualDepth} exceeds allowed ${d + 1}`);
  return { depth: d, root: sortedRoot(root) };
}

function normalizeNode(raw, level, maxAllowed) {
  if (level > maxAllowed) throw new Error(`leadership node at level ${level} exceeds allowed depth ${maxAllowed - 1}`);
  if (!raw || typeof raw !== 'object') throw new Error('leadership node must be an object');
  const displayName = String(raw.displayName || raw.name || '').trim();
  if (!displayName) throw new Error('leadership node displayName is required');
  const handle = normalizeToUsername(raw.handle || raw.username || '');
  if (!handle) throw new Error(`leadership node "${displayName}" handle is required`);
  const orgGroup = String(raw.orgGroup || raw.org_group || raw.group || '').trim();
  if (!orgGroup) throw new Error(`leadership node "${displayName}" orgGroup is required`);
  const responsibility = String(raw.responsibility || raw.whatTheyDo || '').trim();
  const dotted = level > 1 ? Boolean(raw.dotted) : false;
  const childrenRaw = Array.isArray(raw.children) ? raw.children : [];
  const children = childrenRaw.map((ch) => normalizeNode(ch, level + 1, maxAllowed));
  return { displayName, handle, orgGroup, responsibility, dotted, children };
}

function sortedRoot(node) {
  if (!node) return node;
  return { ...node, children: sortedByDisplayName(node.children || []).map(sortedRoot) };
}

function findNodeByHandle(leadership, handle) {
  if (!leadership || !leadership.root) return null;
  const want = normalizeToUsername(handle);
  return findInTree(leadership.root, want);
}

function findInTree(node, want) {
  if (!node) return null;
  if (normalizeToUsername(node.handle) === want) return node;
  for (const ch of node.children || []) {
    const hit = findInTree(ch, want);
    if (hit) return hit;
  }
  return null;
}

function flattenTree(root) {
  const out = [];
  function walk(n) {
    if (!n) return;
    out.push(n);
    for (const ch of n.children || []) walk(ch);
  }
  walk(root);
  return out;
}

module.exports = {
  normalizeToUsername,
  normalizeLeadership,
  findNodeByHandle,
  flattenTree,
  countNodes,
  maxDepth,
};
