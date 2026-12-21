/**
 * capacityJiraSync — Jira → WorkItem mapping for Team Capacity Planning (spec §4, §5.5, §6)
 * Uses shared Jira v2 connector search (paginated). No hardcoded field ids.
 * Input: capacity.demandJql + capacity.fields {size, priority, workstream, qaEffort} + tshirt table.
 * Product-agnostic, no NDB literals.
 */

const { getJira } = require('../utils/jiraClient');

function extractFieldValue(raw) {
  if (raw == null) return null;
  if (typeof raw === 'string' || typeof raw === 'number') return raw;
  if (typeof raw === 'object') {
    if (typeof raw.value === 'string' || typeof raw.value === 'number') return raw.value;
    if (typeof raw.name === 'string') return raw.name;
    if (typeof raw.displayName === 'string') return raw.displayName;
    // array of strings/objects — take first
    if (Array.isArray(raw) && raw.length) return extractFieldValue(raw[0]);
  }
  return null;
}

function normalizeSizeRaw(rawSize, tshirtConfig) {
  const s = rawSize != null ? String(rawSize).trim() : '';
  if (!s) return { size: null, unmatched: true };
  const norm = s.trim();
  // match against tshirt sizes case-insensitive but return canonical case
  const tshirtSizes = Array.isArray(tshirtConfig) ? tshirtConfig.map((r) => String(r.size).trim()).filter(Boolean) : [];
  const found = tshirtSizes.find((sz) => sz.toLowerCase() === norm.toLowerCase());
  if (found) return { size: found, unmatched: false };
  return { size: null, unmatched: true, raw: norm };
}

function buildFieldsParam(fieldsConfig) {
  const base = ['summary', 'fixVersions', 'issuetype', 'status'];
  const custom = [];
  if (fieldsConfig && typeof fieldsConfig === 'object') {
    for (const k of ['size', 'priority', 'workstream', 'qaEffort']) {
      const fid = fieldsConfig[k];
      if (fid && typeof fid === 'string' && fid.trim()) custom.push(fid.trim());
    }
  }
  const all = [...base, ...custom];
  // dedup
  return [...new Set(all)].join(',');
}

function findReleaseId(fixVersions, releases) {
  if (!Array.isArray(fixVersions) || !fixVersions.length) return null;
  if (!Array.isArray(releases) || !releases.length) return null;
  // build map from fixVersion name lowercased -> release id
  const map = new Map();
  for (const r of releases) {
    const key = r.jiraFixVersion || r.name;
    if (!key) continue;
    map.set(String(key).trim().toLowerCase(), r.id);
  }
  for (const fv of fixVersions) {
    const name = fv && typeof fv.name === 'string' ? fv.name.trim().toLowerCase() : null;
    if (!name) continue;
    if (map.has(name)) return map.get(name);
  }
  return null;
}

function mapIssueToWorkItem(issue, idx, ctx) {
  const { fields: fieldsConfig, tshirt, releases, warnings } = ctx;
  const jiraKey = issue.key;
  const f = issue.fields || {};

  const title = typeof f.summary === 'string' ? f.summary : String(f.summary || '');

  // releaseId
  const fixVersions = Array.isArray(f.fixVersions) ? f.fixVersions : [];
  let releaseId = findReleaseId(fixVersions, releases);
  if (releaseId == null) {
    warnings.push({ jiraKey, type: 'unmatchedRelease', message: `No matching release for fixVersions ${JSON.stringify(fixVersions.map((x) => x.name || ''))}` });
  }

  // size / estimate
  let sizeFieldId = fieldsConfig && fieldsConfig.size ? String(fieldsConfig.size).trim() : '';
  let rawSize = null;
  if (sizeFieldId) rawSize = extractFieldValue(f[sizeFieldId]);
  const { size, unmatched, raw } = normalizeSizeRaw(rawSize, tshirt);
  if (unmatched) {
    warnings.push({ jiraKey, type: 'unsized', message: raw ? `Unknown size '${raw}'` : 'Missing size' });
  }
  const estimate = { mode: 'tshirt', size: size || null };

  // priority
  let priority = idx + 1; // JQL order fallback
  if (fieldsConfig && fieldsConfig.priority) {
    const pid = String(fieldsConfig.priority).trim();
    if (pid) {
      const rawP = extractFieldValue(f[pid]);
      if (rawP != null && String(rawP).trim() !== '') {
        const n = parseInt(String(rawP).trim(), 10);
        if (Number.isFinite(n) && n > 0) priority = n;
      }
    }
  }

  // workstream
  let workstream;
  if (fieldsConfig && fieldsConfig.workstream) {
    const wid = String(fieldsConfig.workstream).trim();
    if (wid) {
      const rawW = extractFieldValue(f[wid]);
      if (rawW != null && String(rawW).trim() !== '') workstream = String(rawW).trim();
    }
  }

  // qaEffortDays
  let qaEffortDays;
  if (fieldsConfig && fieldsConfig.qaEffort) {
    const qid = String(fieldsConfig.qaEffort).trim();
    if (qid) {
      const rawQ = extractFieldValue(f[qid]);
      if (rawQ != null && String(rawQ).trim() !== '') {
        const qn = Number(String(rawQ).trim());
        if (Number.isFinite(qn)) qaEffortDays = qn;
      }
    }
  }

  // Store status/type for actuals §5.8 (display-only)
  const jiraStatus = typeof f.status?.name === 'string' ? f.status.name : (typeof f.status === 'string' ? f.status : null);
  const jiraIssueType = typeof f.issuetype?.name === 'string' ? f.issuetype.name : (typeof f.issuetype === 'string' ? f.issuetype : null);

  const item = {
    id: jiraKey,
    source: 'jira',
    jiraKey,
    title,
    kind: 'build',
    releaseId: releaseId || null,
    priority,
    estimate,
    bufferPct: 0,
    workstream,
    qaEffortDays,
    jiraStatus,
    jiraIssueType,
  };
  // clean undefined
  if (workstream == null) delete item.workstream;
  if (qaEffortDays == null) delete item.qaEffortDays;
  if (!jiraStatus) delete item.jiraStatus;
  if (!jiraIssueType) delete item.jiraIssueType;

  return item;
}

async function buildChildMap(parentKeys, fields, jira, opts = {}) {
  if (!Array.isArray(parentKeys) || !parentKeys.length) return {};
  const parentLinkField = fields && typeof fields.parentLink === 'string' ? String(fields.parentLink).trim() : '';
  if (!parentLinkField) return {};
  // JQL: parent in (KEY-1, KEY-2 ...) or custom parentLink field — no hardcoded ids, uses capacity.fields.parentLink
  const fieldName = parentLinkField;
  // Chunk to avoid JQL length: 50 keys per query
  const chunkSize = 50;
  const map = {};
  for (let i = 0; i < parentKeys.length; i += chunkSize) {
    const chunk = parentKeys.slice(i, i + chunkSize);
    const jql = `${fieldName} in (${chunk.join(', ')})`;
    const fieldsParam = 'key,parent,status,issuetype';
    let issues = [];
    if (typeof jira.searchAll === 'function') {
      issues = await jira.searchAll(jql, fieldsParam, { pageSize: 100, perPageDelayMs: 0 });
    } else if (typeof jira.get === 'function') {
      const { searchPages } = require('../utils/jiraClient');
      issues = await searchPages(null, jql, fieldsParam, { pageSize: 100, maxTotal: Infinity });
    }
    for (const issue of issues) {
      const f = issue.fields || {};
      // parent key may be in f.parent.key or f[parentLinkField]
      let pk = null;
      if (f.parent && typeof f.parent.key === 'string') pk = f.parent.key;
      else if (parentLinkField && f[parentLinkField]) {
        const v = f[parentLinkField];
        if (typeof v === 'string') pk = v;
        else if (v && typeof v.key === 'string') pk = v.key;
        else if (Array.isArray(v) && v[0]?.key) pk = v[0].key;
      }
      if (!pk) continue;
      if (!map[pk]) map[pk] = [];
      const status = typeof f.status?.name === 'string' ? f.status.name : (typeof f.status === 'string' ? f.status : '');
      const issueType = typeof f.issuetype?.name === 'string' ? f.issuetype.name : (typeof f.issuetype === 'string' ? f.issuetype : '');
      map[pk].push({ status, issueType, key: issue.key });
    }
  }
  return map;
}

async function fetchKtloCount({ ktloJql }, jiraToken, opts = {}) {
  const jql = ktloJql && String(ktloJql).trim();
  if (!jql) return 0;
  const getJiraFn = opts.getJira || getJira;
  const jira = await getJiraFn(jiraToken);
  const fieldsParam = 'key,status,resolutiondate,updated';
  let issues = [];
  if (typeof jira.searchAll === 'function') {
    issues = await jira.searchAll(jql, fieldsParam, { pageSize: 100, perPageDelayMs: 0 });
  } else {
    const { searchPages } = require('../utils/jiraClient');
    issues = await searchPages(jiraToken, jql, fieldsParam, { pageSize: 100, maxTotal: Infinity });
  }
  return Array.isArray(issues) ? issues.length : 0;
}

async function fetchDemandIssues({ demandJql, fields, tshirt, releases }, jiraToken, opts = {}) {
  const jql = demandJql && String(demandJql).trim();
  if (!jql) {
    const err = new Error('manual-only');
    err.statusCode = 400;
    err.code = 'manual-only';
    throw err;
  }

  const fieldsParam = buildFieldsParam(fields);

  // Allow injection for tests
  const getJiraFn = opts.getJira || getJira;

  const jira = await getJiraFn(jiraToken);

  // searchAll handles pagination
  let rawIssues = [];
  if (typeof jira.searchAll === 'function') {
    rawIssues = await jira.searchAll(jql, fieldsParam, { pageSize: 100, perPageDelayMs: 0 });
  } else if (typeof jira.get === 'function') {
    // fallback paginated get
    const { searchPages } = require('../utils/jiraClient');
    rawIssues = await searchPages(jiraToken, jql, fieldsParam, { pageSize: 100, maxTotal: Infinity });
  } else {
    throw new Error('Jira connector missing search method');
  }

  const warnings = [];
  const items = rawIssues.map((issue, idx) => mapIssueToWorkItem(issue, idx, { fields, tshirt, releases, warnings }));

  return { items, warnings, rawIssues };
}

module.exports = {
  fetchDemandIssues,
  buildChildMap,
  fetchKtloCount,
  mapIssueToWorkItem,
  normalizeSizeRaw,
  extractFieldValue,
  buildFieldsParam,
  findReleaseId,
};
