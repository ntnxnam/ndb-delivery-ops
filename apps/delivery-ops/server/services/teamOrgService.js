const { loadTeamOrgConfig, saveTeamOrgConfig } = require('../utils/teamOrgConfig');
const { loadTeamBoardConfig, normalizeTeamId } = require('../utils/teamConfig');
const { stripOrderBy } = require('../utils/teamScope');

const VALID_TITLES = new Set(['svp', 'eng_leader', 'qa_leader', 'director', 'other']);
const VALID_ROLES = new Set(['em', 'tpm', 'rm', 'qa_lead', 'feature_mgr']);

function httpError(statusCode, error, message) {
  const err = new Error(message || error);
  err.statusCode = statusCode;
  err.publicError = error;
  return err;
}

function findOrg(productId) {
  const config = loadTeamOrgConfig();
  const nid = normalizeTeamId(productId);
  return { config, org: (config.orgs || []).find((o) => normalizeTeamId(o.productId) === nid) || null, nid };
}

function getOrg(productId) {
  const { org } = findOrg(productId);
  if (!org) throw httpError(404, 'Org not found', `No org for product "${productId}"`);
  return org;
}

function saveOrg(productId, body, username) {
  const nid = normalizeTeamId(productId);
  if (!nid) throw httpError(400, 'productId is required');

  const people = body.people || [];
  const charters = body.charters || [];
  const links = body.links || [];
  const teamContacts = body.teamContacts || [];

  // Validate unique ids
  const checkUnique = (arr, label) => {
    const ids = arr.map((x) => x.id).filter(Boolean);
    if (new Set(ids).size !== ids.length) throw httpError(400, `Duplicate ${label} id`);
  };
  checkUnique(people, 'person');
  checkUnique(charters, 'charter');
  checkUnique(links, 'link');

  // Validate roles/titles
  for (const p of people) {
    if (p.title && !VALID_TITLES.has(p.title)) throw httpError(400, `Invalid title: ${p.title}`);
  }
  for (const tc of teamContacts) {
    if (tc.role && !VALID_ROLES.has(tc.role)) throw httpError(400, `Invalid role: ${tc.role}`);
  }

  // Validate link endpoints
  const personIds = new Set(people.map((p) => p.id));
  const charterIds = new Set(charters.map((c) => c.id));
  const teamIds = new Set((loadTeamBoardConfig().teams || []).map((t) => normalizeTeamId(t.id)));
  const allTeamContacts = new Set(teamIds);

  function nodeExists(type, id) {
    if (type === 'person') return personIds.has(id);
    if (type === 'charter') return charterIds.has(id);
    if (type === 'team') return allTeamContacts.has(normalizeTeamId(id));
    return false;
  }

  for (const link of links) {
    if (!link.parentType || !link.childType || !link.parentId || !link.childId) {
      throw httpError(400, 'Link missing parentType/childType/parentId/childId');
    }
    if (link.parentId === link.childId) throw httpError(400, 'Link parentId and childId cannot be the same');
    if (!nodeExists(link.parentType, link.parentId)) throw httpError(400, `Link parent not found: ${link.parentType}:${link.parentId}`);
    if (!nodeExists(link.childType, link.childId)) throw httpError(400, `Link child not found: ${link.childType}:${link.childId}`);
    if (link.includeInRollup && !link.dotted) throw httpError(400, 'includeInRollup only allowed when dotted is true');
  }

  // Validate teamContacts
  for (const tc of teamContacts) {
    if (!allTeamContacts.has(normalizeTeamId(tc.teamId))) throw httpError(400, `Team not found: ${tc.teamId}`);
    if (!personIds.has(tc.personId)) throw httpError(400, `Person not found: ${tc.personId}`);
  }

  // Cycle check over solid links
  checkSolidCycle(people, charters, links);

  const now = new Date().toISOString();
  const orgData = {
    productId: nid,
    people, charters, links, teamContacts,
    updatedBy: username || 'unknown',
    updatedAt: now,
  };

  const { config } = findOrg(productId);
  const idx = (config.orgs || []).findIndex((o) => normalizeTeamId(o.productId) === nid);
  if (idx === -1) config.orgs = [...(config.orgs || []), orgData];
  else config.orgs[idx] = orgData;
  saveTeamOrgConfig(config);
  return orgData;
}

function checkSolidCycle(people, charters, links) {
  const solid = links.filter((l) => !l.dotted);
  // Build adjacency for solid links: parent key -> child keys
  const keyOf = (type, id) => `${type}:${id}`;
  const adj = new Map();
  for (const l of solid) {
    const from = keyOf(l.parentType, l.parentId);
    const to = keyOf(l.childType, l.childId);
    if (!adj.has(from)) adj.set(from, []);
    adj.get(from).push(to);
  }
  // DFS cycle detection
  const visiting = new Set();
  const visited = new Set();
  function dfs(node, path) {
    if (visiting.has(node)) {
      const cycle = [...path, node].join(' -> ');
      throw httpError(400, `Cycle in solid links: ${cycle}`);
    }
    if (visited.has(node)) return;
    visiting.add(node);
    path.push(node);
    for (const child of adj.get(node) || []) dfs(child, path);
    path.pop();
    visiting.delete(node);
    visited.add(node);
  }
  for (const node of adj.keys()) {
    if (!visited.has(node)) dfs(node, []);
  }
}

function buildRollup(productId, nodeId) {
  const org = getOrg(productId);
  const teamConfig = loadTeamBoardConfig();
  const teamFilters = new Map((teamConfig.teams || []).map((t) => [normalizeTeamId(t.id), t.baseFilter]));

  const keyOf = (type, id) => `${type}:${id}`;
  const parseKey = (k) => { const i = k.indexOf(':'); return { type: k.slice(0, i), id: k.slice(i + 1) }; };

  // Index links by parent key
  const byParent = new Map();
  for (const l of org.links) {
    const pk = keyOf(l.parentType, l.parentId);
    if (!byParent.has(pk)) byParent.set(pk, []);
    byParent.get(pk).push(l);
  }

  // Resolve nodeId: could be person, charter, or team
  // Try each type
  let startKey = null;
  const nid = normalizeTeamId(nodeId);
  // Check if nodeId is a person
  if (org.people.some((p) => p.id === nodeId)) startKey = keyOf('person', nodeId);
  else if (org.charters.some((c) => c.id === nodeId)) startKey = keyOf('charter', nodeId);
  else if (teamFilters.has(nid)) startKey = keyOf('team', nodeId);
  else throw httpError(404, 'Node not found', `Node "${nodeId}" not found in org`);

  // Walk solid links depth-first
  const solidTeamIds = new Set();
  const visited = new Set();
  const dottedCandidates = [];

  function walkSolid(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const { type, id } = parseKey(key);
    if (type === 'team') solidTeamIds.add(normalizeTeamId(id));
    for (const link of byParent.get(key) || []) {
      if (link.dotted) {
        dottedCandidates.push(link);
      } else {
        const childKey = keyOf(link.childType, link.childId);
        walkSolid(childKey);
      }
    }
  }
  walkSolid(startKey);

  // Collect dotted teams where includeInRollup
  const dottedTeamIds = new Set();
  for (const link of dottedCandidates) {
    if (!link.includeInRollup) continue;
    if (link.childType === 'team') {
      const tid = normalizeTeamId(link.childId);
      if (!solidTeamIds.has(tid)) dottedTeamIds.add(tid);
    } else {
      // Dotted link to person/charter: also walk its solid descendants
      const childKey = keyOf(link.childType, link.childId);
      const subSolid = new Set();
      const subVisited = new Set();
      function walkSub(k) {
        if (subVisited.has(k)) return;
        subVisited.add(k);
        const { type: t, id } = parseKey(k);
        if (t === 'team') subSolid.add(normalizeTeamId(id));
        for (const l of byParent.get(k) || []) {
          if (!l.dotted) walkSub(keyOf(l.childType, l.childId));
        }
      }
      walkSub(childKey);
      for (const tid of subSolid) if (!solidTeamIds.has(tid)) dottedTeamIds.add(tid);
    }
  }

  const solidArr = [...solidTeamIds].sort();
  const dottedArr = [...dottedTeamIds].sort();

  const allIds = [...solidArr, ...dottedArr];
  const filters = allIds.map((tid) => {
    const f = teamFilters.get(tid);
    return f ? `(${stripOrderBy(f)})` : null;
  }).filter(Boolean);

  let jql = '';
  if (filters.length > 0) jql = `(${filters.join(' OR ')})`;

  return { jql, solidTeamIds: solidArr, dottedTeamIds: dottedArr };
}

module.exports = { getOrg, saveOrg, buildRollup, findOrg };
