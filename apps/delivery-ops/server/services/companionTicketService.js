const path = require('path');
const { JIRA_API_V2 } = require('../config/api');
const { getJira, wrapJiraError } = require('../utils/jiraClient');
const cfg = require('../config/companionTicketsConfig.json');

const TEMPLATES = Array.isArray(cfg.templates) ? cfg.templates : [];
const TIMEOUT_MS = 15000;

function getTemplates(teamId) {
  try {
    const tc = require('../utils/teamConfig');
    const tid = teamId ? String(teamId).trim().toLowerCase() : (tc.loadTeamBoardConfig().defaultTeamId || 'ndb').toLowerCase();
    const list = tc.getCompanionTemplates(tid);
    if (Array.isArray(list) && list.length) return list;
  } catch {}
  return TEMPLATES;
}

function renderTpl(tpl, vars) {
  return String(tpl).replace(/\{\{version\}\}/g, vars.version || '');
}

function releaseCompanionLabel(version) {
  const v = String(version || '').trim().toLowerCase();
  return v ? `${v}-release-companion` : null;
}

function buildDesiredTickets(version, opts = {}) {
  if (version && typeof version === 'object' && !Array.isArray(version) && !opts.version && (version.version || version.teamId)) { opts = version; version = opts.version; }
  const teamId = opts.teamId || opts.productId || opts.team_id || null;
  const source = Array.isArray(opts.templates) ? opts.templates : getTemplates(teamId);
  const autoLabel = releaseCompanionLabel(version);
  return source.map(t => {
    const baseLabels = Array.isArray(t.labels) ? [...t.labels] : [];
    if (autoLabel && !baseLabels.includes(autoLabel)) baseLabels.push(autoLabel);
    return {
      id: t.id,
      projectKey: t.projectKey,
      summary: renderTpl(t.summaryTpl, { version }),
      description: renderTpl(t.descriptionTpl || '', { version }),
      issuetype: t.issuetype || 'Task',
      fixVersion: t.fixVersionFromRelease ? version : null,
      labels: baseLabels.length ? baseLabels : undefined,
      priority: t.priority || undefined,
      isSecurity: !!(t.labels && t.labels.includes('security')) || String(t.summaryTpl).toLowerCase().includes('[security]'),
    };
  });
}

async function checkCompanionTickets(jiraToken, { version, teamId, productId, team_id }) {
  if (!version) { const e = new Error('version is required'); e.statusCode = 400; throw e; }
  const desired = buildDesiredTickets(version, { teamId: teamId || productId || team_id });
  const autoLabel = releaseCompanionLabel(version);
  const jira = await getJira(jiraToken);
  const results = [];
  for (const d of desired) {
    // Combined OR check as requested: label in (...) OR summary ~ "xxx" OR fixVersion = xxx
    // Single JQL covers all three signals; JQL-400 on summary~ (brackets) handled by splitting OR
    const hasBrackets = /[\[\]]/.test(d.summary);
    const quotedSummary = d.summary.replace(/"/g, '\\"').slice(0, 80);
    let combinedJql;
    if (autoLabel && !hasBrackets) {
      combinedJql = `project = ${d.projectKey} AND (labels in ("${autoLabel}") OR summary ~ "${quotedSummary}" OR fixVersion = "${version}")`;
    } else if (autoLabel && hasBrackets) {
      // brackets break summary~ -> use labels OR fixVersion only
      combinedJql = `project = ${d.projectKey} AND (labels in ("${autoLabel}") OR fixVersion = "${version}")`;
    } else {
      combinedJql = `project = ${d.projectKey} AND (summary ~ "${quotedSummary}" OR fixVersion = "${version}")`;
    }
    try {
      const res = await jira.get('/rest/api/2/search', { params: { jql: combinedJql, maxResults: 50, fields: 'key,summary,fixVersions,status,issuetype,labels,created' }, timeout: TIMEOUT_MS });
      const issues = res.data?.issues || [];
      const exactMatches = issues.filter(it => String(it.fields?.summary || '').trim() === d.summary);
      const hasDupes = exactMatches.length > 1;
      const dupes = hasDupes ? exactMatches.map(it => ({
        issueKey: it.key,
        status: it.fields?.status?.name,
        fixVersions: (it.fields?.fixVersions || []).map(v => v.name),
        labels: it.fields?.labels || [],
        summary: it.fields?.summary,
        created: it.fields?.created
      })).sort((a,b) => new Date(a.created) - new Date(b.created)) : [];
      const keeper = hasDupes ? dupes[0] : null;
      const exact = exactMatches[0];
      if (exact) {
        const actualFixVersions = (exact.fields?.fixVersions || []).map(v => v.name);
        const actualLabels = Array.isArray(exact.fields?.labels) ? exact.fields.labels : [];
        const mismatches = [];
        if (d.fixVersion && !actualFixVersions.includes(d.fixVersion)) mismatches.push('fixVersion');
        const missingLabels = (d.labels || []).filter(l => !actualLabels.includes(l));
        if (missingLabels.length) mismatches.push('label');
        if (String(exact.fields?.summary || '').trim() !== d.summary) mismatches.push('summary');
        results.push({
          ...d,
          exists: true,
          issueKey: exact.key,
          status: exact.fields?.status?.name,
          fixVersions: actualFixVersions,
          labels: actualLabels,
          actualSummary: exact.fields?.summary,
          mismatches,
          missingLabels,
          hasMismatches: mismatches.length > 0,
          hasDupes,
          dupes,
          keeper,
          citedJql: combinedJql
        });
        continue;
      }
      // No exact summary among OR hits -> check if any OR hit contains version (old dash drift) -> summary mismatch
      const versionHit = issues.find(it => String(it.fields?.summary || '').includes(version) || String(it.fields?.summary || '').toLowerCase().includes(version.toLowerCase()));
      if (versionHit) {
        const actualFixVersions = (versionHit.fields?.fixVersions || []).map(v => v.name);
        const actualLabels = Array.isArray(versionHit.fields?.labels) ? versionHit.fields.labels : [];
        results.push({
          ...d,
          exists: true,
          issueKey: versionHit.key,
          status: versionHit.fields?.status?.name,
          fixVersions: actualFixVersions,
          labels: actualLabels,
          actualSummary: versionHit.fields?.summary,
          mismatches: ['summary'],
          hasMismatches: true,
          hasDupes,
          dupes,
          keeper,
          mismatchDetail: `Summary differs: expected "${d.summary}" but found "${versionHit.fields?.summary}"`,
          citedJql: combinedJql
        });
        continue;
      }
      // OR returned 0 or no version hit -> truly missing (or pre-label historical without label yet)
      if (!issues.length) {
        results.push({ ...d, exists: false, citedJql: combinedJql, hasDupes: false, dupes: [] });
        continue;
      }
      // OR had hits but none match this template -> this template missing (other template with same label exists, e.g. LBDR 2 tickets share label)
      results.push({ ...d, exists: false, citedJql: combinedJql, hasDupes: false, dupes: [] });
      continue;
    } catch (e) {
      // JQL 400 or other -> fall through to legacy split queries (same as before for safety)
      // keep legacy handling below
    }
    // Legacy fallback (kept for 400/split safety)
    const safeJql = `project = ${d.projectKey} AND summary ~ "${d.summary.replace(/"/g, '\\"').slice(0, 80)}"`;
    try {
      const res = await jira.get('/rest/api/2/search', { params: { jql: safeJql, maxResults: 20, fields: 'key,summary,fixVersions,status,issuetype' }, timeout: TIMEOUT_MS });
      const issues = res.data?.issues || [];
      const exact = issues.find(it => String(it.fields?.summary || '').trim() === d.summary);
      if (exact) {
        const actualFixVersions = (exact.fields?.fixVersions || []).map(v => v.name);
        const actualLabels = Array.isArray(exact.fields?.labels) ? exact.fields.labels : [];
        const mismatches = [];
        if (d.fixVersion && !actualFixVersions.includes(d.fixVersion)) mismatches.push('fixVersion');
        const missingLabels = (d.labels || []).filter(l => !actualLabels.includes(l));
        if (missingLabels.length) mismatches.push('label');
        results.push({
          ...d,
          exists: true,
          issueKey: exact.key,
          status: exact.fields?.status?.name,
          fixVersions: actualFixVersions,
          labels: actualLabels,
          actualSummary: exact.fields?.summary,
          mismatches,
          missingLabels,
          hasMismatches: mismatches.length > 0
        });
      } else {
        const jql2 = `project = ${d.projectKey} AND fixVersion = "${version}"`;
        try {
          const res2 = await jira.get('/rest/api/2/search', { params: { jql: jql2, maxResults: 50, fields: 'key,summary,fixVersions,labels,status' }, timeout: TIMEOUT_MS });
          const exact2 = (res2.data?.issues || []).find(it => String(it.fields?.summary || '').trim() === d.summary);
          if (exact2) {
            const actualFixVersions = (exact2.fields?.fixVersions || []).map(v => v.name);
            const actualLabels = Array.isArray(exact2.fields?.labels) ? exact2.fields.labels : [];
            const mismatches = [];
            if (d.fixVersion && !actualFixVersions.includes(d.fixVersion)) mismatches.push('fixVersion');
            const missingLabels = (d.labels || []).filter(l => !actualLabels.includes(l));
            if (missingLabels.length) mismatches.push('label');
            results.push({
              ...d,
              exists: true,
              issueKey: exact2.key,
              status: exact2.fields?.status?.name,
              fixVersions: actualFixVersions,
              labels: actualLabels,
              actualSummary: exact2.fields?.summary,
              mismatches,
              missingLabels,
              hasMismatches: mismatches.length > 0
            });
          } else results.push({ ...d, exists: false });
        } catch (_) { results.push({ ...d, exists: false }); }
      }
    } catch (e) {
      const isJql400 = e.response?.status === 400 && String(e.response?.data?.errorMessages || '').toLowerCase().includes('text query');
      if (isJql400 || e.response?.status === 400) {
        try {
          const jql2 = `project = ${d.projectKey} AND fixVersion = "${version}"`;
          const res2 = await jira.get('/rest/api/2/search', { params: { jql: jql2, maxResults: 50, fields: 'key,summary,status,fixVersions' }, timeout: TIMEOUT_MS });
          const exact2 = (res2.data?.issues || []).find(it => String(it.fields?.summary || '').trim() === d.summary);
          if (exact2) {
            const actualFixVersions = (exact2.fields?.fixVersions || []).map(v => v.name);
            const actualLabels = Array.isArray(exact2.fields?.labels) ? exact2.fields.labels : [];
            const mismatches = [];
            if (d.fixVersion && !actualFixVersions.includes(d.fixVersion)) mismatches.push('fixVersion');
            const missingLabels = (d.labels || []).filter(l => !actualLabels.includes(l));
            if (missingLabels.length) mismatches.push('label');
            results.push({
              ...d,
              exists: true,
              issueKey: exact2.key,
              status: exact2.fields?.status?.name,
              fixVersions: actualFixVersions,
              labels: actualLabels,
              actualSummary: exact2.fields?.summary,
              mismatches,
              missingLabels,
              hasMismatches: mismatches.length > 0
            });
            continue;
          }
        } catch (_) {}
      }
      // true missing (even label+fixVersion had 0 hits) — don't surface JQL bracket error as user-visible error
      results.push({ ...d, exists: false });
    }
  }
  return { version, tickets: results, missingCount: results.filter(r => !r.exists).length };
}

async function createCompanionTickets(jiraToken, { version, ids, teamId, productId, team_id }) {
  if (!version) { const e = new Error('version is required'); e.statusCode = 400; throw e; }
  const desired = buildDesiredTickets(version, { teamId: teamId || productId || team_id });
  const wanted = ids && Array.isArray(ids) && ids.length ? desired.filter(d => ids.includes(d.id)) : desired;
  if (!wanted.length) { const e = new Error('No matching templates for ids'); e.statusCode = 400; throw e; }
  const jira = await getJira(jiraToken);
  const created = [];
  const skipped = [];
  for (const d of wanted) {
    // dedup: single OR JQL — label in (...) OR summary ~ "xxx" OR fixVersion = xxx
    const autoLabel = releaseCompanionLabel(version);
    const hasBrackets = /[\[\]]/.test(d.summary);
    const quotedSummary = d.summary.replace(/"/g, '\\"').slice(0, 80);
    let checkJql;
    if (autoLabel && !hasBrackets) checkJql = `project = ${d.projectKey} AND (labels in ("${autoLabel}") OR summary ~ "${quotedSummary}" OR fixVersion = "${version}")`;
    else if (autoLabel) checkJql = `project = ${d.projectKey} AND (labels in ("${autoLabel}") OR fixVersion = "${version}")`;
    else checkJql = `project = ${d.projectKey} AND (summary ~ "${quotedSummary}" OR fixVersion = "${version}")`;
    let alreadyExists = null;
    try {
      const res = await jira.get('/rest/api/2/search', { params: { jql: checkJql, maxResults: 50, fields: 'key,summary' }, timeout: TIMEOUT_MS });
      const hit = (res.data?.issues || []).find(it => String(it.fields?.summary || '').trim() === d.summary);
      if (hit) alreadyExists = hit;
    } catch (_) {
      // fallback split if OR 400s
      if (autoLabel) {
        try {
          const labelJql = `project = ${d.projectKey} AND labels = "${autoLabel}"`;
          const res = await jira.get('/rest/api/2/search', { params: { jql: labelJql, maxResults: 50, fields: 'key,summary' }, timeout: TIMEOUT_MS });
          const hit = (res.data?.issues || []).find(it => String(it.fields?.summary || '').trim() === d.summary);
          if (hit) alreadyExists = hit;
        } catch (_) {}
      }
    }
    if (alreadyExists) { skipped.push({ id: d.id, projectKey: d.projectKey, summary: d.summary, issueKey: alreadyExists.key, reason: 'already exists' }); continue; }
    const fields = {
      project: { key: d.projectKey },
      summary: d.summary,
      description: d.description,
      issuetype: { name: d.issuetype },
    };
    if (d.fixVersion) fields.fixVersions = [{ name: d.fixVersion }];
    if (d.labels && d.labels.length) fields.labels = d.labels;
    if (d.priority) fields.priority = { name: d.priority };
    // Attempt to handle mandatory Component/s via retry similar to JCH
    try {
      const res = await jira.post(JIRA_API_V2.CREATE_ISSUE, { fields }, { timeout: TIMEOUT_MS });
      created.push({ id: d.id, projectKey: d.projectKey, summary: d.summary, issueKey: res.data?.key, issueId: res.data?.id });
    } catch (e) {
      const msg = e.response?.data?.errors ? Object.values(e.response.data.errors).join(' ') : '';
      const msg2 = (e.response?.data?.errorMessages || []).join(' ');
      const combined = `${msg} ${msg2}`.toLowerCase();
      if ((e.response?.status === 400 || e.statusCode === 400) && combined.includes('component') && combined.includes('required')) {
        try {
          const compRes = await jira.get(`${JIRA_API_V2.BASE_URL}/rest/api/2/project/${d.projectKey}/components`, { timeout: TIMEOUT_MS });
          const comps = Array.isArray(compRes.data) ? compRes.data : [];
          if (comps.length) {
            const compName = comps[0].name || comps[0].id;
            fields.components = [{ name: compName }];
            const res2 = await jira.post(JIRA_API_V2.CREATE_ISSUE, { fields }, { timeout: TIMEOUT_MS });
            created.push({ id: d.id, projectKey: d.projectKey, summary: d.summary, issueKey: res2.data?.key, issueId: res2.data?.id });
            continue;
          }
        } catch (_) {}
      }
      const w = wrapJiraError(e, `Failed to create ${d.projectKey} ticket`);
      skipped.push({ id: d.id, projectKey: d.projectKey, summary: d.summary, error: w.message, statusCode: w.statusCode });
    }
  }
  return { version, created, skipped, total: wanted.length };
}

module.exports = { buildDesiredTickets, checkCompanionTickets, createCompanionTickets, TEMPLATES };
