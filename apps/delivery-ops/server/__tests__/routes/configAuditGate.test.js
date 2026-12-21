/**
 * KPI-3 config-audit-gate: POST /api/config/release-dates preview → approve writes audit.
 * Real Express + mock fs (or temp fs) — no real file writes outside temp.
 */
const request = require('supertest');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Mock jiraClient and userService to avoid JIRA calls
jest.mock('../../utils/jiraClient', () => ({ getJira: jest.fn() }));
jest.mock('../../services/userService', () => ({
  checkKpiViewAuthorization: jest.fn(() => ({ authorized: true })),
  checkKpiTabAuthorization: jest.fn(() => ({ authorized: true })),
  checkKpiAdminAuthorization: jest.fn(() => ({ authorized: true })),
}));

// Mock auth middleware to inject username/role
jest.mock('../../middleware/auth/jira', () => ({
  validateJiraTokenMiddleware: (req, _res, next) => {
    req.jiraToken = 'test-token';
    req.username = req.headers['x-username'] || req.body?.username || req.query?.username || 'test.admin';
    req.jiraUser = { emailAddress: `${req.username}@nutanix.com` };
    next();
  },
}));

describe('KPI-3 config-audit-gate: release-dates HITL', () => {
  let app;
  let tmpDir;
  let auditDir;
  let emailConfigPath;
  let originalEmailConfig;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-audit-'));
    auditDir = path.join(tmpDir, 'reports', 'audit');
    // Prepare a minimal releaseVersionsEmailConfig.json in tmp
    emailConfigPath = path.join(tmpDir, 'releaseVersionsEmailConfig.json');
    const initial = { releaseGateDates: { 'NDB-3.0': { ecDate: '2026-01-01', devDRIs: [], qaDRIs: [] } } };
    fs.writeFileSync(emailConfigPath, JSON.stringify(initial, null, 2));

    // Patch config.js to use tmp paths via require cache manipulation is brittle;
    // Instead we test via the actual routes/config.js but override fs writes to tmp by mocking fs.writeFileSync for audit
    // and by setting up a real temp config file that the route will read via its hardcoded path? That path is relative to route file.
    // So we mock fs.readFileSync/writeFileSync to intercept releaseVersionsEmailConfig.json and audit writes.
    originalEmailConfig = JSON.parse(JSON.stringify(initial));
  });

  afterAll(() => {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  beforeEach(() => {
    jest.resetModules();
    // Re-require app after mocks
    app = require('../../index');
  });

  test('POST /api/config/release-dates returns 200 preview with approvalToken without writing config', async () => {
    // Mock fs to track writes
    const writes = [];
    const realRead = fs.readFileSync;
    const realWrite = fs.writeFileSync;
    const realExists = fs.existsSync;
    const realMkdir = fs.mkdirSync;

    // Minimal config for preview
    const fakeEmailConfig = { releaseGateDates: { 'NDB-3.0': { ecDate: '2026-01-01' } } };
    const fakeCCConfig = { defaultCC: [], versionDRIs: {} };

    jest.spyOn(fs, 'readFileSync').mockImplementation((p, enc) => {
      const s = String(p);
      if (s.includes('releaseVersionsEmailConfig.json')) return JSON.stringify(fakeEmailConfig);
      if (s.includes('releaseVersionsCCConfig.json')) return JSON.stringify(fakeCCConfig);
      if (s.includes('allowedUsers.json')) {
        return JSON.stringify({
          superAdminUsers: ['test.admin'],
          releaseConfigAllowedUsers: ['test.admin'],
          tpmPulseAllowedUsers: [],
          adminUsers: [],
          execAudienceUsers: [],
        });
      }
      return realRead(p, enc);
    });
    jest.spyOn(fs, 'writeFileSync').mockImplementation((p, data) => {
      writes.push(String(p));
      // Don't actually write to disk for config path; allow audit writes to be captured
      if (String(p).includes('releaseVersionsEmailConfig.json')) {
        // Preview should NOT write config
        // So we fail if this is called
        throw new Error('preview should not write config file');
      }
    });
    jest.spyOn(fs, 'mkdirSync').mockImplementation(() => {});

    const res = await request(app)
      .post('/api/config/release-dates')
      .set('x-username', 'test.admin')
      .send({ version: 'NDB-3.0', ecDate: '2026-02-01', reason: 'move ec for test' });

    // Restore
    fs.readFileSync.mockRestore();
    fs.writeFileSync.mockRestore();
    fs.mkdirSync.mockRestore();

    expect(res.status).toBe(200);
    expect(res.body.preview).toBeDefined();
    expect(res.body.preview.ecDate).toBe('2026-02-01');
    expect(res.body.diff).toBeDefined();
    expect(res.body.auditPath).toMatch(/reports\/audit\/NDB-3\.0-gate-config-.*\.json/);
    expect(res.body.approvalToken).toMatch(/^[a-f0-9]{64}$/);
    // preview must not have written config
    expect(writes.filter(p => p.includes('releaseVersionsEmailConfig.json')).length).toBe(0);
  });

  test('POST /api/config/release-dates/approve writes audit with ts,actor,reason,diff', async () => {
    const fakeEmailConfig = { releaseGateDates: { 'NDB-3.1': { ecDate: '2026-01-01' } } };
    const fakeCCConfig = { defaultCC: [], versionDRIs: {} };
    const realRead = fs.readFileSync;
    let capturedAudit = null;
    let capturedAuditPath = null;

    jest.spyOn(fs, 'readFileSync').mockImplementation((p, enc) => {
      const s = String(p);
      if (s.includes('releaseVersionsEmailConfig.json')) return JSON.stringify(fakeEmailConfig);
      if (s.includes('releaseVersionsCCConfig.json')) return JSON.stringify(fakeCCConfig);
      if (s.includes('allowedUsers.json')) {
        return JSON.stringify({
          superAdminUsers: ['test.admin'],
          releaseConfigAllowedUsers: ['test.admin'],
          tpmPulseAllowedUsers: [],
          adminUsers: [],
          execAudienceUsers: [],
        });
      }
      return realRead(p, enc);
    });
    jest.spyOn(fs, 'writeFileSync').mockImplementation((p, data) => {
      const s = String(p);
      if (s.includes('reports/audit') && s.endsWith('.json')) {
        capturedAuditPath = s;
        capturedAudit = JSON.parse(String(data));
      }
      // allow config write for approve
    });
    jest.spyOn(fs, 'mkdirSync').mockImplementation(() => {});

    // Step 1: preview to get token
    const preview = await request(app)
      .post('/api/config/release-dates')
      .set('x-username', 'test.admin')
      .send({ version: 'NDB-3.1', ecDate: '2026-03-01', reason: 'approve test reason' });
    expect(preview.status).toBe(200);
    const token = preview.body.approvalToken;
    expect(token).toBeDefined();

    // Step 2: approve
    const approve = await request(app)
      .post('/api/config/release-dates/approve')
      .set('x-username', 'test.admin')
      .send({ approvalToken: token });

    // Check audit file was written
    expect(approve.status).toBe(200);
    expect(approve.body.success).toBe(true);
    expect(capturedAudit).toBeDefined();
    expect(capturedAudit.ts).toBeDefined();
    expect(capturedAudit.actor).toBeDefined();
    expect(capturedAudit.actor.ldap).toBe('test.admin');
    expect(capturedAudit.reason).toBe('approve test reason');
    expect(capturedAudit.diff).toBeDefined();
    expect(approve.body.auditPath).toMatch(/reports\/audit\/NDB-3\.1-gate-config-.*\.json/);

    // New: preview without reason should 400
    const noReason = await request(app)
      .post('/api/config/release-dates')
      .set('x-username', 'test.admin')
      .send({ version: 'NDB-3.1', ecDate: '2026-03-01' });
    expect(noReason.status).toBe(400);

    fs.readFileSync.mockRestore();
    fs.writeFileSync.mockRestore();
    fs.mkdirSync.mockRestore();
  });

  test('POST /api/config/release-dates approve with invalid token returns 404', async () => {
    const fakeEmailConfig = { releaseGateDates: {} };
    const fakeCCConfig = { defaultCC: [], versionDRIs: {} };
    const realRead = fs.readFileSync;
    jest.spyOn(fs, 'readFileSync').mockImplementation((p, enc) => {
      const s = String(p);
      if (s.includes('releaseVersionsEmailConfig.json')) return JSON.stringify(fakeEmailConfig);
      if (s.includes('releaseVersionsCCConfig.json')) return JSON.stringify(fakeCCConfig);
      if (s.includes('allowedUsers.json')) return JSON.stringify({ superAdminUsers: ['test.admin'], releaseConfigAllowedUsers: ['test.admin'], tpmPulseAllowedUsers: [], adminUsers: [], execAudienceUsers: [] });
      return realRead(p, enc);
    });
    jest.spyOn(fs, 'mkdirSync').mockImplementation(() => {});
    jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {});

    const res = await request(app)
      .post('/api/config/release-dates/approve')
      .set('x-username', 'test.admin')
      .send({ approvalToken: 'invalid-token-123' });
    expect(res.status).toBe(404);

    fs.readFileSync.mockRestore();
    fs.mkdirSync.mockRestore();
    fs.writeFileSync.mockRestore();
  });
});
