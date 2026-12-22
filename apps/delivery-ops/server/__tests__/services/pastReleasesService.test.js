describe('pastReleasesService', () => {
  const path = require('path');
  const fs = require('fs');

  // Mock fs for releaseVersionsEmailConfig to avoid dependency on real file
  jest.mock('fs', () => {
    const actual = jest.requireActual('fs');
    return {
      ...actual,
      readFileSync: jest.fn((p, enc) => {
        if (String(p).includes('releaseVersionsEmailConfig.json')) {
          return JSON.stringify({
            releaseGateDates: {
              'NDB-2.11': { ga1: { label: 'GA1', date: '2026-06-15', style: 'solid' } },
              'NDB-2.12': { ga3: { label: 'GA3', date: '2026-12-09', style: 'solid' } },
              'NDB-2.10': { ga1: { label: 'GA1', date: '2026-01-01', style: 'solid' } },
            },
          });
        }
        return actual.readFileSync(p, enc);
      }),
      existsSync: jest.requireActual('fs').existsSync,
      statSync: jest.requireActual('fs').statSync,
    };
  });

  const { buildPastReleasesJql, effectiveReleaseDate, gatesForRelease } = require('../../services/pastReleasesService');

  test('buildPastReleasesJql is product-agnostic and escapes', () => {
    const jql = buildPastReleasesJql('NDB-2.11', { labelPrefix: 'ndb-' });
    expect(jql).toContain('fixVersion = "NDB-2.11"');
    expect(jql).toContain('issuetype in (Feature, Initiative)');
    expect(jql).toContain('labels not in ("ndb-not-por")');
    const jql2 = buildPastReleasesJql('NDB-"weird"', { labelPrefix: 'ndb-' });
    expect(jql2).toContain('NDB-\\"weird\\"');
  });

  test('effectiveReleaseDate prefers JIRA releaseDate then gate GA solid', () => {
    const gates = {
      'NDB-2.11': { ga2: { label: 'GA2', date: '2026-06-15', style: 'dotted' }, ga4: { label: 'GA4', date: '2026-07-28', style: 'solid' } },
    };
    expect(effectiveReleaseDate({ name: 'NDB-2.11', releaseDate: '2026-06-10' }, gates)).toBe('2026-06-10');
    expect(effectiveReleaseDate({ name: 'NDB-2.11', releaseDate: null }, gates)).toBe('2026-07-28');
  });

  test('gatesForRelease sorts by date', () => {
    const gates = {
      'NDB-2.11': {
        ga2: { label: 'GA2', date: '2026-06-15', style: 'dotted' },
        ccm1Gate: { label: 'CCM1', date: '2026-01-30', style: 'dotted' },
        ga4: { label: 'GA4', date: '2026-07-28', style: 'solid' },
      },
    };
    const res = gatesForRelease('NDB-2.11', gates);
    expect(res.map((g) => g.key)).toEqual(['ccm1Gate', 'ga2', 'ga4']);
  });

  test('getPastReleases filters by period window and uses released flag', async () => {
    const teamBoardConfig = require('../../config/teamBoardConfig.json');
    const ndbTeam = teamBoardConfig.teams.find((t) => t.id === 'ndb');
    const mockJira = {
      getProjectVersions: jest.fn().mockResolvedValue([
        { name: 'NDB-2.10', released: true, releaseDate: '2026-01-01' },
        { name: 'NDB-2.11', released: true, releaseDate: '2026-06-15' },
        { name: 'NDB-2.12', released: true, releaseDate: '2026-12-09' },
        { name: 'NDB-3.0', released: false, releaseDate: '2027-04-15' },
        { name: 'master', released: false, releaseDate: null },
      ]),
      searchAll: jest.fn().mockImplementation((jql) => {
        if (jql.includes('NDB-2.11')) return Promise.resolve([{ key: 'FEAT-1', fields: { summary: 'F1', status: { name: 'Done' }, issuetype: { name: 'Feature' }, fixVersions: [{ name: 'NDB-2.11' }], labels: [], assignee: { displayName: 'Alice' } } }, { key: 'FEAT-2', fields: { summary: 'I1', status: { name: 'Done' }, issuetype: { name: 'Initiative' }, fixVersions: [{ name: 'NDB-2.11' }], labels: [], assignee: null } }]);
        return Promise.resolve([]);
      }),
    };
    jest.doMock('../../utils/jiraClient', () => ({ getJira: jest.fn().mockResolvedValue(mockJira) }));
    // need to re-require after mock — clear cache
    jest.resetModules();
    // FS mock already in place for gates
    const svc = require('../../services/pastReleasesService');
    const { getJira } = require('../../utils/jiraClient');
    getJira.mockResolvedValue(mockJira);
    const data = await svc.getPastReleases({ token: 'pat', period: 'year', value: 'FY27', teamId: 'ndb' });
    // FY27 is 2026-08-01 to 2027-07-31 — only NDB-2.12 should be in window
    expect(data.releases.map((r) => r.name)).toEqual(['NDB-2.12']);
    expect(data.byRelease['NDB-2.12']).toBeDefined();
  });

  test('manual cache: second call for same period returns cached without JIRA, refresh busts', async () => {
    const mockJira = {
      getProjectVersions: jest.fn().mockResolvedValue([{ name: 'NDB-2.11', released: true, releaseDate: '2026-06-15' }]),
      searchAll: jest.fn().mockResolvedValue([]),
    };
    jest.doMock('../../utils/jiraClient', () => ({ getJira: jest.fn().mockResolvedValue(mockJira) }));
    jest.resetModules();
    // re-mock fs after reset
    jest.mock('fs', () => {
      const actual = jest.requireActual('fs');
      return {
        ...actual,
        readFileSync: jest.fn((p, enc) => {
          if (String(p).includes('releaseVersionsEmailConfig.json')) {
            return JSON.stringify({ releaseGateDates: { 'NDB-2.11': { ga1: { label: 'GA1', date: '2026-06-15', style: 'solid' } } } });
          }
          return actual.readFileSync(p, enc);
        }),
        existsSync: jest.requireActual('fs').existsSync,
        statSync: jest.requireActual('fs').statSync,
      };
    });
    const svc = require('../../services/pastReleasesService');
    const { getJira } = require('../../utils/jiraClient');
    getJira.mockResolvedValue(mockJira);
    if (svc._cache) svc._cache.clear();
    const first = await svc.getPastReleases({ token: 'pat', period: 'overall', teamId: 'ndb' });
    expect(mockJira.getProjectVersions).toHaveBeenCalledTimes(1);
    expect(svc._cache.size).toBe(1);
    const second = await svc.getPastReleases({ token: 'pat', period: 'overall', teamId: 'ndb' });
    expect(mockJira.getProjectVersions).toHaveBeenCalledTimes(1); // cached
    expect(second).toBe(first); // same cached object
    const third = await svc.getPastReleases({ token: 'pat', period: 'overall', teamId: 'ndb', refresh: true });
    expect(svc._cache.size).toBe(1);
    expect(third).not.toBe(first); // refresh produces new object (busts cache)
    expect(third.window).toEqual(first.window);
    if (svc._cache) svc._cache.clear();
  });
});
