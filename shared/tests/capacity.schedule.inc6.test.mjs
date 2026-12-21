/**
 * capacity.schedule.inc6.test.mjs — Inc 6 domain tests (§5.7)
 * Covers half-boundary split, QA at CC, QA spill, zero-capacity skip, No-Commit null schedule
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeSchedules, buildWorkingDayCapacityMap } from '../src/domain/capacity/schedule.js';
import { determineCommitStatuses } from '../src/domain/capacity/commit.js';
import { effortDaysForItem } from '../src/domain/capacity/effort.js';

function mkMember(id, role, allocPct, startDate, endDate, timeOff) {
  return { id, role, allocationPct: allocPct, startDate, endDate, timeOff: timeOff || [] };
}

const teamA = [mkMember('m1', 'SWE', 100), mkMember('m2', 'SWE', 100)]; // 1.6 PD/day

describe('schedule Inc6 — half-boundary split', () => {
  it('item crossing half boundary shows correct fySplit inHalf/spill', () => {
    const members = [mkMember('m1', 'SWE', 100)]; // 0.8/day
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-14', ship: '2026-08-21' } };
    const half = { start: '2026-08-01', end: '2026-08-07', label: 'FY27-H1' };
    const items = [
      { id: 'a', priority: 1, effortDays: 1.6 }, // 2 days 08-03,04 in H1
      { id: 'b', priority: 2, effortDays: 1.6 }, // 08-05,06 in H1
      { id: 'c', priority: 3, effortDays: 1.6 }, // 08-07 in H1 + 08-10 (Mon) spill to next half
    ];
    const schedules = computeSchedules(items, members, rel, half, { fyStartMonth: 8 });
    assert.equal(schedules[0].spillsToNextHalf, false);
    assert.equal(schedules[1].spillsToNextHalf, false);
    assert.equal(schedules[2].spillsToNextHalf, true);
    assert.ok(schedules[2].fySplit.spill > 0, JSON.stringify(schedules[2].fySplit));
    assert.ok(schedules[2].fySplit.inHalf > 0);
  });
});

describe('schedule Inc6 — QA at CC', () => {
  it('QA bars start at codeComplete', () => {
    const members = [mkMember('m1', 'SWE', 100), mkMember('q1', 'QA', 100)];
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-10', ship: '2026-08-17' } };
    const half = { start: '2026-08-01', end: '2026-08-31', label: 'FY27-H1' };
    const items = [{ id: 'a', priority: 1, effortDays: 2, qaEffortDays: 1 }];
    const commitById = new Map([['a', { consumed: true }]]);
    const schedules = computeSchedules(items, members, rel, half, { fyStartMonth: 8, commitById });
    assert.equal(schedules[0].qaStart, '2026-08-10');
    assert.ok(schedules[0].qaFinish, 'qaFinish should be set');
    assert.equal(schedules[0].devStart, '2026-08-03');
  });
});

describe('schedule Inc6 — QA spill', () => {
  it('QA spill into next half flagged when QA effort exceeds QA capacity', () => {
    const members = [mkMember('q1', 'QA', 100)]; // 0.8/day QA only
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-10', ship: '2026-08-12' } };
    // Only 3 working days QA window (Mon-Wed) = 2.4 PD, request 5
    const half = { start: '2026-08-01', end: '2026-08-11', label: 'FY27-H1' };
    const items = [{ id: 'a', priority: 1, effortDays: 1, qaEffortDays: 5 }];
    const commitById = new Map([['a', { consumed: true }]]);
    const schedules = computeSchedules(items, members, rel, half, { fyStartMonth: 8, commitById });
    assert.equal(schedules[0].spillsToNextHalf, true);
    assert.ok(schedules[0].fySplit.spill > 0);
  });
});

describe('schedule Inc6 — zero-capacity skip', () => {
  it('skips zero-capacity days (holidays/events)', () => {
    const members = [mkMember('m1', 'SWE', 100)];
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-07', ship: '2026-08-14' } };
    const half = { start: '2026-08-01', end: '2026-08-31', label: 'FY27-H1' };
    // Holiday on 08-04 and 08-05 → those days have 0 capacity
    const opts = { holidays: ['2026-08-04', '2026-08-05'], fyStartMonth: 8 };
    const items = [{ id: 'a', priority: 1, effortDays: 0.8 }, { id: 'b', priority: 2, effortDays: 0.8 }];
    const commitById = new Map([['a', { consumed: true }], ['b', { consumed: true }]]);
    const schedules = computeSchedules(items, members, rel, half, { ...opts, commitById });
    // a should finish 08-03, b should start 08-06 (skipping 04,05)
    assert.equal(schedules[0].devFinish, '2026-08-03');
    assert.equal(schedules[1].devStart, '2026-08-06');
    assert.equal(schedules[1].devFinish, '2026-08-06');
  });
});

describe('schedule Inc6 — No-Commit null schedule', () => {
  it('No-Commit items produce null schedule', () => {
    const members = [mkMember('m1', 'SWE', 100)];
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-07', ship: '2026-08-14' } };
    const half = { start: '2026-08-01', end: '2026-08-31', label: 'FY27-H1' };
    const items = [
      { id: 'a', priority: 1, effortDays: 0.8 },
      { id: 'b', priority: 2, effortDays: 0.8 },
    ];
    // Mark b as not committed
    const commitById = new Map([['a', { consumed: true }], ['b', { consumed: false }]]);
    const schedules = computeSchedules(items, members, rel, half, { fyStartMonth: 8, commitById });
    assert.equal(schedules[0].devStart, '2026-08-03');
    assert.equal(schedules[1].devStart, null);
    assert.equal(schedules[1].devFinish, null);
    assert.equal(schedules[1].qaStart, null);
    assert.deepEqual(schedules[1].fySplit, { half: 'FY27-H1', devDays: 0, qaDays: 0, inHalf: 0, spill: 0 });
  });
});
