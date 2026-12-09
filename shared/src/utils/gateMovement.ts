/**
 * Gate movement — canonical shared calc (Lighthouse §5.3).
 * Single SoT for checkpointHistory → moves / net / absolute in weeks.
 * Replaces inline `arr.length-1` + days-boundary in dense email, fieldHistoryUtils, dateFormatter.
 */

export interface GateMovementStat {
  hasHistory: boolean;
  moves: number | null;
  netWeeks: number | null;
  totalAbsoluteWeeks: number | null;
  validDatesAsc: string[];
  original: string | null;
  latest: string | null;
  clearedCount: number;
  invalidCount: number;
}

function normalizeDateStr(raw: unknown): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const s = String(raw).trim();
  if (!s || s.toLowerCase() === 'not set' || s.toLowerCase() === 'n/a' || s.toLowerCase() === 'null') return null;
  // expect YYYY-MM-DD, allow prefix match
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d.getTime())) return null;
  return iso;
}

function parseIso(iso: string): Date | null {
  const d = new Date(`${iso}T00:00:00`);
  return isNaN(d.getTime()) ? null : d;
}

function weeksBetween(aIso: string, bIso: string): number {
  const a = parseIso(aIso);
  const b = parseIso(bIso);
  if (!a || !b) return 0;
  const diffMs = b.getTime() - a.getTime();
  return Math.round((diffMs / (7 * 86400000)) * 100) / 100; // 2-decimal weeks
}

export function computeGateMovement(
  historyEntries: Array<{ date?: string; value?: string; from?: string; to?: string; changedAt?: string }> | null | undefined,
  opts: { currentDate?: string | null } = {}
): GateMovementStat {
  if (!Array.isArray(historyEntries)) {
    return { hasHistory: false, moves: null, netWeeks: null, totalAbsoluteWeeks: null, validDatesAsc: [], original: null, latest: null, clearedCount: 0, invalidCount: 0 };
  }

  // Order by changedAt if present, else array order (already chronological from transform)
  const hasChangedAt = historyEntries.some(e => e && typeof e.changedAt === 'string' && e.changedAt);
  const ordered = hasChangedAt
    ? [...historyEntries].sort((a, b) => new Date((a as Record<string,unknown>).changedAt as string).getTime() - new Date((b as Record<string,unknown>).changedAt as string).getTime())
    : historyEntries;

  const validAsc: string[] = [];
  let clearedCount = 0;
  let invalidCount = 0;

  for (const e of ordered) {
    if (!e) { invalidCount++; continue; }
    // changelog shape: fromString/toString may be present; gate history shape: date/value
    const rawDate = (e as Record<string,unknown>).date ?? (e as Record<string,unknown>).value ?? (e as Record<string,unknown>).to;
    const norm = normalizeDateStr(rawDate);
    if (!norm) {
      // check if this is a cleared transition: from valid -> to empty
      const fromNorm = normalizeDateStr((e as Record<string,unknown>).from);
      const toRaw = (e as Record<string,unknown>).to;
      if (fromNorm && (toRaw === '' || toRaw == null || String(toRaw).toLowerCase() === 'null')) {
        clearedCount++;
        // cleared breaks continuity — push sentinel handling via moves increment without diff
        // We represent cleared as not adding a valid date, but moves will count the transition to cleared
        // For now, track clearedCount and don't push date
      } else {
        invalidCount++;
      }
      continue;
    }
    validAsc.push(norm);
  }

  // Append currentDate if distinct from last valid (handles item's current gate not yet in history)
  const curNorm = normalizeDateStr(opts.currentDate ?? null);
  if (curNorm && validAsc[validAsc.length - 1] !== curNorm) {
    validAsc.push(curNorm);
  }

  if (validAsc.length === 0) {
    return { hasHistory: true, moves: 0, netWeeks: null, totalAbsoluteWeeks: null, validDatesAsc: [] as string[], original: null, latest: null, clearedCount, invalidCount };
  }

  if (validAsc.length === 1) {
    return { hasHistory: true, moves: 0, netWeeks: 0, totalAbsoluteWeeks: 0, validDatesAsc: validAsc, original: validAsc[0], latest: validAsc[0], clearedCount, invalidCount };
  }

  // Moves = distinct consecutive transitions
  let moves = 0;
  for (let i = 1; i < validAsc.length; i++) {
    if (validAsc[i] !== validAsc[i - 1]) moves++;
  }
  // Cleared transitions also count as moves
  moves += clearedCount;

  const original = validAsc[0];
  const latest = validAsc[validAsc.length - 1];
  const netWeeks = weeksBetween(original, latest);

  let totalAbsoluteWeeks = 0;
  for (let i = 1; i < validAsc.length; i++) {
    totalAbsoluteWeeks += Math.abs(weeksBetween(validAsc[i - 1], validAsc[i]));
  }
  totalAbsoluteWeeks = Math.round(totalAbsoluteWeeks * 100) / 100;
  // Add cleared as absolute not computable — keep moves count

  return { hasHistory: true, moves, netWeeks, totalAbsoluteWeeks, validDatesAsc: validAsc, original, latest, clearedCount, invalidCount };
}

export function formatGateMovement(remainingLabel: string, stat: GateMovementStat): string {
  // e.g. "PG 15 Apr · 3m / +3w / 5w"
  if (!stat.hasHistory) return `${remainingLabel} —`;
  if (stat.moves === 0 && stat.validDatesAsc.length <= 1) return `${remainingLabel} · 0m / 0w / 0w`;
  const netStr = stat.netWeeks == null ? '—' : `${stat.netWeeks >= 0 ? '+' : ''}${stat.netWeeks}w`;
  const absStr = stat.totalAbsoluteWeeks == null ? '—' : `${stat.totalAbsoluteWeeks}w`;
  return `${remainingLabel} · ${stat.moves}m / ${netStr} / ${absStr}`;
}

export function formatGateCellCompact(gates: Array<{ label: string; date: string | null; history: Array<{ date?: string }> }>): string {
  // for Remaining Gates cell: stack PG/CG lines with compact notation
  return gates.map(g => {
    if (!g.date) return `${g.label} —`;
    const stat = computeGateMovement(g.history as Array<{ date?: string }>, { currentDate: g.date });
    const dateStr = g.date ? g.date.slice(5).replace('-', ' ') : '—'; // MM-DD -> Apr 15 style, simplified
    return `${g.label} ${dateStr} · ${stat.moves ?? 0}m / ${stat.netWeeks != null ? (stat.netWeeks >= 0 ? `+${stat.netWeeks}w` : `${stat.netWeeks}w`) : '0w'} / ${stat.totalAbsoluteWeeks ?? 0}w`;
  }).join('<br/>');
}
