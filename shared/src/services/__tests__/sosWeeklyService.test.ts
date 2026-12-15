import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSosJql, SOS_FIELDS } from '../sosWeeklyService.ts';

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
    // Every VP column must be fetchable — statusUpdate, riskIndicator, etc.
    const mustContain = [
      'customfield_23073',
      'customfield_45660',
      'customfield_23560',
      'customfield_47780',
      'customfield_55664',
      'customfield_11067',
      'customfield_35863',
      'customfield_35864',
    ];
    for (const id of mustContain) {
      assert.ok(SOS_FIELDS.includes(id), `SOS_FIELDS missing ${id}`);
    }
  });

  it('case sensitivity learning: lowercase ndb-sos-all does not exist in JIRA', () => {
    // This is the Dec 2026 incident: filter="ndb-sos-all" 400s, NDB-All-SoS is canonical
    // The service preserves case so JIRA can return the correct 25 (not 0)
    const canonical = buildSosJql({ filter: 'filter = "NDB-All-SoS"' });
    const lower = buildSosJql({ filter: 'filter = "ndb-sos-all"' });
    assert.notEqual(canonical.allFeatures, lower.allFeatures);
    // Caller must pass the saved-filter name's exact case; we don't normalize
  });
});
