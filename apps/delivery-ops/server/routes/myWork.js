const express = require('express');
const { getJiraBaseUrl } = require('../utils/getJiraBaseUrl');
const router = express.Router();
const { getJira } = require('../utils/jiraClient');
const { loadTeamBoardConfig } = require('../utils/teamConfig');
const { resolveRole } = require('../services/myWorkRoleService');
const { buildMyWorkJql, buildForPreview } = require('../services/myWorkJqlService');
const path = require('path');
const fs = require('fs');

let QA_CONTACT_FIELD_MYWORK;
try {
  const { getFieldId: _getFieldId } = require('../utils/jiraFieldsConfig');
  const _id = _getFieldId('qaContact');
  if (!_id) {
    const _err = new Error(`jiraFieldsConfig missing field 'qaContact' — set it in server/config/jiraFieldsConfig.json`);
    _err.code = 'TEAM_CONFIG_MISSING'; _err.field = 'qaContact'; throw _err;
  }
  QA_CONTACT_FIELD_MYWORK = _id;
} catch (e) {
  if (e && e.code === 'TEAM_CONFIG_MISSING') throw e;
  const _err2 = new Error(`Failed to load QA contact field from jiraFieldsConfig: ${e && e.message || e}`);
  _err2.code = 'TEAM_CONFIG_MISSING'; _err2.field = 'qaContact'; throw _err2;
}

function getTeam(teamId) {
  const cfg = loadTeamBoardConfig();
  return (cfg.teams || []).find((t) => t.id === (teamId || '').toLowerCase()) || cfg.teams?.[0] || null;
}

function handleFromReq(req) {
  if (req.username) return String(req.username).trim().toLowerCase();
  if (req.jiraUser && (req.jiraUser.emailAddress || req.jiraUser.email)) return String(req.jiraUser.emailAddress || req.jiraUser.email).split('@')[0].trim().toLowerCase();
  if (req.jiraUser && req.jiraUser.name) return String(req.jiraUser.name).trim().toLowerCase();
  if (req.query.handle) return String(req.query.handle).trim().toLowerCase();
  if (req.query.username) return String(req.query.username).trim().toLowerCase();
  if (req.body?.handle) return String(req.body.handle).trim().toLowerCase();
  return 'namratha.singh';
}

router.get('/resolve-role', async (req, res) => {
  try {
    const teamId = req.query.teamId;
    const team = getTeam(teamId);
    if (!team) return res.status(404).json({ error: 'team not found' });
    const handle = handleFromReq(req);
    let jira = null;
    try { jira = await getJira(req.headers.authorization ? String(req.headers.authorization).replace(/^Bearer\s+/i,'') : null); } catch (_) {}
    const out = await resolveRole({ team, handle, jira });
    res.json({ teamId: team.id, handle, ...out });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/tab', async (req, res) => {
  try {
    const { teamId, tab, card } = req.query;
    const team = getTeam(teamId);
    if (!team) return res.status(404).json({ error: 'team not found' });
    const handle = handleFromReq(req);
    const jiraToken = req.headers.authorization ? String(req.headers.authorization).replace(/^Bearer\s+/i,'') : null;
    let orgGroups = []; let deptGroups = [];
    try {
      const jira = await getJira(jiraToken);
      const role = await resolveRole({ team, handle, jira });
      orgGroups = role.orgGroups || [];
      deptGroups = role.deptGroups || orgGroups;
    } catch (_) {}
    const jql = buildMyWorkJql({ team, tab: tab || 'assignee', card: card || null, handle, orgGroups, deptGroups });
    let total = 0;
    let issuesSample = [];
    let jqlUrl = null;
    if (jiraToken) {
      try {
        const jira = await getJira(jiraToken);
        total = await jira.searchCount(jql);
        const issues = await jira.searchAll(jql, `key,summary,issuetype,priority,status,assignee,${QA_CONTACT_FIELD_MYWORK},updated`, { pageSize: 50 });
        issuesSample = issues.slice(0, 5).map((iss) => ({ key: iss.key, summary: iss.fields?.summary, status: iss.fields?.status?.name }));
        jqlUrl = `${jira.env?.jiraBaseUrl || getJiraBaseUrl()}/issues/?jql=${encodeURIComponent(jql)}`;
      } catch (_) {}
    }
    res.json({ jql, total, issuesSample, jqlUrl, handle, tab, card });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/preview-jql', async (req, res) => {
  try {
    const { teamId, tab } = req.query;
    const team = getTeam(teamId);
    if (!team) return res.status(404).json({ error: 'team not found' });
    const handle = handleFromReq(req);
    const jql = buildForPreview({ team, tab: tab || 'assignee', handle });
    res.json({ jql, handle, tab });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// KPI + release buckets — reuse existing kpiService/statusService without changing them
router.get('/kpi-cards', async (req, res) => {
  try {
    const { teamId, tab } = req.query;
    const team = getTeam(teamId);
    if (!team) return res.status(404).json({ error: 'team not found' });
    const handle = handleFromReq(req);
    const kpiPath = require('../utils/teamConfig').KPI_CONFIG_PATH;
    const raw = fs.readFileSync(kpiPath, 'utf8');
    const cfg = raw ? JSON.parse(raw) : { teams: {}, standardKpis: [] };
    const teamKpis = (cfg.teams?.[team.id] || []);
    const standard = (cfg.standardKpis || []);
    const kpis = [...standard, ...teamKpis].slice().sort((a,b)=>(a.order??999)-(b.order??999));
    const jiraToken = req.headers.authorization ? String(req.headers.authorization).replace(/^Bearer\s+/i,'') : null;
    let jira = null;
    try { jira = await getJira(jiraToken); } catch (_) {}
    // build identity clause synchronously (distinct orgGroups vs deptGroups per tab)
    let orgGroups = []; let deptGroups = [];
    try { if (jira) { const role = await resolveRole({ team, handle, jira }); orgGroups = role.orgGroups || []; deptGroups = role.deptGroups || orgGroups; } } catch {}
    const kpiService = require('../services/kpiService');
    const results = [];
    for (const kpi of kpis) {
      let baseJql = kpi.baseQuery || '';
      try { const built = await kpiService.buildKpiCombinedJql(team.id, kpi.baseQuery, jiraToken, null); if (built) baseJql = built; } catch {}
      const identity = require('../services/myWorkJqlService').identityClause(tab||'assignee', handle, orgGroups, deptGroups);
      const jql = `(${baseJql}) AND (${identity}) AND statusCategory != Done ORDER BY updated DESC`;
      let total = 0;
      if (jira) try { total = await jira.searchCount(jql); } catch {}
      results.push({ id: kpi.id, name: kpi.name, order: kpi.order, jql, total });
    }
    res.json({ teamId: team.id, handle, kpis: results });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/release-buckets', async (req, res) => {
  try {
    const { teamId, tab } = req.query;
    const team = getTeam(teamId);
    if (!team) return res.status(404).json({ error: 'team not found' });
    const handle = handleFromReq(req);
    const jiraToken = req.headers.authorization ? String(req.headers.authorization).replace(/^Bearer\s+/i,'') : null;
    let jira = null; try { jira = await getJira(jiraToken); } catch {}
    let orgGroups = []; let deptGroups = [];
    try { if (jira) { const role = await resolveRole({ team, handle, jira }); orgGroups = role.orgGroups || []; deptGroups = role.deptGroups || orgGroups; } } catch {}
    const identity = require('../services/myWorkJqlService').identityClause(tab||'assignee', handle, orgGroups, deptGroups);
    // Reuse shared statusService.getActiveReleases via dynamic import (no TS compile needed — use jira versions directly)
    let releases = [];
    if (jira) {
      let pk = null;
      try { const { getDefaultReleaseProject } = require('../utils/releaseProjectsConfig'); pk = getDefaultReleaseProject(team.id); } catch (e) { if (e.code==='TEAM_CONFIG_MISSING' || (e.message && e.message.includes('releaseProjects'))) return res.status(400).json({ code:'TEAM_CONFIG_MISSING', field:'releaseProjects.primary', message:`Set releaseProjects.primary for ${team.id} in Admin`, error:e.message }); pk = team.projectKey || (team.custom_project_key ? String(team.custom_project_key).split(',')[0].trim() : null); }
      if (!pk) return res.status(400).json({ code:'TEAM_CONFIG_MISSING', field:'releaseProjects.primary', message:`Set releaseProjects.primary for ${team.id} in Admin` });
      try {
        const versions = await jira.getProjectVersions(pk);
        releases = (versions || []).filter((v) => !v.archived && !v.released).map((v) => v.name);
      } catch {}
    }
    // classify via shared logic inline (dots count)
    function classify(name) {
      const base = name.split('-').slice(1).join('-').split('-')[0] || name;
      const dots = (base.match(/\./g) || []).length;
      if (/(EA|RC|BETA|ALPHA)/i.test(name)) return 'Pre-release';
      if (dots === 1) return 'Major/Minor';
      if (dots === 2) return 'Maintenance';
      if (dots === 3) return 'Patch';
      return 'Unknown';
    }
    const buckets = { 'Major/Minor': [], Maintenance: [], Patch: [] };
    releases.forEach((r) => { const c = classify(r); if (buckets[c]) buckets[c].push(r); });
    const out = {};
    for (const [bucket, rels] of Object.entries(buckets)) {
      if (rels.length === 0) { out[bucket] = { releases: [], jql: null, total: 0 }; continue; }
      // build OR of payload JQLs (simplified: fixVersion in (...))
      const relOr = rels.map((r) => `fixVersion = "${r}"`).join(' OR ');
      const jql = `(${relOr}) AND (${identity}) AND statusCategory != Done ORDER BY updated DESC`;
      let total = 0;
      if (jira) try { total = await jira.searchCount(jql); } catch {}
      out[bucket] = { releases: rels, jql, total };
    }
    res.json({ teamId: team.id, handle, buckets: out });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
