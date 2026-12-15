import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSosJql, SOS_FIELDS, SosWeeklyService, getSosFieldIds } from '../sosWeeklyService.ts';

describe('sosWeeklyService — filter-generic JQL standard', () => {
  it('builds standard 3 JQLs for NDB-All-SoS', () => {
    const jql = buildSosJql({ filter: 'filter = "NDB-All-SoS"' });
    assert.equal(jql.allFeatures, 'filter = "NDB-All-SoS" AND issuetype = Feature');
    assert.equal(jql.updatedInWindow, 'filter = "NDB-All-SoS" AND issuetype = Feature AND updated >= -7d');
    assert.equal(jql.statusUpdatesInWindow, 'filter = "NDB-All-SoS" AND issuetype = Feature AND cf[45660] >= -7d');
  });

  it('works for any Team-All-Base-Filter / Team-SOS standard (generic, D1)', () => {
    const jql = buildSosJql({ filter: 'filter = "NDB-All-Base-Filter"' });
    assert.equal(jql.allFeatures, 'filter = "NDB-All-Base-Filter" AND issuetype = Feature');
    assert.equal(jql.statusUpdatesInWindow, 'filter = "NDB-All-Base-Filter" AND issuetype = Feature AND cf[45660] >= -7d');
  });

  it('lowercase filter is preserved verbatim (caller owns JIRA case — NDB-All-SoS vs ndb-all-sos)', () => {
    const jql = buildSosJql({ filter: 'filter=ndb-all-sos' });
    assert.equal(jql.allFeatures, 'filter=ndb-all-sos AND issuetype = Feature');
  });

  it('throws on empty filter (product-agnostic contract, D1)', () => {
    assert.throws(() => buildSosJql({ filter: '' }), /filter is required/);
    assert.throws(() => buildSosJql({ filter: '   ' }), /filter is required/);
  });

  it('SOS_FIELDS covers all gate fields the VP table cites', () => {
    const mustContain = [
      'customfield_23073',
      'customfield_45660',
      'customfield_23560',
      'customfield_47780',
      'customfield_55664',
      'customfield_11067',
      'customfield_35863',
      'customfield_35864',
      'customfield_38460',
    ];
    for (const id of mustContain) {
      assert.ok(SOS_FIELDS.includes(id), `SOS_FIELDS missing ${id}`);
    }
  });

  it('case sensitivity learning: lowercase ndb-sos-all does not exist in JIRA', () => {
    const canonical = buildSosJql({ filter: 'filter = "NDB-All-SoS"' });
    const lower = buildSosJql({ filter: 'filter = "ndb-sos-all"' });
    assert.notEqual(canonical.allFeatures, lower.allFeatures);
  });

  it('windowJql wiring — custom window applied to both clauses', () => {
    const jql = buildSosJql({ filter: 'filter = "NDB-All-SoS"', windowJql: 'updated >= -14d' });
    assert.equal(jql.updatedInWindow, 'filter = "NDB-All-SoS" AND issuetype = Feature AND updated >= -14d');
    assert.equal(jql.statusUpdatesInWindow, 'filter = "NDB-All-SoS" AND issuetype = Feature AND cf[45660] >= -14d');
  });

  it('windowJql with cf clause passes through', () => {
    const jql = buildSosJql({ filter: 'filter = "NDB-All-SoS"', windowJql: 'cf[45660] >= -14d' });
    assert.ok(jql.statusUpdatesInWindow.includes('cf[45660] >= -14d'));
  });

  it('resolveFilter prefers sosBaseFilter, falls back to baseFilter', () => {
    const fakeProducts = {
      getProduct: (id: string) => {
        if (id === 'ndb') return { id: 'ndb', baseFilter: 'filter = "NDB-All-Base-Filter"', sosBaseFilter: 'filter = "NDB-All-SoS"' } as unknown as Record<string, string>;
        if (id === 'fallback') return { id: 'fallback', baseFilter: 'filter = "Team-Base"' } as unknown as Record<string, string>;
        throw new Error('unknown');
      },
    } as unknown as import('../productService.ts').ProductService;
    const svc = new SosWeeklyService({ jira: {} as never, products: fakeProducts });
    assert.equal(svc.resolveFilter('ndb'), 'filter = "NDB-All-SoS"');
    assert.equal(svc.resolveFilter('fallback'), 'filter = "Team-Base"');
  });

  it('resolveFilter throws when no filter available', () => {
    const fakeProducts = { getProduct: () => { throw new Error('unknown'); } } as unknown as import('../productService.ts').ProductService;
    const svc = new SosWeeklyService({ jira: {} as never, products: fakeProducts });
    assert.throws(() => svc.resolveFilter('unknown'), /filter required/);
    assert.throws(() => svc.resolveFilter(), /filter required/);
  });

  it('normalizeFilter canonicalizes quoting style', () => {
    assert.equal(SosWeeklyService.normalizeFilter('filter=NDB-All-SoS'), 'filter = "NDB-All-SoS"');
    assert.equal(SosWeeklyService.normalizeFilter('filter = "NDB-All-SoS"'), 'filter = "NDB-All-SoS"');
  });

  it('synthesizeRows computes daysTo and stale flags and Green→Amber', () => {
    const fakeProducts = { getProduct: () => ({}) } as unknown as import('../productService.ts').ProductService;
    const svc = new SosWeeklyService({ jira: {} as never, products: fakeProducts });
    const rows = svc.synthesizeRows(
      [
        {
          key: 'FEAT-1',
          fields: {
            summary: 'Green stale CC overdue CG imminent',
            status: { name: 'In Progress' },
            customfield_23560: { value: 'Green - On Track' },
            customfield_11067: '2026-12-08',
            customfield_35863: '2026-12-16',
            updated: '2026-12-14T00:00:00.000Z',
          },
        },
        { key: 'FEAT-2', fields: { summary: 'Red no PtG', status: { name: 'Open' }, customfield_23560: { value: 'Red' }, customfield_55664: '', updated: '2026-12-10T00:00:00.000Z' } },
      ],
      new Set(['FEAT-1']),
      new Set([]),
      '2026-12-15',
    );
    assert.equal(rows[0].daysToCC, -7);
    assert.equal(rows[0].daysToCG, 1);
    assert.equal(rows[0].aiVerdict, '🟠 Green→Amber');
    assert.equal(rows[0].staleFlag, 'touched-no-update');
    assert.equal(rows[1].staleFlag, 'no-touch');
  });

  it('fetchAllFeatures uses normalized filter and SOS_FIELDS', async () => {
    let capturedJql = '';
    let capturedFields = '';
    const fakeJira = { searchAll: async (jql: string, fields: string) => { capturedJql = jql; capturedFields = fields; return [{ key: 'FEAT-1', fields: {} }]; } } as unknown as import('../../connectors/jiraConnector.ts').JiraConnector;
    const fakeProducts = { getProduct: () => ({}) } as unknown as import('../productService.ts').ProductService;
    const svc = new SosWeeklyService({ jira: fakeJira, products: fakeProducts });
    await svc.fetchAllFeatures('filter=NDB-All-SoS');
    assert.ok(capturedJql.includes('filter = "NDB-All-SoS"'));
    assert.equal(capturedFields, SOS_FIELDS);
  });
});
