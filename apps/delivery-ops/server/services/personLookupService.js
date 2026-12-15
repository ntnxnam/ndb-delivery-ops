/**
 * Resolve a JIRA handle to display name, email, Org DL, and manager hint.
 * Uses the user's own groups (Team-*-Org / Team-*-DirectReports).
 */

const {
  personFromGroup,
  ORG_RE,
  DIRECT_REPORTS_RE,
  normName,
} = require('../utils/orgDirectory');

function httpError(statusCode, error, message) {
  const err = new Error(message || error);
  err.statusCode = statusCode;
  err.publicError = error;
  return err;
}

/** "Ramesh Velureunni" → "Team-Ramesh-Velureunni-Org" */
function deriveOrgDlFromDisplayName(displayName) {
  const parts = String(displayName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.replace(/[^A-Za-z0-9]/g, ''));
  if (parts.length < 2) return null;
  return `Team-${parts.join('-')}-Org`;
}

async function confirmGroupExists(jira, groupName) {
  if (!groupName) return false;
  try {
    const r = await jira.get('/rest/api/2/groups/picker', {
      timeout: 15000,
      params: { query: groupName, maxResults: 20 },
    });
    const groups = r.data?.groups || [];
    return groups.some((g) => g.name === groupName);
  } catch (_) {
    return false;
  }
}

/**
 * @param {object} jira — JiraConnector via getJira()
 * @param {string} handle — JIRA username
 * @param {{ ic?: boolean }} opts
 */
async function resolvePerson(jira, handle, { ic = false } = {}) {
  const username = String(handle || '').trim();
  if (!username) throw httpError(400, 'jiraHandle is required');

  let user;
  try {
    const r = await jira.get('/rest/api/2/user', {
      timeout: 15000,
      params: { username, expand: 'groups' },
    });
    user = r.data;
  } catch (err) {
    const status = err.response?.status || err.statusCode || 500;
    if (status === 404) throw httpError(404, 'User not found', `No JIRA user "${username}"`);
    throw err;
  }

  const displayName = user.displayName || username;
  const email = user.emailAddress || null;
  const active = Boolean(user.active);
  const groups = (user.groups?.items || []).map((g) => g.name).filter(Boolean);

  const managerGroup = groups.find((g) => DIRECT_REPORTS_RE.test(g)) || null;
  const manager = managerGroup ? personFromGroup(managerGroup, DIRECT_REPORTS_RE) : null;

  if (ic) {
    return {
      jiraHandle: user.name || username,
      displayName,
      email,
      active,
      orgDl: null,
      orgDlStatus: 'skipped_ic',
      manager,
      managerGroup,
    };
  }

  const want = normName(displayName);
  const matchingOrg = groups.find((g) => {
    if (!ORG_RE.test(g)) return false;
    return normName(personFromGroup(g, ORG_RE)) === want;
  }) || null;

  if (matchingOrg) {
    return {
      jiraHandle: user.name || username,
      displayName,
      email,
      active,
      orgDl: matchingOrg,
      orgDlStatus: 'found',
      manager,
      managerGroup,
    };
  }

  const derived = deriveOrgDlFromDisplayName(displayName);
  if (derived) {
    const confirmed = await confirmGroupExists(jira, derived);
    if (confirmed) {
      return {
        jiraHandle: user.name || username,
        displayName,
        email,
        active,
        orgDl: derived,
        orgDlStatus: 'derived',
        manager,
        managerGroup,
      };
    }
  }

  return {
    jiraHandle: user.name || username,
    displayName,
    email,
    active,
    orgDl: derived || null,
    orgDlStatus: 'not_found',
    manager,
    managerGroup,
  };
}

module.exports = { resolvePerson, deriveOrgDlFromDisplayName };
