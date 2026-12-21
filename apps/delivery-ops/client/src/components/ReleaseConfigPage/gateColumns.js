/**
 * Numbered gate revisions — one key per slip, reasons live on each entry.
 *
 * Correct shape (any other update path is wrong):
 *   gate1: { label, date, color, style: "dotted", reason: "…" }
 *   gate2: { label, date, color, style: "dotted", reason: "…" }
 *   gate3: { label, date, color, style: "solid",  reason: "…" }
 *
 * On slip: mark previous solid → dotted (keep its reason), append next solid slot.
 * Never overwrite, rotate, or push into overflow.
 */
function numberedGateColumn({ key, label, isGA, color, keyFor, parseNum, defaultLabel }) {
  const slotsOf = (cfg) => {
    const nums = Object.keys(cfg || {})
      .map(k => parseNum(k))
      .filter(n => n != null)
      .sort((a, b) => a - b);
    return nums.length ? nums.map(n => keyFor(n)) : [keyFor(1)];
  };
  const lastFilled = (cfg) => {
    const slots = slotsOf(cfg);
    return [...slots].reverse().find(k => cfg?.[k]?.date) || null;
  };
  return {
    key,
    label,
    isGA: !!isGA,
    getAll: (cfg) => slotsOf(cfg).map(k => cfg?.[k]).filter(x => x?.date),
    getCurrent: (cfg) => {
      const last = lastFilled(cfg);
      return last ? cfg[last].date : '';
    },
    setCurrent: (cfg, v) => {
      if (!v) return cfg;
      const last = lastFilled(cfg);
      if (!last) {
        return {
          ...cfg,
          [keyFor(1)]: { label: `${defaultLabel} 1`, date: v, color, style: 'solid' },
        };
      }
      if (cfg[last]?.date === v) return cfg;
      const nextNum = parseNum(last) + 1;
      const nextKey = keyFor(nextNum);
      return {
        ...cfg,
        [last]: { ...cfg[last], style: 'dotted' },
        [nextKey]: { label: `${defaultLabel} ${nextNum}`, date: v, color, style: 'solid' },
      };
    },
    stampReason: (cfg, r) => {
      const last = lastFilled(cfg);
      return last ? { ...cfg, [last]: { ...cfg[last], reason: r } } : cfg;
    },
  };
}

/**
 * Gate column definitions.
 *
 * getAll(cfg)         → [{ date, reason? }, …] in chronological order
 * getCurrent(cfg)     → current date string
 * setCurrent(cfg, v)  → append a new numbered revision; previous becomes dotted
 * stampReason(cfg, r) → write reason onto the latest (current) slot
 */
const GATE_COLUMNS = [
  {
    key: 'ec',
    label: 'EC',
    isGA: false,
    getAll:     cfg => cfg?.ecDate ? [{ date: cfg.ecDate, reason: cfg.ecDateReason }] : [],
    getCurrent: cfg => cfg?.ecDate || '',
    setCurrent: (cfg, v) => ({ ...cfg, ecDate: v || null }),
    stampReason:(cfg, r) => ({ ...cfg, ecDateReason: r }),
  },
  numberedGateColumn({
    key: 'ccm',
    label: 'CCM',
    color: '#de350b',
    defaultLabel: 'Code Complete',
    keyFor: n => `ccm${n}Gate`,
    parseNum: k => {
      const m = /^ccm(\d+)Gate$/.exec(k);
      return m ? parseInt(m[1], 10) : null;
    },
  }),
  numberedGateColumn({
    key: 'cg',
    label: 'CG',
    color: '#ff9800',
    defaultLabel: 'Commit Gate',
    keyFor: n => `commitGate${n}`,
    parseNum: k => {
      const m = /^commitGate(\d+)$/.exec(k);
      return m ? parseInt(m[1], 10) : null;
    },
  }),
  numberedGateColumn({
    key: 'pg',
    label: 'PG',
    color: '#9c27b0',
    defaultLabel: 'Promotion Gate',
    keyFor: n => `promotionGate${n}`,
    parseNum: k => {
      const m = /^promotionGate(\d+)$/.exec(k);
      return m ? parseInt(m[1], 10) : null;
    },
  }),
  numberedGateColumn({
    key: 'ga',
    label: 'GA',
    isGA: true,
    color: '#28a745',
    defaultLabel: 'GA',
    keyFor: n => `ga${n}`,
    parseNum: k => {
      const m = /^ga(\d+)$/.exec(k);
      return m ? parseInt(m[1], 10) : null;
    },
  }),
];

export { numberedGateColumn, GATE_COLUMNS };
export default GATE_COLUMNS;
