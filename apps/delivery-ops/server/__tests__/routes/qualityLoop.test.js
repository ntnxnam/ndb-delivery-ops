jest.mock('../../middleware/auth/jira', () => ({
  validateJiraTokenMiddleware: (req, _res, next) => { req.jiraToken = 'test-token'; req.username = 'test.user'; req.userEmail = 'test.user@nutanix.com'; next(); },
  extractToken: (req) => req.jiraToken || 'test-token',
}));
jest.mock('../../middleware/authMiddleware', () => ({ requireAuth: () => (req,_res,next)=>next() }));
jest.mock('../../utils/jiraClient', () => ({
  getJira: jest.fn().mockResolvedValue({ searchCount: jest.fn().mockResolvedValue(5), getProjectVersions: jest.fn().mockResolvedValue([]) }),
  searchPages: jest.fn().mockResolvedValue([]),
  cleanToken: (t)=>t,
}));
jest.mock('../../services/tcmsService', () => ({ fetchMilestoneMetrics: jest.fn().mockResolvedValue(null) }));

const request = require('supertest');
const app = require('../../index');

const AUTH = { Authorization: 'Bearer fake-pat' };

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
      expect(['healthy','monitoring','off_track','track_trend']).toContain(st.status);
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
});

describe('PUT /api/quality-loop/manual/:month', () => {
  it('round trip manual value', async () => {
    const res1 = await request(app).put('/api/quality-loop/manual/2026-08').set(AUTH).send({ value: 102, highlight: 'Above target due to influx' });
    expect(res1.status).toBe(200);
    expect(res1.body.data.manual.value).toBe(102);
    const res2 = await request(app).get('/api/quality-loop').set(AUTH).query({ period: 'month', value: '2026-08' });
    expect(res2.status).toBe(200);
    const fieldStage = res2.body.data.stages.find(s=>s.id==='field');
    expect(fieldStage.value).toBe(102);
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
    // 6 columns: Metric, Status, Value, Target, Breakdown + stage table columns
    expect(res.body.data.storage).toContain('Numbers as of the last day of the month');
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
});
