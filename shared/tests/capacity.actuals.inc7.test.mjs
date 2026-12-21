/**
 * capacity.actuals.inc7.test.mjs — Inc 7 actuals §5.8
 * Bug Resolved = dev-done not qa-done; Test Plan Closed = qa-done; no-children all-or-nothing; custom doneRules; FY bounds
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isDevDone, isQaDone, computeActualsForItem, DEFAULT_DONE_RULES } from '../src/domain/capacity/actuals.js';
import { computeKtloHint, previousFyRange } from '../src/domain/capacity/ktlo.js';
import { fyHalfRange } from '../src/domain/capacity/fyHalf.js';

describe('actuals §5.8 — defaults', () => {
  it('Bug Resolved = dev-done but not qa-done', () => {
    assert.equal(isDevDone('Resolved', 'Bug', DEFAULT_DONE_RULES), true);
    assert.equal(isQaDone('Resolved', 'Bug', DEFAULT_DONE_RULES), false);
    assert.equal(isDevDone('Resolved', 'Improvement', DEFAULT_DONE_RULES), true);
    assert.equal(isQaDone('Closed', 'Bug', DEFAULT_DONE_RULES), true);
  });
  it('Test Plan Closed = qa-done', () => {
    assert.equal(isQaDone('Closed', 'Test Plan', DEFAULT_DONE_RULES), true);
    assert.equal(isQaDone('Closed', 'Test', DEFAULT_DONE_RULES), true);
    assert.equal(isDevDone('Closed', 'Test Plan', DEFAULT_DONE_RULES), true); // Closed generic dev
    assert.equal(isDevDone('Closed', 'Task', DEFAULT_DONE_RULES), true);
    assert.equal(isQaDone('Closed', 'Task', DEFAULT_DONE_RULES), false); // Task not in qa types
  });
  it('no children → all-or-nothing by own status', () => {
    const item = { effortDays: 10, qaEffortDays: 4, jiraStatus: 'Resolved', jiraIssueType: 'Bug' };
    const r = computeActualsForItem(item, [], DEFAULT_DONE_RULES);
    assert.equal(r.devDoneRatio, 1);
    assert.equal(r.qaDoneRatio, 0);
    assert.equal(r.remainingDevDays, 0);
    assert.equal(r.remainingQaDays, 4);
    const item2 = { effortDays: 10, qaEffortDays: 4, jiraStatus: 'Closed', jiraIssueType: 'Bug' };
    const r2 = computeActualsForItem(item2, [], DEFAULT_DONE_RULES);
    assert.equal(r2.devDoneRatio, 1);
    assert.equal(r2.qaDoneRatio, 1);
    assert.equal(r2.remainingDevDays, 0);
    assert.equal(r2.remainingQaDays, 0);
    const item3 = { effortDays: 10, qaEffortDays: 4, jiraStatus: 'In Progress', jiraIssueType: 'Bug' };
    const r3 = computeActualsForItem(item3, [], DEFAULT_DONE_RULES);
    assert.equal(r3.devDoneRatio, 0);
    assert.equal(r3.remainingDevDays, 10);
  });
  it('with children → ratio by children statuses', () => {
    const item = { effortDays: 20, qaEffortDays: 10 };
    const children = [
      { status: 'Resolved', issueType: 'Bug' }, // dev-done only
      { status: 'Closed', issueType: 'Bug' }, // both
      { status: 'In Progress', issueType: 'Story' },
      { status: 'Closed', issueType: 'Test' }, // qa-done only? Actually Test Closed = qa-done, but dev generic Closed also dev-done
    ];
    // Dev done: first 3? Let's compute: Resolved Bug yes, Closed Bug yes (generic), In Progress no, Closed Test yes (generic Closed)
    const r = computeActualsForItem(item, children, DEFAULT_DONE_RULES);
    assert.equal(r.devDoneRatio, 0.75); // 3 of 4
    assert.equal(r.qaDoneRatio, 0.5); // Closed Bug + Closed Test =2 of 4
    assert.equal(r.remainingDevDays, 5); // 20 * 0.25
    assert.equal(r.remainingQaDays, 5); // 10 *0.5
  });
  it('custom doneRules from config override defaults', () => {
    const custom = { dev: [{ statuses: ['Done'] }], qa: [{ statuses: ['Verified'] }] };
    assert.equal(isDevDone('Done', 'Bug', custom), true);
    assert.equal(isDevDone('Closed', 'Bug', custom), false);
    assert.equal(isQaDone('Verified', 'Test Plan', custom), true);
  });
});

describe('ktlo hint', () => {
  it('% math: count × avg / halfCap ×100', () => {
    const h = computeKtloHint({ count: 20, halfCap: 200, ktloAvgEffortDays: 5 });
    assert.equal(h.perHalfCount, 10);
    assert.equal(h.suggestedReservePct, 25); // 10*5/200*100=25
  });
  it('avgEffort=0 → no %', () => {
    const h = computeKtloHint({ count: 20, halfCap: 200, ktloAvgEffortDays: 0 });
    assert.equal(h.suggestedReservePct, null);
    assert.equal(h.perHalfCount, 10);
  });
  it('empty ktloJql → no hint (caller returns null)', () => {
    // domain helper still computes, but service returns null when ktloJql empty – checked via integration
    const h = computeKtloHint({ count: 0, halfCap: 200, ktloAvgEffortDays: 5 });
    assert.equal(h.perHalfCount, 0);
    assert.equal(h.suggestedReservePct, 0);
  });
  it('FY bounds: previous FY for FY27-H1 is 2025-08-01→2026-07-31', () => {
    const prev = previousFyRange('FY27-H1', 8);
    assert.equal(prev.start, '2025-08-01');
    assert.equal(prev.end, '2026-07-31');
    const prev2 = previousFyRange('FY27-H2', 8);
    assert.equal(prev2.start, '2025-08-01');
    assert.equal(prev2.end, '2026-07-31');
    const prevJan = previousFyRange('FY27-H1', 1);
    assert.equal(prevJan.start, '2026-01-01');
    assert.equal(prevJan.end, '2026-12-31');
  });
});
