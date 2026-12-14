const os = require('os');
const path = require('path');
const fs = require('fs');
process.env.QUALITY_LOOP_DB_PATH = path.join(os.tmpdir(), `quality-loop-test-${process.pid}.json`);

// The team admin for "ndb" in config/allowedUsers.json kpiAdminUsers.
const ADMIN_USER = 'namratha.singh';
jest.mock('../../middleware/auth/jira', () => ({
  validateJiraTokenMiddleware: (req, _res, next) => {
    req.jiraToken = 'test-token';
    req.username = req.headers['x-test-user'] || 'namratha.singh';
    next();
  },
  extractToken: (req) => req.jiraToken || 'test-token',
}));
const mockJira = {
  searchCount: jest.fn().mockResolvedValue(5),
  searchAll: jest.fn().mockResolvedValue([{ fields: { customfield_12364: 3 } }, { fields: { customfield_12364: 4 } }]),
  getProjectVersions: jest.fn().mockResolvedValue([]),
  get: jest.fn().mockResolvedValue({ data: { total: 1, issues: [{ key: 'ENG-1', fields: { summary: 'Crash', status: { name: 'Open' }, fixVersions: [] } }] } }),
};
jest.mock('../../utils/jiraClient', () => ({
  getJira: jest.fn().mockImplementation(async () => mockJira),
  searchPages: jest.fn().mockResolvedValue([]),
  cleanToken: (t)=>t,
}));
jest.mock('../../services/tcmsService', () => ({
  fetchMilestoneMetrics: jest.fn().mockResolvedValue(null),
  fetchReleaseQI: jest.fn().mockResolvedValue({ qi: 92, date: '2026-12-02' }),
}));

const request = require('supertest');
const app = require('../../index');
const qualityLoopService = require('../../services/qualityLoopService');

const AUTH = { Authorization: 'Bearer fake-pat' };
const NON_ADMIN = { ...AUTH, 'x-test-user': 'someone.else' };

beforeEach(() => {
  qualityLoopService.clearCache();
  mockJira.searchCount.mockReset().mockResolvedValue(5);
});
afterAll(() => { try { fs.unlinkSync(process.env.QUALITY_LOOP_DB_PATH); } catch { /* not created */ } });

describe('GET /api/quality-loop', () => {
  it('200 shape for overall', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'overall' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const d = res.body.data;
    expect(d.window).toBeDefined();
    expect(d.window.period).toBe('overall');
    expect(d.storyLine).toBeDefined();
    expect(Array.isArray(d.stages)).toBe(true);
    expect(d.stages.length).toBe(6);
    for (const st of d.stages) {
      expect(st).toHaveProperty('id');
      expect(st).toHaveProperty('label');
      expect(st).toHaveProperty('value');
      expect(st).toHaveProperty('status');
      expect(['healthy','monitoring','off_track','track_trend','unavailable']).toContain(st.status);
      if (st.jql) expect(typeof st.jql).toBe('string');
      if (st.jiraUrl) expect(st.jiraUrl).toContain('jira.nutanix.com');
    }
    expect(Array.isArray(d.trend)).toBe(true);
    expect(Array.isArray(d.releases)).toBe(true);
    expect(Array.isArray(d.scorecard)).toBe(true);
    expect(d.scorecard.length).toBe(9);
  });

  it('200 for month 2026-08', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-08' });
    expect(res.status).toBe(200);
    expect(res.body.data.window.start).toBe('2026-08-01');
    expect(res.body.data.window.end).toBe('2026-08-31');
  });

  it('400 on invalid period', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'bogus' });
    expect(res.status).toBe(400);
  });

  it('400 on overall with value', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'overall', value: '2026-08' });
    expect(res.status).toBe(400);
  });

  it('400 on future month without allowPartial', async () => {
    const future = new Date(); future.setMonth(future.getMonth()+2);
    const ym = `${future.getFullYear()}-${String(future.getMonth()+1).padStart(2,'0')}`;
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: ym });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/future/i);
  });

  it('200 on future month with allowPartial=1', async () => {
    const future = new Date(); future.setMonth(future.getMonth()+2);
    const ym = `${future.getFullYear()}-${String(future.getMonth()+1).padStart(2,'0')}`;
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: ym, allowPartial: '1' });
    expect(res.status).toBe(200);
  });

  it('quarter FY27-Q2 window', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'quarter', value: 'FY27-Q2' });
    expect(res.status).toBe(200);
    expect(res.body.data.window.start).toBe('2026-11-01');
    expect(res.body.data.window.end).toBe('2027-01-31');
  });

  it('release scope: cohort-scoped stages, burndown present, trend absent', async () => {
    // Need a known release — pick first from config
    const releases = require('../../config/releaseVersionsEmailConfig.json').releaseGateDates;
    const firstRelease = Object.keys(releases)[0];
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'overall', release: firstRelease });
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.release).toBe(firstRelease);
    expect(d.burndown).toBeDefined();
    expect(Array.isArray(d.burndown)).toBe(true);
    expect(d.trend).toBeUndefined();
    expect(d.fixedIn).toBeDefined();
    expect(d.scorecard[0].scope).toBe('month');
  });

  it('400 on unknown release', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'overall', release: 'NDB-9.99' });
    expect(res.status).toBe(400);
  });

  it('QI comes from TCMS, never a placeholder', async () => {
    const tcms = require('../../services/tcmsService');
    tcms.fetchReleaseQI.mockResolvedValueOnce(null).mockResolvedValue({ qi: 88 });
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-08' });
    const qiRow = res.body.data.scorecard.find(r => r.id === 'last_release_qi');
    expect(qiRow.value).not.toBe(95);
    tcms.fetchReleaseQI.mockResolvedValue(null);
    qualityLoopService.clearCache();
    const res2 = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-08' });
    const qiRow2 = res2.body.data.scorecard.find(r => r.id === 'last_release_qi');
    expect(qiRow2.value).toBeNull();
    expect(qiRow2.status).toBe('unavailable');
    expect(qiRow2.unavailableReason).toMatch(/TCMS/);
    tcms.fetchReleaseQI.mockResolvedValue({ qi: 92 });
  });

  it('JIRA failures show as unavailable, not 0 / Healthy', async () => {
    mockJira.searchCount.mockRejectedValue(new Error('JIRA down'));
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-07' });
    expect(res.status).toBe(200);
    const critical = res.body.data.stages.find(s => s.id === 'critical');
    expect(critical.value).toBeNull();
    expect(critical.status).toBe('unavailable');
    const topCfds = res.body.data.scorecard.find(r => r.id === 'top_cfds');
    expect(topCfds.value).toBeNull();
    expect(topCfds.status).toBe('unavailable');
  });

  it('linked-case sum has no target status; scorecard carries prevValue and month label', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-06' });
    const field = res.body.data.stages.find(s => s.id === 'field');
    expect(field.value).toBe(7);
    expect(field.target).toBeNull();
    expect(field.status).toBe('track_trend');
    expect(res.body.data.scorecardMonth.monthKey).toBe('2026-06');
    expect(res.body.data.scorecard.find(r => r.id === 'top_cfds').prevValue).toBe(5);
  });

  it('Overall scorecard uses the last closed month', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'overall' });
    const now = new Date();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    expect(res.body.data.scorecardMonth.monthKey).toBe(`${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`);
  });

  it('sectioned responses only carry their own keys', async () => {
    const res = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'overall', sections: 'scorecard' });
    expect(res.body.data.scorecard).toBeDefined();
    expect(res.body.data.releases).toBeUndefined();
    expect(res.body.data.trend).toBeUndefined();
    expect(res.body.data.storyLine).toBeUndefined();
  });
});

describe('GET /api/quality-loop/drill', () => {
  it('returns tickets for a stage using the stage JQL', async () => {
    const res = await request(app).get('/api/quality-loop/drill').set(AUTH).query({ period: 'month', value: '2026-08', target: 'stage:critical' });
    expect(res.status).toBe(200);
    expect(res.body.data.tickets[0]).toMatchObject({ key: 'ENG-1', summary: 'Crash', status: 'Open' });
    expect(res.body.data.jiraUrl).toContain('/issues/?jql=');
    const sentJql = mockJira.get.mock.calls.at(-1)[1].params.jql;
    expect(sentJql).toContain('ORDER BY created DESC');
  });
  it('400 on malformed target', async () => {
    const res = await request(app).get('/api/quality-loop/drill').set(AUTH).query({ period: 'overall', target: 'bogus' });
    expect(res.status).toBe(400);
  });
  it('404 on unknown row', async () => {
    const res = await request(app).get('/api/quality-loop/drill').set(AUTH).query({ period: 'overall', target: 'scorecard:nope' });
    expect(res.status).toBe(404);
  });
});

describe('GET /api/quality-loop/permissions', () => {
  it('team admin can edit and publish', async () => {
    const res = await request(app).get('/api/quality-loop/permissions').set(AUTH);
    expect(res.body.data).toEqual({ canEdit: true, canPublish: true });
  });
  it('other users cannot', async () => {
    const res = await request(app).get('/api/quality-loop/permissions').set(NON_ADMIN);
    expect(res.body.data).toEqual({ canEdit: false, canPublish: false });
  });
});

describe('PUT /api/quality-loop/manual/:month', () => {
  it('round trip manual value; cache cleared so the new value shows immediately', async () => {
    await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-08' });
    const res1 = await request(app).put('/api/quality-loop/manual/2026-08').set(AUTH).send({ value: 102, highlight: 'Above target due to influx' });
    expect(res1.status).toBe(200);
    expect(res1.body.data.manual.value).toBe(102);
    expect(res1.body.data.manual.updatedBy).toBe(ADMIN_USER);
    const res2 = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-08' });
    expect(res2.status).toBe(200);
    const fieldStage = res2.body.data.stages.find(s=>s.id==='field');
    expect(fieldStage.value).toBe(102);
    expect(fieldStage.status).toBe('monitoring');
  });
  it('403 for non-admin', async () => {
    const res = await request(app).put('/api/quality-loop/manual/2026-08').set(NON_ADMIN).send({ value: 1 });
    expect(res.status).toBe(403);
  });
  it('400 on invalid month', async () => {
    const res = await request(app).put('/api/quality-loop/manual/bad-month').set(AUTH).send({ value: 10 });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/quality-loop/preview', () => {
  it('returns storage xml with 6 columns', async () => {
    const res = await request(app).get('/api/quality-loop/preview').set(AUTH).query({ period: 'month', value: '2026-08' });
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBeDefined();
    expect(res.body.data.spaceKey).toBe('NE');
    expect(res.body.data.storage).toContain('<table>');
    expect(res.body.data.storage).toContain('Scorecard');
    expect(res.body.data.storage).toContain('<th>vs previous month</th>');
    expect(res.body.data.storage).toContain('Numbers are as recorded on last day of the month');
    expect(res.body.data.storage).not.toContain('off_track');
  });
  it('escapes xml', async () => {
    // ensure buildConfluenceStorage escapes special chars
    const svc = require('../../services/qualityLoopService');
    const xml = svc.buildConfluenceStorage({ window:{label:'Aug 2026', start:'2026-08-01', end:'2026-08-31'}, storyLine:'Test & <tag>', stages:[{label:'A&B', value:1, status:'healthy', target:{operator:'<',value:5}}], scorecard:[{label:'X<Y', value:1, status:'healthy', target:null, breakdown:'a & b'}], highlights:null });
    expect(xml).toContain('&amp;');
    expect(xml).not.toContain('<tag>');
  });
  it('400 on Overall preview', async () => {
    const res = await request(app).get('/api/quality-loop/preview').set(AUTH).query({ period: 'overall' });
    expect(res.status).toBe(400);
  });
  it('400 on release scope preview', async () => {
    const releases = require('../../config/releaseVersionsEmailConfig.json').releaseGateDates;
    const firstRelease = Object.keys(releases)[0];
    const res = await request(app).get('/api/quality-loop/preview').set(AUTH).query({ period: 'month', value: '2026-08', release: firstRelease });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/quality-loop/publish', () => {
  it('requires period/value', async () => {
    const res = await request(app).post('/api/quality-loop/publish').set(AUTH).query({});
    expect(res.status).toBe(400);
  });
  it('400 on Overall publish', async () => {
    const res = await request(app).post('/api/quality-loop/publish').set(AUTH).query({ period: 'overall' });
    expect(res.status).toBe(400);
  });
  it('403 for non-admin', async () => {
    const res = await request(app).post('/api/quality-loop/publish').set(NON_ADMIN).query({ period: 'month', value: '2026-08' });
    expect(res.status).toBe(403);
  });
});
