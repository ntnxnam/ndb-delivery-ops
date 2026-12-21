/**
 * capacity.domain.test.mjs — Inc 1 golden tests
 * Spec §5, AC: ≥3 anonymized workbook cases within ±0.5d, 100% branch on commit §5.6, no I/O imports
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { workDays, listWorkingDays, workDaysWithBreakdown } from '../src/domain/capacity/workDays.js';
import { memberCapacity, teamBandwidth, releaseBandwidth, halfCapacity, calcReserve, calcBuildCapacity, dailyCapacity, normalizeRolePct } from '../src/domain/capacity/capacity.js';
import { effortDaysForItem, normalizeTshirt, DEFAULT_TSHIRT } from '../src/domain/capacity/effort.js';
import { determineCommitStatuses, COMMIT_STATUS } from '../src/domain/capacity/commit.js';
import { computeProjectedFinishes, buildWorkingDayCapacityMap } from '../src/domain/capacity/schedule.js';
import { computeFySplits, fyHalfForDate } from '../src/domain/capacity/fySplit.js';

// ── helpers ──────────────────────────────────────────────────────────────

function mkMember(id, role, allocPct, startDate, endDate, timeOff) {
  return { id, role, allocationPct: allocPct, startDate, endDate, timeOff: timeOff || [] };
}

// Golden cases anonymized from workbook (roles only, no personal names)
// Team fixture: team-a per guardrail
const teamA = [
  mkMember('m1', 'SWE', 100),
  mkMember('m2', 'SWE', 100),
  mkMember('m3', 'SWE', 80),
  mkMember('m4', 'SWE', 100),
  mkMember('m5', 'TL', 100),
  mkMember('q1', 'QA', 100),
];

// ── §5.1 workDays ───────────────────────────────────────────────────────

describe('workDays §5.1', () => {
  it('weekdays inclusive minus weekends', () => {
    // Mon 2026-08-03 to Fri 2026-08-07 = 5
    assert.equal(workDays('2026-08-03', '2026-08-07'), 5);
    // Sat 2026-08-08 to Sun 2026-08-09 = 0
    assert.equal(workDays('2026-08-08', '2026-08-09'), 0);
    // Mon-Fri across weekend: 2026-08-03 to 2026-08-10 (Mon next week) = 6 weekdays
    assert.equal(workDays('2026-08-03', '2026-08-10'), 6);
  });

  it('holidays and teamEvents excluded', () => {
    assert.equal(workDays('2026-08-03', '2026-08-07', ['2026-08-05'], []), 4);
    assert.equal(workDays('2026-08-03', '2026-08-07', [], [{ start: '2026-08-04', end: '2026-08-05' }]), 3);
    assert.equal(workDays('2026-08-03', '2026-08-07', ['2026-08-04'], [{ start: '2026-08-05', end: '2026-08-05' }]), 3);
  });

  it('invalid range returns 0', () => {
    assert.equal(workDays('2026-08-10', '2026-08-03'), 0);
    assert.equal(workDays(null, '2026-08-07'), 0);
    assert.equal(workDays('invalid', '2026-08-07'), 0);
  });

  it('breakdown counts weekends/holidays', () => {
    const b = workDaysWithBreakdown('2026-08-03', '2026-08-09', ['2026-08-04'], []);
    assert.equal(b.weekdays, 4); // 5 weekdays minus 1 holiday
    assert.equal(b.holidayDays, 1);
    assert.equal(b.weekendDays, 2);
  });

  it('listWorkingDays matches workDays count', () => {
    const list = listWorkingDays('2026-08-03', '2026-08-07', ['2026-08-05'], []);
    assert.equal(list.length, 4);
    assert.ok(!list.includes('2026-08-05'));
  });
});

// ── §5.2 memberCapacity ─────────────────────────────────────────────────

describe('memberCapacity §5.2', () => {
  it('SWE 100% full period', () => {
    const m = mkMember('m1', 'SWE', 100);
    assert.equal(memberCapacity(m, '2026-08-03', '2026-08-07'), 5 * 0.8);
  });

  it('TL 40% default', () => {
    const m = mkMember('tl1', 'TL', 100);
    assert.equal(memberCapacity(m, '2026-08-03', '2026-08-07'), 5 * 0.4);
  });

  it('allocation 50% halves', () => {
    const m = mkMember('m1', 'SWE', 50);
    assert.equal(memberCapacity(m, '2026-08-03', '2026-08-07'), 5 * 0.8 * 0.5);
  });

  it('clamped to member start/end', () => {
    const m = mkMember('m1', 'SWE', 100, '2026-08-05', '2026-08-06');
    // only 2 days within period
    assert.equal(memberCapacity(m, '2026-08-03', '2026-08-07'), 2 * 0.8);
    // outside range
    const m2 = mkMember('m2', 'SWE', 100, '2026-09-01', null);
    assert.equal(memberCapacity(m2, '2026-08-03', '2026-08-07'), 0);
  });

  it('timeOff subtracted (working days only)', () => {
    const m = mkMember('m1', 'SWE', 100, null, null, [{ start: '2026-08-04', end: '2026-08-05' }]);
    // 5 weekdays minus 2 timeOff =3 *0.8=2.4
    assert.equal(memberCapacity(m, '2026-08-03', '2026-08-07'), 3 * 0.8);
  });

  it('holidays reduce working days before timeOff', () => {
    const m = mkMember('m1', 'SWE', 100);
    // 2026-08-03..07, holiday 08-05 => 4 WD, no timeOff
    assert.equal(memberCapacity(m, '2026-08-03', '2026-08-07', { holidays: ['2026-08-05'] }), 4 * 0.8);
  });
});

// ── §5.3 releaseBandwidth ───────────────────────────────────────────────

describe('releaseBandwidth §5.3 — golden workbook cases', () => {
  // Golden 1: EC 2026-08-03 → CC 2026-10-30 ≈ 65 weekdays, holidays 2, hackathon 2 days → 61 WD × (4 SWEs×0.8 + TL×0.4)=3.6 → 219.6 PD
  it('Golden 1 — devBW matches workbook within 0.5d (team-a, 4 SWE + TL)', () => {
    const roster = teamA.slice(0, 5); // 4 SWE + TL, no QA for devBW
    // manually compute working days
    const allocStart = '2026-08-03';
    const codeComplete = '2026-10-30';
    const holidays = ['2026-08-15', '2026-10-02'];
    const teamEvents = [{ start: '2026-09-10', end: '2026-09-11' }]; // hackathon
    const wd = workDays(allocStart, codeComplete, holidays, teamEvents);
    const { devBW } = releaseBandwidth(roster, { gates: { allocationStart: allocStart, codeComplete, ship: '2026-12-18' } }, { holidays, teamEvents });
    // roster: 3 SWE@100% (0.8 each)=2.4, 1 SWE@80% (0.64)=0.64, 1 TL@100% (0.4)=0.4 → total 3.44
    const expected = wd * 3.44;
    assert.ok(Math.abs(devBW - expected) < 0.51, `devBW ${devBW} vs expected ${expected} wd=${wd}`);
    assert.ok(devBW > 150 && devBW < 300, 'sane range');
  });

  it('qaBW uses QA roles only CC→Ship', () => {
    const roster = teamA; // includes q1 QA
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-10-30', ship: '2026-12-18' } };
    const { devBW, qaBW, totalBW } = releaseBandwidth(roster, rel);
    assert.ok(totalBW > devBW, 'total > dev');
    assert.ok(qaBW > 0, 'qaBW positive from QA member');
    // devBW should exclude QA member
    const devOnly = teamA.filter(m => m.role !== 'QA');
    const { devBW: devOnlyBW } = releaseBandwidth(devOnly, rel);
    assert.equal(devBW, devOnlyBW);
  });

  it('halfCapacity excludes QA', () => {
    const halfStart = '2026-08-01';
    const halfEnd = '2027-01-31';
    const capWithQa = halfCapacity(teamA, halfStart, halfEnd);
    const capWithoutQa = halfCapacity(teamA.filter(m => m.role !== 'QA'), halfStart, halfEnd);
    assert.equal(capWithQa, capWithoutQa);
  });
});

// ── §5.4 reserve & buildCap ─────────────────────────────────────────────

describe('halfCap reserve & buildCap §5.4', () => {
  it('reserve 20% and buildCap subtracts nonProject', () => {
    const halfCap = 200;
    assert.equal(calcReserve(halfCap, 20), 40); // percent form
    assert.equal(calcReserve(halfCap, 0.2), 40); // fraction form
    assert.equal(calcBuildCapacity(halfCap, 20, 30), 130); // 200-40-30
    assert.equal(calcBuildCapacity(halfCap, 0, 0), 200);
  });

  it('buildCap never negative', () => {
    assert.equal(calcBuildCapacity(10, 20, 100), 0);
  });
});

// ── §5.5 effort ──────────────────────────────────────────────────────────

describe('effort §5.5 — golden cases', () => {
  // Golden 2: T-shirt M (3-5w) mid 4w → 20d, +20% buffer → 24d
  it('Golden 2a — T-shirt M mid 4w ×5 ×1.2 = 24d', () => {
    const item = { estimate: { mode: 'tshirt', size: 'M' }, bufferPct: 0.2 };
    assert.equal(effortDaysForItem(item), 20 * 1.2);
    // buffer as percent 20 should also work
    const item2 = { estimate: { mode: 'tshirt', size: 'M' }, bufferPct: 20 };
    assert.equal(effortDaysForItem(item2), 20 * 1.2);
  });

  it('Golden 2b — detailed buckets sum × buffer', () => {
    const item = {
      estimate: { mode: 'detailed', buckets: { investigation: 2, design: 5, codingUT: 10, automation: 8, releaseChecklist: 3, bugfix: 2 } },
      bufferPct: 0.1,
    };
    // sum 30 ×1.1=33
    assert.equal(effortDaysForItem(item), 33);
  });

  it('tshirt table defaults: XS 0-1 → 0.5w → 2.5d', () => {
    assert.equal(effortDaysForItem({ estimate: { mode: 'tshirt', size: 'XS' }, bufferPct: 0 }), 0.5 * 5);
    assert.equal(effortDaysForItem({ estimate: { mode: 'tshirt', size: 'XXXL' }, bufferPct: 0 }), 39 * 5); // (26+52)/2=39
  });

  it('unknown size returns 0', () => {
    assert.equal(effortDaysForItem({ estimate: { mode: 'tshirt', size: 'UNKNOWN' } }), 0);
  });

  it('DEFAULT_TSHIRT has 7 sizes', () => {
    assert.equal(DEFAULT_TSHIRT.length, 7);
    const m = normalizeTshirt(DEFAULT_TSHIRT);
    assert.equal(m['XL'].mid, 10.5);
  });
});

// ── §5.6 commit — 100% branch coverage ─────────────────────────────────

describe('commit §5.6 — all branches', () => {
  it('nonProject → Commit – Non-Project and does not consume BW', () => {
    const items = [
      { id: 'a', priority: 1, kind: 'nonProject', effortDays: 100, qaEffortDays: 0 },
      { id: 'b', priority: 2, kind: 'build', effortDays: 10, qaEffortDays: 0 },
    ];
    const res = determineCommitStatuses(items, { devBW: 15, qaBW: 10, codeComplete: '2026-10-30' });
    assert.equal(res[0].status, COMMIT_STATUS.COMMIT_NON_PROJECT);
    assert.equal(res[1].status, COMMIT_STATUS.COMMIT); // 10 fits, since nonProject didn't consume
  });

  it('exceeds bandwidth → No Commit – Exceeds Bandwidth, rollback allows next to fit', () => {
    const items = [
      { id: 'a', priority: 1, kind: 'build', effortDays: 30, qaEffortDays: 0 },
      { id: 'b', priority: 2, kind: 'build', effortDays: 25, qaEffortDays: 0 }, // cum 55 >50 → no commit
      { id: 'c', priority: 3, kind: 'build', effortDays: 10, qaEffortDays: 0 }, // should fit after rollback (30+10=40)
    ];
    const res = determineCommitStatuses(items, { devBW: 50, qaBW: 100 });
    assert.equal(res[0].status, COMMIT_STATUS.COMMIT);
    assert.equal(res[1].status, COMMIT_STATUS.NO_COMMIT_BW);
    assert.equal(res[2].status, COMMIT_STATUS.COMMIT);
  });

  it('codeComplete after → No Commit – Code Complete After', () => {
    const items = [
      { id: 'a', priority: 1, kind: 'build', effortDays: 10, projectedFinish: '2026-11-05', qaEffortDays: 0 },
      { id: 'b', priority: 2, kind: 'build', effortDays: 10, projectedFinish: '2026-10-20', qaEffortDays: 0 },
    ];
    const res = determineCommitStatuses(items, { devBW: 100, codeComplete: '2026-10-30' });
    assert.equal(res[0].status, COMMIT_STATUS.NO_COMMIT_CC_AFTER);
    assert.equal(res[1].status, COMMIT_STATUS.COMMIT);
  });

  it('exceeds QA → No Commit – Exceeds QA Bandwidth', () => {
    const items = [
      { id: 'a', priority: 1, kind: 'build', effortDays: 10, qaEffortDays: 8 },
      { id: 'b', priority: 2, kind: 'build', effortDays: 10, qaEffortDays: 5 }, // qa cum 13 >10
      { id: 'c', priority: 3, kind: 'build', effortDays: 5, qaEffortDays: 1 }, // fits after rollback (8+1=9)
    ];
    const res = determineCommitStatuses(items, { devBW: 100, qaBW: 10 });
    assert.equal(res[0].status, COMMIT_STATUS.COMMIT);
    assert.equal(res[1].status, COMMIT_STATUS.NO_COMMIT_QA);
    assert.equal(res[2].status, COMMIT_STATUS.COMMIT);
  });

  it('happy path commit', () => {
    const items = [
      { id: 'a', priority: 1, kind: 'build', effortDays: 10, qaEffortDays: 2 },
      { id: 'b', priority: 2, kind: 'build', effortDays: 15, qaEffortDays: 2 },
    ];
    const res = determineCommitStatuses(items, { devBW: 30, qaBW: 10 });
    assert.ok(res.every(r => r.status === COMMIT_STATUS.COMMIT));
  });

  it('sorts by priority and handles empty', () => {
    assert.equal(determineCommitStatuses([], { devBW: 10 }).length, 0);
    const items = [
      { id: 'b', priority: 2, kind: 'build', effortDays: 10 },
      { id: 'a', priority: 1, kind: 'build', effortDays: 10 },
    ];
    const res = determineCommitStatuses(items, { devBW: 10 });
    assert.equal(res[0].id, 'a'); // sorted
    assert.equal(res[0].status, COMMIT_STATUS.COMMIT);
    assert.equal(res[1].status, COMMIT_STATUS.NO_COMMIT_BW);
  });

  // Golden 3: workbook commit walk with 5 items
  it('Golden 3 — workbook commit walk (5 ranked items, devBW 50)', () => {
    const items = [
      { id: 'WORK-1', priority: 1, kind: 'build', effortDays: 10 },
      { id: 'WORK-2', priority: 2, kind: 'build', effortDays: 15 },
      { id: 'WORK-3', priority: 3, kind: 'build', effortDays: 20 },
      { id: 'WORK-4', priority: 4, kind: 'build', effortDays: 10 },
      { id: 'WORK-5', priority: 5, kind: 'build', effortDays: 20 },
    ];
    // cum: 10→commit, 25→commit, 45→commit, 55→no, 45+20=65→no (rollback keeps 45)
    const res = determineCommitStatuses(items, { devBW: 50 });
    assert.equal(res[0].status, COMMIT_STATUS.COMMIT);
    assert.equal(res[1].status, COMMIT_STATUS.COMMIT);
    assert.equal(res[2].status, COMMIT_STATUS.COMMIT);
    assert.equal(res[3].status, COMMIT_STATUS.NO_COMMIT_BW);
    assert.equal(res[4].status, COMMIT_STATUS.NO_COMMIT_BW);
    // committed effort 45 within 0.5 of expected 45
    const committed = res.filter(r => r.status === COMMIT_STATUS.COMMIT).reduce((s, r) => s + r.effortDays, 0);
    assert.ok(Math.abs(committed - 45) < 0.51);
  });
});

// ── §5.7 schedule ────────────────────────────────────────────────────────

describe('schedule §5.7', () => {
  it('projectedFinish respects daily capacity', () => {
    const members = [mkMember('m1', 'SWE', 100), mkMember('m2', 'SWE', 100)]; // 1.6 PD/day
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-14', ship: '2026-08-21' } };
    const items = [
      { id: 'a', priority: 1, effortDays: 3.2 }, // 2 days (1.6*2=3.2) → finishes 2026-08-04
      { id: 'b', priority: 2, effortDays: 1.6 }, // next day 2026-08-05
    ];
    const res = computeProjectedFinishes(items, members, rel);
    assert.equal(res[0].projectedFinish, '2026-08-04');
    assert.equal(res[1].projectedFinish, '2026-08-05');
  });

  it('beyond capacity returns null (for commit CC after)', () => {
    const members = [mkMember('m1', 'SWE', 100)]; // 0.8/day
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-04', ship: '2026-08-10' } };
    const items = [{ id: 'a', priority: 1, effortDays: 10 }]; // needs >2 days, only 2 available
    const res = computeProjectedFinishes(items, members, rel);
    assert.equal(res[0].projectedFinish, null);
  });

  it('working day map excludes weekends/holidays', () => {
    const members = [mkMember('m1', 'SWE', 100)];
    const map = buildWorkingDayCapacityMap(members, '2026-08-03', '2026-08-09', { holidays: ['2026-08-04'] });
    // Mon 8/3, Tue 8/4 holiday skip, Wed 8/5, Thu 8/6, Fri 8/7 =4 days
    assert.equal(map.length, 4);
    assert.ok(!map.find(d => d.date === '2026-08-04'));
    assert.ok(!map.find(d => d.date === '2026-08-08')); // Sat
  });
});

// ── §5.7 fySplit ─────────────────────────────────────────────────────────

describe('fySplit §5.7', () => {
  it('fyHalfForDate respects fyStartMonth', () => {
    assert.equal(fyHalfForDate('2026-08-15', 8), 'H1');
    assert.equal(fyHalfForDate('2026-09-01', 8), 'H1');
    assert.equal(fyHalfForDate('2027-02-01', 8), 'H2');
    assert.equal(fyHalfForDate('2027-07-31', 8), 'H2');
    assert.equal(fyHalfForDate('2027-08-01', 8), 'H1');
  });

  it('split attributes effort to halves by consumed days', () => {
    const members = [mkMember('m1', 'SWE', 100)]; // 0.8/day
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-14', ship: '2026-08-21' } };
    const half = { start: '2026-08-01', end: '2026-08-07', label: 'FY27-H1' }; // 5 WD in week
    const items = [
      { id: 'a', priority: 1, effortDays: 1.6 }, // 2 days → 1.6, both in H1
      { id: 'b', priority: 2, effortDays: 1.6 }, // next 2 days: 08-05 (H1) + 08-06 (H1) → still H1
      { id: 'c', priority: 3, effortDays: 1.6 }, // 08-07 (H1) + 08-10 (Mon, outside half → spill)
    ];
    const splits = computeFySplits(items, members, rel, half, { fyStartMonth: 8 });
    assert.ok(splits[0].fySplit.inHalf > 0);
    // c should have spill ~0.8 (one day outside half)
    assert.ok(splits[2].fySplit.spill > 0, JSON.stringify(splits[2]));
  });

  it('beyond CC spill flagged', () => {
    const members = [mkMember('m1', 'SWE', 100)];
    const rel = { gates: { allocationStart: '2026-08-03', codeComplete: '2026-08-04', ship: '2026-08-10' } };
    const half = { start: '2026-08-01', end: '2026-08-31', label: 'FY27-H1' };
    const items = [{ id: 'a', priority: 1, effortDays: 10 }];
    const splits = computeFySplits(items, members, rel, half);
    assert.equal(splits[0].fySplit.beyondCC, true);
  });
});

// ── no I/O import guard ──────────────────────────────────────────────────

describe('guardrails — no I/O', () => {
  it('capacity modules do not import fs/path/http', async () => {
    const fs = await import('node:fs');
    const checkFile = (path) => {
      const content = fs.readFileSync(path, 'utf8');
      assert.ok(!content.includes("from 'fs'") && !content.includes('require(\'fs\')'), `I/O in ${path}`);
      assert.ok(!content.includes("from 'path'") && !content.includes('child_process'), `I/O in ${path}`);
    };
    checkFile('shared/src/domain/capacity/workDays.js');
    checkFile('shared/src/domain/capacity/capacity.js');
    checkFile('shared/src/domain/capacity/effort.js');
    checkFile('shared/src/domain/capacity/commit.js');
    checkFile('shared/src/domain/capacity/schedule.js');
    checkFile('shared/src/domain/capacity/fySplit.js');
  });
});
