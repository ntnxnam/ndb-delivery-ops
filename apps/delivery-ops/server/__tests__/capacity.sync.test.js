/**
 * capacity — Inc 5a sync (Jira demand) — mapping, overrides, idempotent, removedFromJira, warnings, cache, flag off
 * Spec §4 §5.5 §6 §7 §8 — uses temp CAPACITY_DATA_DIR and mocked Jira connector
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const express = require('express');
const request = require('supertest');

const mockSearchAll = jest.fn();
let mockJiraError = null;

jest.mock('../utils/jiraClient', () => ({
  getJira: jest.fn(async () => ({
    searchAll: (...args) => mockSearchAll(...args),
    get: jest.fn(),
  })),
  searchPages: jest.fn(async () => []),
}));

const capacityStore = require('../utils/capacityStore');
const capacityService = require('../services/capacityService');
const capacityRoutes = require('../routes/capacity');
const teamConfig = require('../utils/teamConfig');

let tmpDir;

describe('capacity — Inc 5a sync', () => {
  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'capacity-sync-test-'));
    process.env.CAPACITY_DATA_DIR = tmpDir;
    process.env.FEATURE_CAPACITY_PLANNING = 'true';
    process.env.CAPACITY_ALLOW_ANY_TEAM = 'true';
  });

  afterAll(() => {
    if (tmpDir && fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.CAPACITY_DATA_DIR;
    delete process.env.CAPACITY_ALLOW_ANY_TEAM;
    process.env.FEATURE_CAPACITY_PLANNING = 'false';
  });

  beforeEach(() => {
    const teamDir = path.join(tmpDir, 'team-a');
    if (fs.existsSync(teamDir)) fs.rmSync(teamDir, { recursive: true, force: true });
    mockSearchAll.mockReset();
    mockJiraError = null;
    mockSearchAll.mockImplementation(async (jql, fields, opts) => {
      if (mockJiraError) throw mockJiraError;
      return [];
    });
    jest.spyOn(teamConfig, 'getCapacityConfig').mockImplementation(() => ({
      enabled: true,
      fyStartMonth: 8,
      roles: [
        { key: 'SWE', label: 'SWE', pct: 0.8, kind: 'dev' },
        { key: 'TL', label: 'TL', pct: 0.4, kind: 'dev' },
        { key: 'QA', label: 'QA', pct: 0.8, kind: 'qa' },
      ],
      tshirt: [
        { size: 'XS', minWeeks: 0, maxWeeks: 1 },
        { size: 'S', minWeeks: 1, maxWeeks: 3 },
        { size: 'M', minWeeks: 3, maxWeeks: 5 },
        { size: 'L', minWeeks: 5, maxWeeks: 8 },
        { size: 'XL', minWeeks: 8, maxWeeks: 13 },
      ],
      gates: [
        { key: 'allocationStart', label: 'EC' },
        { key: 'commitGate', label: 'CG' },
        { key: 'codeComplete', label: 'CC' },
        { key: 'ship', label: 'PG' },
      ],
      reservePct: 20,
      demandJql: 'project = TEAM',
      fields: { size: 'customfield_10010', priority: 'customfield_10011', workstream: 'customfield_10012', qaEffort: 'customfield_10013' },
      ktloJql: '',
      doneRules: { dev: [{ statuses: ['Closed'] }], qa: [{ statuses: ['Closed'] }] },
      workstreams: [],
    }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function setupPlanWithReleases() {
    capacityStore.savePlan('team-a', 'FY27-H1', {
      roster: [
        { id: 'm1', role: 'SWE', allocationPct: 100 },
        { id: 'm2', role: 'SWE', allocationPct: 100 },
      ],
      calendar: { holidays: [], teamEvents: [] },
      releases: [
        { id: 'rel-a', name: 'Release A', jiraFixVersion: 'Release A', gates: { allocationStart: '2026-08-03', commitGate: '2026-09-15', codeComplete: '2026-10-30', ship: '2026-12-18' } },
        { id: 'rel-b', name: 'Release B', jiraFixVersion: 'Release B', gates: { allocationStart: '2026-09-01', commitGate: '2026-10-01', codeComplete: '2026-11-30', ship: '2026-12-31' } },
      ],
      items: [],
    });
  }

  test('mapping: Jira issues → WorkItem with size, releaseId, priority, workstream, qaEffortDays', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      {
        key: 'TEAM-1',
        fields: {
          summary: 'Feature one',
          fixVersions: [{ name: 'Release A' }],
          customfield_10010: 'M',
          customfield_10011: '2',
          customfield_10012: 'Search',
          customfield_10013: '3',
        },
      },
      {
        key: 'TEAM-2',
        fields: {
          summary: 'Feature two',
          fixVersions: [{ name: 'Release B' }],
          customfield_10010: 'S',
          customfield_10011: { value: '1' },
          customfield_10012: { value: 'Platform' },
          customfield_10013: 5,
        },
      },
    ]);

    const app = express();
    app.use('/api/capacity', capacityRoutes);

    const res = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer test-token').expect(200);
    expect(res.body.warnings).toBeDefined();
    expect(res.body.plan.items.length).toBe(2);
    const i1 = res.body.plan.items.find((i) => i.jiraKey === 'TEAM-1');
    expect(i1.title).toBe('Feature one');
    expect(i1.releaseId).toBe('rel-a');
    expect(i1.estimate.size).toBe('M');
    expect(i1.priority).toBe(2);
    expect(i1.workstream).toBe('Search');
    expect(i1.qaEffortDays).toBe(3);
    const i2 = res.body.plan.items.find((i) => i.jiraKey === 'TEAM-2');
    expect(i2.releaseId).toBe('rel-b');
    expect(i2.estimate.size).toBe('S');
    expect(i2.priority).toBe(1);
    expect(i2.workstream).toBe('Platform');
    expect(i2.qaEffortDays).toBe(5);
    expect(res.body.derived).toBeDefined();
    expect(res.body.syncedAt).toBeDefined();
  });

  test('overrides survive re-sync', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      {
        key: 'TEAM-1',
        fields: { summary: 'Feature one', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M', customfield_10011: '2' },
      },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);

    const plan = capacityStore.getPlan('team-a', 'FY27-H1');
    const item = plan.items.find((i) => i.jiraKey === 'TEAM-1');
    item.overrides = { priority: 99, estimate: { mode: 'tshirt', size: 'XL' } };
    item.priority = 99;
    item.estimate = { mode: 'tshirt', size: 'XL' };
    capacityStore.savePlan('team-a', 'FY27-H1', plan);

    mockSearchAll.mockResolvedValue([
      {
        key: 'TEAM-1',
        fields: { summary: 'Feature one updated', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M', customfield_10011: '2' },
      },
    ]);
    const res2 = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync?force=true').set('Authorization', 'Bearer tok').expect(200);
    const i1 = res2.body.plan.items.find((i) => i.jiraKey === 'TEAM-1');
    expect(i1.priority).toBe(99);
    expect(i1.estimate.size).toBe('XL');
    expect(i1.title).toBe('Feature one updated');
  });

  test('idempotent: syncing twice same Jira data → identical plan apart from syncedAt', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'Feature one', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M' } },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const r1 = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    const r2 = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync?force=true').set('Authorization', 'Bearer tok').expect(200);
    expect(r1.body.plan.items.length).toBe(r2.body.plan.items.length);
    const stripMeta = (plan) => plan.items.map((i) => ({ ...i })).sort((a, b) => a.jiraKey.localeCompare(b.jiraKey));
    expect(stripMeta(r1.body.plan)).toEqual(stripMeta(r2.body.plan));
    expect(r1.body.syncedAt).not.toBe(r2.body.syncedAt);
  });

  test('removedFromJira: keep items no longer in JQL with flag', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'Feature one', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M' } },
      { key: 'TEAM-2', fields: { summary: 'Feature two', fixVersions: [{ name: 'Release A' }], customfield_10010: 'S' } },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'Feature one', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M' } },
    ]);
    const r2 = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync?force=true').set('Authorization', 'Bearer tok').expect(200);
    expect(r2.body.plan.items.length).toBe(2);
    const removed = r2.body.plan.items.find((i) => i.jiraKey === 'TEAM-2');
    expect(removed.removedFromJira).toBe(true);
  });

  test('manual items untouched', async () => {
    capacityStore.savePlan('team-a', 'FY27-H1', {
      roster: [{ id: 'm1', role: 'SWE', allocationPct: 100 }],
      calendar: { holidays: [], teamEvents: [] },
      releases: [{ id: 'rel-a', name: 'Release A', jiraFixVersion: 'Release A', gates: { allocationStart: '2026-08-03', codeComplete: '2026-10-30', ship: '2026-12-18' } }],
      items: [{ id: 'manual-1', source: 'manual', title: 'Manual work', kind: 'build', releaseId: 'rel-a', priority: 10, estimate: { mode: 'tshirt', size: 'M' } }],
    });
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'Jira one', fixVersions: [{ name: 'Release A' }], customfield_10010: 'S' } },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const res = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    expect(res.body.plan.items.find((i) => i.id === 'manual-1')).toBeDefined();
    expect(res.body.plan.items.find((i) => i.jiraKey === 'TEAM-1')).toBeDefined();
  });

  test('unsized + unmatchedRelease warnings', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'No size', fixVersions: [{ name: 'Release A' }], customfield_10010: '' } },
      { key: 'TEAM-2', fields: { summary: 'Bad size', fixVersions: [{ name: 'Release A' }], customfield_10010: 'ZZZ' } },
      { key: 'TEAM-3', fields: { summary: 'No release', fixVersions: [{ name: 'Unknown Release' }], customfield_10010: 'M' } },
      { key: 'TEAM-4', fields: { summary: 'No fixVersion', fixVersions: [], customfield_10010: 'M' } },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const res = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    const warnTypes = res.body.warnings.map((w) => w.type);
    expect(warnTypes.filter((t) => t === 'unsized').length).toBeGreaterThanOrEqual(2);
    expect(warnTypes.filter((t) => t === 'unmatchedRelease').length).toBeGreaterThanOrEqual(2);
    const i1 = res.body.plan.items.find((i) => i.jiraKey === 'TEAM-1');
    expect(i1.estimate.size).toBeNull();
    const i3 = res.body.plan.items.find((i) => i.jiraKey === 'TEAM-3');
    expect(i3.releaseId).toBeNull();
  });

  test('Jira error leaves plan unchanged and returns 502 with cachedAt', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'Feature one', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M' } },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const first = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    const planBefore = JSON.stringify(first.body.plan);

    mockSearchAll.mockImplementation(async () => { throw new Error('JIRA timeout'); });
    const errRes = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync?force=true').set('Authorization', 'Bearer tok').expect(502);
    expect(errRes.body.error).toMatch(/JIRA timeout/);
    expect(errRes.body.cachedAt).toBeDefined();

    const planAfter = capacityStore.getPlan('team-a', 'FY27-H1');
    expect(JSON.stringify(planAfter.items)).toBe(JSON.stringify(JSON.parse(planBefore).items));
  });

  test('cache hit vs force: second sync without force uses cache, with force bypasses', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'Feature one', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M' } },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    expect(mockSearchAll).toHaveBeenCalledTimes(1);

    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-99', fields: { summary: 'Should not appear', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M' } },
    ]);
    const cachedRes = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    expect(cachedRes.body.cached).toBe(true);
    expect(cachedRes.body.plan.items.some((i) => i.jiraKey === 'TEAM-99')).toBe(false);
    expect(mockSearchAll).toHaveBeenCalledTimes(1);

    const forcedRes = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync?force=true').set('Authorization', 'Bearer tok').expect(200);
    expect(forcedRes.body.cached).toBe(false);
    expect(forcedRes.body.plan.items.some((i) => i.jiraKey === 'TEAM-99')).toBe(true);
    expect(mockSearchAll).toHaveBeenCalledTimes(2);
  });

  test('empty demandJql → 400 manual-only', async () => {
    jest.spyOn(teamConfig, 'getCapacityConfig').mockImplementation(() => ({
      enabled: true,
      fyStartMonth: 8,
      roles: [{ key: 'SWE', label: 'SWE', pct: 0.8, kind: 'dev' }],
      tshirt: [{ size: 'M', minWeeks: 3, maxWeeks: 5 }],
      gates: [{ key: 'allocationStart', label: 'EC' }],
      reservePct: 20,
      demandJql: '',
      fields: {},
      ktloJql: '',
      doneRules: { dev: [{ statuses: ['Closed'] }], qa: [{ statuses: ['Closed'] }] },
      workstreams: [],
    }));
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const res = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(400);
    expect(res.body.error).toBe('manual-only');
  });

  test('flag off → 404', async () => {
    process.env.FEATURE_CAPACITY_PLANNING = 'false';
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(404);
    process.env.FEATURE_CAPACITY_PLANNING = 'true';
  });

  test('priority fallback to JQL order when priority field missing', async () => {
    setupPlanWithReleases();
    mockSearchAll.mockResolvedValue([
      { key: 'TEAM-1', fields: { summary: 'First', fixVersions: [{ name: 'Release A' }], customfield_10010: 'S' } },
      { key: 'TEAM-2', fields: { summary: 'Second', fixVersions: [{ name: 'Release A' }], customfield_10010: 'M' } },
      { key: 'TEAM-3', fields: { summary: 'Third', fixVersions: [{ name: 'Release A' }], customfield_10010: 'L' } },
    ]);
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const res = await request(app).post('/api/capacity/team-a/plans/FY27-H1/sync').set('Authorization', 'Bearer tok').expect(200);
    const priorities = res.body.plan.items.filter((i) => i.source === 'jira').map((i) => i.priority).sort((a, b) => a - b);
    expect(priorities).toEqual([1, 2, 3]);
  });
});
