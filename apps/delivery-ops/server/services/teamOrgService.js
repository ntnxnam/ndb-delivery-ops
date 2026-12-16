const { loadTeamOrgConfig, saveTeamOrgConfig } = require('../utils/teamOrgConfig');
const { loadTeamBoardConfig, normalizeTeamId } = require('../utils/teamConfig');

const VALID_TITLES = new Set(['svp', 'eng_leader', 'dev_leader', 'qa_leader', 'pm_leader', 'director', 'other']);
const VALID_ROLES = new Set(['em', 'tpm', 'rm', 'qa_lead', 'feature_mgr', 'dev_leader', 'qa_leader', 'pm_leader']);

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
  const { org, nid } = findOrg(productId);
  if (!org) {
    return {
      productId: nid || normalizeTeamId(productId),
      people: [],
      charters: [],
      links: [],
      teamContacts: [],
    };
  }
  return org;
}

function normalizePerson(p) {
  return {
    id: p.id,
    name: p.name || '',
    title: p.title || null,
    jiraHandle: p.jiraHandle || null,
    email: p.email || null,
    orgDl: p.orgDl || null,
    responsibility: p.responsibility || null,
    ic: Boolean(p.ic),
  };
}

function saveOrg(productId, body, username) {
  const nid = normalizeTeamId(productId);
  if (!nid) throw httpError(400, 'productId is required');

  const people = (body.people || []).map(normalizePerson);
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

  // Validate roles/titles and person fields
  for (const p of people) {
    if (!p.id) throw httpError(400, 'Person missing id');
    if (p.title && !VALID_TITLES.has(p.title)) throw httpError(400, `Invalid title: ${p.title}`);
    if (!p.jiraHandle) throw httpError(400, `Person ${p.id} missing jiraHandle`);
    if (!p.ic && !p.orgDl) throw httpError(400, `Person ${p.id} missing orgDl (required unless IC)`);
  }
  for (const tc of teamContacts) {
    if (tc.role && !VALID_ROLES.has(tc.role)) throw httpError(400, `Invalid role: ${tc.role}`);
  }

  // Validate link endpoints
  const personIds = new Set(people.map((p) => p.id));
  const charterIds = new Set(charters.map((c) => c.id));
  const teamIds = new Set((loadTeamBoardConfig().teams || []).map((t) => normalizeTeamId(t.id)));
  const allTeamContacts = new Set(teamIds);
  const icIds = new Set(people.filter((p) => p.ic).map((p) => p.id));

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
    // IC people cannot be parents of solid links
    if (!link.dotted && link.parentType === 'person' && icIds.has(link.parentId)) {
      throw httpError(400, `IC person cannot be a solid-link parent: ${link.parentId}`);
    }
    // includeInRollup is no longer used for JQL; keep dotted as display-only.
    // Silently drop includeInRollup if present for back-compat; do not reject.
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

/**
 * Directory helpers: who belongs where and who to escalate to.
 * Leadership tree is intentionally NOT a JQL source — team area/scope comes
 * solely from team.baseFilter (teamBoardConfig). Links (incl. dotted) are
 * display-only hierarchy for My Work roles / follow-up ownership.
 */
function reportsForPerson(productId, personId) {
  const org = getOrg(productId);
  return (org.links || []).filter((l) => l.parentType === 'person' && l.parentId === personId);
}

function teamsForPerson(productId, personId) {
  const org = getOrg(productId);
  return (org.teamContacts || []).filter((tc) => tc.personId === personId);
}

module.exports = {
  getOrg,
  saveOrg,
  findOrg,
  reportsForPerson,
  teamsForPerson,
  VALID_TITLES,
  VALID_ROLES,
};
