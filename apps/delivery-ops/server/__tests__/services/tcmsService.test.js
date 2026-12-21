jest.mock('axios');
jest.mock('../../utils/simpleCache', () => ({
  tcmsCache: { get: jest.fn(() => null), set: jest.fn() },
}));

const axios = require('axios');
const {
  buildTcmsQueryUrl,
  enrichItemWithQuality,
  enrichItemWithTCMS,
  fetchMilestoneMetrics,
} = require('../../services/tcmsService');

// Explicit per-team TCMS fixture — no global fallback (Fix1+2)
const NDB_TCMS = { baseUrl: 'https://tcms.eng.nutanix.com', projectSegment: 'NDB' };

describe('tcmsService — TCMS table rows Functional/System', () => {
  beforeEach(() => jest.clearAllMocks());

  // Helper to mock both quality_index and milestone metrics endpoints
  // Distinct per-category: functional (NOT SystemTest) vs system (SystemTest regex) return different leaf values
  function mockAxiosSuccess(qiValue = 85) {
    axios.get.mockImplementation((url, opts) => {
      if (url.includes('/quality_index')) {
        const featKey = opts?.params?.feats || 'FEAT-1';
        return Promise.resolve({
          data: {
            date: '2026-05-06',
            QI: qiValue,
            feats: [{ name: featKey, QI: qiValue }],
            teams: [{ name: 'ndb-2.12/FUNCTIONAL', QI: qiValue }],
          },
        });
      }
      if (url.includes('/all_test_cases/aggregate/metrics')) {
        const filtersStr = opts?.params?.filters || '';
        const isSystem = filtersStr.includes('SystemTest') && !filtersStr.includes('$not');
        const isFunctional = filtersStr.includes('$not') && filtersStr.includes('SystemTest');
        // Return distinct payloads so functional != system can be asserted
        const payload = isSystem
          ? {
              average_total_op_success_percentage: qiValue,
              total: 60,
              run: 50,
              passed: 42,
              failed: 8,
              average_manual_op_success_percentage: 80,
              manual_run: 20,
              manual_passed: 16,
              manual_failed: 4,
              manual_passed_percentage: 80,
              average_automation_op_success_percentage: 85,
              automation_run: 30,
              automation_passed: 26,
              automation_failed: 4,
              automation_passed_percentage: 87,
            }
          : isFunctional
          ? {
              average_total_op_success_percentage: qiValue,
              total: 100,
              run: 90,
              passed: 80,
              failed: 10,
              average_manual_op_success_percentage: 75,
              manual_run: 40,
              manual_passed: 30,
              manual_failed: 10,
              manual_passed_percentage: 75,
              average_automation_op_success_percentage: 88,
              automation_run: 50,
              automation_passed: 44,
              automation_failed: 6,
              automation_passed_percentage: 88,
            }
          : {
              // fallback (no category) — treat as functional shape
              average_total_op_success_percentage: qiValue,
              total: 100,
              run: 90,
              passed: 80,
              failed: 10,
              average_manual_op_success_percentage: 75,
              manual_run: 40,
              manual_passed: 30,
              manual_failed: 10,
              manual_passed_percentage: 75,
              average_automation_op_success_percentage: 88,
              automation_run: 50,
              automation_passed: 44,
              automation_failed: 6,
              automation_passed_percentage: 88,
            };
        return Promise.resolve({ data: { data: [payload] } });
      }
      return Promise.resolve({ data: {} });
    });
    axios.post.mockResolvedValue({ data: { total: 100 } });
  }

  // 1
  test('UT-TCMS-001: buildTcmsQueryUrl constructs correct TCMS URL', () => {
    const url = buildTcmsQueryUrl('FEAT-123', 'NDB-2.12', NDB_TCMS);
    expect(url).toContain('https://tcms.eng.nutanix.com/#/testcases/NDB/2.12/qcow2');
    expect(url).toContain('FEAT-123');
    expect(url).toContain('Requirements');
  });

  // 2
  test('UT-TCMS-002: enrichItemWithQuality produces { functional, system } only', async () => {
    mockAxiosSuccess(85);
    const item = { key: 'FEAT-1' };
    await enrichItemWithQuality(item, 'NDB-2.12', false, NDB_TCMS);
    expect(item.tcmsQuality).toBeTruthy();
    const table = item.tcmsQuality.releaseOverall;
    expect(table).toBeTruthy();
    expect(Object.keys(table).sort()).toEqual(['functional', 'system']);
    expect(table).not.toHaveProperty('overall');
    // automation as top-level key must not exist (only as column)
    expect(table).not.toHaveProperty('automation');
    expect(table.functional).toHaveProperty('manual');
    expect(table.functional).toHaveProperty('automation');
    expect(table.system).toHaveProperty('manual');
    expect(table.system).toHaveProperty('automation');
  });

  // 3 — now distinct via test_case.test_sets SystemTest regex (no longer cloned)
  test('UT-TCMS-003: functional and system rows are distinct (SystemTest regex split)', async () => {
    mockAxiosSuccess(80);
    const item = { key: 'FEAT-2' };
    await enrichItemWithQuality(item, 'NDB-2.12', false, NDB_TCMS);
    const tbl = item.tcmsQuality.releaseOverall;
    // Functional (NOT SystemTest) vs System (SystemTest) must differ — proves D1 clone removed
    expect(tbl.functional.manual).not.toEqual(tbl.system.manual);
    expect(tbl.functional.automation).not.toEqual(tbl.system.automation);
    // Functional keeps original 40/50 shape, System is 20/30 shape per mock
    expect(tbl.functional.manual.run).toBe(40);
    expect(tbl.system.manual.run).toBe(20);
    expect(tbl.functional.automation.run).toBe(50);
    expect(tbl.system.automation.run).toBe(30);
  });

  // 4
  test('UT-TCMS-004: isLongTerm=true nulls branch tables', async () => {
    mockAxiosSuccess(90);
    const item = { key: 'FEAT-3' };
    await enrichItemWithQuality(item, 'NDB-2.12', true, NDB_TCMS);
    expect(item.tcmsQuality.releaseOverall).toBeNull();
    expect(item.tcmsQuality.releaseLast3Weeks).toBeNull();
    expect(item.tcmsQuality.masterOverall).toBeTruthy();
    expect(item.tcmsQuality.masterOverall.functional).toBeTruthy();
    expect(item.tcmsQuality.masterOverall.system).toBeTruthy();
  });

  // 5
  test('UT-TCMS-005: failure path still sets tcmsQueryUrl and null tables', async () => {
    axios.get.mockRejectedValue(new Error('network down'));
    axios.post.mockRejectedValue(new Error('down'));
    const item = { key: 'FEAT-FAIL' };
    await enrichItemWithQuality(item, 'NDB-2.12', false, NDB_TCMS);
    expect(item.tcmsQueryUrl).toContain('FEAT-FAIL');
    // When TCMS is down, enrich returns object with all tables null (not null object) — verify graceful degradation
    expect(item.tcmsQuality).toBeTruthy();
    expect(item.tcmsQuality.releaseOverall).toBeNull();
    expect(item.tcmsQuality.masterOverall).toBeNull();
    expect(item.tcmsQI.master).toBeNull();
    expect(item.tcmsQI.branch).toBeNull();
  });

  // 6
  test('UT-TCMS-006: masterOverall and releaseOverall both have 2-row shape', async () => {
    mockAxiosSuccess(77);
    const item = { key: 'FEAT-4' };
    await enrichItemWithQuality(item, 'NDB-2.12', false, NDB_TCMS);
    for (const k of ['releaseOverall', 'releaseLast3Weeks', 'masterOverall', 'masterLast3Weeks']) {
      const tbl = item.tcmsQuality[k];
      if (tbl) {
        expect(Object.keys(tbl)).toEqual(expect.arrayContaining(['functional', 'system']));
        expect(Object.keys(tbl)).toHaveLength(2);
      }
    }
  });

  // 7
  test('UT-TCMS-007: enrichItemWithTCMS alias matches enrichItemWithQuality', async () => {
    mockAxiosSuccess(85);
    const item = { key: 'FEAT-ALIAS' };
    await enrichItemWithTCMS(item, 'NDB-2.12', false, NDB_TCMS);
    expect(item.tcmsQuality).toBeTruthy();
    expect(item.tcmsQuality.releaseOverall).toHaveProperty('functional');
    expect(item.tcmsQuality.releaseOverall).toHaveProperty('system');
  });

  // 8
  test('UT-TCMS-008: config description mentions 2 rows Functional/System and not old 3-row label', () => {
    const cfg = require('../../config/releaseVersionsColumnsConfig.json');
    const desc = cfg.columns.quality.description;
    expect(desc).toMatch(/2 rows \(Functional\/System\)/);
    expect(desc).toMatch(/Manual\/Automation/);
    expect(desc).not.toMatch(/Overall\/Functional\/Automation/);
  });

  // 9
  test('UT-TCMS-009: null metric returns null table (null-guard)', async () => {
    axios.get.mockResolvedValue({ data: null });
    axios.post.mockResolvedValue({ data: {} });
    const item = { key: 'FEAT-NULL' };
    await enrichItemWithQuality(item, 'NDB-2.12', false, NDB_TCMS);
    // When all fetches return null, tables should be null
    expect(item.tcmsQuality.releaseOverall).toBeNull();
    expect(item.tcmsQuality.masterOverall).toBeNull();
  });

  // 10 — regression: old Overall row must not appear as table key
  test('UT-TCMS-010: regression — no Overall key in any tcmsQuality table', async () => {
    mockAxiosSuccess(85);
    const item = { key: 'FEAT-REG' };
    await enrichItemWithQuality(item, 'NDB-2.12', false, NDB_TCMS);
    const allTables = Object.values(item.tcmsQuality).filter(Boolean);
    for (const tbl of allTables) {
      expect(tbl).not.toHaveProperty('overall');
      expect(tbl).not.toHaveProperty('Overall');
    }
  });

  // 11 — fishy fix: Last 4 weeks must not echo Overall when no recent runs
  test('UT-TCMS-011: Last 4 weeks null when no recent milestone metrics (no fallback to Overall)', async () => {
    // Mock: Overall metrics return data, Last 4 Week metrics return empty (no row)
    axios.get.mockImplementation((url, opts) => {
      const timeFilter = opts?.params?.time_filter;
      if (url.includes('/quality_index')) {
        const featKey = opts?.params?.feats || 'FEAT-FISHY';
        return Promise.resolve({ data: { date: '2026-05-06', QI: 80, feats: [{ name: featKey, QI: 80 }], teams: [] } });
      }
      if (url.includes('/all_test_cases/aggregate/metrics')) {
        if (timeFilter === 'four_weeks') {
          // Simulate no runs in last 4 weeks
          return Promise.resolve({ data: { data: [] } });
        }
        return Promise.resolve({
          data: {
            data: [
              {
                average_total_op_success_percentage: 80,
                total: 100,
                run: 90,
                passed: 80,
                failed: 10,
                average_manual_op_success_percentage: 75,
                manual_run: 40,
                manual_passed: 30,
                manual_failed: 10,
                manual_passed_percentage: 75,
                average_automation_op_success_percentage: 88,
                automation_run: 50,
                automation_passed: 44,
                automation_failed: 6,
                automation_passed_percentage: 88,
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });
    axios.post.mockResolvedValue({ data: { total: 100 } });
    const item = { key: 'FEAT-FISHY' };
    await enrichItemWithQuality(item, 'NDB-2.12', false, NDB_TCMS);
    // Overall should have data, Last 4 weeks should be null (not duplicate)
    expect(item.tcmsQuality.releaseOverall).toBeTruthy();
    expect(item.tcmsQuality.releaseLast3Weeks).toBeNull();
    expect(item.tcmsQuality.masterLast3Weeks).toBeNull();
    // Ensure not same object
    if (item.tcmsQuality.releaseOverall && item.tcmsQuality.releaseLast3Weeks) {
      expect(item.tcmsQuality.releaseOverall).not.toEqual(item.tcmsQuality.releaseLast3Weeks);
    }
  });
});

describe('tcmsService — fetchMilestoneMetrics endpoint/params', () => {
  beforeEach(() => jest.clearAllMocks());

  test('UT-TCMS-012: uses new endpoint with time_filter=four_weeks and target={milestone}-qcow2', async () => {
    axios.get.mockResolvedValue({ data: { data: [{ run: 45, total: 204 }] } });
    const r = await fetchMilestoneMetrics('FEAT-18520', 'NDB-2.12', 'four_weeks', undefined, NDB_TCMS);
    expect(r.run).toBe(45);
    const [url, opts] = axios.get.mock.calls[0];
    expect(url).toContain('/api/v1/all_test_cases/aggregate/metrics');
    expect(opts.params.aggregation_field).toBe('test_case.metadata.requirements');
    expect(opts.params.time_filter).toBe('four_weeks');
    expect(opts.params.target).toBe('NDB-2.12-qcow2');
    expect(opts.params.feat_type).toBe('all');
  });

  test('UT-TCMS-012b: category=system injects SystemTest regex, category=functional injects $not', async () => {
    axios.get.mockResolvedValue({ data: { data: [{ run: 10 }] } });
    await fetchMilestoneMetrics('FEAT-18520', 'NDB-2.12', 'all', 'system', NDB_TCMS);
    let [, opts] = axios.get.mock.calls[0];
    let filters = JSON.parse(opts.params.filters);
    expect(JSON.stringify(filters)).toContain('SystemTest');
    expect(JSON.stringify(filters)).not.toContain('$not');
    // functional -> $not
    jest.clearAllMocks();
    axios.get.mockResolvedValue({ data: { data: [{ run: 20 }] } });
    await fetchMilestoneMetrics('FEAT-18520', 'NDB-2.12', 'all', 'functional', NDB_TCMS);
    [, opts] = axios.get.mock.calls[0];
    filters = JSON.parse(opts.params.filters);
    expect(JSON.stringify(filters)).toContain('$not');
    expect(JSON.stringify(filters)).toContain('SystemTest');
  });

  test('UT-TCMS-012c: master milestone maps to test_sets master (NDB-master)', async () => {
    axios.get.mockResolvedValue({ data: { data: [{ run: 5 }] } });
    await fetchMilestoneMetrics('FEAT-1', 'NDB-master', 'all', 'system', NDB_TCMS);
    const [, opts] = axios.get.mock.calls[0];
    const filters = JSON.parse(opts.params.filters);
    const cat = filters.$and.find((c) => c['test_case.test_sets']);
    expect(cat['test_case.test_sets'].$regex).toContain('milestones/master/');
    expect(cat['test_case.test_sets'].$regex).not.toContain('NDB-master');
  });

  test('UT-TCMS-013: time_filter=all for Overall window', async () => {
    axios.get.mockResolvedValue({ data: { data: [{ run: 204, total: 204 }] } });
    await fetchMilestoneMetrics('FEAT-18520', 'NDB-2.12', 'all', undefined, NDB_TCMS);
    const [, opts] = axios.get.mock.calls[0];
    expect(opts.params.time_filter).toBe('all');
  });

  test('UT-TCMS-014: legacy time filter maps to four_weeks (back-compat)', async () => {
    axios.get.mockResolvedValue({ data: { data: [{ run: 45 }] } });
    await fetchMilestoneMetrics('FEAT-18520', 'NDB-2.12', 'Last 4 Week', undefined, NDB_TCMS);
    const [, opts] = axios.get.mock.calls[0];
    expect(opts.params.time_filter).toBe('four_weeks');
  });

  test('UT-TCMS-015: empty data returns null', async () => {
    axios.get.mockResolvedValue({ data: { data: [] } });
    const r = await fetchMilestoneMetrics('FEAT-18520', 'NDB-2.12', 'four_weeks', undefined, NDB_TCMS);
    expect(r).toBeNull();
  });

  test('UT-TCMS-016: axios error returns null (no throw)', async () => {
    axios.get.mockRejectedValue(new Error('network down'));
    const r = await fetchMilestoneMetrics('FEAT-18520', 'NDB-2.12', 'four_weeks', undefined, NDB_TCMS);
    expect(r).toBeNull();
  });
});
