/**
 * targetStatus — Healthy / Monitoring / Off Track from value, target operator, monitoringBandPct.
 * August checks: 102 vs <85 => Monitoring, 87 vs <70 => Monitoring.
 * Rows with no target => Track Trend.
 */

export type TargetStatus = 'healthy' | 'monitoring' | 'off_track' | 'track_trend';

export interface TargetSpec {
  value: number;
  operator: '<' | '<=' | '>' | '>=' | '=' | '==' ;
}

function isHealthy(value: number, target: TargetSpec): boolean {
  const t = target.value;
  switch (target.operator) {
    case '<': return value < t;
    case '<=': return value <= t;
    case '>': return value > t;
    case '>=': return value >= t;
    case '=':
    case '==': return value === t;
    default: return value < t;
  }
}

function breachPct(value: number, target: TargetSpec): number {
  const t = target.value;
  if (t === 0) return value === 0 ? 0 : Infinity;
  // For upper-bound targets (<, <=) breach is excess over target
  // For lower-bound targets (>, >=) breach is deficit below target
  // Return positive pct away from target in the failing direction
  if (target.operator === '<' || target.operator === '<=') {
    if (value <= t) return 0;
    return ((value - t) / Math.abs(t)) * 100;
  }
  if (target.operator === '>' || target.operator === '>=') {
    if (value >= t) return 0;
    return ((t - value) / Math.abs(t)) * 100;
  }
  // '=' case
  if (value === t) return 0;
  return (Math.abs(value - t) / Math.abs(t)) * 100;
}

/**
 * Compute status from value, optional target, and monitoring band.
 * - No target => track_trend
 * - Within target => healthy
 * - Outside but within monitoringBandPct => monitoring
 * - Beyond band => off_track
 */
export function getTargetStatus(
  value: number | null | undefined,
  target: TargetSpec | null | undefined,
  monitoringBandPct: number = 25
): TargetStatus {
  if (value == null || Number.isNaN(Number(value))) return 'track_trend';
  if (!target || target.value == null) return 'track_trend';
  const v = Number(value);
  if (Number.isNaN(v)) return 'track_trend';
  if (isHealthy(v, target)) return 'healthy';
  const pct = breachPct(v, target);
  if (pct <= Number(monitoringBandPct)) return 'monitoring';
  return 'off_track';
}

export function statusLabel(status: TargetStatus): string {
  switch (status) {
    case 'healthy': return 'Healthy';
    case 'monitoring': return 'Monitoring';
    case 'off_track': return 'Off Track';
    case 'track_trend': return 'Track Trend';
    default: return String(status);
  }
}

/** Parse target from config entry { value, operator } */
export function parseTarget(raw: unknown): TargetSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const v = Number(r.value);
  const op = String(r.operator || '').trim() as TargetSpec['operator'];
  if (Number.isNaN(v) || !op) return null;
  if (!['<','<=','>','>=','=','=='].includes(op)) return null;
  return { value: v, operator: op };
}
