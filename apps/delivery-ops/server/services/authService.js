/**
 * Centralized Authorization Service (RBAC)
 *
 * Role model: Super Admin, Admin, Users, Special Users.
 * - Super Admin (superAdminUsers): full access including generic emailer and release setup.
 * - Admin (adminUsers): full operational access except generic emailer and release setup.
 * - Users: view access (reports, KPI view, release versions view).
 * - Special Users: feature-specific access via specialAccess config.
 *
 * Config-driven: superAdminUsers and adminUsers in allowedUsers.json; teams can update as they evolve.
 * Supports legacy allowlists when new role keys are not present.
 */

const fs = require('fs');
const path = require('path');
const { getEmailSuffix } = require('../utils/organizationConfig');
const { ALLOWED_USERS_PATH, loadTeamBoardConfig } = require('../utils/teamConfig');

/** Normalize username/email to username format (avoids circular dependency on userService) */
function normalizeToUsername(input) {
  if (!input) return null;
  const trimmed = String(input).trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed.split('@')[0];
  return trimmed;
}

/** Load config with optional cache bust for dev — honours ALLOWED_USERS_PATH */
function getConfig() {
  const configPath = ALLOWED_USERS_PATH;
  const defaultPath = path.join(__dirname, '../config/allowedUsers.json');
  try {
    if (configPath === defaultPath) {
      delete require.cache[require.resolve(configPath)];
      return require(configPath);
    }
    const raw = fs.readFileSync(configPath, 'utf8');
    return raw && raw.trim() ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

/** Check if user is in list (normalized comparison) */
function isInList(username, list) {
  if (!username || !Array.isArray(list)) return false;
  const normalized = normalizeToUsername(username);
  return list.some((u) => normalizeToUsername(u) === normalized);
}

/**
 * Get super admin list (Super Admin only). Empty if not using new role model.
 */
function getSuperAdminUsers(config) {
  if (!config.superAdminUsers || !Array.isArray(config.superAdminUsers)) return [];
  return config.superAdminUsers.map((u) => normalizeToUsername(u)).filter(Boolean);
}

/**
 * Get effective admin list: Super Admin + Admin (both tiers get "admin" permissions).
 * Legacy fallback: if new role keys not present, use legacy most-restrictive list.
 */
function getAdminUsers(config) {
  const superList = getSuperAdminUsers(config);
  const adminList = config.adminUsers && Array.isArray(config.adminUsers)
    ? config.adminUsers.map((u) => normalizeToUsername(u)).filter(Boolean)
    : [];
  if (superList.length > 0 || adminList.length > 0) {
    return [...new Set([...superList, ...adminList])];
  }
  const legacy = config.genericEmailerAllowedUsers || config.releaseSetupAllowedUsers || [];
  return (Array.isArray(legacy) ? legacy : []).map((u) => normalizeToUsername(u)).filter(Boolean);
}

/**
 * Get effective allowlist for a feature from specialAccess or legacy key
 */
function getAllowlist(config, legacyKey, specialKey) {
  const special = config.specialAccess && config.specialAccess[specialKey];
  if (Array.isArray(special) && special.length > 0) {
    return special.map((u) => normalizeToUsername(u)).filter(Boolean);
  }
  const legacy = config[legacyKey];
  if (Array.isArray(legacy)) {
    return legacy.map((u) => normalizeToUsername(u)).filter(Boolean);
  }
  return [];
}

/**
 * Check user role and special access.
 * Super Admin = superAdminUsers only. Admin = superAdminUsers OR adminUsers (both get admin permissions).
 * @param {string} username - Username or email
 * @returns {{ isSuperAdmin: boolean, isAdmin: boolean, isUser: boolean, normalizedUsername: string|null, specialAccess: object }}
 */
function checkUserRole(username) {
  const config = getConfig();
  const normalizedUsername = normalizeToUsername(username);
  const isUser = !!normalizedUsername;

  const superAdminList = getSuperAdminUsers(config);
  const adminList = getAdminUsers(config);
  const isSuperAdmin = isUser && superAdminList.includes(normalizedUsername);
  const isAdmin = isUser && adminList.includes(normalizedUsername);

  const specialAccess = {
    sprintReport: isInList(username, getAllowlist(config, 'sprintReportAllowedUsers', 'sprintReportOnly')),
    kpiEdit: isInList(username, getAllowlist(config, 'kpiTabAllowedUsers', 'kpiEditOnly')),
    emailSend: isInList(username, getAllowlist(config, 'releaseVersionsEmailSenders', 'emailSendOnly')),
    releaseSetup: isInList(username, getAllowlist(config, 'releaseSetupAllowedUsers', 'releaseSetupOnly')),
    releaseConfig: isInList(username, getAllowlist(config, 'releaseConfigAllowedUsers', 'releaseConfigOnly')),
    emailHistory: isInList(username, getAllowlist(config, 'emailHistoryAllowedUsers', 'emailHistoryOnly')),
    genericEmailer: isInList(username, getAllowlist(config, 'genericEmailerAllowedUsers', 'genericEmailerOnly'))
  };

  return {
    isSuperAdmin,
    isAdmin,
    isUser,
    normalizedUsername,
    specialAccess
  };
}

/**
 * Get environment-based access mode for a feature.
 * @param {string} feature - One of: releaseVersions, sprintReport, releaseVersionsEmail
 * @returns {'all'|'allowlist'|'none'}
 */
function getEnvironmentAccess(feature) {
  const envKey =
    feature === 'releaseVersions'
      ? 'RELEASE_VERSIONS_PAGE_ACCESS'
      : feature === 'sprintReport'
        ? 'SPRINT_REPORT_PAGE_ACCESS'
        : feature === 'releaseVersionsEmail'
          ? 'RELEASE_VERSIONS_EMAIL_ACCESS'
          : null;
  if (!envKey) return 'allowlist';
  const raw = (process.env[envKey] || '').toLowerCase().trim();
  // SEC-1 default-deny: for email sends missing/empty env must deny (not 'all')
  if (!raw) return feature === 'releaseVersionsEmail' ? 'none' : 'all';
  if (raw === 'none' || raw === 'allowlist' || raw === 'all') return raw;
  return 'allowlist';
}

/**
 * Per-team allowlist helpers for SEC-1 default-deny.
 * Teams store emailSenders[] and aiUsers[]; empty → only admins.
 */
function getTeamEmailSenders(teamId) {
  if (!teamId) return null;
  try {
    const cfg = loadTeamBoardConfig();
    const team = (cfg.teams || []).find(t => String(t.id || '').toLowerCase() === String(teamId || '').toLowerCase());
    if (!team) return null;
    const list = team.emailSenders || team.email_senders || team.senders;
    return Array.isArray(list) ? list.map(u => normalizeToUsername(u)).filter(Boolean) : [];
  } catch { return null; }
}
function getTeamAiUsers(teamId) {
  if (!teamId) return null;
  try {
    const cfg = loadTeamBoardConfig();
    const team = (cfg.teams || []).find(t => String(t.id || '').toLowerCase() === String(teamId || '').toLowerCase());
    if (!team) return null;
    const list = team.aiUsers || team.ai_users || team.crystalBallUsers;
    return Array.isArray(list) ? list.map(u => normalizeToUsername(u)).filter(Boolean) : [];
  } catch { return null; }
}
function isTeamListNonEmpty(list) { return Array.isArray(list) && list.length > 0; }
function isUserInAnyTeamEmailList(username) {
  try {
    const cfg = loadTeamBoardConfig();
    const n = normalizeToUsername(username);
    for (const t of (cfg.teams || [])) {
      const list = t.emailSenders || t.email_senders;
      if (Array.isArray(list) && list.some(u => normalizeToUsername(u) === n)) return true;
    }
  } catch {}
  return false;
}
function isUserInAnyTeamAiList(username) {
  try {
    const cfg = loadTeamBoardConfig();
    const n = normalizeToUsername(username);
    for (const t of (cfg.teams || [])) {
      const list = t.aiUsers || t.ai_users;
      if (Array.isArray(list) && list.some(u => normalizeToUsername(u) === n)) return true;
    }
  } catch {}
  return false;
}
function checkEmailSendAccess(username, teamId) {
  const role = checkUserRole(username);
  if (role.isAdmin) return true;
  const n = normalizeToUsername(username);
  if (!n) return false;
  if (teamId) {
    const list = getTeamEmailSenders(teamId);
    if (list === null) {
      // unknown team → fall back to global allowlist (migration compat) then deny
      const cfg = getConfig();
      const global = (cfg.releaseVersionsEmailSenders || []).map(u => normalizeToUsername(u)).filter(Boolean);
      if (isTeamListNonEmpty(global)) return global.includes(n);
      return false;
    }
    if (!isTeamListNonEmpty(list)) return false; // empty → only admins
    return list.includes(n);
  }
  // No teamId: allow if user is in ANY team's list (covers generic sender without team scope)
  if (isUserInAnyTeamEmailList(username)) return true;
  // Migration compat: check global releaseVersionsEmailSenders if no per-team grants exist
  const cfg = getConfig();
  const global = (cfg.releaseVersionsEmailSenders || []).map(u => normalizeToUsername(u)).filter(Boolean);
  if (isTeamListNonEmpty(global)) return global.includes(n);
  return false;
}
function checkAiAccess(username, teamId) {
  const role = checkUserRole(username);
  if (role.isAdmin) return true;
  const n = normalizeToUsername(username);
  if (!n) return false;
  if (teamId) {
    const list = getTeamAiUsers(teamId);
    if (list === null) {
      // unknown team → deny unless global fallback (none for AI)
      return isUserInAnyTeamAiList(username);
    }
    if (!isTeamListNonEmpty(list)) return false;
    return list.includes(n);
  }
  return isUserInAnyTeamAiList(username);
}

/**
 * Check if user is a team-management admin for a specific team.
 * Super admins always pass. Otherwise the user must be listed in productAdminUsers[teamId].
 * A missing key or missing teamId denies by default (unlike KPI which opens).
 */
function checkTeamManagementAdmin(username, teamId) {
  const config = getConfig();
  const role = checkUserRole(username);
  if (role.isSuperAdmin) return true;
  if (!teamId) return false;
  const map = config.productAdminUsers || {};
  const list = map[teamId];
  if (!Array.isArray(list)) return false;
  return isInList(username, list);
}

/**
 * Check if user can perform KPI admin for a team (edit/delete/reorder).
 */
function checkKpiAdminForTeam(username, teamId) {
  const config = getConfig();
  const role = checkUserRole(username);
  if (role.isAdmin) return true;
  const adminMap = config.kpiAdminUsers || {};
  const teamAdmins = adminMap[teamId];
  if (!Array.isArray(teamAdmins)) return true;
  return isInList(username, teamAdmins);
}

/**
 * Check feature access. Single source of truth for all authorization.
 *
 * @param {string} username - Username or email
 * @param {string} feature - releaseVersions | releaseVersionsEmail | sprintReport | kpiView | kpiEdit | kpiAdmin | teamAdmin | emailHistory | genericEmailer | releaseSetup | releaseConfig | config
 * @param {{ teamId?: string }} options - Optional; teamId for kpiAdmin/teamAdmin
 * @returns {{ authorized: boolean, normalizedUsername: string|null, error?: string, userEmail?: string }}
 */
function checkFeatureAccess(username, feature, options = {}) {
  const role = checkUserRole(username);
  const normalizedUsername = role.normalizedUsername;

  if (!normalizedUsername) {
    const error =
      feature === 'releaseVersions'
        ? 'Username is required for authorization check. Please provide your Nutanix username (e.g., namratha.singh).'
        : 'Username is required.';
    return { authorized: false, normalizedUsername: null, error };
  }

  const userEmail = `${normalizedUsername}${getEmailSuffix()}`;

  switch (feature) {
    case 'releaseVersions': {
      const mode = getEnvironmentAccess('releaseVersions');
      if (mode === 'none') {
        return { authorized: false, normalizedUsername, error: 'Access to Release Versions is currently disabled.' };
      }
      if (mode === 'all') {
        return { authorized: true, normalizedUsername, userEmail };
      }
      const config = getConfig();
      const allowlist = config.allowedUsers || [];
      const allowed = Array.isArray(allowlist) ? allowlist.map((u) => normalizeToUsername(u)) : [];
      const authorized = role.isAdmin || allowed.includes(normalizedUsername);
      return {
        authorized,
        normalizedUsername,
        userEmail,
        error: authorized ? undefined : 'Access denied. You are not authorized to access this endpoint.'
      };
    }

    case 'releaseVersionsEmail': {
      const teamId = options.teamId || options.productId;
      // SEC-1 strict: isAdmin OR per-team emailSenders (empty→admins only); ignore RELEASE_VERSIONS_EMAIL_ACCESS env
      const authorized = checkEmailSendAccess(username, teamId);
      return {
        authorized,
        normalizedUsername,
        userEmail: authorized ? userEmail : undefined,
        error: authorized ? undefined : 'You are not authorized to send release version emails.'
      };
    }
    case 'emailSend': {
      const teamId = options.teamId || options.productId;
      const authorized = checkEmailSendAccess(username, teamId);
      return {
        authorized,
        normalizedUsername,
        userEmail: authorized ? userEmail : undefined,
        error: authorized ? undefined : 'You are not authorized to send emails for this team.'
      };
    }
    case 'aiAccess': {
      const teamId = options.teamId || options.productId;
      const authorized = checkAiAccess(username, teamId);
      return {
        authorized,
        normalizedUsername,
        userEmail: authorized ? userEmail : undefined,
        error: authorized ? undefined : 'You are not authorized to use AI for this team.'
      };
    }

    case 'sprintReport': {
      const mode = getEnvironmentAccess('sprintReport');
      if (mode === 'none') {
        return { authorized: false, normalizedUsername, error: 'Access to Sprint Report is currently disabled.' };
      }
      if (mode === 'all') {
        return { authorized: true, normalizedUsername };
      }
      const canAccess = role.isAdmin || role.specialAccess.sprintReport;
      return {
        authorized: canAccess,
        normalizedUsername,
        error: canAccess ? undefined : 'Not authorized for Sprint Report'
      };
    }

    case 'kpiView':
      return { authorized: role.isUser, normalizedUsername };

    case 'kpiEdit':
      return {
        authorized: role.isAdmin || role.specialAccess.kpiEdit,
        normalizedUsername,
        error: (role.isAdmin || role.specialAccess.kpiEdit) ? undefined : 'Not authorized to edit KPIs.'
      };

    case 'kpiAdmin': {
      const canAdmin = options.teamId
        ? checkKpiAdminForTeam(username, options.teamId)
        : role.isAdmin || role.specialAccess.kpiEdit;
      return {
        authorized: canAdmin,
        normalizedUsername,
        error: canAdmin ? undefined : 'You do not have admin permissions for this team.'
      };
    }

    case 'teamAdminStrict': {
      // Named admins of the team (kpiAdminUsers[teamId]) or super admins; no list means no team admins.
      const config = getConfig();
      const teamAdmins = (config.kpiAdminUsers || {})[options.teamId];
      const authorized = role.isSuperAdmin || (Array.isArray(teamAdmins) && isInList(username, teamAdmins));
      return {
        authorized,
        normalizedUsername,
        userEmail,
        error: authorized ? undefined : 'Only admins of this team can do this.'
      };
    }

    case 'emailHistory':
      return {
        authorized: role.isAdmin || role.specialAccess.emailHistory || role.isUser,
        normalizedUsername,
        error: (role.isAdmin || role.specialAccess.emailHistory || role.isUser) ? undefined : 'You are not allowed to access email history.'
      };
    case 'emailHistoryStrict': {
      const config = getConfig();
      const allowed = getAllowlist(config, 'emailHistoryAllowedUsers', 'emailHistoryOnly');
      const authorized = role.isAdmin || (allowed.length > 0 && isInList(username, allowed));
      return {
        authorized,
        normalizedUsername,
        error: authorized ? undefined : 'You are not allowed to access email history.'
      };
    }

    case 'genericEmailer':
      return {
        authorized: role.isSuperAdmin || role.specialAccess.genericEmailer,
        normalizedUsername,
        error: (role.isSuperAdmin || role.specialAccess.genericEmailer) ? undefined : 'Not authorized to use Generic Emailer.'
      };

    case 'releaseSetup':
      return {
        authorized: role.isSuperAdmin || role.specialAccess.releaseSetup,
        normalizedUsername,
        error: (role.isSuperAdmin || role.specialAccess.releaseSetup) ? undefined : 'Not authorized for Release Setup.'
      };

    case 'releaseConfig':
      return {
        authorized: role.isSuperAdmin || role.specialAccess.releaseConfig,
        normalizedUsername,
        error: (role.isSuperAdmin || role.specialAccess.releaseConfig) ? undefined : 'Not authorized for Release Config.'
      };

    case 'config':
      return { 
        authorized: role.isSuperAdmin, 
        normalizedUsername,
        error: role.isSuperAdmin ? undefined : 'Only super administrators can access team management features.'
      };

    case 'teamAdmin': {
      const authorized = checkTeamManagementAdmin(username, options.teamId);
      return {
        authorized,
        normalizedUsername,
        error: authorized ? undefined : 'You are not an admin for this product.'
      };
    }

    case 'dateMover': {
      // D30: RM + TPM only. Until proper role tags exist in the config,
      // map to an explicit allowlist `dateMoverAllowedUsers` plus
      // superadmins. Falls open for admins so the system isn't unusable
      // during initial rollout.
      const config = getConfig();
      const allowed = getAllowlist(config, 'dateMoverAllowedUsers', 'dateMoverOnly');
      const authorized =
        role.isSuperAdmin ||
        role.isAdmin ||
        role.specialAccess.dateMover ||
        (allowed.length > 0 && isInList(username, allowed));
      return {
        authorized,
        normalizedUsername,
        userEmail,
        error: authorized
          ? undefined
          : 'Only Release Managers and TPMs can move gate dates. Contact an admin to be added.'
      };
    }

    case 'execAudience': {
      // "What ails the team" auto page briefing — execAudienceUsers allowlist only
      // (not default-on). Super Admin always allowed.
      const config = getConfig();
      const allowed = getAllowlist(config, 'execAudienceUsers', 'execAudienceOnly');
      const authorized =
        role.isSuperAdmin ||
        (allowed.length > 0 && isInList(username, allowed));
      return {
        authorized,
        normalizedUsername,
        userEmail,
        error: authorized
          ? undefined
          : 'Executive page briefing is limited to the exec audience allowlist.',
      };
    }

    default:
      return { authorized: false, normalizedUsername, error: 'Unknown feature.' };
  }
}

/**
 * Get permissions for the current user (for /api/config/allowed-users when protected).
 * Returns only what the client needs to show/hide UI; does not expose full config.
 */
function getUserPermissions(username) {
  const role = checkUserRole(username);
  const config = getConfig();

  const releaseVersionsAccess = getEnvironmentAccess('releaseVersions');
  const sprintReportAccess = getEnvironmentAccess('sprintReport');

  const allowedUsers = (config.allowedUsers || []).map((u) => normalizeToUsername(u)).filter(Boolean);
  const sprintReportAllowedUsers = getAllowlist(config, 'sprintReportAllowedUsers', 'sprintReportOnly');
  const kpiTabAllowedUsers = getAllowlist(config, 'kpiTabAllowedUsers', 'kpiEditOnly');
  const emailHistoryAllowedUsers = getAllowlist(config, 'emailHistoryAllowedUsers', 'emailHistoryOnly');
  const genericEmailerAllowedUsers = getAllowlist(config, 'genericEmailerAllowedUsers', 'genericEmailerOnly');
  const releaseSetupAllowedUsers = getAllowlist(config, 'releaseSetupAllowedUsers', 'releaseSetupOnly');
  const releaseConfigAllowedUsers = getAllowlist(config, 'releaseConfigAllowedUsers', 'releaseConfigOnly');
  const releaseVersionsEmailSenders = getAllowlist(config, 'releaseVersionsEmailSenders', 'emailSendOnly');
  const kpiAdminUsers = config.kpiAdminUsers || {};

  return {
    username: role.normalizedUsername,
    isSuperAdmin: role.isSuperAdmin,
    isAdmin: role.isAdmin,
    allowedUsers,
    releaseVersionsEmailSenders,
    emailHistoryAllowedUsers,
    kpiTabAllowedUsers,
    genericEmailerAllowedUsers,
    releaseSetupAllowedUsers,
    releaseConfigAllowedUsers,
    sprintReportAllowedUsers,
    kpiAdminUsers,
    releaseVersionsPageAccess: releaseVersionsAccess,
    sprintReportPageAccess: sprintReportAccess
  };
}

module.exports = {
  normalizeToUsername,
  getConfig,
  checkUserRole,
  getEnvironmentAccess,
  checkFeatureAccess,
  checkKpiAdminForTeam,
  checkTeamManagementAdmin,
  getUserPermissions,
  isInList,
  getAdminUsers,
  getSuperAdminUsers,
  getAllowlist,
  checkEmailSendAccess,
  checkAiAccess,
  getTeamEmailSenders,
  getTeamAiUsers
};
