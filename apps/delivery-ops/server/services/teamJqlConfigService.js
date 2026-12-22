/**
 * Team JQL Config service — separate per-team store for popup (Text + JQL).
 * Separate config file: teamJqlConfigs.json keyed by teamId.
 */
const crypto = require('crypto');
const { loadTeamBoardConfig, loadTeamJqlConfigs, saveTeamJqlConfigs, normalizeTeamId } = require('../utils/teamConfig');

function httpError(statusCode, error, message) {
  const err = new Error(message || error);
  err.statusCode = statusCode;
  err.publicError = error;
  return err;
}

function genId() {
  return 'cfg_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');
}

function validateEntry(entry) {
  const label = String(entry.label || entry.text || entry.name || '').trim();
  if (!label) throw httpError(400, 'label is required', 'Text / label is required');
  if (label.length > 80) throw httpError(400, 'label too long', 'Text must be ≤80 chars');
  const jql = String(entry.jql || entry.baseQuery || '').trim();
  if (!jql) throw httpError(400, 'jql is required', 'JQL is required');
  if (jql.length > 4000) throw httpError(400, 'jql too long', 'JQL must be ≤4000 chars');
  return { label, jql };
}

function ensureTeamExists(teamId) {
  const nid = normalizeTeamId(teamId);
  if (!nid) throw httpError(400, 'teamId is required');
  const cfg = loadTeamBoardConfig();
  const found = (cfg.teams || []).find((t) => normalizeTeamId(t.id) === nid);
  if (!found) throw httpError(404, 'Team not found', `Team "${teamId}" not found`);
  return nid;
}

function listForTeam(teamId) {
  const nid = ensureTeamExists(teamId);
  const store = loadTeamJqlConfigs();
  return { teamId: nid, items: Array.isArray(store.teams[nid]) ? store.teams[nid] : [] };
}

function saveForTeam(teamId, items, actor) {
  const nid = ensureTeamExists(teamId);
  if (!Array.isArray(items)) throw httpError(400, 'items must be array');
  if (items.length > 50) throw httpError(400, 'too many items', 'Max 50 configs per team');
  const seenIds = new Set();
  const normalized = [];
  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    if (!raw || typeof raw !== 'object') throw httpError(400, `items[${i}] must be object`);
    const { label, jql } = validateEntry(raw);
    let id = String(raw.id || '').trim() || genId();
    if (seenIds.has(id)) id = genId();
    seenIds.add(id);
    const now = new Date().toISOString();
    const prevById = (() => {
      try {
        const s = loadTeamJqlConfigs();
        return (s.teams[nid] || []).find((x) => x.id === raw.id);
      } catch { return null; }
    })();
    normalized.push({
      id,
      label,
      jql,
      createdAt: prevById?.createdAt || raw.createdAt || now,
      updatedAt: now,
      createdBy: prevById?.createdBy || raw.createdBy || String(actor || '').trim().toLowerCase() || 'unknown',
      updatedBy: String(actor || '').trim().toLowerCase() || 'unknown',
    });
  }
  const store = loadTeamJqlConfigs();
  store.teams[nid] = normalized;
  saveTeamJqlConfigs(store);
  return { teamId: nid, items: normalized };
}

module.exports = { listForTeam, saveForTeam, genId };
