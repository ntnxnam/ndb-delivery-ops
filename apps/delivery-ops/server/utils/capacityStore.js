/**
 * capacityStore — file I/O for TeamCapacityPlan (spec §7)
 * Runtime outside repo: process.env.CAPACITY_DATA_DIR → server/data/capacity/ (gitignored)
 * File: <teamId>/<fyHalf>.json — atomic write (tmp + rename), schemaVersion + migration
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data', 'capacity');

function getDataDir() {
  return process.env.CAPACITY_DATA_DIR || DEFAULT_DATA_DIR;
}

function sanitizeTeamId(teamId) {
  if (!teamId || typeof teamId !== 'string') return null;
  const t = teamId.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-_]{1,62}$/.test(t)) return null;
  if (t.includes('..') || t.includes('/') || t.includes('\\')) return null;
  return t;
}

function sanitizeFyHalf(fyHalf) {
  if (!fyHalf || typeof fyHalf !== 'string') return null;
  const s = fyHalf.trim();
  if (!/^FY\d{2,4}-H[12]$/i.test(s)) return null;
  if (s.includes('..') || s.includes('/') || s.includes('\\')) return null;
  return s.toUpperCase();
}

function teamDir(teamId) {
  const tid = sanitizeTeamId(teamId);
  if (!tid) return null;
  return path.join(getDataDir(), tid);
}

function planPath(teamId, fyHalf) {
  const tid = sanitizeTeamId(teamId);
  const fh = sanitizeFyHalf(fyHalf);
  if (!tid || !fh) return null;
  return path.join(getDataDir(), tid, `${fh}.json`);
}

function ensureTeamDir(teamId) {
  const dir = teamDir(teamId);
  if (!dir) return false;
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return true;
}

const SCHEMA_VERSION = 1;

function emptyPlan(teamId, fyHalf) {
  const tid = sanitizeTeamId(teamId);
  const fh = sanitizeFyHalf(fyHalf);
  return {
    teamId: tid,
    fyHalf: fh,
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    roster: [],
    calendar: { holidays: [], teamEvents: [] },
    releases: [],
    items: [],
  };
}

function migrateIfNeeded(plan) {
  if (!plan) return null;
  if (!plan.schemaVersion) plan.schemaVersion = 1;
  // future migrations here
  if (!plan.roster) plan.roster = [];
  if (!plan.calendar) plan.calendar = { holidays: [], teamEvents: [] };
  if (!plan.releases) plan.releases = [];
  if (!plan.items) plan.items = [];
  return plan;
}

function listPlans(teamId) {
  const tid = sanitizeTeamId(teamId);
  if (!tid) return [];
  const dir = teamDir(tid);
  if (!dir || !fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir);
  const out = [];
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    if (f === 'jira-cache.json') continue;
    const fy = f.replace(/\.json$/, '');
    if (!sanitizeFyHalf(fy)) continue;
    const p = path.join(dir, f);
    try {
      const stat = fs.statSync(p);
      out.push({ fyHalf: fy, updatedAt: stat.mtime.toISOString(), size: stat.size });
    } catch { /* ignore */ }
  }
  return out.sort((a, b) => a.fyHalf.localeCompare(b.fyHalf));
}

function getPlan(teamId, fyHalf) {
  const p = planPath(teamId, fyHalf);
  if (!p) return null;
  if (!fs.existsSync(p)) return null;
  try {
    const raw = fs.readFileSync(p, 'utf8');
    const data = JSON.parse(raw);
    return migrateIfNeeded(data);
  } catch (e) {
    console.warn('[capacityStore] getPlan parse error', teamId, fyHalf, e.message);
    return null;
  }
}

function savePlan(teamId, fyHalf, payload) {
  const p = planPath(teamId, fyHalf);
  if (!p) throw new Error('Invalid teamId or fyHalf');
  ensureTeamDir(teamId);
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const now = new Date().toISOString();
  const doc = {
    teamId: sanitizeTeamId(teamId),
    fyHalf: sanitizeFyHalf(fyHalf),
    schemaVersion: SCHEMA_VERSION,
    updatedAt: now,
    roster: Array.isArray(payload.roster) ? payload.roster : [],
    calendar: payload.calendar && typeof payload.calendar === 'object' ? {
      holidays: Array.isArray(payload.calendar.holidays) ? payload.calendar.holidays : [],
      teamEvents: Array.isArray(payload.calendar.teamEvents) ? payload.calendar.teamEvents : [],
    } : { holidays: [], teamEvents: [] },
    releases: Array.isArray(payload.releases) ? payload.releases : [],
    items: Array.isArray(payload.items) ? payload.items : [],
  };

  // atomic write tmp + rename
  const tmp = `${p}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2), 'utf8');
  fs.renameSync(tmp, p);
  return doc;
}

function updateSection(teamId, fyHalf, section, value) {
  const existing = getPlan(teamId, fyHalf) || emptyPlan(teamId, fyHalf);
  if (!existing) throw new Error('Invalid teamId/fyHalf');
  existing[section] = value;
  existing.updatedAt = new Date().toISOString();
  return savePlan(teamId, fyHalf, existing);
}

function copyPlan(teamId, fromHalf, toHalf) {
  const src = getPlan(teamId, fromHalf);
  if (!src) return null;
  const dest = {
    ...src,
    fyHalf: sanitizeFyHalf(toHalf),
    updatedAt: new Date().toISOString(),
  };
  // keep roster/releases, reset? spec: clone roster/releases into new half — keep items? spec says clone roster/releases
  // We'll copy roster, calendar, releases, but clear items (or keep? spec says clone roster/releases)
  // For Inc2 we copy roster, calendar, releases, clear items for fresh half
  dest.roster = src.roster || [];
  dest.calendar = src.calendar || { holidays: [], teamEvents: [] };
  dest.releases = src.releases || [];
  dest.items = [];
  return savePlan(teamId, toHalf, dest);
}

function deletePlan(teamId, fyHalf) {
  const p = planPath(teamId, fyHalf);
  if (!p || !fs.existsSync(p)) return false;
  fs.unlinkSync(p);
  return true;
}

function jiraCachePath(teamId) {
  const tid = sanitizeTeamId(teamId);
  if (!tid) return null;
  return path.join(getDataDir(), tid, 'jira-cache.json');
}

function getJiraCache(teamId) {
  const p = jiraCachePath(teamId);
  if (!p || !fs.existsSync(p)) return null;
  try {
    const raw = fs.readFileSync(p, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    console.warn('[capacityStore] getJiraCache parse error', teamId, e.message);
    return null;
  }
}

function setJiraCache(teamId, data) {
  const p = jiraCachePath(teamId);
  if (!p) throw new Error('Invalid teamId for cache');
  ensureTeamDir(teamId);
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${p}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, p);
  return data;
}

function isJiraCacheFresh(cache, ttlMs = 15 * 60 * 1000) {
  if (!cache || !cache.cachedAt) return false;
  const at = new Date(cache.cachedAt).getTime();
  if (!Number.isFinite(at)) return false;
  return Date.now() - at < ttlMs;
}

// ── SubTeams helpers — derive roster from subTeams counts ─────────────────
function deriveRosterFromSubTeams(subTeams, capacityRoles) {
  if (!Array.isArray(subTeams) || subTeams.length === 0) return [];
  const roster = [];
  for (const st of subTeams) {
    if (!st || typeof st !== 'object' || !st.id) continue;
    const sid = String(st.id).trim();
    const sname = String(st.name || sid).trim();
    const counts = st.counts && typeof st.counts === 'object' ? st.counts : {};
    for (const role of ['SWE', 'TL', 'QA']) {
      const raw = counts[role] ?? counts[role.toLowerCase()] ?? 0;
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0) continue;
      roster.push({
        id: `${sid}-${role.toLowerCase()}`,
        role,
        allocationPct: Math.round(n * 100),
        displayName: `${sname} ${role} x${n}`,
        subTeamId: sid,
        count: n,
      });
    }
  }
  return roster;
}

function getSubTeamsForCapacity(teamId) {
  try {
    const teamConfig = require('./teamConfig');
    const team = teamConfig.getTeamById(teamId);
    if (!team) return [];
    const st = team.subTeams || team.sub_teams || [];
    return Array.isArray(st) ? st : [];
  } catch (_) {
    return [];
  }
}

function getEffectiveCapacity(teamId) {
  try {
    const teamConfig = require('./teamConfig');
    const capacity = teamConfig.getCapacityConfig(teamId);
    const subTeams = getSubTeamsForCapacity(teamId);
    let derivedRoster = [];
    let halfCapacity = null;
    if (subTeams && subTeams.length) {
      derivedRoster = deriveRosterFromSubTeams(subTeams, capacity.roles);
      const rolePctMap = {};
      for (const r of capacity.roles || []) rolePctMap[r.key] = r.pct;
      let total = 0;
      for (const entry of derivedRoster) {
        const pct = rolePctMap[entry.role] ?? (entry.role === 'SWE' ? 0.8 : entry.role === 'TL' ? 0.4 : 0.8);
        const allocFrac = (entry.allocationPct || 100) / 100;
        total += pct * allocFrac;
      }
      halfCapacity = Math.round(total * 65 * 10) / 10;
    }
    return { ...capacity, subTeams, derivedRoster, halfCapacity };
  } catch (_) {
    try {
      const teamConfig = require('./teamConfig');
      return teamConfig.getCapacityConfig(teamId);
    } catch {
      return null;
    }
  }
}

// For tests: clear dir
function _clearTeam(teamId) {
  const dir = teamDir(teamId);
  if (dir && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = {
  getDataDir,
  sanitizeTeamId,
  sanitizeFyHalf,
  teamDir,
  planPath,
  listPlans,
  getPlan,
  savePlan,
  updateSection,
  copyPlan,
  deletePlan,
  emptyPlan,
  SCHEMA_VERSION,
  jiraCachePath,
  getJiraCache,
  setJiraCache,
  isJiraCacheFresh,
  deriveRosterFromSubTeams,
  getSubTeamsForCapacity,
  getEffectiveCapacity,
  _clearTeam,
};
