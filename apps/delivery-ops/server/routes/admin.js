const express = require('express');
const tokenCache = require('../utils/tokenCache');
const { validateJiraTokenMiddleware } = require('../middleware/auth/jira');
const { checkFeatureAccess } = require('../services/authService');
const { getJira } = require('../utils/jiraClient');
const teamAdminService = require('../services/teamAdminService');
const teamInspectService = require('../services/teamInspectService');
const teamFilterNormalizeService = require('../services/teamFilterNormalizeService');
const personLookupService = require('../services/personLookupService');
const componentCoverageService = require('../services/componentCoverageService');
const {
  filterValidPrimaryComponents,
  sanitizeBaseFilterJql,
  BLACKLISTED_PRIMARY_VALUES,
  BLACKLISTED_PRIMARY_LOWER,
  extractPrimaryValuesFromJql,
  containsBlacklistedPrimaryInJql,
} = require('../utils/jqlFieldValidator');

const router = express.Router();

function collectBlacklistedTeams(teams) {
  const hits = [];
  for (const t of teams) {
    const teamId = t.id || t.name || 'unknown';
    const teamHits = [];
    if (Array.isArray(t.components)) {
      for (const c of t.components) {
        if (BLACKLISTED_PRIMARY_LOWER.has(String(c).toLowerCase().trim())) {
          teamHits.push({ field: 'components', value: c });
        }
      }
    }
    for (const field of ['baseFilter', 'base_jql', 'baseJql']) {
      const jql = t[field];
      if (typeof jql === 'string' && jql) {
        const vals = extractPrimaryValuesFromJql(jql);
        if (vals) {
          for (const v of vals) {
            if (BLACKLISTED_PRIMARY_LOWER.has(String(v).toLowerCase().trim())) {
              teamHits.push({ field, value: v });
            }
          }
        }
        // Also catch via contains check if extract missed but still primary context contains blacklist
        if (containsBlacklistedPrimaryInJql(jql)) {
          for (const b of BLACKLISTED_PRIMARY_VALUES) {
            const esc = b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(`"primary component"\\s+in\\s*\\([^)]*${esc}[^)]*\\)`, 'i');
            if (re.test(jql) && !teamHits.some((h) => h.value.toLowerCase() === b.toLowerCase())) {
              teamHits.push({ field, value: b });
            }
          }
        }
      }
    }
    if (teamHits.length > 0) hits.push({ teamId, hits: teamHits });
  }
  return hits;
}

/**
 * Require super admin authorization for all admin endpoints — validated identity only
 */
function getValidatedUsername(req) {
  if (req.username) return String(req.username).trim().toLowerCase();
  if (req.jiraUser && (req.jiraUser.emailAddress || req.jiraUser.email)) return String(req.jiraUser.emailAddress || req.jiraUser.email).split('@')[0].trim().toLowerCase();
  if (req.jiraUser && req.jiraUser.name) return String(req.jiraUser.name).trim().toLowerCase();
  return '';
}
function requireTeamAdmin(req, res, next) {
  const username = getValidatedUsername(req);
  const teamId = req.params.teamId || (req.body || {}).teamId || req.query.teamId || req.query.productId || '';
  const { authorized, error } = checkFeatureAccess(username, 'teamAdmin', { teamId });
  if (!authorized) return res.status(403).json({ success: false, error: 'Team admin access required', message: error });
  next();
}

function requireSuperAdmin(req, res, next) {
  const username = getValidatedUsername(req);
  const { authorized, error } = checkFeatureAccess(username, 'config');

  if (!authorized) {
    return res.status(403).json({
      success: false,
      error: 'Super admin access required',
      message: error || 'Only super administrators can access team management features.'
    });
  }

  next();
}

function sendError(res, error, fallback) {
  const status = error.statusCode || error.response?.status || 500;
  if (status >= 500) console.error(`${fallback}:`, error.message);
  return res.status(status).json({
    success: false,
    error: error.publicError || fallback,
    message: error.response?.data?.errorMessages?.join(', ') || error.message
  });
}

/**
 * Detect team settings from a base filter: main project, versions,
 * scrum board + sprint calendar, feature components.
 * POST /api/admin/inspect-base-filter
 */
router.post('/inspect-base-filter', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const { baseFilter, name, boardId } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const detected = await teamInspectService.inspectBaseFilter(jira, {
      baseFilter,
      teamName: name,
      boardId
    });
    return res.json({ success: true, ...detected });
  } catch (error) {
    return sendError(res, error, 'Failed to inspect base filter');
  }
});

/**
 * Versions and scrum boards for the project the admin selected.
 * POST /api/admin/project-scope
 */
router.post('/project-scope', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const { projectKey, name } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const scope = await teamInspectService.inspectProject(jira, { projectKey, teamName: name });
    return res.json({ success: true, ...scope });
  } catch (error) {
    return sendError(res, error, 'Failed to load project boards');
  }
});

/**
 * Sprint calendar for a specific board (when the detected board is wrong).
 * POST /api/admin/board-calendar
 */
router.post('/board-calendar', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const { boardId } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const calendar = await teamInspectService.boardCalendar(jira, boardId);
    return res.json({ success: true, ...calendar });
  } catch (error) {
    return sendError(res, error, 'Failed to read board calendar');
  }
});

/**
 * GET /api/admin/teams
 */
router.get('/teams', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    return res.json({ success: true, ...teamAdminService.listTeams() });
  } catch (error) {
    return sendError(res, error, 'Failed to load teams');
  }
});

/**
 * POST /api/admin/teams — validates primary component options against JIRA when PAT is present
 */
router.post('/teams', validateJiraTokenMiddleware, requireSuperAdmin, async (req, res) => {
  try {
    // If JIRA token is available, validate primary component options live before saving
    const maybeJira = req.jiraToken || req.headers['x-jira-token'] || req.headers['jira-token'] || req.body?.jiraToken;
    if (maybeJira) {
      try {
        const jira = await getJira(maybeJira);
        const team = await teamAdminService.createTeamValidated(req.body || {}, jira);
        const warning = team._validationWarning ? ` — ${team._validationWarning}` : '';
        return res.json({ success: true, team, message: `Team "${team.name}" created successfully${warning}` });
      } catch (e) {
        // If validation path fails for non-field reasons, fall back to sync create (will surface real error)
        if (!e.message?.includes('primary component') && !e.statusCode) throw e;
      }
    }
    const team = teamAdminService.createTeam(req.body || {});
    return res.json({ success: true, team, message: `Team "${team.name}" created successfully` });
  } catch (error) {
    return sendError(res, error, 'Failed to create team');
  }
});

/**
 * PUT /api/admin/teams/:teamId — validates primary component options against JIRA when PAT is present
 */
router.put('/teams/:teamId', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const maybeJira = req.jiraToken || req.headers['x-jira-token'] || req.headers['jira-token'] || req.body?.jiraToken;
    if (maybeJira) {
      try {
        const jira = await getJira(maybeJira);
        const team = await teamAdminService.updateTeamValidated(req.params.teamId, req.body || {}, jira);
        const warning = team._validationWarning ? ` — ${team._validationWarning}` : '';
        return res.json({ success: true, team, message: `Team "${team.id}" updated successfully${warning}` });
      } catch (e) {
        if (!e.message?.includes('primary component') && !e.statusCode) throw e;
      }
    }
    const team = teamAdminService.updateTeam(req.params.teamId, req.body || {});
    return res.json({ success: true, team, message: `Team "${team.id}" updated successfully` });
  } catch (error) {
    return sendError(res, error, 'Failed to update team');
  }
});

/**
 * POST /api/admin/validate-field-values — check which component / primary component values exist
 * Body: { field: "component" | "primary component", values: string[] }
 * Requires JIRA PAT.
 */
router.post('/validate-field-values', validateJiraTokenMiddleware, requireSuperAdmin, async (req, res) => {
  try {
    const { field, values } = req.body || {};
    if (!field || !Array.isArray(values)) {
      return res.status(400).json({ success: false, error: 'field and values[] are required' });
    }
    const jira = await getJira(req.jiraToken);
    const fieldJql = field === 'primary component' || field === '"primary component"' ? '"primary component"' : 'component';
    const { filterValidFieldValues } = require('../utils/jqlFieldValidator');
    const result = await filterValidFieldValues(jira, fieldJql, values);
    return res.json({ success: true, field: fieldJql, ...result });
  } catch (error) {
    return sendError(res, error, 'Failed to validate field values');
  }
});

/**
 * POST /api/admin/test-team-config
 */
router.post('/test-team-config', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const { teamId, draft } = req.body || {};
    if (!teamId && !draft) return res.status(400).json({ success: false, error: 'teamId is required' });
    const jira = await getJira(req.jiraToken);
    return res.json(await teamAdminService.testTeamConfig(teamId, jira, draft || null));
  } catch (error) {
    return sendError(res, error, 'Failed to test team configuration');
  }
});

/**
 * POST /api/admin/validate-leader
 * Body: { handle, orgGroup }
 * Validates JIRA user exists and Org group resolves via searchCount.
 */
router.post('/validate-leader', validateJiraTokenMiddleware, requireSuperAdmin, async (req, res) => {
  try {
    const handle = String(req.body?.handle || req.body?.username || '').trim();
    const orgGroup = String(req.body?.orgGroup || req.body?.org_group || req.body?.group || '').trim();
    if (!handle) return res.status(400).json({ success: false, error: 'handle is required' });
    if (!orgGroup) return res.status(400).json({ success: false, error: 'orgGroup is required' });
    const jira = await getJira(req.jiraToken);
    const userResult = await (async () => {
      try {
        const r = await jira.get('/rest/api/2/user', { params: { username: handle }, timeout: 10000 });
        return { ok: true, displayName: r.data?.displayName || handle, active: r.data?.active !== false };
      } catch (e) {
        // try search fallback
        try {
          const r2 = await jira.get('/rest/api/2/user/search', { params: { username: handle, maxResults: 5 }, timeout: 10000 });
          const hit = (r2.data || []).find((u) => String(u.name || '').toLowerCase() === handle.toLowerCase());
          if (hit) return { ok: true, displayName: hit.displayName || handle, active: hit.active !== false };
        } catch (_) {}
        return { ok: false, error: e.response?.data?.errorMessages?.join(', ') || e.message || 'user not found' };
      }
    })();
    const groupResult = await (async () => {
      try {
        const jql = `assignee in membersOf("${orgGroup.replace(/"/g, '\\"')}")`;
        const total = await jira.searchCount(jql);
        return { ok: true, memberTicketCount: total };
      } catch (e) {
        const status = e.response?.status || e.statusCode;
        const jiraMsg = e.response?.data?.errorMessages?.join(', ') || e.message || 'invalid group';
        if (status === 401 || status === 403) {
          return { ok: false, error: `not authorized to query group: ${jiraMsg}` };
        }
        if (status === 400) {
          if (/membersOf/i.test(jiraMsg) || /group/i.test(jiraMsg)) {
            return { ok: false, error: `group not found or invalid: ${jiraMsg}` };
          }
          return { ok: false, error: `JQL error for group: ${jiraMsg}` };
        }
        return { ok: false, error: jiraMsg };
      }
    })();
    return res.json({ success: true, user: userResult, group: groupResult });
  } catch (error) {
    return sendError(res, error, 'Failed to validate leader');
  }
});

router.post('/normalize-base-filter', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const jira = await getJira(req.jiraToken);
    const out = await teamFilterNormalizeService.normalizeBaseFilter(jira, (req.body || {}).baseFilter);
    return res.json({ success: true, ...out });
  } catch (error) { return sendError(res, error, 'Failed to check base filter'); }
});

function normalizeUserResults(raw) {
  const arr = Array.isArray(raw) ? raw : [];
  return arr
    .map((u) => ({
      handle: String(u.name || u.key || '').trim(),
      displayName: String(u.displayName || u.name || u.key || '').trim(),
      email: u.emailAddress || u.email || null,
      active: u.active !== false,
    }))
    .filter((u) => u.handle);
}

async function handleSearchUsers(req, res) {
  try {
    const rawQuery = req.method === 'GET' ? req.query?.query : req.body?.query ?? req.query?.query;
    const query = String(rawQuery || '').trim();
    if (query.length < 2) return res.json({ success: true, users: [] });
    const jira = await getJira(req.jiraToken);
    const r = await jira.get('/rest/api/2/user/search', {
      params: { username: query, maxResults: 8, includeInactive: false },
      timeout: 8000,
    });
    const users = normalizeUserResults(r.data).slice(0, 8);
    return res.json({ success: true, users });
  } catch (error) {
    const status = error.response?.status || error.statusCode;
    if (status === 401 || status === 403) {
      return res.status(status).json({ success: false, users: [], error: 'not authorized' });
    }
    // Autocomplete should not throw — return empty
    return res.json({ success: true, users: [] });
  }
}

router.get('/search-users', validateJiraTokenMiddleware, requireTeamAdmin, handleSearchUsers);
router.post('/search-users', validateJiraTokenMiddleware, requireTeamAdmin, handleSearchUsers);

/**
 * Resolve a JIRA handle to display name, email, and Org DL.
 * POST /api/admin/resolve-person
 */
router.post('/resolve-person', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const { jiraHandle, ic } = req.body || {};
    const jira = await getJira(req.jiraToken);
    const person = await personLookupService.resolvePerson(jira, jiraHandle, { ic: Boolean(ic) });
    return res.json({ success: true, person });
  } catch (error) {
    return sendError(res, error, 'Failed to resolve person');
  }
});

/**
 * Warn-only: selected FEAT components vs companion projects.
 * POST /api/admin/component-coverage
 */
router.post('/component-coverage', validateJiraTokenMiddleware, requireTeamAdmin, async (req, res) => {
  try {
    const { teamId, components } = req.body || {};
    if (!teamId) return res.status(400).json({ success: false, error: 'teamId is required' });
    const jira = await getJira(req.jiraToken);
    const result = await componentCoverageService.checkComponentCoverage(jira, { teamId, components });
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error, 'Failed to check component coverage');
  }
});

router.get('/product-admins', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    return res.json({ success: true, productAdminUsers: teamAdminService.getProductAdmins() });
  } catch (error) { return sendError(res, error, 'Failed to load product admins'); }
});

router.put('/product-admins', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    const { teamId, users } = req.body || {};
    const result = teamAdminService.setProductAdmins(teamId, users);
    return res.json({ success: true, ...result });
  } catch (error) { return sendError(res, error, 'Failed to save product admins'); }
});

// Token cache statistics endpoint
router.get('/token-cache-stats', (req, res) => {
  try {
    const stats = tokenCache.getStats();
    res.json({
      success: true,
      data: stats,
      message: `Token cache contains ${stats.active} active entries (${stats.expired} expired)`
    });
  } catch (error) {
    console.error('Error getting token cache stats:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to get token cache statistics',
      message: error.message
    });
  }
});

// Clear token cache endpoint (for debugging/maintenance)
router.post('/clear-token-cache', (req, res) => {
  try {
    tokenCache.clear();
    res.json({
      success: true,
      message: 'Token cache cleared successfully'
    });
  } catch (error) {
    console.error('Error clearing token cache:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to clear token cache',
      message: error.message
    });
  }
});

// JIRA cache statistics endpoint
router.get('/jira-cache-stats', (req, res) => {
  try {
    const { jiraCache } = require('../utils/simpleCache');
    const stats = {
      size: jiraCache.size(),
      ttl: jiraCache.defaultTTL,
      maxSize: 'unlimited' // SimpleCache doesn't have a maxSize limit currently
    };

    res.json({
      success: true,
      data: stats,
      message: `JIRA cache contains ${stats.size} active entries`
    });
  } catch (error) {
    console.error('Error fetching JIRA cache stats:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch JIRA cache stats',
      message: error.message
    });
  }
});

// Clear JIRA cache endpoint (for debugging/maintenance)
router.post('/clear-jira-cache', (req, res) => {
  try {
    const { jiraCache } = require('../utils/simpleCache');
    jiraCache.clear();

    res.json({
      success: true,
      message: 'JIRA cache cleared successfully'
    });
  } catch (error) {
    console.error('Error clearing JIRA cache:', error.message);
    res.status(500).json({
      success: false,
      error: 'Failed to clear JIRA cache',
      message: error.message
    });
  }
});

// ── Config Manager (self-serve JSON editor) ─────────────────────────────
const configAdminService = require('../services/configAdminService');

/**
 * GET /api/admin/configs — list allowlisted config files
 */
router.get('/configs', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    return res.json({ success: true, configs: configAdminService.listConfigs() });
  } catch (error) {
    return sendError(res, error, 'Failed to list configs');
  }
});

/**
 * GET /api/admin/configs/:key — read a single config
 */
router.get('/configs/:key', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    const result = configAdminService.getConfig(req.params.key);
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error, 'Failed to load config');
  }
});

/**
 * PUT /api/admin/configs/:key — replace full config (atomic save with .bak)
 * Body: { data: <object> }
 * P0 item 2: when key === 'teamBoardConfig', validate primary component values
 * - with PAT (x-jira-token): live JIRA validation via filterValidPrimaryComponents/sanitizeBaseFilterJql; 400 with {invalid} if found
 * - without PAT: static grep for blacklisted "NDB Databases"/"NDB Service" in primary context and warn via X-Validation-Warning header
 */
router.put('/configs/:key', validateJiraTokenMiddleware, requireSuperAdmin, async (req, res) => {
  try {
    if (req.body?.data === undefined) {
      return res.status(400).json({ success: false, error: 'Body must be { data: <object> }' });
    }
    const payload = req.body.data;
    const key = req.params.key;
    // Support both registry key 'teamBoard' and literal 'teamBoardConfig' / filename alias (P0 item 2)
    let effectiveKey = key;
    if (key === 'teamBoardConfig' || key === 'teamBoardConfig.json') effectiveKey = 'teamBoard';
    const isTeamBoardConfig =
      key === 'teamBoardConfig' ||
      key === 'teamBoard' ||
      key === 'teamBoardConfig.json' ||
      (configAdminService.CONFIG_REGISTRY[key] && configAdminService.CONFIG_REGISTRY[key].file === 'teamBoardConfig.json');

    if (isTeamBoardConfig && payload && Array.isArray(payload.teams)) {
      const teams = payload.teams;
      const maybeToken = req.headers['x-jira-token'] || req.headers['jira-token'] || req.body?.jiraToken;

      if (maybeToken) {
        // Live validation via JIRA when PAT present
        try {
          const jira = await getJira(maybeToken);
          const invalidCollect = [];
          for (const t of teams) {
            const teamId = t.id || t.name || 'unknown';
            if (Array.isArray(t.components) && t.components.length > 0) {
              const { valid, invalid } = await filterValidPrimaryComponents(jira, t.components);
              if (invalid && invalid.length > 0) {
                invalidCollect.push({ teamId, field: 'components', invalid, valid });
              }
            }
            for (const field of ['baseFilter', 'base_jql', 'baseJql']) {
              const jql = t[field];
              if (typeof jql === 'string' && jql && jql.includes('"primary component"')) {
                const { sanitized, invalid, valid, jql: sanitizedJql } = await sanitizeBaseFilterJql(jira, jql);
                // sanitize returns invalid even if sanitized false; check invalid array
                if (invalid && invalid.length > 0) {
                  invalidCollect.push({ teamId, field, invalid, valid, jql, sanitizedJql, sanitized });
                }
              }
            }
          }
          if (invalidCollect.length > 0) {
            return res.status(400).json({ success: false, error: 'Invalid primary component values', invalid: invalidCollect });
          }
        } catch (e) {
          // If validation itself threw non-auth error and we haven't returned 400, fall through to static check
          // But if e is our 400 decision, it would have returned already. So this is JIRA auth/conn error — log and fallback to static
          if (e.statusCode === 400 || e.statusCode === 401) {
            // For 401, treat as no PAT — do static warning below
            console.warn('[admin config] JIRA validation failed for teamBoardConfig PUT:', e.message);
          } else {
            console.warn('[admin config] JIRA validation error, falling back to static blacklist check:', e.message);
          }
          // Fall through to static check for warning header (even with PAT, if JIRA unavailable we warn)
          const blacklistedHits = collectBlacklistedTeams(teams);
          if (blacklistedHits.length > 0) {
            const warnMsg = `Blacklisted primary component values detected: ${blacklistedHits.map((h) => `${h.teamId}(${h.hits.map((x) => x.value).join(',')})`).join('; ')}`;
            res.setHeader('X-Validation-Warning', warnMsg);
            console.warn(`[admin config] ${warnMsg}`);
          }
        }
      } else {
        // No PAT: static grep for blacklisted strings in primary component context and warn via header
        const blacklistedHits = collectBlacklistedTeams(teams);
        if (blacklistedHits.length > 0) {
          const warnMsg = `Blacklisted primary component values detected: ${blacklistedHits.map((h) => `${h.teamId}(${h.hits.map((x) => x.value).join(',')})`).join('; ')}`;
          res.setHeader('X-Validation-Warning', warnMsg);
          console.warn(`[admin config] ${warnMsg} — no PAT, saving with warning`);
        }
      }
    }

    const result = configAdminService.saveConfig(effectiveKey, payload);
    return res.json({ success: true, ...result, message: `${result.file} saved.` });
  } catch (error) {
    return sendError(res, error, 'Failed to save config');
  }
});

/**
 * PATCH /api/admin/configs/:key/field — upsert a single dotted field
 * Body: { fieldPath: "rag.redOpenP0", value: 2 }
 */
router.patch('/configs/:key/field', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    const { fieldPath, value } = req.body || {};
    const result = configAdminService.patchField(req.params.key, fieldPath, value);
    return res.json({ success: true, ...result, message: `Field "${fieldPath}" updated.` });
  } catch (error) {
    return sendError(res, error, 'Failed to patch field');
  }
});

/**
 * DELETE /api/admin/configs/:key/field — remove a dotted field
 * Body: { fieldPath: "customFields.myNewField" }
 */
router.delete('/configs/:key/field', validateJiraTokenMiddleware, requireSuperAdmin, (req, res) => {
  try {
    const fieldPath = req.body?.fieldPath || req.query?.fieldPath;
    const result = configAdminService.deleteField(req.params.key, fieldPath);
    return res.json({ success: true, ...result, message: `Field "${fieldPath}" removed.` });
  } catch (error) {
    return sendError(res, error, 'Failed to delete field');
  }
});

module.exports = router;
