const express = require('express');
const { apiLimiter } = require('../middleware/security');
const { validateJiraTokenMiddleware } = require('../middleware/auth/jira');
const { requireAuth } = require('../middleware/authMiddleware');
const svc = require('../services/componentReportService');
const { getTeamById, loadTeamBoardConfig } = require('../utils/teamConfig');

const router = express.Router();
const auth = [apiLimiter, validateJiraTokenMiddleware, requireAuth('releaseVersions')];

router.get('/list', auth, async (req, res) => {
  try {
    if (!req.jiraToken) return res.status(401).json({ error: 'JIRA token required' });
    const teamId = String(req.query.productId || req.query.team || '').trim() || loadTeamBoardConfig().defaultTeamId || 'ndb';
    const team = getTeamById(teamId);
    if (!team?.projectKey) return res.status(400).json({ error: `Unknown team '${teamId}'` });
    if (req.session && !req.session.componentListByProject) req.session.componentListByProject = {};
    const cached = req.session?.componentListByProject?.[team.projectKey];
    if (req.query.refresh !== 'true' && cached && Date.now() - cached.cachedAt < 3600000) return res.json(cached.result);
    const result = await svc.fetchComponentsFromERA(req.jiraToken, team.projectKey, teamId);
    if (req.session?.componentListByProject) req.session.componentListByProject[team.projectKey] = { result, cachedAt: Date.now() };
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/health', auth, async (req, res) => {
  try {
    const { component, team: teamIdRaw } = req.query;
    if (!component) return res.status(400).json({ error: 'component required' });
    if (!req.jiraToken) return res.status(401).json({ error: 'JIRA token required' });
    const teamId = teamIdRaw || loadTeamBoardConfig().defaultTeamId;
    const payload = await svc.fetchComponentPayload(component, req.jiraToken, teamId);
    const { health, actions } = svc.getHealthForPayload(component, payload);
    const team = getTeamById(teamId);
    const cached = team && req.session?.componentListByProject?.[team.projectKey];
    const cachedEntry = cached?.result?.components?.find((c) => c.name === component) || null;
    const ownership = svc.resolveOwner(component, cachedEntry?.lead || null, teamId);
    res.json({ health, actions, ownership });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/data', auth, async (req, res) => {
  try {
    const { component, team: teamId } = req.query;
    if (!component) return res.status(400).json({ error: 'component required' });
    if (!req.jiraToken) return res.status(401).json({ error: 'JIRA token required' });
    const payload = await svc.fetchComponentPayload(component, req.jiraToken, teamId);
    const outstanding = svc.getOutstandingList(payload);
    const { byRelease, releaseOrder, staleProjects } = svc.getProjectBreakdown(payload, teamId);
    const availableReleases = svc.getAvailableReleases(payload, teamId);
    res.json({ outstanding, projectBreakdown: { byRelease, releaseOrder }, staleProjects, availableReleases });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/kpi-breakdown', auth, async (req, res) => {
  try {
    const { component, team: teamId, fixVersion } = req.query;
    if (!component) return res.status(400).json({ error: 'component required' });
    if (!req.jiraToken) return res.status(401).json({ error: 'JIRA token required' });
    const fixVersionScope = fixVersion ? `fixVersion = "${String(fixVersion).replace(/"/g, '\\"')}"` : null;
    const result = await svc.getComponentKpiBreakdown({ component, teamId: teamId || loadTeamBoardConfig().defaultTeamId, jiraToken: req.jiraToken, fixVersionScope });
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
