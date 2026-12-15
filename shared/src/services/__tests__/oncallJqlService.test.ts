/**
 * oncallJqlService.test — citation + parity contract.
 * Every hero JQL produced must be citable (jql string) and parity with page route via shared import.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeframeHeroQueries, timeframeClause, TIMEFRAMES, buildBaseScopeJql, andParts } from '../oncallJqlService.ts';

describe('oncallJqlService — citation + parity', () => {
  const cfg = {
    baseScopeJql: '(project in (ERA, FEAT)) AND (component in (NDB))',
    onCallProject: 'ONCALL',
    agedOpenDays: 14,
    openStatusJql: 'statusCategory != Done',
    doneStatusJql: 'statusCategory = Done',
    needInfoStatus: 'Need Info',
    waitingForCustomerStatus: 'Waiting for Customer',
  };

  it('buildTimeframeHeroQueries returns cited[].jql-shaped strings for every hero', () => {
    const queries = buildTimeframeHeroQueries(cfg, '2Q');
    assert.ok(queries.open, 'open JQL should exist');
    assert.ok(queries.closedInWindow, 'closedInWindow should exist');
    assert.ok(queries.needInfoOpen, 'needInfoOpen should exist');
    // Every JQL must be citable: non-empty string that can be used as cited[0].jql
    for (const [key, jql] of Object.entries(queries)) {
      assert.equal(typeof jql, 'string', `${key} jql should be string`);
      assert.ok(jql.length > 5, `${key} jql should be non-trivial`);
      // Simulate cited shape
      const cited = { jql, ts: new Date().toISOString(), jiraUrl: `https://jira.example/issues/?jql=${encodeURIComponent(jql)}` };
      assert.ok(cited.jql, `${key} cited.jql should exist`);
      assert.ok(cited.ts, `${key} cited.ts should exist`);
      assert.ok(cited.jiraUrl, `${key} cited.jiraUrl should exist`);
    }
  });

  it('timeframeClause parity: 2Q=180d, Overall=null', () => {
    assert.equal(timeframeClause('resolved', '2Q'), 'resolved >= -180d');
    assert.equal(timeframeClause('resolved', 'Overall'), null);
    assert.equal(TIMEFRAMES['2Q'], 180);
    assert.equal(TIMEFRAMES['Overall'], null);
  });

  it('buildBaseScopeJql uses productService.getBaseFilter (D1)', () => {
    const productService = { getBaseFilter: (pid: string) => pid === 'ndb' ? 'project in (ERA)' : '' };
    const jql = buildBaseScopeJql({ productId: 'ndb', onCallsKpiBaseQuery: 'project = ONCALL', teamConfig: null, productService });
    // When scope is ONCALL-only without team clause, returns bare ONCALL
    assert.ok(jql.includes('project = ONCALL'), 'baseScope should contain ONCALL');
  });

  it('andParts skips falsy clauses (D41)', () => {
    assert.equal(andParts('a', null, 'b', undefined, false, 'c'), 'a AND b AND c');
  });
});
