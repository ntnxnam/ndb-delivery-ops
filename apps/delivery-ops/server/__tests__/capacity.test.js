/**
 * capacity — Inc 2 store + API (manual data only) — round-trip, atomic, 404, env dir
 * Spec §8, AC: PUT→GET returns derived calc, atomic tmp+rename, 404 when flag off, data dir from env
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const express = require('express');
const request = require('supertest');

describe('capacity — Inc 2', () => {
  let tmpDir;
  let capacityStore;
  let capacityService;
  let capacityRoutes;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'capacity-test-'));
    process.env.CAPACITY_DATA_DIR = tmpDir;
    process.env.FEATURE_CAPACITY_PLANNING = 'true';
    process.env.CAPACITY_ALLOW_ANY_TEAM = 'true';
    // clear require cache for fresh env
    jest.resetModules();
    capacityStore = require('../utils/capacityStore');
    capacityService = require('../services/capacityService');
    capacityRoutes = require('../routes/capacity');
  });

  afterAll(() => {
    if (tmpDir && fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.CAPACITY_DATA_DIR;
    delete process.env.CAPACITY_ALLOW_ANY_TEAM;
    process.env.FEATURE_CAPACITY_PLANNING = 'false';
  });

  beforeEach(() => {
    // clean team-a
    const teamDir = path.join(tmpDir, 'team-a');
    if (fs.existsSync(teamDir)) fs.rmSync(teamDir, { recursive: true, force: true });
  });

  test('data dir from env is used', () => {
    expect(capacityStore.getDataDir()).toBe(tmpDir);
  });

  test('atomic write creates tmp then renames', () => {
    const planPath = capacityStore.planPath('team-a', 'FY27-H1');
    expect(planPath).toBe(path.join(tmpDir, 'team-a', 'FY27-H1.json'));
    capacityStore.savePlan('team-a', 'FY27-H1', {
      roster: [{ id: 'm1', role: 'SWE', allocationPct: 100 }],
      calendar: { holidays: [], teamEvents: [] },
      releases: [],
      items: [],
    });
    expect(fs.existsSync(planPath)).toBe(true);
    const leftoverTmp = fs.readdirSync(path.join(tmpDir, 'team-a')).filter(f => f.endsWith('.tmp'));
    expect(leftoverTmp.length).toBe(0);
    const raw = fs.readFileSync(planPath, 'utf8');
    const data = JSON.parse(raw);
    expect(data.schemaVersion).toBe(1);
  });

  test('404 when flag off', async () => {
    process.env.FEATURE_CAPACITY_PLANNING = 'false';
    // need fresh routes that re-check flag (requireEnabled reads env live)
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const res = await request(app).get('/api/capacity/team-a/plans');
    expect(res.status).toBe(404);
    process.env.FEATURE_CAPACITY_PLANNING = 'true';
  });

  test('round-trip PUT→GET returns derived calc (manual data only)', async () => {
    const app = express();
    app.use('/api/capacity', capacityRoutes);

    // create plan via PUTs
    const roster = [
      { id: 'm1', role: 'SWE', allocationPct: 100 },
      { id: 'm2', role: 'SWE', allocationPct: 100 },
      { id: 'm3', role: 'TL', allocationPct: 100 },
    ];
    await request(app).put('/api/capacity/team-a/plans/FY27-H1/roster').send({ roster }).expect(200);
    await request(app).put('/api/capacity/team-a/plans/FY27-H1/calendar').send({ calendar: { holidays: ['2026-08-15'], teamEvents: [] } }).expect(200);
    const releases = [
      { id: 'rel-a', name: 'Release A', gates: { allocationStart: '2026-08-03', commitGate: '2026-09-15', codeComplete: '2026-10-30', ship: '2026-12-18' } },
    ];
    await request(app).put('/api/capacity/team-a/plans/FY27-H1/releases').send({ releases }).expect(200);

    const items = [
      { id: 'work-1', title: 'Work 1', kind: 'build', releaseId: 'rel-a', priority: 1, estimate: { mode: 'tshirt', size: 'M' }, bufferPct: 0.2, qaEffortDays: 2 },
      { id: 'work-2', title: 'Work 2', kind: 'build', releaseId: 'rel-a', priority: 2, estimate: { mode: 'tshirt', size: 'S' }, bufferPct: 0, qaEffortDays: 1 },
    ];
    await request(app).put('/api/capacity/team-a/plans/FY27-H1/items').send({ items }).expect(200);

    // list
    const listRes = await request(app).get('/api/capacity/team-a/plans').expect(200);
    expect(listRes.body.plans.length).toBe(1);
    expect(listRes.body.plans[0].fyHalf).toBe('FY27-H1');

    // get with derived
    const getRes = await request(app).get('/api/capacity/team-a/plans/FY27-H1').expect(200);
    expect(getRes.body.plan.teamId).toBe('team-a');
    expect(getRes.body.plan.fyHalf).toBe('FY27-H1');
    expect(getRes.body.derived).toBeDefined();
    expect(getRes.body.derived.halfCapacity).toBeGreaterThan(0);
    expect(getRes.body.derived.ktloReserve).toBeGreaterThan(0);
    expect(getRes.body.derived.buildCapacity).toBeGreaterThan(0);

    const relDerived = getRes.body.derived.releasesDerived[0];
    expect(relDerived.bandwidth.devBW).toBeGreaterThan(0);
    expect(relDerived.itemsDerived.length).toBe(2);
    // M 3-5w mid 4w → 20d×1.2=24, S 1-3w mid2w→10d
    const w1 = relDerived.itemsDerived.find(i => i.id === 'work-1');
    expect(Math.abs(w1.effortDays - 24)).toBeLessThan(0.51);
    expect(w1.commitStatus).toBe('Commit');
    expect(w1.projectedFinish).toBeTruthy();
    expect(w1.fySplit).toBeDefined();

    // copy-from
    await request(app).post('/api/capacity/team-a/plans/FY27-H2/copy-from/FY27-H1').expect(200);
    const copyList = await request(app).get('/api/capacity/team-a/plans').expect(200);
    expect(copyList.body.plans.length).toBe(2);

    // export.csv
    const csvRes = await request(app).get('/api/capacity/team-a/plans/FY27-H1/export.csv').expect(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.text).toContain('work-1');
    expect(csvRes.text).toContain('Commit');
  });

  test('invalid fyHalf 400', async () => {
    const app = express();
    app.use('/api/capacity', capacityRoutes);
    const res = await request(app).get('/api/capacity/team-a/plans/BAD').expect(400);
    expect(res.body.error).toMatch(/Invalid fyHalf/);
  });

  test('teamId sanitization prevents path traversal', () => {
    expect(capacityStore.sanitizeTeamId('../etc')).toBeNull();
    expect(capacityStore.sanitizeTeamId('team-a')).toBe('team-a');
    expect(capacityStore.sanitizeFyHalf('FY27-H1')).toBe('FY27-H1');
    expect(capacityStore.sanitizeFyHalf('../../etc')).toBeNull();
  });
});
