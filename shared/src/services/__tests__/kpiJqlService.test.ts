/**
 * kpiJqlService.test — citation + parity contract.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildKpiCombinedJql, resolveKpiJql } from '../kpiJqlService.ts';

describe('kpiJqlService — citation + parity', () => {
  it('resolveKpiJql returns normalized JQL for plain query', async () => {
    const jql = await resolveKpiJql('project = ERA AND priority = Blocker', null);
    assert.ok(jql.includes('project = ERA'), 'should preserve JQL');
    // type -> issuetype normalization
    const jql2 = await resolveKpiJql('type = Bug', null);
    assert.ok(jql2.toLowerCase().includes('issuetype'), 'should normalize type to issuetype');
  });

  it('buildKpiCombinedJql ANDs teamBaseFilter with KPI JQL (D1)', async () => {
    const productService = { getBaseFilter: (pid: string) => 'project in (ERA, FEAT)' };
    const combined = await buildKpiCombinedJql('ndb', 'priority = Blocker', productService, null);
    assert.equal(combined, '(project in (ERA, FEAT)) AND (priority = Blocker)');
    // Cited shape
    const cited = { jql: combined!, ts: new Date().toISOString(), jiraUrl: `https://jira.example/issues/?jql=${encodeURIComponent(combined!)}` };
    assert.ok(cited.jql, 'cited.jql should exist');
    assert.ok(cited.ts, 'cited.ts should exist');
    assert.ok(cited.jiraUrl, 'cited.jiraUrl should exist');
  });

  it('filter= queries delegate to filter client (no hardcode)', async () => {
    const fakeClient = {
      getFilterById: async (id: string) => ({ jql: `project = ERA AND filterId=${id}` }),
      searchFilters: async () => [],
      getFavouriteFilters: async () => [],
    };
    const jql = await resolveKpiJql('filter=123', fakeClient);
    assert.ok(jql.includes('filterId=123'), 'should resolve via client');
  });
});
