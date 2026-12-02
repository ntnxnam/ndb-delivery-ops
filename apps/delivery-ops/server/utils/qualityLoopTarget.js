/**
 * qualityLoopTarget — CJS shim mirroring shared/src/services/targetStatus.ts
 */
function isHealthy(value, target) {
  const t = target.value;
  switch (target.operator) {
    case '<': return value < t;
    case '<=': return value <= t;
    case '>': return value > t;
    case '>=': return value >= t;
    case '=': case '==': return value === t;
    default: return value < t;
  }
}
function breachPct(value, target) {
  const t = target.value;
  if (t === 0) return value === 0 ? 0 : Infinity;
  if (target.operator === '<' || target.operator === '<=') {
    if (value <= t) return 0;
    return ((value - t) / Math.abs(t)) * 100;
  }
  if (target.operator === '>' || target.operator === '>=') {
    if (value >= t) return 0;
    return ((t - value) / Math.abs(t)) * 100;
  }
  if (value === t) return 0;
  return (Math.abs(value - t) / Math.abs(t)) * 100;
}
function getTargetStatus(value, target, monitoringBandPct = 25) {
  if (value == null || Number.isNaN(Number(value))) return 'track_trend';
  if (!target || target.value == null) return 'track_trend';
  const v = Number(value);
  if (Number.isNaN(v)) return 'track_trend';
  if (isHealthy(v, target)) return 'healthy';
  const pct = breachPct(v, target);
  if (pct <= Number(monitoringBandPct)) return 'monitoring';
  return 'off_track';
}
function statusLabel(status) {
  switch (status) {
    case 'healthy': return 'Healthy';
    case 'monitoring': return 'Monitoring';
    case 'off_track': return 'Off Track';
    case 'track_trend': return 'Track Trend';
    default: return String(status);
  }
}
function parseTarget(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const v = Number(raw.value);
  const op = String(raw.operator || '').trim();
  if (Number.isNaN(v) || !op) return null;
  if (!['<','<=','>','>=','=','=='].includes(op)) return null;
  return { value: v, operator: op };
}
module.exports = { getTargetStatus, statusLabel, parseTarget, isHealthy, breachPct };
