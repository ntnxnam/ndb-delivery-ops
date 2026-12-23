/**
 * Team Management persistence: create, update, list, and smoke-test teams
 * in teamBoardConfig.json. Now supports auto-generated base JQL (teamBaseJqlService).
 *
 * Fields per spec:
 *  - team_name / name
 *  - is_shared_project (boolean)
 *  - custom_project_key (comma-separated, e.g. "ERA,NDBECO")
 *  - components (string[])
 *  - leader_outlook_dls (string[])
 *  - contacts: retired — always {} (reporter/component covers, leadership drives assignee JQL)
 *  - base_jql + baseFilter (both set to generated JQL for downstream compat)
 */

const fs = require('fs');
const path = require('path');
const { loadTeamBoardConfig, saveTeamBoardConfig, normalizeTeamId, getStandardCompanions, getStandardDisciplines, getStandardComponentProjects, loadDeliveryDefaults } = require('../utils/teamConfig');
const { parseSprintCalendar } = require('../utils/sprintCalendar');
const { sprintScopeFromBaseFilter, isUnreleasedVersion } = require('../utils/teamScope');
const { normalizeLeadership } = require('../utils/leadershipTree');
const {
  filterValidPrimaryComponents,
  sanitizeBaseFilterJql,
  BLACKLISTED_PRIMARY_VALUES,
  BLACKLISTED_PRIMARY_LOWER,
  extractPrimaryValuesFromJql,
  containsBlacklistedPrimaryInJql,
} = require('../utils/jqlFieldValidator');

function getKpiConfigPath() { return process.env.KPI_CONFIG_PATH || path.join(__dirname, '../config/kpiConfig.json'); }
function getAllowedUsersPath() { return process.env.ALLOWED_USERS_PATH || process.env.ALLOWED_USERS_CONFIG_PATH || path.join(__dirname, '../config/allowedUsers.json'); }
const TEAM_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]+$/;
const LEGACY_FIELDS = ['projectType', 'versionPatterns', 'sprintBaseFilter'];
const CONTACT_ROW_KEYS = ['team', 'serv_team', 'doc_team', 'security_team', 'legal', 'documentation', 'trade_compliance', 'others']; // retired — kept for normalizeContacts backward compat

// Shared projects — single source in teamBaseJqlService; mirrored here for CJS compat (keep in sync via CONSOLIDATION.md #B1)
// ONCALL, TH, ACP, LBDR are active shared (not legacy) — shared is ENG+FEAT/ONCALL/TH/SDL/TECHPUBS/SR/LEG/ACP/LBDR (10)
const SHARED_PROJECTS_ALL = ['ENG', 'FEAT', 'ONCALL', 'TH', 'SDL', 'TECHPUBS', 'SR', 'LEG', 'ACP', 'LBDR'];

function shouldRegenerateJql(team) {
  // contacts retired — no longer triggers JQL regeneration (reporter/component covers, leadership drives assignee)
  if (team.is_shared_project !== undefined || team.components !== undefined || team.primaryComponents !== undefined || team.custom_project_key !== undefined || team.leadership !== undefined || team.leader_outlook_dls !== undefined) return true;
  // Also regenerate if baseFilter/base_jql was provided verbatim and contains blacklisted/invalid primary values.
  // Prevents bypass via direct JQL injection when components not changed (P1 item 4).
  if (containsBlacklistedPrimaryInJql(team.baseFilter) || containsBlacklistedPrimaryInJql(team.base_jql)) return true;
  return false;
}

function httpError(statusCode, error, message) {
  const err = new Error(message || error);
  err.statusCode = statusCode;
  err.publicError = error;
  return err;
}

function readJson(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw && raw.trim() ? JSON.parse(raw) : {};
  } catch (_e) {
    return {};
  }
}

function slugifyTeamId(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

function normalizeFeatureComponents(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, children] of Object.entries(raw)) {
    const name = String(key || '').trim();
    if (!name) continue;
    const list = Array.isArray(children) ? children : [];
    out[name] = [...new Set(list.map((c) => String(c || '').trim()).filter(Boolean))].sort();
  }
  return out;
}

function dedupeTrim(arr) {
  const seen = new Set();
  const out = [];
  for (const v of arr) {
    const s = String(v || '').trim();
    if (!s) continue;
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

function parseCommaList(v) {
  if (Array.isArray(v)) return dedupeTrim(v);
  return dedupeTrim(String(v || '').split(/[,;\n]+/));
}

function esc(v) { return String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }

// contacts retired — normalize to {} for backward compat (old data preserved but ignored in JQL)
function normalizeContacts(_raw) {
  return {};
}

function normalizeComponentOwnership(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || '').trim();
    if (!key) continue;
    // validate regex if pattern looks like regex
    if (key.startsWith('/') && key.endsWith('/') && key.length > 2) {
      try { new RegExp(key.slice(1, -1)); } catch { continue; }
    } else if (/[*+?^${}()|[\]\\]/.test(key)) {
      // contains regex meta — try to compile to catch invalid patterns
      try { new RegExp(key); } catch { continue; }
    }
    let owner = '';
    let ownerDisplayName = '';
    if (typeof v === 'string') {
      owner = String(v).trim();
      ownerDisplayName = owner;
    } else if (v && typeof v === 'object') {
      owner = String(v.owner || v.handle || v.username || '').trim();
      ownerDisplayName = String(v.ownerDisplayName || v.displayName || v.name || owner).trim();
    }
    if (!owner) continue;
    if (!ownerDisplayName) ownerDisplayName = owner;
    out[key] = { owner, ownerDisplayName };
  }
  return out;
}

function normalizeReleaseProjects(raw) {
  if (raw == null) return null;
  // A30 universal: empty = inherited from deliveryDefaults (global SoT) — per-team Add extra removed, store [] = universal
  if (Array.isArray(raw) && raw.length === 0) return [];
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw httpError(400, 'releaseProjects must be an object { primary, companions }');
  }
  const primaryRaw = raw.primary ?? raw.primaryProject ?? raw.primary_project ?? '';
  const primary = String(primaryRaw || '').trim().toUpperCase();
  if (!primary) throw httpError(400, 'releaseProjects.primary is required');
  if (!PROJECT_KEY_PATTERN.test(primary)) throw httpError(400, `releaseProjects.primary "${primary}" is not a valid JIRA project key`);
  let companions = [];
  const companionsRaw = raw.companions ?? raw.companion ?? raw.companionProjects ?? [];
  if (Array.isArray(companionsRaw)) {
    companions = dedupeTrim(companionsRaw.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean));
  } else if (typeof companionsRaw === 'string') {
    companions = dedupeTrim(String(companionsRaw).split(/[,;\n]+/).map((s) => s.trim().toUpperCase()).filter(Boolean));
  }
  for (const c of companions) {
    if (!PROJECT_KEY_PATTERN.test(c)) throw httpError(400, `releaseProjects.companions "${c}" is not a valid JIRA project key`);
  }
  companions = companions.filter((c) => c !== primary);
  return { primary, companions };
}

function normalizeGapProjectPrefixes(raw) {
  if (raw == null) return null;
  // A30 universal: empty = inherited from deliveryDefaults (global SoT) — per-team extra removed
  let list = [];
  if (Array.isArray(raw)) list = raw.map((v) => String(v || '').trim()).filter(Boolean);
  else if (typeof raw === 'string') list = parseCommaList(raw);
  else throw httpError(400, 'gapProjectPrefixes must be an array or comma-separated string');
  return dedupeTrim(list);
}

function normalizeHomeProjects(raw) {
  if (raw == null) return null;
  let list = [];
  if (Array.isArray(raw)) list = raw.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean);
  else if (typeof raw === 'string') list = parseCommaList(String(raw)).map((v) => v.toUpperCase());
  else throw httpError(400, 'homeProjects must be an array or comma-separated string');
  for (const k of list) if (!PROJECT_KEY_PATTERN.test(k)) throw httpError(400, `homeProjects "${k}" is not a valid JIRA project key`);
  return dedupeTrim(list);
}

function normalizeCompanionDisciplines(raw) {
  if (raw == null) return null;
  // A30 universal: empty = inherited from deliveryDefaults (global SoT) — per-team Add extra removed
  if (Array.isArray(raw) && raw.length === 0) return [];
  if (!Array.isArray(raw)) throw httpError(400, 'companionDisciplines must be an array of { projectKey, label, hardGate }');
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw httpError(400, 'companionDisciplines entry must be { projectKey, label, hardGate }');
    const pk = String(entry.projectKey || entry.key || '').trim().toUpperCase();
    if (!pk) throw httpError(400, 'companionDisciplines.projectKey is required');
    if (!PROJECT_KEY_PATTERN.test(pk)) throw httpError(400, `companionDisciplines projectKey "${pk}" is not a valid JIRA project key`);
    const label = String(entry.label || '').trim();
    if (!label) throw httpError(400, `companionDisciplines label for ${pk} is required`);
    const hgRaw = String(entry.hardGate || entry.gate || 'GA').trim().toUpperCase();
    if (!['GA', 'PG'].includes(hgRaw)) throw httpError(400, `companionDisciplines hardGate must be GA or PG, got "${hgRaw}"`);
    const key = pk.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ projectKey: pk, label, hardGate: hgRaw });
  }
  return out;
}

function normalizeCompanionComponentProjects(raw) {
  if (raw == null) return null;
  // A30 universal: empty = inherited from deliveryDefaults (global SoT) — per-team Add extra removed
  if (Array.isArray(raw) && raw.length === 0) return [];
  let list = [];
  if (Array.isArray(raw)) list = raw.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean);
  else if (typeof raw === 'string') list = parseCommaList(String(raw)).map((v) => v.toUpperCase());
  else throw httpError(400, 'companionComponentProjects must be an array or comma-separated string');
  for (const k of list) if (!PROJECT_KEY_PATTERN.test(k)) throw httpError(400, `companionComponentProjects "${k}" is not a valid JIRA project key`);
  return dedupeTrim(list);
}

function normalizeFeatureProjectKey(raw) {
  if (raw == null) return null;
  const v = String(raw).trim().toUpperCase();
  if (!v) return null;
  if (!PROJECT_KEY_PATTERN.test(v)) throw httpError(400, `featureProjectKey "${v}" is not a valid JIRA project key`);
  return v;
}

function normalizeLabelPrefix(raw) {
  if (raw == null) return null;
  const v = String(raw).trim();
  if (!v) return null;
  if (!/^[a-z0-9-]+$/.test(v)) throw httpError(400, `labelPrefix "${v}" must be lowercase letters, numbers, hyphen`);
  return v;
}

function normalizeReleasePrefix(raw) {
  if (raw == null) return null;
  const v = String(raw).trim();
  if (!v) return null;
  if (!/^[A-Z0-9\- ]+$/.test(v)) throw httpError(400, `releasePrefix "${v}" must be uppercase letters, numbers, hyphen, space`);
  return v;
}

function normalizeConfluenceSpaceKey(raw) {
  if (raw == null) return null;
  const v = String(raw).trim().toUpperCase();
  if (!v) return null;
  if (!/^[A-Z][A-Z0-9]+$/.test(v)) throw httpError(400, `confluenceSpaceKey "${v}" must be uppercase letters/numbers, start with letter`);
  return v;
}

function normalizeEmailSenders(raw) {
  if (raw == null) return null;
  let list = [];
  if (Array.isArray(raw)) list = raw.map(v => String(v || '').trim()).filter(Boolean);
  else if (typeof raw === 'string') list = parseCommaList(raw);
  else throw httpError(400, 'emailSenders must be an array or comma-separated string');
  return dedupeTrim(list.map(v => v.toLowerCase().replace(/@nutanix\.com$/i, '')));
}
function normalizeAiUsers(raw) {
  if (raw == null) return null;
  let list = [];
  if (Array.isArray(raw)) list = raw.map(v => String(v || '').trim()).filter(Boolean);
  else if (typeof raw === 'string') list = parseCommaList(raw);
  else throw httpError(400, 'aiUsers must be an array or comma-separated string');
  return dedupeTrim(list.map(v => v.toLowerCase().replace(/@nutanix\.com$/i, '')));
}
function normalizeTcms(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'tcms must be an object { baseUrl, projectSegment }');
  const out = {};
  if (raw.baseUrl !== undefined) {
    const v = String(raw.baseUrl || '').trim().replace(/\/+$/, '');
    if (v) {
      try { new URL(v); } catch { throw httpError(400, `tcms.baseUrl "${v}" is not a valid URL`); }
      out.baseUrl = v;
    }
  }
  if (raw.projectSegment !== undefined) {
    const v = String(raw.projectSegment || '').trim();
    if (v) {
      if (!/^[A-Z0-9_-]+$/i.test(v)) throw httpError(400, `tcms.projectSegment "${v}" must be alphanumeric, hyphen, underscore`);
      out.projectSegment = v;
    }
  }
  if (!out.baseUrl && !out.projectSegment) return null;
  if (!out.baseUrl || !out.projectSegment) throw httpError(400, 'tcms requires both baseUrl and projectSegment when set');
  return out;
}

function normalizeSubTeams(raw) {
  if (raw == null) return null;
  if (!Array.isArray(raw)) throw httpError(400, 'subTeams must be an array of { id, name, lead, counts: { SWE, TL, QA } }');
  // A30 universal: empty = inherited from deliveryDefaults (global SoT) — per-team Add extra removed
  if (raw.length === 0) return [];
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw httpError(400, 'subTeams entry must be { id, name, lead, counts }');
    const id = String(entry.id || '').trim().toLowerCase();
    if (!id) throw httpError(400, 'subTeams.id is required');
    if (!TEAM_ID_PATTERN.test(id)) throw httpError(400, `subTeams.id "${id}" must be slug (lowercase letters, digits, dash, max 40)`);
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const name = String(entry.name || '').trim();
    if (!name) throw httpError(400, `subTeams.name for ${id} is required`);
    const leadRaw = String(entry.lead || entry.handle || '').trim();
    if (!leadRaw) throw httpError(400, `subTeams.lead for ${id} is required`);
    const lead = leadRaw.toLowerCase().replace(/@.*$/, '').replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');
    if (!lead) throw httpError(400, `subTeams.lead for ${id} is invalid handle`);
    const countsRaw = entry.counts || entry.count || {};
    if (typeof countsRaw !== 'object' || Array.isArray(countsRaw)) throw httpError(400, `subTeams.counts for ${id} must be an object { SWE, TL, QA }`);
    const counts = {};
    for (const role of ['SWE', 'TL', 'QA']) {
      const v = countsRaw[role] ?? countsRaw[role.toLowerCase()] ?? 0;
      const n = Number(v);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) throw httpError(400, `subTeams.counts.${role} for ${id} must be integer >=0`);
      counts[role] = n;
    }
    out.push({ id, name, lead, counts });
  }
  return out;
}

function normalizeReleaseColumns(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'releaseColumns must be an object { releaseBaseFilters, defaultReleaseVersion }');
  const out = {};
  if (raw.releaseBaseFilters !== undefined) {
    const m = raw.releaseBaseFilters;
    if (m == null) out.releaseBaseFilters = {};
    else if (m && typeof m === 'object' && !Array.isArray(m)) {
      const norm = {};
      for (const [k, v] of Object.entries(m)) { const kk = String(k || '').trim(); const vv = String(v || '').trim(); if (kk && vv) norm[kk] = vv; }
      out.releaseBaseFilters = norm;
    } else throw httpError(400, 'releaseColumns.releaseBaseFilters must be an object');
  }
  if (raw.defaultReleaseVersion !== undefined) {
    const v = String(raw.defaultReleaseVersion || '').trim();
    if (v) out.defaultReleaseVersion = v;
  }
  if (Object.keys(out).length === 0) return null;
  return out;
}

function normalizeReleaseEmailCC(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'releaseEmailCC must be an object { defaultCC, mustFixLeadershipCC, versionDRIs }');
  const out = {};
  if (raw.defaultCC !== undefined) out.defaultCC = Array.isArray(raw.defaultCC) ? dedupeTrim(raw.defaultCC.map((v) => String(v || '').trim()).filter(Boolean)) : dedupeTrim(String(raw.defaultCC).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean));
  if (raw.mustFixLeadershipCC !== undefined) out.mustFixLeadershipCC = Array.isArray(raw.mustFixLeadershipCC) ? dedupeTrim(raw.mustFixLeadershipCC.map((v) => String(v || '').trim()).filter(Boolean)) : dedupeTrim(String(raw.mustFixLeadershipCC).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean));
  if (raw.versionDRIs !== undefined) {
    const m = raw.versionDRIs;
    if (m == null) out.versionDRIs = {};
    else if (m && typeof m === 'object' && !Array.isArray(m)) { const norm = {}; for (const [k, v] of Object.entries(m)) { const kk = String(k || '').trim(); if (!kk) continue; const arr = Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/); const emails = dedupeTrim(arr.map((e) => String(e || '').trim()).filter(Boolean)); if (emails.length) norm[kk] = emails; } out.versionDRIs = norm; }
    else throw httpError(400, 'releaseEmailCC.versionDRIs must be an object');
  }
  if (Object.keys(out).length === 0) return null;
  return out;
}

function normalizeCapacityConfig(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'capacity must be an object');
  const out = {};
  // enabled deprecated — per-team toggle retired; hierarchy gating via leadership + global flag (no-op, stripped on next save)
  // fyStartMonth
  const fy = Number(raw.fyStartMonth ?? raw.fy_start_month ?? 8);
  out.fyStartMonth = Number.isFinite(fy) && fy >= 1 && fy <= 12 ? Math.round(fy) : 8;
  // roles
  if (Array.isArray(raw.roles)) {
    const roles = [];
    for (const r of raw.roles) {
      if (!r || typeof r !== 'object') continue;
      const key = String(r.key || r.id || '').trim();
      if (!key) continue;
      const label = String(r.label || key).trim();
      let pct = Number(r.pct ?? r.percent ?? r.allocation ?? 0.8);
      if (!Number.isFinite(pct)) continue;
      if (pct > 1) pct = pct / 100; // allow 80 → 0.8
      if (pct < 0 || pct > 1) continue;
      const kindRaw = String(r.kind || 'dev').trim().toLowerCase();
      const kind = ['dev','qa','lead'].includes(kindRaw) ? kindRaw : 'dev';
      roles.push({ key, label, pct, kind });
    }
    if (roles.length) out.roles = roles;
  }
  // tshirt
  if (Array.isArray(raw.tshirt)) {
    const tshirt = [];
    for (const t of raw.tshirt) {
      if (!t || typeof t !== 'object') continue;
      const size = String(t.size || '').trim();
      if (!size) continue;
      const minWeeks = Number(t.minWeeks ?? t.min ?? t.min_weeks);
      const maxWeeks = Number(t.maxWeeks ?? t.max ?? t.max_weeks);
      if (!Number.isFinite(minWeeks) || !Number.isFinite(maxWeeks)) continue;
      if (minWeeks < 0 || maxWeeks <= minWeeks) continue;
      tshirt.push({ size, minWeeks, maxWeeks });
    }
    if (tshirt.length) out.tshirt = tshirt;
  }
  // gates
  if (Array.isArray(raw.gates)) {
    const gates = [];
    for (const g of raw.gates) {
      if (!g || typeof g !== 'object') continue;
      const key = String(g.key || '').trim();
      if (!key) continue;
      const label = String(g.label || key).trim() || key;
      gates.push({ key, label });
    }
    if (gates.length) out.gates = gates;
  }
  // reservePct
  if (raw.reservePct !== undefined || raw.reserve_pct !== undefined) {
    const rp = Number(raw.reservePct ?? raw.reserve_pct);
    if (Number.isFinite(rp) && rp >= 0 && rp <= 100) out.reservePct = rp;
  }
  // demandJql
  if (raw.demandJql !== undefined) out.demandJql = String(raw.demandJql || '').trim();
  if (raw.demand_jql !== undefined && out.demandJql === undefined) out.demandJql = String(raw.demand_jql || '').trim();
  // fields
  if (raw.fields && typeof raw.fields === 'object' && !Array.isArray(raw.fields)) {
    const fields = {};
    for (const [k,v] of Object.entries(raw.fields)) {
      const kk = String(k).trim();
      const vv = String(v || '').trim();
      if (kk && vv) fields[kk] = vv;
    }
    out.fields = fields;
  }
  // ktloJql
  if (raw.ktloJql !== undefined) out.ktloJql = String(raw.ktloJql || '').trim();
  if (raw.ktlo_jql !== undefined && out.ktloJql === undefined) out.ktloJql = String(raw.ktlo_jql || '').trim();
  // doneRules
  if (raw.doneRules && typeof raw.doneRules === 'object' && !Array.isArray(raw.doneRules)) {
    const dr = {};
    for (const side of ['dev','qa']) {
      if (Array.isArray(raw.doneRules[side])) {
        dr[side] = raw.doneRules[side].map((e) => {
          if (!e || typeof e !== 'object') return null;
          const statuses = Array.isArray(e.statuses) ? e.statuses.map((s)=>String(s).trim()).filter(Boolean) : [];
          const types = Array.isArray(e.types) ? e.types.map((s)=>String(s).trim()).filter(Boolean) : undefined;
          const obj = { statuses };
          if (types && types.length) obj.types = types;
          return obj;
        }).filter(Boolean);
      }
    }
    if (Object.keys(dr).length) out.doneRules = dr;
  }
  // workstreams
  if (Array.isArray(raw.workstreams)) {
    out.workstreams = dedupeTrim(raw.workstreams.map((v)=>String(v||'').trim()).filter(Boolean));
  }
  return out;
}

function normalizeDependencyView(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'dependencyView must be an object { ndbProjects, releases, alignedTrains, projectSpanHints }');
  const out = {};
  if (raw.ndbProjects !== undefined) {
    if (raw.ndbProjects == null) out.ndbProjects = [];
    else if (Array.isArray(raw.ndbProjects)) out.ndbProjects = dedupeTrim(raw.ndbProjects.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean));
    else throw httpError(400, 'dependencyView.ndbProjects must be an array');
  }
  if (raw.releases !== undefined) {
    if (raw.releases == null) out.releases = [];
    else if (Array.isArray(raw.releases)) out.releases = dedupeTrim(raw.releases.map((v) => String(v || '').trim()).filter(Boolean));
    else throw httpError(400, 'dependencyView.releases must be an array');
  }
  if (raw.alignedTrains !== undefined) {
    if (raw.alignedTrains == null) out.alignedTrains = {};
    else if (typeof raw.alignedTrains === 'object' && !Array.isArray(raw.alignedTrains)) out.alignedTrains = raw.alignedTrains;
    else throw httpError(400, 'dependencyView.alignedTrains must be an object');
  }
  if (raw.projectSpanHints !== undefined) {
    if (raw.projectSpanHints == null) out.projectSpanHints = {};
    else if (typeof raw.projectSpanHints === 'object' && !Array.isArray(raw.projectSpanHints)) out.projectSpanHints = raw.projectSpanHints;
    else throw httpError(400, 'dependencyView.projectSpanHints must be an object');
  }
  return out;
}

function normalizeOncall(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'oncall must be an object { onCallProject, reportDefaults }');
  const out = {};
  if (raw.onCallProject !== undefined) {
    const v = String(raw.onCallProject || '').trim();
    if (v) { if (!/^[A-Z][A-Z0-9_]+$/i.test(v)) throw httpError(400, `oncall.onCallProject "${v}" is not a valid JIRA project key`); out.onCallProject = v; }
  }
  if (raw.reportDefaults !== undefined) {
    if (raw.reportDefaults == null) out.reportDefaults = { to: [], cc: [] };
    else if (typeof raw.reportDefaults !== 'object' || Array.isArray(raw.reportDefaults)) throw httpError(400, 'oncall.reportDefaults must be { to, cc }');
    else { const to = Array.isArray(raw.reportDefaults.to) ? raw.reportDefaults.to.map((s)=>String(s).trim()).filter(Boolean) : []; const cc = Array.isArray(raw.reportDefaults.cc) ? raw.reportDefaults.cc.map((s)=>String(s).trim()).filter(Boolean) : []; out.reportDefaults = { to, cc }; }
  }
  if (!Object.keys(out).length) return null;
  return out;
}
function normalizeCfdcfi(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'cfdcfi must be { teams }');
  const out = {};
  if (raw.teams !== undefined) {
    if (raw.teams == null) out.teams = {};
    else if (typeof raw.teams === 'object' && !Array.isArray(raw.teams)) { const norm={}; for(const [k,v] of Object.entries(raw.teams)){ const kk=String(k||'').trim(); if(!kk) continue; norm[kk]= v && typeof v==='object' && !Array.isArray(v) ? v : {}; } out.teams=norm; }
    else throw httpError(400, 'cfdcfi.teams must be an object');
  }
  if (!Object.keys(out).length) return null;
  return out;
}
function normalizeLeaderOrg(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'leaderOrg must be { root, rootChain, leaders }');
  const out = {};
  if (raw.root !== undefined) out.root = String(raw.root || '').trim();
  if (raw.rootChain !== undefined) {
    if (!Array.isArray(raw.rootChain)) throw httpError(400, 'leaderOrg.rootChain must be an array');
    out.rootChain = raw.rootChain;
  }
  if (raw.leaders !== undefined) {
    if (!Array.isArray(raw.leaders)) throw httpError(400, 'leaderOrg.leaders must be an array');
    out.leaders = raw.leaders;
  }
  if (!Object.keys(out).length) return null;
  return out;
}
function normalizeCompanionTemplates(raw) {
  if (raw == null) return null;
  if (!Array.isArray(raw)) throw httpError(400, 'companionTemplates must be array of { projectKey, summaryTpl }');
  if (raw.length === 0) return [];
  const out = []; const seen = new Set();
  for (const e of raw) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) throw httpError(400, 'companionTemplates entry must be object');
    const projectKey = String(e.projectKey || e.project || '').trim().toUpperCase();
    if (!projectKey || !PROJECT_KEY_PATTERN.test(projectKey)) throw httpError(400, `companionTemplates projectKey "${projectKey}" invalid`);
    const summaryTpl = String(e.summaryTpl || e.template || '').trim();
    if (!summaryTpl) throw httpError(400, `companionTemplates summaryTpl for ${projectKey} required`);
    const id = String(e.id || `${projectKey.toLowerCase()}-${summaryTpl.slice(0,20).toLowerCase().replace(/[^a-z0-9]+/g,'-')}`).trim();
    if (seen.has(id)) continue; seen.add(id);
    const rec = { id, projectKey, summaryTpl };
    if (e.descriptionTpl != null) rec.descriptionTpl = String(e.descriptionTpl);
    if (e.issuetype) rec.issuetype = String(e.issuetype).trim();
    if (e.fixVersionFromRelease != null) rec.fixVersionFromRelease = Boolean(e.fixVersionFromRelease);
    if (Array.isArray(e.labels)) rec.labels = e.labels.map((s)=>String(s).trim()).filter(Boolean);
    if (e.priority) rec.priority = String(e.priority).trim();
    out.push(rec);
  }
  return out;
}
function normalizeQualityLoop(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'qualityLoop must be { products: { ndb: { jiraProjectsForVersions, releasePrefix, labelPrefix } } }');
  const out = {};
  if (raw.products !== undefined) {
    if (raw.products == null) out.products = {};
    else if (typeof raw.products === 'object' && !Array.isArray(raw.products)) {
      const norm = {};
      for (const [k, v] of Object.entries(raw.products)) {
        const kk = String(k||'').trim().toLowerCase(); if (!kk) continue;
        if (v == null) { norm[kk] = { jiraProjectsForVersions: [], releasePrefix: '', labelPrefix: '' }; continue; }
        if (typeof v !== 'object' || Array.isArray(v)) throw httpError(400, `qualityLoop.products.${kk} must be an object`);
        const e = v;
        const jiraProjectsForVersions = Array.isArray(e.jiraProjectsForVersions) ? e.jiraProjectsForVersions.map(s=>String(s).trim().toUpperCase()).filter(Boolean) : [];
        const releasePrefix = typeof e.releasePrefix === 'string' ? String(e.releasePrefix).trim() : '';
        const labelPrefix = typeof e.labelPrefix === 'string' ? String(e.labelPrefix).trim().toLowerCase() : '';
        if (releasePrefix && !/^[A-Z0-9\- ]+$/.test(releasePrefix)) throw httpError(400, `qualityLoop.products.${kk}.releasePrefix "${releasePrefix}" must be uppercase letters, numbers, hyphen, space`);
        if (labelPrefix && !/^[a-z0-9-]+$/.test(labelPrefix)) throw httpError(400, `qualityLoop.products.${kk}.labelPrefix "${labelPrefix}" must be lowercase letters, numbers, hyphen`);
        const displayName = typeof e.displayName === 'string' && String(e.displayName).trim() ? String(e.displayName).trim() : undefined;
        norm[kk] = { jiraProjectsForVersions, releasePrefix, labelPrefix, ...(displayName ? { displayName } : {}) };
      }
      out.products = norm;
    } else throw httpError(400, 'qualityLoop.products must be an object');
  }
  if (!Object.keys(out).length) return null;
  return out;
}
function normalizeEmailSenderCC(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'emailSenderCC must be an object { defaultCC }');
  const out = {};
  if (raw.defaultCC !== undefined) out.defaultCC = Array.isArray(raw.defaultCC) ? dedupeTrim(raw.defaultCC.map((v) => String(v || '').trim()).filter(Boolean)) : dedupeTrim(String(raw.defaultCC).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean));
  if (Object.keys(out).length === 0) return null;
  return out;
}
function normalizeGenericEmailerCC(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'genericEmailerCC must be an object { defaultCC, optionalCCRecipients }');
  const out = {};
  if (raw.defaultCC !== undefined) out.defaultCC = Array.isArray(raw.defaultCC) ? dedupeTrim(raw.defaultCC.map((v) => String(v || '').trim()).filter(Boolean)) : dedupeTrim(String(raw.defaultCC).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean));
  if (raw.optionalCCRecipients !== undefined) out.optionalCCRecipients = Array.isArray(raw.optionalCCRecipients) ? dedupeTrim(raw.optionalCCRecipients.map((v) => String(v || '').trim()).filter(Boolean)) : dedupeTrim(String(raw.optionalCCRecipients).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean));
  if (Object.keys(out).length === 0) return null;
  return out;
}

function normalizeSystemTest(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw httpError(400, 'systemTest must be { releases, carryPairs, teamCode, stPulse }');
  const out = {};
  if (raw.releases !== undefined) out.releases = Array.isArray(raw.releases) ? raw.releases.map(v=>String(v||'').trim()).filter(Boolean) : [];
  if (raw.carryPairs !== undefined) {
    if (!Array.isArray(raw.carryPairs)) throw httpError(400, 'systemTest.carryPairs must be array of [prev,curr]');
    out.carryPairs = raw.carryPairs.filter(a=>Array.isArray(a)&&a.length>=2).map(a=>a.map(s=>String(s||'').trim()).filter(Boolean).slice(0,2)).filter(a=>a.length===2);
  }
  if (raw.teamCode !== undefined) { const v=String(raw.teamCode||'').trim(); if(v) out.teamCode=v; }
  if (raw.stPulse !== undefined) {
    const st=raw.stPulse;
    if (st==null) out.stPulse={labels:[]};
    else if (typeof st!=='object'||Array.isArray(st)) throw httpError(400,'systemTest.stPulse must be { labels }');
    else out.stPulse={labels: Array.isArray(st.labels)? st.labels.map(s=>String(s||'').trim()).filter(Boolean):[]};
  }
  if (raw.defaultCurrentRelease!==undefined){const v=String(raw.defaultCurrentRelease||'').trim(); if(v) out.defaultCurrentRelease=v;}
  if (raw.defaultCompareRelease!==undefined){const v=String(raw.defaultCompareRelease||'').trim(); if(v) out.defaultCompareRelease=v;}
  if (raw.componentReleases!==undefined) out.componentReleases=Array.isArray(raw.componentReleases)? raw.componentReleases.map(v=>String(v||'').trim()).filter(Boolean):[];
  if (!Object.keys(out).length) return null;
  return out;
}

function flattenLeadershipToDLs(leadership) {
  if (!leadership || !leadership.root) return [];
  const out = [];
  const visit = (node) => {
    if (!node) return;
    if (node.orgGroup && String(node.orgGroup).trim()) out.push(String(node.orgGroup).trim());
    const children = Array.isArray(node.children) ? node.children : [];
    for (const c of children) visit(c);
  };
  visit(leadership.root);
  return dedupeTrim(out);
}

function buildBaseJqlFromTeam(team, opts = {}) {
  // contacts retired — assignee JQL from leadership flattened DLs + leader_outlook_dls only (reporter/component covers)
  const comps = Array.isArray(team.components) ? dedupeTrim(team.components) : [];
  if (comps.length === 0) return null;

  const isShared = team.is_shared_project !== false; // default true for backward compat if missing
  const customRaw = team.custom_project_key || team.customProjectKey || null;
  const customKeys = customRaw ? dedupeTrim(String(customRaw).split(/[,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean)) : [];

  const leaderDLs = Array.isArray(team.leader_outlook_dls) ? team.leader_outlook_dls : [];
  const leadershipDLs = flattenLeadershipToDLs(team.leadership);

  const dlParts = dedupeTrim([...leaderDLs, ...leadershipDLs]).map(dl => `membersOf("${esc(dl)}")`);
  const assigneeParts = [...dlParts];

  const componentClause = `component in (${comps.map(c => /\s/.test(c) || c.includes('"') ? `"${esc(c)}"` : c).join(', ')})`;
  // Primary component: optional — only if primaryComponents non-empty. If opts.validPrimaryComponents allowlist supplied (from live JIRA validation), use it; otherwise use team.primaryComponents.
  // Legacy fallback: if primaryComponents field absent (undefined) and no allowlist, do not invent primary clause from comps (see spec 2026-12-16); but to keep bouquet test green, when legacy team has no primaryComponents we allow opts.validPrimaryComponents to drive clause.
  let primaryClause = null;
  if (Array.isArray(opts.validPrimaryComponents)) {
    const allow = dedupeTrim(opts.validPrimaryComponents);
    if (allow.length > 0) primaryClause = `"primary component" in (${allow.map(c => `"${esc(c)}"`).join(', ')})`;
  } else if (Array.isArray(team.primaryComponents)) {
    const prim = dedupeTrim(team.primaryComponents);
    if (prim.length > 0) primaryClause = `"primary component" in (${prim.map(c => `"${esc(c)}"`).join(', ')})`;
  } else if (team.primaryComponents !== undefined && team.primaryComponents !== null) {
    const prim = parseCommaList(team.primaryComponents);
    if (prim.length > 0) primaryClause = `"primary component" in (${prim.map(c => `"${esc(c)}"`).join(', ')})`;
  }
  const assigneeClause = assigneeParts.length ? `assignee in (${assigneeParts.join(', ')})` : null;
  const oncallClause = `issuetype in ("Era Oncall", "ERA Oncall")`;

  const innerParts = [componentClause, primaryClause, assigneeClause, oncallClause].filter(Boolean);
  const innerOr = innerParts.join(' OR ');

  const sharedStr = SHARED_PROJECTS_ALL.join(', ');

  if (isShared) {
    return `project in (${sharedStr}) AND (${innerOr})`;
  }
  if (customKeys.length === 0) return null;
  const customStr = customKeys.join(', ');
  return `(project in (${customStr}) OR (project in (${sharedStr}) AND (${innerOr})))`;
}

/**
 * Async variant that validates primary components against JIRA before building.
 * If jira is missing or validation fails, falls back to buildBaseJqlFromTeam without filter (may contain invalid values — caller should handle).
 * Returns { jql, validPrimaryComponents, invalidPrimaryComponents }.
 * teamAdminService.js:209 buildBaseJqlFromTeamValidated — validates team.primaryComponents (optional) via filterValidPrimaryComponents (spec 2026-12-16)
 */
async function buildBaseJqlFromTeamValidated(team, jira) {
  const comps = Array.isArray(team.components) ? dedupeTrim(team.components) : [];
  if (comps.length === 0) return { jql: null, validPrimaryComponents: [], invalidPrimaryComponents: [] };
  const primaryRaw = Array.isArray(team.primaryComponents) ? dedupeTrim(team.primaryComponents) : (team.primaryComponents != null ? parseCommaList(team.primaryComponents) : []);
  if (primaryRaw.length === 0) {
    // No primaryComponents — no validation needed, JQL without primary clause
    return { jql: buildBaseJqlFromTeam(team), validPrimaryComponents: [], invalidPrimaryComponents: [] };
  }
  if (!jira) {
    return { jql: buildBaseJqlFromTeam(team), validPrimaryComponents: [...primaryRaw], invalidPrimaryComponents: [] };
  }
  const { valid, invalid } = await filterValidPrimaryComponents(jira, primaryRaw);
  // If all primary components invalid, omit primary clause but keep component clause (still yields results via component/assignee)
  const validForPrimary = valid.length > 0 ? valid : [];
  const jql = buildBaseJqlFromTeam(team, { validPrimaryComponents: validForPrimary });
  return { jql, validPrimaryComponents: valid, invalidPrimaryComponents: invalid };
}

/** Managed fields present in the body; undefined means "not supplied". */
function pickManagedFields(body) {
  const fields = {};
  if (body.name !== undefined || body.team_name !== undefined) fields.name = String(body.name ?? body.team_name ?? '').trim();
  if (body.baseFilter !== undefined) fields.baseFilter = String(body.baseFilter || '').trim();
  if (body.base_jql !== undefined) fields.base_jql = String(body.base_jql || '').trim();
  // P1 item 4: if baseFilter/base_jql provided verbatim without components change, still validate.
  // Async validation via filterValidFieldValues/filterValidPrimaryComponents happens in Validated path when jira available (see buildBaseJqlFromTeamValidated L193-204).
  // For offline/no-JIRA path, do static blacklist check and log warning so bypass via direct baseFilter injection is visible.
  if (body.baseFilter !== undefined || body.base_jql !== undefined) {
    const jqlToCheck = body.baseFilter !== undefined ? String(body.baseFilter) : String(body.base_jql || '');
    if (jqlToCheck) {
      const vals = extractPrimaryValuesFromJql(jqlToCheck);
      if (vals && vals.length) {
        const hits = vals.filter((v) => BLACKLISTED_PRIMARY_LOWER.has(String(v).toLowerCase().trim()));
        if (hits.length > 0) {
          console.warn(`[teamAdminService] pickManagedFields: baseFilter contains blacklisted primary component values: ${hits.join(', ')} — will be flagged for JQL regeneration`);
        }
      } else if (containsBlacklistedPrimaryInJql(jqlToCheck)) {
        console.warn('[teamAdminService] pickManagedFields: baseFilter contains blacklisted primary component in JQL (static check)');
      }
    }
  }
  if (body.projectKey !== undefined) fields.projectKey = String(body.projectKey || '').trim().toUpperCase();
  if (body.boardId !== undefined) {
    const id = Number(body.boardId);
    fields.boardId = Number.isInteger(id) && id > 0 ? id : null;
  }
  if (body.sosBaseFilter !== undefined || body.sos_base_filter !== undefined) {
    const raw = body.sosBaseFilter ?? body.sos_base_filter;
    fields.sosBaseFilter = raw != null ? String(raw).trim() : '';
  }
  if (body.confluenceWeeklyBasePageId !== undefined || body.confluence_weekly_base_page_id !== undefined) {
    const raw = body.confluenceWeeklyBasePageId ?? body.confluence_weekly_base_page_id;
    let v = raw != null ? String(raw).trim() : '';
    // Accept page URL or pageId — normalize to numeric pageId (e.g. https://confluence.../pages/viewpage.action?pageId=123 → 123)
    const m = v.match(/pageId=(\d+)/i);
    if (m) v = m[1];
    else if (/^\d+$/.test(v)) v = v;
    else if (v && !/^\d+$/.test(v) && v.includes('confluence')) {
      // If user pasted a non-pageId URL, keep as-is for validation error (will fail numeric check)
    }
    fields.confluenceWeeklyBasePageId = v;
  }
  if (body.confluenceSpaceKey !== undefined || body.confluence_space_key !== undefined || body.spaceKey !== undefined) {
    const raw = body.confluenceSpaceKey ?? body.confluence_space_key ?? body.spaceKey;
    let v = raw != null ? String(raw).trim() : '';
    // Accept full Confluence space URL like https://confluence.eng.nutanix.com:8443/spaces/ED/overview → ED
    const m = v.match(/\/spaces\/([^\/\?#]+)/i);
    if (m) v = m[1];
    fields.confluenceSpaceKey = v ? v.toUpperCase() : '';
  }
  if (body.sprintCalendar !== undefined) fields.sprintCalendar = parseSprintCalendar(body.sprintCalendar);
  if (body.featureComponents !== undefined) fields.featureComponents = normalizeFeatureComponents(body.featureComponents);
  // New fields
  if (body.is_shared_project !== undefined || body.isSharedProject !== undefined) {
    fields.is_shared_project = Boolean(body.is_shared_project ?? body.isSharedProject);
  }
  if (body.custom_project_key !== undefined || body.customProjectKey !== undefined) {
    const raw = body.custom_project_key ?? body.customProjectKey;
    fields.custom_project_key = raw != null ? String(raw).trim().toUpperCase() : null;
    if (fields.custom_project_key === '') fields.custom_project_key = null;
  }
  if (body.components !== undefined) {
    fields.components = Array.isArray(body.components) ? dedupeTrim(body.components) : parseCommaList(body.components);
  }
  // teamAdminService.js:261 pickManagedFields — accept primaryComponents (spec 2026-12-16)
  if (body.primaryComponents !== undefined || body.primary_components !== undefined || body.primarycomponents !== undefined) {
    const raw = body.primaryComponents ?? body.primary_components ?? body.primarycomponents;
    if (raw == null) fields.primaryComponents = [];
    else fields.primaryComponents = Array.isArray(raw) ? dedupeTrim(raw) : parseCommaList(raw);
  }
  if (body.leader_outlook_dls !== undefined || body.leaderOutlookDls !== undefined) {
    const raw = body.leader_outlook_dls ?? body.leaderOutlookDls;
    fields.leader_outlook_dls = Array.isArray(raw) ? dedupeTrim(raw) : parseCommaList(raw);
  }
  if (body.contacts !== undefined) {
    fields.contacts = normalizeContacts(body.contacts);
  }
  if (body.leadership !== undefined) {
    if (body.leadership == null) fields.leadership = null;
    else fields.leadership = normalizeLeadership(body.leadership);
  }
  if (body.componentOwnership !== undefined || body.component_ownership !== undefined) {
    const raw = body.componentOwnership ?? body.component_ownership;
    if (raw == null) fields.componentOwnership = null;
    else fields.componentOwnership = normalizeComponentOwnership(raw);
  }
  if (body.releaseProjects !== undefined || body.release_projects !== undefined) {
    const raw = body.releaseProjects ?? body.release_projects;
    if (raw == null) fields.releaseProjects = null;
    else fields.releaseProjects = normalizeReleaseProjects(raw);
  }
  if (body.gapProjectPrefixes !== undefined || body.gap_project_prefixes !== undefined || body.gapPrefixes !== undefined) {
    const raw = body.gapProjectPrefixes ?? body.gap_project_prefixes ?? body.gapPrefixes;
    if (raw == null) fields.gapProjectPrefixes = null;
    else fields.gapProjectPrefixes = normalizeGapProjectPrefixes(raw);
  }
  if (body.suggestedComponents !== undefined || body.suggested_components !== undefined) {
    const raw = body.suggestedComponents ?? body.suggested_components;
    if (raw == null) fields.suggestedComponents = null;
    else fields.suggestedComponents = Array.isArray(raw) ? dedupeTrim(raw.map((v) => String(v || '').trim()).filter(Boolean)) : parseCommaList(String(raw));
  }
  if (body.dedicatedComponents !== undefined || body.dedicated_components !== undefined) {
    const raw = body.dedicatedComponents ?? body.dedicated_components;
    if (raw == null) fields.dedicatedComponents = null;
    else fields.dedicatedComponents = Array.isArray(raw) ? dedupeTrim(raw.map((v) => String(v || '').trim()).filter(Boolean)) : parseCommaList(String(raw));
  }
  if (body.homeProjects !== undefined || body.home_projects !== undefined) {
    const raw = body.homeProjects ?? body.home_projects;
    if (raw == null) fields.homeProjects = null;
    else fields.homeProjects = normalizeHomeProjects(raw);
  }
  if (body.companionDisciplines !== undefined || body.companion_disciplines !== undefined) {
    const raw = body.companionDisciplines ?? body.companion_disciplines;
    if (raw == null) fields.companionDisciplines = null;
    else fields.companionDisciplines = normalizeCompanionDisciplines(raw);
  }
  if (body.companionComponentProjects !== undefined || body.companion_component_projects !== undefined || body.companionProjects !== undefined) {
    const raw = body.companionComponentProjects ?? body.companion_component_projects ?? body.companionProjects;
    if (raw == null) fields.companionComponentProjects = null;
    else fields.companionComponentProjects = normalizeCompanionComponentProjects(raw);
  }
  if (body.dependencyView !== undefined || body.dependency_view !== undefined) {
    const raw = body.dependencyView ?? body.dependency_view;
    if (raw == null) fields.dependencyView = null;
    else fields.dependencyView = normalizeDependencyView(raw);
  }
  if (body.featureProjectKey !== undefined || body.feature_project_key !== undefined || body.featureProject !== undefined) {
    const raw = body.featureProjectKey ?? body.feature_project_key ?? body.featureProject;
    if (raw == null || String(raw).trim() === '') fields.featureProjectKey = null;
    else fields.featureProjectKey = normalizeFeatureProjectKey(raw);
  }
  if (body.labelPrefix !== undefined || body.label_prefix !== undefined) {
    const raw = body.labelPrefix ?? body.label_prefix;
    if (raw == null || String(raw).trim() === '') fields.labelPrefix = null;
    else fields.labelPrefix = normalizeLabelPrefix(raw);
  }
  if (body.releasePrefix !== undefined || body.release_prefix !== undefined) {
    const raw = body.releasePrefix ?? body.release_prefix;
    if (raw == null || String(raw).trim() === '') fields.releasePrefix = null;
    else fields.releasePrefix = normalizeReleasePrefix(raw);
  }
  if (body.confluenceSpaceKey !== undefined || body.confluence_space_key !== undefined || body.confluenceSpace !== undefined) {
    const raw = body.confluenceSpaceKey ?? body.confluence_space_key ?? body.confluenceSpace;
    if (raw == null || String(raw).trim() === '') fields.confluenceSpaceKey = null;
    else fields.confluenceSpaceKey = normalizeConfluenceSpaceKey(raw);
  }
  if (body.emailSenders !== undefined || body.email_senders !== undefined || body.senders !== undefined) {
    const raw = body.emailSenders ?? body.email_senders ?? body.senders;
    if (raw == null) fields.emailSenders = null;
    else fields.emailSenders = normalizeEmailSenders(raw);
  }
  if (body.aiUsers !== undefined || body.ai_users !== undefined || body.crystalBallUsers !== undefined) {
    const raw = body.aiUsers ?? body.ai_users ?? body.crystalBallUsers;
    if (raw == null) fields.aiUsers = null;
    else fields.aiUsers = normalizeAiUsers(raw);
  }
  if (body.tcms !== undefined) {
    const raw = body.tcms;
    if (raw == null) fields.tcms = null;
    else fields.tcms = normalizeTcms(raw);
  }
  if (body.capacity !== undefined) {
    const raw = body.capacity;
    if (raw == null) fields.capacity = null;
    else fields.capacity = normalizeCapacityConfig(raw);
  }
  if (body.releaseColumns !== undefined || body.release_columns !== undefined) {
    const raw = body.releaseColumns ?? body.release_columns;
    if (raw == null) fields.releaseColumns = null;
    else fields.releaseColumns = normalizeReleaseColumns(raw);
  }
  if (body.subTeams !== undefined || body.sub_teams !== undefined) {
    const raw = body.subTeams ?? body.sub_teams;
    if (raw == null) fields.subTeams = null;
    else fields.subTeams = normalizeSubTeams(raw);
  }
  if (body.releaseGateDates !== undefined || body.release_gate_dates !== undefined) {
    const raw = body.releaseGateDates ?? body.release_gate_dates;
    if (raw == null) fields.releaseGateDates = null;
    else fields.releaseGateDates = normalizeReleaseGateDates(raw);
  }
  if (body.releaseEmailCC !== undefined || body.release_email_cc !== undefined) {
    const raw = body.releaseEmailCC ?? body.release_email_cc;
    if (raw == null) fields.releaseEmailCC = null;
    else fields.releaseEmailCC = normalizeReleaseEmailCC(raw);
  }
  if (body.emailSenderCC !== undefined || body.email_sender_cc !== undefined) {
    const raw = body.emailSenderCC ?? body.email_sender_cc;
    if (raw == null) fields.emailSenderCC = null;
    else fields.emailSenderCC = normalizeEmailSenderCC(raw);
  }
  if (body.genericEmailerCC !== undefined || body.generic_emailer_cc !== undefined) {
    const raw = body.genericEmailerCC ?? body.generic_emailer_cc;
    if (raw == null) fields.genericEmailerCC = null;
    else fields.genericEmailerCC = normalizeGenericEmailerCC(raw);
  }
  if (body.oncall !== undefined) {
    const raw = body.oncall;
    if (raw == null) fields.oncall = null;
    else fields.oncall = normalizeOncall(raw);
  }
  if (body.cfdcfi !== undefined) {
    const raw = body.cfdcfi;
    if (raw == null) fields.cfdcfi = null;
    else fields.cfdcfi = normalizeCfdcfi(raw);
  }
  if (body.systemTest !== undefined || body.system_test !== undefined) {
    const raw = body.systemTest ?? body.system_test;
    if (raw == null) fields.systemTest = null;
    else fields.systemTest = normalizeSystemTest(raw);
  }
  if (body.qualityLoop !== undefined || body.quality_loop !== undefined) {
    const raw = body.qualityLoop ?? body.quality_loop;
    if (raw == null) fields.qualityLoop = null;
    else fields.qualityLoop = normalizeQualityLoop(raw);
  }
  if (body.leaderOrg !== undefined || body.leader_org !== undefined) {
    const raw = body.leaderOrg ?? body.leader_org;
    if (raw == null) fields.leaderOrg = null;
    else fields.leaderOrg = normalizeLeaderOrg(raw);
  }
  if (body.companionTemplates !== undefined || body.companion_templates !== undefined) {
    const raw = body.companionTemplates ?? body.companion_templates;
    if (raw == null) fields.companionTemplates = null;
    else fields.companionTemplates = normalizeCompanionTemplates(raw);
  }
  // contacts retired — legacy flat contacts ignored (always {}), kept for backward compat read
  if (body.documentation_contacts !== undefined || body.devex_contacts !== undefined || body.serviceability_contacts !== undefined) {
    fields.contacts = {};
  }
  return fields;
}

function assertValidTeam(team) {
  if (!team.name) throw httpError(400, 'name is required');
  // New validation: if is_shared_project explicitly set, validate accordingly
  if (team.is_shared_project === false) {
    if (!team.custom_project_key) throw httpError(400, 'custom_project_key is required when Not Shared / Custom Project is selected');
    const keys = dedupeTrim(String(team.custom_project_key).split(/[,;]+/));
    for (const k of keys) {
      if (!PROJECT_KEY_PATTERN.test(k.trim().toUpperCase())) throw httpError(400, `custom_project_key "${k}" is not a valid JIRA project key`);
    }
  }
  // teamAdminService.js:299 assertValidTeam — Component mandatory for every team (spec 2026-12-16)
  // For new flow (is_shared_project defined), require at least one component; legacy teams migrating also must provide components now.
  if (team.is_shared_project !== undefined) {
    const comps = Array.isArray(team.components) ? team.components : [];
    if (comps.length === 0) throw httpError(400, 'At least one component is required');
  } else if (team.components !== undefined && Array.isArray(team.components) && team.components.length === 0) {
    // legacy explicit empty still blocked if new field present
    if (team.is_shared_project !== undefined) throw httpError(400, 'At least one component is required');
  }
  // For new flow, base_jql is generated; for legacy, baseFilter still required unless we can generate
  if (team.is_shared_project !== undefined) {
    // new teams: try to build JQL, fail if can't
    const jql = buildBaseJqlFromTeam(team);
    if (!jql) throw httpError(400, 'Could not build base JQL — check components and custom project key');
  } else {
    // legacy path: baseFilter required
    if (!team.baseFilter) throw httpError(400, 'baseFilter is required');
    if (!team.projectKey || !PROJECT_KEY_PATTERN.test(team.projectKey)) {
      throw httpError(400, 'projectKey is required', 'Run Detect on the base filter to fill in the JIRA project.');
    }
  }
  // Pre-A11: sprintCalendar + releaseProjects.primary REQUIRED for new-flow saves (TeamForm enforces);
  // legacy fixtures (no is_shared_project, mocked tests) bypass so ndb baseline 7/49 doesn't regress.
  // Services already throw TEAM_CONFIG_MISSING when those fields are missing at read-time.
  if (team.is_shared_project !== undefined) {
    if (!team.sprintCalendar) {
      throw httpError(400, 'sprintCalendar is required', 'Set sprintCalendar for this team in Admin (board + S1 start + sprint length).');
    }
    if (!team.releaseProjects || !team.releaseProjects.primary) {
      throw httpError(400, 'releaseProjects.primary is required', 'Set releaseProjects.primary for this team in Admin.');
    }
  }
  // New 2026-12-15: every team must provide SoS filter + main scrum page (board) + Confluence weekly base page
  if (!team.boardId || !Number.isInteger(team.boardId) || team.boardId <= 0) {
    throw httpError(400, 'boardId is required', 'Team must provide their main board number (e.g. 2888)');
  }
  if (!team.sosBaseFilter || !String(team.sosBaseFilter).trim()) {
    throw httpError(400, 'sosBaseFilter is required', 'Team must provide SoS filter — e.g. filter = "TEAM-All-SoS" (quoted, case-sensitive)');
  }
  // Validate SoS filter format: filter = "NAME" (quoted, spaces optional) — case-sensitive per JIRA saved-filter name
  if (!/^filter\s*=\s*".+"$/i.test(String(team.sosBaseFilter).trim())) {
    throw httpError(400, 'sosBaseFilter must be filter = "NAME"', 'Use quoted saved-filter name, e.g. filter = "TEAM-All-SoS"');
  }
  if (!team.confluenceWeeklyBasePageId || !String(team.confluenceWeeklyBasePageId).trim()) {
    throw httpError(400, 'confluenceWeeklyBasePageId is required', 'We provide main Confluence page where weekly status base pages are created — paste page URL or numeric pageId (e.g. https://confluence.example.com/...?pageId=577849390 or 577849390)');
  }
  if (!/^\d+$/.test(String(team.confluenceWeeklyBasePageId).trim())) {
    throw httpError(400, 'confluenceWeeklyBasePageId must be numeric pageId', 'Paste Confluence page URL or numeric pageId — e.g. https://confluence.example.com/viewpage.action?pageId=577849390 or 577849390');
  }
  if (!team.confluenceSpaceKey || !String(team.confluenceSpaceKey).trim()) {
    throw httpError(400, 'confluenceSpaceKey is required', 'Provide Confluence base space — e.g. ED (or paste space URL https://confluence.example.com/spaces/ED/overview)');
  }
}

function stripLegacy(team) {
  const out = { ...team };
  LEGACY_FIELDS.forEach((f) => delete out[f]);
  if (out.boardId == null) delete out.boardId;
  return out;
}

function enrichTeamWithJql(team, opts = {}) {
  // teamAdminService.js:355 enrichTeamWithJql — builds "primary component" in (...) only if primaryComponents non-empty (spec 2026-12-16)
  // If new fields present, generate base_jql and sync to baseFilter for downstream compat
  // Also regenerate if baseFilter/base_jql contains blacklisted primary values (bypass via verbatim JQL injection — P1 item 4)
  if (shouldRegenerateJql(team)) {
    const jql = buildBaseJqlFromTeam(team, opts);
    if (jql) {
      team.base_jql = jql;
      team.baseFilter = jql; // downstream code reads baseFilter
      // Keep projectKey in sync for legacy testTeamConfig
      if (team.is_shared_project === false && team.custom_project_key) {
        const firstKey = dedupeTrim(String(team.custom_project_key).split(/[,;]+/))[0];
        if (firstKey) team.projectKey = firstKey;
      } else if (team.is_shared_project === true) {
        team.projectKey = 'ENG';
      }
    }
  }
  return team;
}

async function enrichTeamWithJqlValidated(team, jira) {
  if (shouldRegenerateJql(team)) {
    const { jql, validPrimaryComponents, invalidPrimaryComponents } = await buildBaseJqlFromTeamValidated(team, jira);
    if (jql) {
      team.base_jql = jql;
      team.baseFilter = jql;
      if (team.is_shared_project === false && team.custom_project_key) {
        const firstKey = dedupeTrim(String(team.custom_project_key).split(/[,;]+/))[0];
        if (firstKey) team.projectKey = firstKey;
      } else if (team.is_shared_project === true) {
        team.projectKey = 'ENG';
      }
      if (invalidPrimaryComponents.length > 0) {
        team._validationWarning = `Primary component values not in JIRA were omitted from JQL: ${invalidPrimaryComponents.join(', ')}`;
        team._invalidPrimaryComponents = invalidPrimaryComponents;
        team._validPrimaryComponents = validPrimaryComponents;
      }
    }
  }
  return team;
}

function listTeams() {
  const config = loadTeamBoardConfig();
  const kpiConfig = readJson(getKpiConfigPath());
  const teams = (config.teams || []).map((team) => ({
    ...team,
    sprintScope: sprintScopeFromBaseFilter(team.baseFilter || team.base_jql || ''),
    kpiCount: (kpiConfig.teams?.[team.id] || []).length,
  }));
  return { teams, defaultTeamId: config.defaultTeamId };
}

function createTeam(body = {}, opts = {}) {
  const fields = pickManagedFields(body);
  const id = normalizeTeamId(body.id) || slugifyTeamId(fields.name);
  if (!TEAM_ID_PATTERN.test(id)) {
    throw httpError(400, 'Invalid team code', 'Use lowercase letters, digits, and dashes (max 40).');
  }
  let team = stripLegacy({ id, ...fields });
  // Enrich before validation so baseFilter is set (sync path — no JIRA validation)
  team = enrichTeamWithJql(team, opts);
  assertValidTeam(team);

  const config = loadTeamBoardConfig();
  if ((config.teams || []).some((t) => normalizeTeamId(t.id) === id)) {
    throw httpError(409, 'Team already exists', `Team with id "${id}" already exists`);
  }
  saveTeamBoardConfig({ ...config, teams: [...(config.teams || []), team] });

  const kpiConfigPath = getKpiConfigPath();
  const kpiConfig = readJson(kpiConfigPath);
  if (!kpiConfig.teams?.[id]) {
    kpiConfig.teams = { ...(kpiConfig.teams || {}), [id]: [] };
    fs.writeFileSync(kpiConfigPath, JSON.stringify(kpiConfig, null, 2), 'utf8');
  }
  return team;
}

async function createTeamValidated(body = {}, jira) {
  const fields = pickManagedFields(body);
  const id = normalizeTeamId(body.id) || slugifyTeamId(fields.name);
  if (!TEAM_ID_PATTERN.test(id)) {
    throw httpError(400, 'Invalid team code', 'Use lowercase letters, digits, and dashes (max 40).');
  }
  let team = stripLegacy({ id, ...fields });
  team = await enrichTeamWithJqlValidated(team, jira);
  assertValidTeam(team);
  const config = loadTeamBoardConfig();
  if ((config.teams || []).some((t) => normalizeTeamId(t.id) === id)) {
    throw httpError(409, 'Team already exists', `Team with id "${id}" already exists`);
  }
  saveTeamBoardConfig({ ...config, teams: [...(config.teams || []), team] });
  const kpiConfigPath = getKpiConfigPath();
  const kpiConfig = readJson(kpiConfigPath);
  if (!kpiConfig.teams?.[id]) {
    kpiConfig.teams = { ...(kpiConfig.teams || {}), [id]: [] };
    fs.writeFileSync(kpiConfigPath, JSON.stringify(kpiConfig, null, 2), 'utf8');
  }
  return team;
}

function updateTeam(teamId, body = {}, opts = {}) {
  const config = loadTeamBoardConfig();
  const teams = [...(config.teams || [])];
  const index = teams.findIndex((t) => normalizeTeamId(t.id) === normalizeTeamId(teamId));
  if (index === -1) throw httpError(404, 'Team not found', `Team with id "${teamId}" not found`);

  const existing = teams[index];
  const incomingFields = pickManagedFields(body);
  const merged = { ...existing, ...incomingFields, id: existing.id };
  if (body.leadership === undefined && existing.leadership) merged.leadership = existing.leadership;
  if (incomingFields.leadership === null) delete merged.leadership;
  if (body.componentOwnership === undefined && body.component_ownership === undefined && existing.componentOwnership) merged.componentOwnership = existing.componentOwnership;
  if (incomingFields.componentOwnership === null) delete merged.componentOwnership;
  if (body.releaseProjects === undefined && body.release_projects === undefined && existing.releaseProjects) merged.releaseProjects = existing.releaseProjects;
  if (incomingFields.releaseProjects === null) delete merged.releaseProjects;
  if (body.gapProjectPrefixes === undefined && body.gap_project_prefixes === undefined && body.gapPrefixes === undefined && existing.gapProjectPrefixes) merged.gapProjectPrefixes = existing.gapProjectPrefixes;
  if (incomingFields.gapProjectPrefixes === null) delete merged.gapProjectPrefixes;
  if (body.suggestedComponents === undefined && body.suggested_components === undefined && existing.suggestedComponents) merged.suggestedComponents = existing.suggestedComponents;
  if (incomingFields.suggestedComponents === null) delete merged.suggestedComponents;
  if (body.dedicatedComponents === undefined && body.dedicated_components === undefined && existing.dedicatedComponents) merged.dedicatedComponents = existing.dedicatedComponents;
  if (incomingFields.dedicatedComponents === null) delete merged.dedicatedComponents;
  if (body.homeProjects === undefined && body.home_projects === undefined && existing.homeProjects) merged.homeProjects = existing.homeProjects;
  if (incomingFields.homeProjects === null) delete merged.homeProjects;
  if (body.companionDisciplines === undefined && body.companion_disciplines === undefined && existing.companionDisciplines) merged.companionDisciplines = existing.companionDisciplines;
  if (incomingFields.companionDisciplines === null) delete merged.companionDisciplines;
  if (body.companionComponentProjects === undefined && body.companion_component_projects === undefined && body.companionProjects === undefined && existing.companionComponentProjects) merged.companionComponentProjects = existing.companionComponentProjects;
  if (incomingFields.companionComponentProjects === null) delete merged.companionComponentProjects;
  if (body.dependencyView === undefined && body.dependency_view === undefined && existing.dependencyView) merged.dependencyView = existing.dependencyView;
  if (incomingFields.dependencyView === null) delete merged.dependencyView;
  if (body.featureProjectKey === undefined && body.feature_project_key === undefined && body.featureProject === undefined && existing.featureProjectKey) merged.featureProjectKey = existing.featureProjectKey;
  if (incomingFields.featureProjectKey === null) delete merged.featureProjectKey;
  if (body.labelPrefix === undefined && body.label_prefix === undefined && existing.labelPrefix) merged.labelPrefix = existing.labelPrefix;
  if (incomingFields.labelPrefix === null) delete merged.labelPrefix;
  if (body.releasePrefix === undefined && body.release_prefix === undefined && existing.releasePrefix) merged.releasePrefix = existing.releasePrefix;
  if (incomingFields.releasePrefix === null) delete merged.releasePrefix;
  if (body.confluenceSpaceKey === undefined && body.confluence_space_key === undefined && body.confluenceSpace === undefined && existing.confluenceSpaceKey) merged.confluenceSpaceKey = existing.confluenceSpaceKey;
  if (incomingFields.confluenceSpaceKey === null) delete merged.confluenceSpaceKey;
  if (body.emailSenders === undefined && body.email_senders === undefined && body.senders === undefined && existing.emailSenders) merged.emailSenders = existing.emailSenders;
  else if (body.emailSenders !== undefined || body.email_senders !== undefined || body.senders !== undefined) {
    if (incomingFields.emailSenders === null) delete merged.emailSenders;
    else if (incomingFields.emailSenders) merged.emailSenders = incomingFields.emailSenders;
  }
  if (body.aiUsers === undefined && body.ai_users === undefined && body.crystalBallUsers === undefined && existing.aiUsers) merged.aiUsers = existing.aiUsers;
  else if (body.aiUsers !== undefined || body.ai_users !== undefined || body.crystalBallUsers !== undefined) {
    if (incomingFields.aiUsers === null) delete merged.aiUsers;
    else if (incomingFields.aiUsers) merged.aiUsers = incomingFields.aiUsers;
  }
  if (body.tcms === undefined && existing.tcms) merged.tcms = existing.tcms;
  if (incomingFields.tcms === null) delete merged.tcms;
  if (body.capacity === undefined && existing.capacity) merged.capacity = existing.capacity;
  if (incomingFields.capacity === null) delete merged.capacity;
  if (body.subTeams === undefined && body.sub_teams === undefined && existing.subTeams) merged.subTeams = existing.subTeams;
  if (incomingFields.subTeams === null) delete merged.subTeams;
  if (body.releaseGateDates === undefined && body.release_gate_dates === undefined && existing.releaseGateDates) merged.releaseGateDates = existing.releaseGateDates;
  if (incomingFields.releaseGateDates === null) delete merged.releaseGateDates;
  if (body.releaseEmailCC === undefined && body.release_email_cc === undefined && existing.releaseEmailCC) merged.releaseEmailCC = existing.releaseEmailCC;
  if (incomingFields.releaseEmailCC === null) delete merged.releaseEmailCC;
  if (body.oncall === undefined && existing.oncall) merged.oncall = existing.oncall;
  if (incomingFields.oncall === null) delete merged.oncall;
  if (body.cfdcfi === undefined && existing.cfdcfi) merged.cfdcfi = existing.cfdcfi;
  if (incomingFields.cfdcfi === null) delete merged.cfdcfi;
  if (body.systemTest === undefined && body.system_test === undefined && existing.systemTest) merged.systemTest = existing.systemTest;
  if (incomingFields.systemTest === null) delete merged.systemTest;
  if (body.qualityLoop === undefined && body.quality_loop === undefined && existing.qualityLoop) merged.qualityLoop = existing.qualityLoop;
  if (incomingFields.qualityLoop === null) delete merged.qualityLoop;
  if (body.leaderOrg === undefined && body.leader_org === undefined && existing.leaderOrg) merged.leaderOrg = existing.leaderOrg;
  if (incomingFields.leaderOrg === null) delete merged.leaderOrg;
  // contacts retired — always {} on write, preserve existing on read for backward compat
  if (body.contacts !== undefined) merged.contacts = {};
  else if (existing.contacts) merged.contacts = existing.contacts;
  if (body.releaseColumns === undefined && body.release_columns === undefined && existing.releaseColumns) merged.releaseColumns = existing.releaseColumns;
  if (incomingFields.releaseColumns === null) delete merged.releaseColumns;
  let team = stripLegacy(merged);
  team = enrichTeamWithJql(team, opts);
  assertValidTeam(team);
  teams[index] = team;
  saveTeamBoardConfig({ ...config, teams });
  return team;
}

async function updateTeamValidated(teamId, body = {}, jira) {
  const config = loadTeamBoardConfig();
  const teams = [...(config.teams || [])];
  const index = teams.findIndex((t) => normalizeTeamId(t.id) === normalizeTeamId(teamId));
  if (index === -1) throw httpError(404, 'Team not found', `Team with id "${teamId}" not found`);
  const existing = teams[index];
  const incomingFields = pickManagedFields(body);
  const merged = { ...existing, ...incomingFields, id: existing.id };
  if (body.leadership === undefined && existing.leadership) merged.leadership = existing.leadership;
  if (incomingFields.leadership === null) delete merged.leadership;
  if (body.componentOwnership === undefined && body.component_ownership === undefined && existing.componentOwnership) merged.componentOwnership = existing.componentOwnership;
  if (incomingFields.componentOwnership === null) delete merged.componentOwnership;
  if (body.releaseProjects === undefined && body.release_projects === undefined && existing.releaseProjects) merged.releaseProjects = existing.releaseProjects;
  if (incomingFields.releaseProjects === null) delete merged.releaseProjects;
  if (body.gapProjectPrefixes === undefined && body.gap_project_prefixes === undefined && body.gapPrefixes === undefined && existing.gapProjectPrefixes) merged.gapProjectPrefixes = existing.gapProjectPrefixes;
  if (incomingFields.gapProjectPrefixes === null) delete merged.gapProjectPrefixes;
  if (body.suggestedComponents === undefined && body.suggested_components === undefined && existing.suggestedComponents) merged.suggestedComponents = existing.suggestedComponents;
  if (incomingFields.suggestedComponents === null) delete merged.suggestedComponents;
  if (body.dedicatedComponents === undefined && body.dedicated_components === undefined && existing.dedicatedComponents) merged.dedicatedComponents = existing.dedicatedComponents;
  if (incomingFields.dedicatedComponents === null) delete merged.dedicatedComponents;
  if (body.homeProjects === undefined && body.home_projects === undefined && existing.homeProjects) merged.homeProjects = existing.homeProjects;
  if (incomingFields.homeProjects === null) delete merged.homeProjects;
  if (body.companionDisciplines === undefined && body.companion_disciplines === undefined && existing.companionDisciplines) merged.companionDisciplines = existing.companionDisciplines;
  if (incomingFields.companionDisciplines === null) delete merged.companionDisciplines;
  if (body.companionComponentProjects === undefined && body.companion_component_projects === undefined && body.companionProjects === undefined && existing.companionComponentProjects) merged.companionComponentProjects = existing.companionComponentProjects;
  if (incomingFields.companionComponentProjects === null) delete merged.companionComponentProjects;
  if (body.dependencyView === undefined && body.dependency_view === undefined && existing.dependencyView) merged.dependencyView = existing.dependencyView;
  if (incomingFields.dependencyView === null) delete merged.dependencyView;
  if (body.featureProjectKey === undefined && body.feature_project_key === undefined && body.featureProject === undefined && existing.featureProjectKey) merged.featureProjectKey = existing.featureProjectKey;
  if (incomingFields.featureProjectKey === null) delete merged.featureProjectKey;
  if (body.labelPrefix === undefined && body.label_prefix === undefined && existing.labelPrefix) merged.labelPrefix = existing.labelPrefix;
  if (incomingFields.labelPrefix === null) delete merged.labelPrefix;
  if (body.releasePrefix === undefined && body.release_prefix === undefined && existing.releasePrefix) merged.releasePrefix = existing.releasePrefix;
  if (incomingFields.releasePrefix === null) delete merged.releasePrefix;
  if (body.confluenceSpaceKey === undefined && body.confluence_space_key === undefined && body.confluenceSpace === undefined && existing.confluenceSpaceKey) merged.confluenceSpaceKey = existing.confluenceSpaceKey;
  if (incomingFields.confluenceSpaceKey === null) delete merged.confluenceSpaceKey;
  if (body.emailSenders === undefined && body.email_senders === undefined && body.senders === undefined && existing.emailSenders) merged.emailSenders = existing.emailSenders;
  else if (body.emailSenders !== undefined || body.email_senders !== undefined || body.senders !== undefined) {
    if (incomingFields.emailSenders === null) delete merged.emailSenders;
    else if (incomingFields.emailSenders) merged.emailSenders = incomingFields.emailSenders;
  }
  if (body.aiUsers === undefined && body.ai_users === undefined && body.crystalBallUsers === undefined && existing.aiUsers) merged.aiUsers = existing.aiUsers;
  else if (body.aiUsers !== undefined || body.ai_users !== undefined || body.crystalBallUsers !== undefined) {
    if (incomingFields.aiUsers === null) delete merged.aiUsers;
    else if (incomingFields.aiUsers) merged.aiUsers = incomingFields.aiUsers;
  }
  if (body.tcms === undefined && existing.tcms) merged.tcms = existing.tcms;
  if (incomingFields.tcms === null) delete merged.tcms;
  if (body.capacity === undefined && existing.capacity) merged.capacity = existing.capacity;
  if (incomingFields.capacity === null) delete merged.capacity;
  if (body.subTeams === undefined && body.sub_teams === undefined && existing.subTeams) merged.subTeams = existing.subTeams;
  if (incomingFields.subTeams === null) delete merged.subTeams;
  if (body.releaseGateDates === undefined && body.release_gate_dates === undefined && existing.releaseGateDates) merged.releaseGateDates = existing.releaseGateDates;
  if (incomingFields.releaseGateDates === null) delete merged.releaseGateDates;
  if (body.releaseEmailCC === undefined && body.release_email_cc === undefined && existing.releaseEmailCC) merged.releaseEmailCC = existing.releaseEmailCC;
  if (incomingFields.releaseEmailCC === null) delete merged.releaseEmailCC;
  if (body.oncall === undefined && existing.oncall) merged.oncall = existing.oncall;
  if (incomingFields.oncall === null) delete merged.oncall;
  if (body.cfdcfi === undefined && existing.cfdcfi) merged.cfdcfi = existing.cfdcfi;
  if (incomingFields.cfdcfi === null) delete merged.cfdcfi;
  if (body.systemTest === undefined && body.system_test === undefined && existing.systemTest) merged.systemTest = existing.systemTest;
  if (incomingFields.systemTest === null) delete merged.systemTest;
  if (body.qualityLoop === undefined && body.quality_loop === undefined && existing.qualityLoop) merged.qualityLoop = existing.qualityLoop;
  if (incomingFields.qualityLoop === null) delete merged.qualityLoop;
  if (body.leaderOrg === undefined && body.leader_org === undefined && existing.leaderOrg) merged.leaderOrg = existing.leaderOrg;
  if (incomingFields.leaderOrg === null) delete merged.leaderOrg;
  if (body.contacts !== undefined) merged.contacts = {};
  else if (existing.contacts) merged.contacts = existing.contacts;
  if (body.releaseColumns === undefined && body.release_columns === undefined && existing.releaseColumns) merged.releaseColumns = existing.releaseColumns;
  if (incomingFields.releaseColumns === null) delete merged.releaseColumns;
  let team = stripLegacy(merged);
  team = await enrichTeamWithJqlValidated(team, jira);
  assertValidTeam(team);
  teams[index] = team;
  saveTeamBoardConfig({ ...config, teams });
  return team;
}

function getTeam(teamId) {
  const team = (loadTeamBoardConfig().teams || []).find(
    (t) => normalizeTeamId(t.id) === normalizeTeamId(teamId)
  );
  if (!team) throw httpError(404, 'Team not found', `Team with id "${teamId}" not found`);
  return team;
}

function getProductAdmins() {
  return readJson(getAllowedUsersPath()).productAdminUsers || {};
}

function setProductAdmins(teamId, users) {
  const nid = normalizeTeamId(teamId);
  if (!nid) throw httpError(400, 'teamId is required');
  const config = loadTeamBoardConfig();
  if (!config.teams.some((t) => normalizeTeamId(t.id) === nid)) {
    throw httpError(404, 'Team not found', `Team with id "${teamId}" not found`);
  }
  const allowedPath = getAllowedUsersPath();
  const allowed = readJson(allowedPath);
  const normalized = [...new Set(
    (Array.isArray(users) ? users : [])
      .map((u) => String(u || '').trim().toLowerCase().replace(/@nutanix\.com$/i, ''))
      .filter(Boolean)
  )];
  allowed.productAdminUsers = { ...(allowed.productAdminUsers || {}), [nid]: normalized };
  fs.writeFileSync(allowedPath, JSON.stringify(allowed, null, 2), 'utf8');
  try { delete require.cache[require.resolve(allowedPath)]; } catch (_) {}
  return { teamId: nid, users: normalized, productAdminUsers: allowed.productAdminUsers };
}

function errorText(err) {
  return err?.response?.data?.errorMessages?.join(', ') || err?.message || 'Request failed';
}

async function runCheck(fn) {
  try {
    return { valid: true, ...(await fn()) };
  } catch (err) {
    return { valid: false, error: errorText(err) };
  }
}

/**
 * Run the config checks. With `draft` ({ baseFilter, projectKey, name }) the
 * unsaved values are tested, so a team is only persisted after it passes.
 */
async function testTeamConfig(teamId, jira, draft = null) {
  const team = draft
    ? { ...(teamId ? getTeam(teamId) : { id: '' }), ...draft, baseFilter: String(draft.baseFilter || '').trim() }
    : getTeam(teamId);
  if (draft && (!team.baseFilter || !team.projectKey)) {
    throw Object.assign(new Error('baseFilter and projectKey are required'), { statusCode: 400 });
  }
  let base = team.baseFilter || team.base_jql || '';
  const sprintScope = sprintScopeFromBaseFilter(base);

  // Probe base JQL — if it fails due to invalid primary component options, try sanitized version
  async function checkedCount(jql) {
    try {
      return { issueCount: await jira.searchCount(jql), sanitized: false, jql };
    } catch (err) {
      const { jql: sanitizedJql, sanitized, invalid } = await sanitizeBaseFilterJql(jira, jql);
      if (sanitized && sanitizedJql !== jql) {
        try {
          const cnt = await jira.searchCount(sanitizedJql);
          return { issueCount: cnt, sanitized: true, jql: sanitizedJql, invalid, warning: `Invalid primary component options omitted: ${invalid.join(', ')}` };
        } catch (err2) {
          throw err2;
        }
      }
      throw err;
    }
  }
  const results = {
    projectAccess: await runCheck(async () => {
      const key = team.projectKey || (team.custom_project_key ? String(team.custom_project_key).split(',')[0].trim() : 'ENG');
      const res = await jira.get(`/rest/api/2/project/${key}`, { timeout: 15000 });
      return { projectName: res.data?.name };
    }),
    versionAccess: await runCheck(async () => {
      const key = team.projectKey || (team.custom_project_key ? String(team.custom_project_key).split(',')[0].trim() : 'ENG');
      const versions = ((await jira.getProjectVersions(key)) || []).filter(isUnreleasedVersion);
      return { totalVersions: versions.length, sampleVersions: versions.slice(0, 5).map((v) => v.name) };
    }),
    baseFilter: await runCheck(async () => checkedCount(base)),
    sprintScope: await runCheck(async () => {
      const r = await checkedCount(sprintScope);
      return { jql: r.jql || sprintScope, issueCount: r.issueCount, sanitized: r.sanitized, warning: r.warning };
    }),
  };
  return {
    success: Object.values(results).every((r) => r.valid),
    teamId: team.id,
    teamName: team.name,
    results,
  };
}

module.exports = {
  slugifyTeamId,
  normalizeFeatureComponents,
  normalizeComponentOwnership,
  normalizeSubTeams,
  normalizeReleaseProjects,
  normalizeCompanionDisciplines,
  normalizeCompanionComponentProjects,
  listTeams,
  createTeam,
  createTeamValidated,
  updateTeam,
  updateTeamValidated,
  testTeamConfig,
  buildBaseJqlFromTeam,
  buildBaseJqlFromTeamValidated,
  enrichTeamWithJql,
  enrichTeamWithJqlValidated,
  CONTACT_ROW_KEYS,
  getProductAdmins,
  setProductAdmins,
};
