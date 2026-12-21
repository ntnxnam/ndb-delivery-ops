/**
 * effort — tshirt & detailed effort calc (spec §5.5)
 * Pure, no I/O.
 */

const DEFAULT_TSHIRT = [
  { size: 'XS', minWeeks: 0, maxWeeks: 1 },
  { size: 'S', minWeeks: 1, maxWeeks: 3 },
  { size: 'M', minWeeks: 3, maxWeeks: 5 },
  { size: 'L', minWeeks: 5, maxWeeks: 8 },
  { size: 'XL', minWeeks: 8, maxWeeks: 13 },
  { size: 'XXL', minWeeks: 13, maxWeeks: 26 },
  { size: 'XXXL', minWeeks: 26, maxWeeks: 52 },
];

export function normalizeTshirt(tshirtConfig) {
  const src = Array.isArray(tshirtConfig) && tshirtConfig.length ? tshirtConfig : DEFAULT_TSHIRT;
  const map = {};
  for (const row of src) {
    if (!row || !row.size) continue;
    const min = Number(row.minWeeks ?? row.min ?? 0);
    const max = Number(row.maxWeeks ?? row.max ?? row.minWeeks ?? 0);
    if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
    map[row.size] = { minWeeks: min, maxWeeks: max, mid: (min + max) / 2 };
  }
  return map;
}

function normalizeBuffer(bufferPct) {
  const n = Number(bufferPct);
  if (!Number.isFinite(n) || n === 0) return 0;
  // spec defines bufferPct as fraction (0.2). If >1 assume percent (20 → 0.2)
  if (n > 1) return n / 100;
  if (n < 0) return 0;
  return n;
}

export function effortDaysForItem(item, opts = {}) {
  if (!item) return 0;
  const tshirtMap = normalizeTshirt(opts.tshirt || opts.tshirtConfig);
  const buffer = normalizeBuffer(item.bufferPct ?? item.buffer ?? 0);
  const mul = 1 + buffer;

  if (item.estimate) {
    const est = item.estimate;
    if (est.mode === 'tshirt' || est.size) {
      const size = est.size || est.tshirt || est.tShirt;
      const entry = tshirtMap[size];
      if (!entry) return 0;
      return entry.mid * 5 * mul;
    }
    if (est.mode === 'detailed' || est.buckets) {
      const b = est.buckets || est;
      const sum =
        Number(b.investigation || 0) +
        Number(b.design || 0) +
        Number(b.codingUT || 0) +
        Number(b.automation || 0) +
        Number(b.releaseChecklist || 0) +
        Number(b.bugfix || 0);
      if (!Number.isFinite(sum) || sum <= 0) return 0;
      return sum * mul;
    }
  }
  // fallback: direct buckets on item
  if (item.buckets) {
    const b = item.buckets;
    const sum =
      Number(b.investigation || 0) +
      Number(b.design || 0) +
      Number(b.codingUT || 0) +
      Number(b.automation || 0) +
      Number(b.releaseChecklist || 0) +
      Number(b.bugfix || 0);
    if (Number.isFinite(sum) && sum > 0) return sum * mul;
  }
  // fallback: legacy weeks
  if (item.tshirtSize || item.size) {
    const size = item.tshirtSize || item.size;
    const entry = tshirtMap[size];
    if (entry) return entry.mid * 5 * mul;
  }
  return 0;
}

export function qaEffortDays(item) {
  if (!item) return 0;
  const v = Number(item.qaEffortDays ?? item.qaEffort ?? item.qa ?? 0);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v;
}

export { DEFAULT_TSHIRT, normalizeBuffer };
