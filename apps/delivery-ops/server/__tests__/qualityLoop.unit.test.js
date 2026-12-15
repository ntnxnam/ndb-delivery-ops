const { resolvePeriodWindow, jqlOpenAtEnd, jqlCreatedInWindow, jqlResolvedInWindow, jqlFixShipped, jqlLeakedByRelease, jqlCohortFixedIn, jqlLinkedToCohort, isFutureMonth } = require('../utils/qualityLoopPeriod');
const { getTargetStatus } = require('../utils/qualityLoopTarget');

describe('qualityLoop — targetStatus August calibration', () => {
  const BAND = 25;
  it('102 vs <85 is Monitoring (20% over)', () => {
    expect(getTargetStatus(102, { value: 85, operator: '<' }, BAND)).toBe('monitoring');
  });
  it('87 vs <70 is Monitoring (24.3% over)', () => {
    expect(getTargetStatus(87, { value: 70, operator: '<' }, BAND)).toBe('monitoring');
  });
  it('3 vs <10 is Healthy', () => {
    expect(getTargetStatus(3, { value: 10, operator: '<' }, BAND)).toBe('healthy');
  });
  it('3 vs <15 is Healthy', () => {
    expect(getTargetStatus(3, { value: 15, operator: '<' }, BAND)).toBe('healthy');
  });
  it('5 vs <20 is Healthy', () => {
    expect(getTargetStatus(5, { value: 20, operator: '<' }, BAND)).toBe('healthy');
  });
  it('no target => Track Trend', () => {
    expect(getTargetStatus(342, null, BAND)).toBe('track_trend');
  });
  it('95 vs >=95 is Healthy (QI)', () => {
    expect(getTargetStatus(95, { value: 95, operator: '>=' }, BAND)).toBe('healthy');
  });
  it('120 vs <85 is Off Track (41% over >25)', () => {
    expect(getTargetStatus(120, { value: 85, operator: '<' }, BAND)).toBe('off_track');
  });
  it('exactly on boundary 25% over is still Monitoring', () => {
    // 85 * 1.25 = 106.25 => 106 vs 85 = 24.7% => monitoring, 107 => 25.88% => off_track
    expect(getTargetStatus(106, { value: 85, operator: '<' }, 25)).toBe('monitoring');
    expect(getTargetStatus(107, { value: 85, operator: '<' }, 25)).toBe('off_track');
  });
});

describe('qualityLoop — period windows via nutanixQuarters', () => {
  it('2026-08 window', () => {
    const w = resolvePeriodWindow('month', '2026-08', new Date('2026-09-15'));
    expect(w.start).toBe('2026-08-01');
    expect(w.end).toBe('2026-08-31');
    expect(w.label).toBe('Aug 2026');
  });
  it('FY27-Q2 maps to FY starting 2026 Q2', () => {
    const w = resolvePeriodWindow('quarter', 'FY27-Q2', new Date('2026-12-02'));
    expect(w.start).toBe('2026-11-01');
    expect(w.end).toBe('2027-01-31');
    expect(w.label).toBe('FY27 Q2');
  });
  it('FY27 year maps to Aug 2026 - Jul 2027', () => {
    const w = resolvePeriodWindow('year', 'FY27', new Date('2026-12-02'));
    expect(w.start).toBe('2026-08-01');
    expect(w.end).toBe('2027-07-31');
    expect(w.label).toBe('FY27');
  });
  it('Overall has no start, end is today', () => {
    const asOf = new Date('2026-12-02');
    const w = resolvePeriodWindow('overall', null, asOf);
    expect(w.start).toBeNull();
    expect(w.end).toBe('2026-12-02');
    expect(w.label).toBe('Overall');
  });
  it('rejects invalid month', () => {
    expect(() => resolvePeriodWindow('month', '2026-13')).toThrow();
  });
  it('future month detection', () => {
    const asOf = new Date('2026-09-01');
    expect(isFutureMonth('2026-10', asOf)).toBe(true);
    expect(isFutureMonth('2026-08', asOf)).toBe(false);
  });
});

describe('qualityLoop — period JQL strings', () => {
  const BASE = 'project = ERA AND issuetype = Bug';
  const PS = '2026-08-01'; const PE = '2026-08-31';
  it('open at end', () => {
    expect(jqlOpenAtEnd(BASE, PE)).toBe('(project = ERA AND issuetype = Bug) AND created <= "2026-08-31" AND (resolutiondate is EMPTY OR resolutiondate > "2026-08-31")');
  });
  it('came in during period', () => {
    expect(jqlCreatedInWindow(BASE, PS, PE)).toBe('(project = ERA AND issuetype = Bug) AND created >= "2026-08-01" AND created <= "2026-08-31"');
  });
  it('resolved during period', () => {
    expect(jqlResolvedInWindow(BASE, PS, PE)).toBe('(project = ERA AND issuetype = Bug) AND resolutiondate >= "2026-08-01" AND resolutiondate <= "2026-08-31"');
  });
  it('fix shipped', () => {
    expect(jqlFixShipped(BASE, PE, 'ERA')).toBe('(project = ERA AND issuetype = Bug) AND resolutiondate <= "2026-08-31" AND fixVersion in releasedVersions(ERA)');
  });
  it('leaked by release cohort', () => {
    expect(jqlLeakedByRelease(BASE, 'NDB-2.10')).toBe('(project = ERA AND issuetype = Bug) AND affectedVersion = "NDB-2.10"');
  });
  it('cohort fixed in release', () => {
    expect(jqlCohortFixedIn(BASE, 'NDB-2.10', 'NDB-2.10.2')).toBe('(project = ERA AND issuetype = Bug) AND affectedVersion = "NDB-2.10" AND fixVersion = "NDB-2.10.2" AND resolutiondate is not EMPTY');
  });
  it('OnCall linked to cohort', () => {
    const oncallBase = 'project = ONCALL';
    expect(jqlLinkedToCohort(oncallBase, BASE, 'NDB-2.10')).toBe('(project = ONCALL) AND issueFunction in linkedIssuesOf("(project = ERA AND issuetype = Bug) AND affectedVersion = \\"NDB-2.10\\"")');
  });
  it('Overall JQL uses only PE', () => {
    const w = resolvePeriodWindow('overall', null, new Date('2026-12-02'));
    const { jqlForPeriodCreated, jqlForPeriodResolved } = require('../utils/qualityLoopPeriod');
    expect(jqlForPeriodCreated(BASE, w)).toBe('(project = ERA AND issuetype = Bug) AND created <= "2026-12-02"');
    expect(jqlForPeriodResolved(BASE, w)).toBe('(project = ERA AND issuetype = Bug) AND resolutiondate <= "2026-12-02"');
  });
});

describe('qualityLoop — JQL clubbing (4->1, 2->1, tautology)', () => {
  const { buildCfdCfiUnionBase, buildTopUnionBase, getOncallThUnionBase } = require('../services/qualityLoopShared');
  const { jqlForPeriodCreated } = require('../utils/qualityLoopPeriod');
  it('cfdCfiUnion clubbed 4->1 (1652->71) no OR tautology residue', () => {
    const jql = buildCfdCfiUnionBase('ndb');
    expect(jql).toBeTruthy();
    expect(jql.split(' OR ').length).toBe(1);
    expect(jql.length).toBeLessThan(200);
    expect(jql).toContain('issuetype in (Bug, Improvement)');
    expect(jql).toContain('"Number of Salesforce Cases"');
  });
  it('topUnion clubbed 2->1 retains TopCriteria', () => {
    const jql = buildTopUnionBase('ndb');
    expect(jql).toContain('issuetype in (Bug, Improvement)');
    expect(jql).toContain('priority in');
    expect(jql).toContain('NPS_Impacting');
  });
  it('oncallTh union 2->1 wrapped for top-level dates', () => {
    const u = getOncallThUnionBase('ndb');
    expect(u).toBeTruthy();
    expect(u.includes('ONCALL') || u.includes('OnCall')).toBe(true);
    expect(u.includes('TH')).toBe(true);
    const win = { start: '2026-11-01', end: '2027-01-31', period: 'quarter', value: 'FY27-Q2', label: 'FY27 Q2' };
    const scoped = jqlForPeriodCreated(u, win);
    expect(scoped).toContain('created >= "2026-11-01"');
    expect(scoped).toContain('created <= "2027-01-31"');
    expect((scoped.match(/created >=/g) || []).length).toBe(1);
  });
  it('period JQL FY27-Q2 dates inclusive via clubbed base (386 vs 215 parity)', () => {
    const base = buildCfdCfiUnionBase('ndb');
    const win = { start: '2026-11-01', end: '2027-01-31', period: 'quarter', value: 'FY27-Q2', label: 'FY27 Q2' };
    const jql = jqlForPeriodCreated(base, win);
    expect(jql).toBe('("Number of Salesforce Cases" >= 1 AND issuetype in (Bug, Improvement)) AND created >= "2026-11-01" AND created <= "2027-01-31"');
  });
  it('safeSumField pagination: mocks 6000 issues across pages', async () => {
    const { safeSumField } = require('../services/qualityLoopShared');
    let call = 0;
    const fakeJira = {
      get: jest.fn(async (_path, { params }) => {
        call++;
        const total = 6000;
        const start = params.startAt || 0;
        const max = params.maxResults || 500;
        const remaining = Math.min(max, total - start);
        const issues = Array.from({ length: remaining }, () => ({ fields: { customfield_12364: 1 } }));
        return { data: { issues, total } };
      }),
      searchAll: jest.fn(),
    };
    const sum = await safeSumField(fakeJira, 'project=ERA', 'customfield_12364');
    expect(sum).toBe(6000);
    expect(call).toBeGreaterThan(1);
  });
});
