/**
 * cfdcfiJqlService.test — citation + TOP_QUALIFIER_JQL parity contract.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeframeHeroQueries, buildQuadrantQueries, buildCustomerFoundQueries, TOP_QUALIFIER_JQL, TOP_QUALIFIER_SUBCLAUSES, TIMEFRAMES } from '../cfdcfiJqlService.ts';

describe('cfdcfiJqlService — citation + parity', () => {
  it('TOP_QUALIFIER_JQL is D1-locked and contains no filter= (grep gate)', () => {
    assert.ok(TOP_QUALIFIER_JQL.includes('Blocker - P0'), 'TOP should contain P0');
    assert.ok(TOP_QUALIFIER_JQL.includes('NPS_Impacting'), 'TOP should contain NPS');
    assert.ok(!TOP_QUALIFIER_JQL.includes('filter='), 'TOP must not contain filter=');
    assert.ok(TOP_QUALIFIER_JQL.includes('Number of Salesforce Cases'), 'TOP should contain SF cases');
  });

  it('buildTimeframeHeroQueries produces citable JQL for each hero', () => {
    const cfg = { baseScopeJql: '(project in (ERA))', openStatusJql: 'statusCategory != Done', doneStatusJql: 'statusCategory = Done' };
    const queries = buildTimeframeHeroQueries(cfg, '7d');
    assert.ok(queries.open, 'open should exist');
    assert.ok(queries.closedInWindow, 'closedInWindow should exist');
    for (const [k, jql] of Object.entries(queries)) {
      const cited = { jql, ts: new Date().toISOString(), jiraUrl: `https://jira.example/issues/?jql=${encodeURIComponent(jql)}` };
      assert.ok(typeof cited.jql === 'string' && cited.jql.length > 0, `${k} cited.jql should be non-empty`);
    }
  });

  it('buildQuadrantQueries uses NOT (TOP_QUALIFIER_JQL) for nontop', () => {
    const cfg = { baseScopeJql: '(project in (ERA))' };
    const baseScope = '(project in (ERA))';
    const quads = buildQuadrantQueries(cfg, baseScope, '7d');
    assert.equal(Object.keys(quads).length, 4);
    assert.ok(quads['nontop-bug'].includes('NOT ('), 'nontop should use NOT');
    assert.ok(quads['top-bug'].includes(TOP_QUALIFIER_JQL), 'top should include TOP_QUALIFIER_JQL');
    // Each quadrant JQL is citable
    for (const [k, jql] of Object.entries(quads)) {
      const cited = { jql, ts: new Date().toISOString(), jiraUrl: `https://jira.example/issues/?jql=${encodeURIComponent(jql)}` };
      assert.ok(cited.jql.includes('issuetype'), `${k} should contain issuetype`);
    }
  });

  it('buildCustomerFoundQueries produces 5 triggers each citable', () => {
    const cfg = { baseScopeJql: '(project in (ERA))', openStatusJql: 'statusCategory != Done' };
    const queries = buildCustomerFoundQueries(cfg, '(project in (ERA))');
    assert.equal(Object.keys(queries).length, 5);
    for (const s of TOP_QUALIFIER_SUBCLAUSES) {
      assert.ok(queries[s.key], `should have query for ${s.key}`);
      const cited = { jql: queries[s.key], ts: new Date().toISOString(), jiraUrl: `https://jira.example/issues/?jql=${encodeURIComponent(queries[s.key])}` };
      assert.ok(cited.jql && cited.jiraUrl, `${s.key} should be citable`);
    }
  });

  it('TIMEFRAMES parity with server: 7d=7, Overall=null', () => {
    assert.equal(TIMEFRAMES['7d'], 7);
    assert.equal(TIMEFRAMES['2Q'], 180);
    assert.equal(TIMEFRAMES['Overall'], null);
  });
});
