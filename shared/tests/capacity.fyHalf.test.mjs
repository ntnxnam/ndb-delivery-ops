import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fyHalfForDate, fyHalfRange, listFyHalves } from '../src/domain/capacity/fyHalf.js';

describe('fyHalfForDate — FY label', () => {
  it('Aug FY start: Aug 2026 → FY27-H1, Jul 2027 → FY27-H2, Aug 2027 → FY28-H1', () => {
    assert.equal(fyHalfForDate(new Date('2026-08-15T00:00:00Z'), 8), 'FY27-H1');
    assert.equal(fyHalfForDate('2026-09-01', 8), 'FY27-H1');
    assert.equal(fyHalfForDate('2027-01-31', 8), 'FY27-H1');
    assert.equal(fyHalfForDate('2027-02-01', 8), 'FY27-H2');
    assert.equal(fyHalfForDate('2027-07-31', 8), 'FY27-H2');
    assert.equal(fyHalfForDate('2027-08-01', 8), 'FY28-H1');
  });
  it('Jan FY start: Jan-Dec mapping', () => {
    assert.equal(fyHalfForDate('2026-01-15', 1), 'FY26-H1');
    assert.equal(fyHalfForDate('2026-06-30', 1), 'FY26-H1');
    assert.equal(fyHalfForDate('2026-07-01', 1), 'FY26-H2');
    assert.equal(fyHalfForDate('2026-12-31', 1), 'FY26-H2');
  });
  it('invalid date → null', () => {
    assert.equal(fyHalfForDate('invalid', 8), null);
    assert.equal(fyHalfForDate(null, 8), null);
  });
});

describe('fyHalfRange — half boundaries', () => {
  it('FY27-H1 with fyStart 8 → 2026-08-01 to 2027-01-31', () => {
    const r = fyHalfRange('FY27-H1', 8);
    assert.equal(r.start, '2026-08-01');
    assert.equal(r.end, '2027-01-31');
    assert.equal(r.label, 'FY27-H1');
  });
  it('FY27-H2 with fyStart 8 → 2027-02-01 to 2027-07-31', () => {
    const r = fyHalfRange('FY27-H2', 8);
    assert.equal(r.start, '2027-02-01');
    assert.equal(r.end, '2027-07-31');
  });
  it('FY26-H1 with fyStart 1 → 2026-01-01 to 2026-06-30', () => {
    const r = fyHalfRange('FY26-H1', 1);
    assert.equal(r.start, '2026-01-01');
    assert.equal(r.end, '2026-06-30');
  });
  it('invalid label → null', () => {
    assert.equal(fyHalfRange('invalid', 8), null);
    assert.equal(fyHalfRange('', 8), null);
    assert.equal(fyHalfRange(null, 8), null);
  });
  it('4-digit FY year', () => {
    const r = fyHalfRange('FY2027-H1', 8);
    assert.equal(r.start, '2026-08-01');
  });
});

describe('listFyHalves — 6 halves around now', () => {
  it('returns count halves and consecutive order', () => {
    const halves = listFyHalves(8, 6);
    assert.equal(halves.length, 6);
    // consecutive: FY27-H1 → FY27-H2 → FY28-H1 etc
    for (let i = 0; i < halves.length - 1; i++) {
      assert.match(halves[i], /^FY\d{2}-H[12]$/);
    }
    // check rollover H2 → next year H1
    const idx = halves.findIndex((h) => h.endsWith('-H2'));
    if (idx !== -1 && idx < halves.length - 1) {
      const curY = parseInt(halves[idx].slice(2, 4), 10);
      const nextY = parseInt(halves[idx + 1].slice(2, 4), 10);
      assert.equal(nextY, (curY + 1) % 100);
      assert.equal(halves[idx + 1].endsWith('-H1'), true);
    }
  });
  it('count param respected', () => {
    assert.equal(listFyHalves(8, 4).length, 4);
    assert.equal(listFyHalves(8, 2).length, 2);
  });
  it('fyStartMonth 1 works', () => {
    const halves = listFyHalves(1, 3);
    assert.equal(halves.length, 3);
    halves.forEach((h) => assert.match(h, /^FY\d{2}-H[12]$/));
  });
});
