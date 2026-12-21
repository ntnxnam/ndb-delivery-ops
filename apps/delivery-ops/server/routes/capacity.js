/**
 * capacity routes — Team Capacity Planning (spec §8, Inc 2 manual only)
 * Base: /api/capacity/:teamId — 404 if flag off or capacity.enabled false
 * No calc logic in routes; delegates to capacityService.
 * Product-agnostic, citation-free (domain math is SoT, no Jira here).
 */

const express = require('express');
const router = express.Router({ mergeParams: true });
const capacityService = require('../services/capacityService');
const capacityStore = require('../utils/capacityStore');

function requireEnabled(req, res, next) {
  const teamId = req.params.teamId;
  if (!teamId) return res.status(400).json({ error: 'teamId required' });
  if (!capacityService.isEnabledOrBypass(teamId)) {
    return res.status(404).json({ error: 'Capacity planning not enabled for this team or flag off' });
  }
  next();
}

// Feature-flag probe — no teamId required, never 404 on team (only on global flag off)
// GET /api/capacity/flag — client sidebar gate + page banner before team selected
router.get('/flag', (req, res) => {
  res.json({ enabled: capacityService.isFlagEnabled() });
});

// All capacity routes require enabled
router.use('/:teamId', requireEnabled);

// GET /api/capacity/:teamId/plans — list FY halves
router.get('/:teamId/plans', (req, res) => {
  const { teamId } = req.params;
  const list = capacityService.listPlans(teamId);
  res.json({ teamId: capacityStore.sanitizeTeamId(teamId), plans: list });
});

// GET /api/capacity/:teamId/plans/:fyHalf — plan + derived
router.get('/:teamId/plans/:fyHalf', async (req, res) => {
  const { teamId, fyHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!fh) return res.status(400).json({ error: 'Invalid fyHalf (expected FYxx-H1/H2)' });
  const plan = capacityService.getPlan(teamId, fh);
  if (!plan) return res.status(404).json({ error: 'Plan not found' });
  const derivedData = await capacityService.derivePlan(plan);
  res.json({ ...derivedData, teamId: plan.teamId, fyHalf: plan.fyHalf });
});

// PUT /api/capacity/:teamId/plans/:fyHalf/roster
router.put('/:teamId/plans/:fyHalf/roster', express.json({ limit: '1mb' }), (req, res) => {
  const { teamId, fyHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!fh) return res.status(400).json({ error: 'Invalid fyHalf' });
  try {
    const saved = capacityService.saveRoster(teamId, fh, req.body.roster || req.body);
    res.json({ ok: true, teamId: saved.teamId, fyHalf: saved.fyHalf, roster: saved.roster });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// PUT /api/capacity/:teamId/plans/:fyHalf/calendar
router.put('/:teamId/plans/:fyHalf/calendar', express.json({ limit: '1mb' }), (req, res) => {
  const { teamId, fyHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!fh) return res.status(400).json({ error: 'Invalid fyHalf' });
  try {
    const payload = req.body.calendar || req.body;
    const saved = capacityService.saveCalendar(teamId, fh, payload);
    res.json({ ok: true, teamId: saved.teamId, fyHalf: saved.fyHalf, calendar: saved.calendar });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// PUT /api/capacity/:teamId/plans/:fyHalf/releases
router.put('/:teamId/plans/:fyHalf/releases', express.json({ limit: '1mb' }), (req, res) => {
  const { teamId, fyHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!fh) return res.status(400).json({ error: 'Invalid fyHalf' });
  try {
    const releases = req.body.releases || req.body;
    const saved = capacityService.saveReleases(teamId, fh, releases);
    res.json({ ok: true, teamId: saved.teamId, fyHalf: saved.fyHalf, releases: saved.releases });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// PUT /api/capacity/:teamId/plans/:fyHalf/items
router.put('/:teamId/plans/:fyHalf/items', express.json({ limit: '1mb' }), (req, res) => {
  const { teamId, fyHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!fh) return res.status(400).json({ error: 'Invalid fyHalf' });
  try {
    const items = req.body.items || req.body;
    const saved = capacityService.saveItems(teamId, fh, items);
    res.json({ ok: true, teamId: saved.teamId, fyHalf: saved.fyHalf, items: saved.items });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// POST /api/capacity/:teamId/plans/:fyHalf/sync — pull Jira demand + merge
router.post('/:teamId/plans/:fyHalf/sync', async (req, res) => {
  const { teamId, fyHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!fh) return res.status(400).json({ error: 'Invalid fyHalf' });
  const force = String(req.query.force || '').toLowerCase() === 'true';
  const jiraToken = req.headers.authorization ? req.headers.authorization.replace(/^Bearer\s+/i, '').trim() : null;
  try {
    const result = await capacityService.syncPlan(teamId, fh, { jiraToken, force });
    res.json(result);
  } catch (e) {
    const status = e.statusCode || (e.code === 'manual-only' ? 400 : 500);
    if (status === 502 || e.statusCode === 502) {
      return res.status(502).json({ error: e.message, cachedAt: e.cachedAt || null });
    }
    if (status === 400 && e.code === 'manual-only') {
      return res.status(400).json({ error: 'manual-only' });
    }
    return res.status(status).json({ error: e.message });
  }
});

// POST /api/capacity/:teamId/plans/:fyHalf/copy-from/:otherHalf
router.post('/:teamId/plans/:fyHalf/copy-from/:otherHalf', (req, res) => {
  const { teamId, fyHalf, otherHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  const oh = capacityStore.sanitizeFyHalf(otherHalf);
  if (!fh || !oh) return res.status(400).json({ error: 'Invalid fyHalf' });
  const copied = capacityService.copyFrom(teamId, oh, fh);
  if (!copied) return res.status(404).json({ error: 'Source plan not found' });
  res.json({ ok: true, teamId: copied.teamId, fyHalf: copied.fyHalf, from: oh });
});

// GET /api/capacity/:teamId/plans/:fyHalf/export.csv
router.get('/:teamId/plans/:fyHalf/export.csv', async (req, res) => {
  const { teamId, fyHalf } = req.params;
  const fh = capacityStore.sanitizeFyHalf(fyHalf);
  if (!fh) return res.status(400).json({ error: 'Invalid fyHalf' });
  const plan = capacityService.getPlan(teamId, fh);
  if (!plan) return res.status(404).json({ error: 'Plan not found' });
  const derivedData = await capacityService.derivePlan(plan);
  const csv = capacityService.exportCsv(derivedData);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${teamId}-${fh}.csv"`);
  res.send(csv);
});

module.exports = router;
