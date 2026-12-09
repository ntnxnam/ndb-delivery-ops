/**
 * Per-project AI assessment — deterministic input packet (Lighthouse §6).
 *
 * Pure — no fetch, no LLM. Builds the batch envelope that naiService
 * serialises into the batched N-in-1 prompt. Single SoT: gateMovement +
 * riskIndicator + releaseIntelligence primitives are reused, not re-derived.
 */

import { computeGateMovement, type GateMovementStat } from '../utils/gateMovement.js';
import {
  classifyRiskIndicator,
  evaluateTeamRiskContext,
  extractNarrativeRiskText,
  computeReleaseHealthVerdict,
  type RiskBucket,
  type ReleaseHealthResult,
} from './riskIndicator.js';

// ── Gate assessment ────────────────────────────────────────────────────

export type GateKind = 'CC' | 'CG' | 'PG' | 'GA' | 'EC' | 'Due';

export interface ProjectGateAssessment {
  name: GateKind;
  value: string | null;
  releaseBindingDate: string | null;
  releaseBindingLabel: string | null;
  daysFromToday: number | null;
  overshootDays: number | null;
  isOverdue: boolean;
  sequencingOk: boolean;
  sequencingNote?: string;
}

export interface ProjectGateMovement {
  gate: 'CC' | 'CG' | 'PG';
  count: number;
  netDays: number | null;
  absoluteDays: number | null;
  /** Derived from gateMovement in weeks → exposed as days for prompt budget */
  netWeeks: number | null;
  absoluteWeeks: number | null;
  lastMovedAt: string | null;
  history: Array<{ value: string; changedAt: string }>;
  /** Raw movement stat for debug */
  _stat?: GateMovementStat;
}

export interface OutstandingBreakdown {
  trulyOpen: number;
  awaitingQa: number;
  total: number;
  byStatusCategory: Record<string, number>;
  byWorkType: Record<string, number>;
  byIssueType: Record<string, number>;
  closedPct: number | null;
}

export interface CalculatedProjectRisk {
  verdict: 'RED' | 'YELLOW' | 'GREEN';
  reason: string;
  rule: 1 | 2 | 3 | 4 | 5 | 6;
  selfReportedBucket: RiskBucket;
  health: ReleaseHealthResult;
}

export interface FreshnessSignals {
  statusUpdateAgeDays: number | null;
  updatedAgeDays: number | null;
  lastGateMoveAgeDays: number | null;
  lastCommentAgeDays: number | null;
  snapshotGeneratedAt: string;
  dataGaps: string[];
}

export interface ProjectAssessmentInput {
  project: {
    key: string;
    summary: string;
    issueType: string;
    status: string;
    statusCategory: string;
    priority: string;
    assignee: string;
    tpmOwner: string | null;
    fixVersion: string;
    release: string;
    componentsTag: string;
  };
  reported: {
    riskIndicator: string;
    riskIndicatorBucket: RiskBucket;
    riskAssessment: string | null;
    pathToGreen: string | null;
    statusUpdate: string | null;
    hasNarrative: boolean;
  };
  gates: {
    all: ProjectGateAssessment[];
    remaining: ProjectGateAssessment[];
    nextGate: ProjectGateAssessment | null;
    sequencingOk: boolean;
    sequencingNote?: string;
  };
  gateMovements: ProjectGateMovement[];
  outstanding: OutstandingBreakdown;
  calculatedRisk: CalculatedProjectRisk;
  freshness: FreshnessSignals;
  teamRisk: {
    assessmentMissing: boolean;
    pathToGreenMissing: boolean;
    verdictFloor: 'RED' | 'YELLOW' | null;
    gaps: string[];
  };
  validTicketKeys: string[];
  citations: Array<{
    kind: 'gate-timeline' | 'gate-history' | 'outstanding-breakdown' | 'risk-indicator' | 'status-update' | 'ra-ptg';
    label: string;
    reference: string;
  }>;
}

export interface ProjectAssessmentBatch {
  release: string;
  generatedAt: string;
  today: string;
  releaseGateTimeline: {
    ecDate?: string | null;
    ccDate?: string | null;
    cgDate?: string | null;
    pgDate?: string | null;
    gaDate?: string | null;
    source: string | null;
  } | null;
  items: ProjectAssessmentInput[];
}

export interface ProjectAssessmentOutput {
  key: string;
  assessment: string;
  insufficientData?: boolean;
  discrepancyFlags?: Array<'green-despite-slips' | 'overdue-without-risk' | 'missing-credible-ptg' | 'stale-su-no-comment' | 'sequencing-violation'>;
}

// Dense renderer contract — 6th column (AI Assessment)
export type AiAssessments = Record<string, string>;

// ── helpers ────────────────────────────────────────────────────────────

function toIsoDateOnly(v: unknown): string | null {
  if (!v || typeof v !== 'string') return null;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!m) return null;
  const iso = m[1]!;
  const d = new Date(`${iso}T00:00:00`);
  return isNaN(d.getTime()) ? null : iso;
}

function parseIsoDate(iso: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  return isNaN(d.getTime()) ? null : d;
}

function daysBetween(aIso: string | null, bIso: string | null): number | null {
  const a = parseIsoDate(aIso);
  const b = parseIsoDate(bIso);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function daysToToday(iso: string | null, todayIso: string): number | null {
  if (!iso) return null;
  return daysBetween(todayIso, iso);
}

function getFieldVal(item: Record<string, unknown>, field: string): unknown {
  // Supports both ProcessedTicket shape ('Risk Indicator') and raw JIRA item.fields shape
  if (field in item) return (item as Record<string, unknown>)[field];
  const fields = (item.fields ?? item) as Record<string, unknown>;
  if (fields && typeof fields === 'object' && field in fields) return (fields as Record<string, unknown>)[field];
  // Map friendly names to ProcessedTicket keys
  const alias: Record<string, string> = {
    key: 'Issue Key',
    summary: 'Summary',
    issueType: 'Issue Type',
    status: 'Status',
    statusCategory: 'Status Category',
    priority: 'Priority',
    assignee: 'Assignee',
    tpmOwner: 'TPM Owner',
    fixVersion: 'Fix Version',
    components: 'Components',
    riskIndicator: 'Risk Indicator',
    riskAssessment: 'Risk Assessment',
    pathToGreen: 'Path to Green',
    statusUpdate: 'Status Update',
    ccDate: 'CC Date',
    cgDate: 'CG Date',
    pgDate: 'PG Date',
    dueDate: 'Due Date',
    updatedDate: 'Updated Date',
    statusUpdateDate: 'Status Update Date',
  };
  const alt = alias[field];
  if (alt && alt in item) return (item as Record<string, unknown>)[alt];
  if (alt && fields && alt in fields) return (fields as Record<string, unknown>)[alt];
  return undefined;
}

function strVal(item: Record<string, unknown>, field: string): string {
  const v = getFieldVal(item, field);
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object') {
    const o = v as { value?: string; name?: string; displayName?: string };
    return String(o.value ?? o.name ?? o.displayName ?? '');
  }
  return String(v);
}

function extractOutstanding(breakdownRaw: unknown): OutstandingBreakdown {
  if (!breakdownRaw || typeof breakdownRaw !== 'object') {
    return { trulyOpen: 0, awaitingQa: 0, total: 0, byStatusCategory: {}, byWorkType: {}, byIssueType: {}, closedPct: null };
  }
  const bd = breakdownRaw as Record<string, unknown>;
  // Shape from taskBreakdownService: { total, outstandingCount, overallStats: {done,toBeVerified,inProgress,toDo,...}, breakdown: [{type,statusCategories}] }
  const overall = bd.overallStats as Record<string, unknown> | undefined;
  const total = typeof bd.total === 'number' ? bd.total : 0;
  const trulyOpen = typeof bd.outstandingCount === 'number' ? bd.outstandingCount
    : typeof overall?.remaining === 'number' ? overall.remaining as number
    : total - (typeof overall?.done === 'number' ? overall.done as number : 0);
  const awaitingQa = typeof overall?.toBeVerified === 'number' ? overall.toBeVerified as number : 0;
  const done = typeof overall?.done === 'number' ? overall.done as number : 0;
  const closedPct = total > 0 ? Math.round((done / total) * 100) : null;

  const byStatusCategory: Record<string, number> = {};
  if (overall) {
    if (typeof overall.toDo === 'number') byStatusCategory['To Do'] = overall.toDo as number;
    if (typeof overall.inProgress === 'number') byStatusCategory['In Progress'] = overall.inProgress as number;
    if (typeof overall.blocked === 'number') byStatusCategory['Blocked'] = overall.blocked as number;
    if (typeof overall.done === 'number') byStatusCategory['Done'] = done as number;
    if (typeof overall.toBeVerified === 'number') byStatusCategory['To Be Verified'] = awaitingQa;
  }
  const byIssueType: Record<string, number> = {};
  const byWorkType: Record<string, number> = {};
  const breakdown = bd.breakdown as Array<{ type: string; total: number }> | undefined;
  if (Array.isArray(breakdown)) {
    for (const row of breakdown) {
      if (row.type) {
        byIssueType[row.type] = row.total;
        byWorkType[row.type] = row.total;
      }
    }
  }
  return { trulyOpen, awaitingQa, total, byStatusCategory, byWorkType, byIssueType, closedPct };
}

// ── gate assessments ───────────────────────────────────────────────────

const GATE_ORDER: GateKind[] = ['EC', 'CC', 'CG', 'PG', 'GA', 'Due'];

function gateBindingFor(kind: GateKind, gateDates: Record<string, unknown> | null): { date: string | null; label: string | null } {
  if (!gateDates) return { date: null, label: null };
  // gateDates from releaseVersionsEmailConfig / ganttConfig — supports both camelCase and legacy keys
  const map: Record<string, string> = {
    EC: (gateDates.ecDate as string) || (gateDates.EC as string) || '',
    CC: (gateDates.currentCCDate as string) || (gateDates.ccDate as string) || (gateDates.CC as string) || '',
    CG: (gateDates.currentCGDate as string) || (gateDates.cgDate as string) || (gateDates.CG as string) || '',
    PG: (gateDates.currentPGDate as string) || (gateDates.pgDate as string) || (gateDates.PG as string) || '',
    GA: (gateDates.gaDate as string) || (gateDates.GA as string) || '',
    Due: '',
  };
  const labelMap: Record<string, string> = {
    EC: 'Execute Commit',
    CC: 'Code Complete',
    CG: 'Commit Gate',
    PG: 'Promotion Gate',
    GA: 'General Availability',
    Due: 'Due',
  };
  const date = toIsoDateOnly(map[kind] || null);
  return { date, label: date ? labelMap[kind] ?? null : null };
}

export function buildProjectGateAssessments(
  item: Record<string, unknown>,
  gateDates: Record<string, unknown> | null,
  todayIso: string,
): ProjectGateAssessment[] {
  const valueMap: Record<GateKind, string | null> = {
    EC: toIsoDateOnly(gateBindingFor('EC', gateDates).date),
    CC: toIsoDateOnly(strVal(item, 'ccDate') || getFieldVal(item, 'CC Date') as string || null),
    CG: toIsoDateOnly(strVal(item, 'cgDate') || getFieldVal(item, 'CG Date') as string || null),
    PG: toIsoDateOnly(strVal(item, 'pgDate') || getFieldVal(item, 'PG Date') as string || null),
    GA: toIsoDateOnly(gateBindingFor('GA', gateDates).date),
    Due: toIsoDateOnly(strVal(item, 'dueDate') || getFieldVal(item, 'Due Date') as string || null),
  };
  // If raw item has fields with customField directly
  if (!valueMap.CC) valueMap.CC = toIsoDateOnly((getFieldVal(item, 'customfield_11067') as string) || null);
  if (!valueMap.CG) valueMap.CG = toIsoDateOnly((getFieldVal(item, 'customfield_35863') as string) || null);
  if (!valueMap.PG) valueMap.PG = toIsoDateOnly((getFieldVal(item, 'customfield_35864') as string) || null);
  if (!valueMap.Due) valueMap.Due = toIsoDateOnly((getFieldVal(item, 'duedate') as string) || null);

  const assessments: ProjectGateAssessment[] = [];
  let prevDate: string | null = null;
  let sequencingOkGlobal = true;
  for (const kind of GATE_ORDER) {
    const value = valueMap[kind] || null;
    const binding = gateBindingFor(kind, gateDates);
    const daysFromToday = daysToToday(value, todayIso);
    const overshootDays = value && binding.date ? daysBetween(binding.date, value) : null;
    // Overdue: project date is past binding date (or past today if no binding) and status not done
    const statusCat = strVal(item, 'statusCategory');
    const isDone = statusCat.toLowerCase() === 'done' || strVal(item, 'status').toLowerCase() === 'closed';
    const isOverdue = Boolean(
      value && !isDone && (
        (binding.date && overshootDays != null && overshootDays > 0) ||
        (!binding.date && daysFromToday != null && daysFromToday < 0)
      )
    );
    let sequencingOk = true;
    let sequencingNote: string | undefined;
    if (value && prevDate) {
      const seq = daysBetween(prevDate, value);
      if (seq != null && seq < 0) {
        sequencingOk = false;
        sequencingOkGlobal = false;
        sequencingNote = `${kind} ${value} before previous ${prevDate}`;
      }
    }
    if (value) prevDate = value;
    // Skip GA/EC Due-only gates that are purely release-level and have no project value
    if (kind === 'EC' || kind === 'GA') {
      // Only include if item has Due or we want to show release timeline; keep for completeness
      // Filter out entirely if both value and binding missing (no signal)
      if (!value && !binding.date) continue;
    }
    if (kind === 'Due') {
      const issueType = strVal(item, 'issueType') || strVal(item, 'Issue Type');
      if (!value && issueType.toLowerCase() !== 'epic') continue;
      if (!value && !binding.date) continue;
    }
    assessments.push({
      name: kind,
      value,
      releaseBindingDate: binding.date,
      releaseBindingLabel: binding.label,
      daysFromToday,
      overshootDays,
      isOverdue,
      sequencingOk,
      ...(sequencingNote ? { sequencingNote } : {}),
    });
  }
  // Attach global sequencing flag via convenience (first entry carries it)
  void sequencingOkGlobal;
  return assessments;
}

export function buildGateMovements(
  itemKey: string,
  checkpointHistory: Record<string, Record<string, Array<{ date?: string; value?: string; from?: string; to?: string; changedAt?: string }>>> | null | undefined,
  currentDates: { CC?: string | null; CG?: string | null; PG?: string | null },
): ProjectGateMovement[] {
  if (!checkpointHistory || !checkpointHistory[itemKey]) return [];
  const hist = checkpointHistory[itemKey];
  const gates: Array<{ gate: 'CC' | 'CG' | 'PG'; field: string; current: string | null }> = [
    { gate: 'CC', field: 'codeComplete', current: currentDates.CC ?? null },
    { gate: 'CG', field: 'commitGate', current: currentDates.CG ?? null },
    { gate: 'PG', field: 'promotionGate', current: currentDates.PG ?? null },
  ];
  const out: ProjectGateMovement[] = [];
  for (const { gate, field, current } of gates) {
    const arr = (hist as Record<string, unknown>)[field] as Array<{ date?: string; value?: string; from?: string; to?: string; changedAt?: string }> | undefined;
    if (!Array.isArray(arr) || arr.length === 0) continue;
    const stat = computeGateMovement(arr, { currentDate: current });
    if (!stat.hasHistory) continue;
    const history = (arr || []).slice(-6).map(e => ({
      value: String((e as Record<string, unknown>).date ?? (e as Record<string, unknown>).value ?? (e as Record<string, unknown>).to ?? ''),
      changedAt: String((e as Record<string, unknown>).changedAt ?? ''),
    })).filter(h => h.value);
    const lastMovedAt = arr.length ? String((arr[arr.length - 1] as Record<string, unknown>).changedAt ?? '') || null : null;
    const absoluteDays = stat.totalAbsoluteWeeks != null ? Math.round(stat.totalAbsoluteWeeks * 7) : null;
    const netDays = stat.netWeeks != null ? Math.round(stat.netWeeks * 7) : null;
    out.push({
      gate,
      count: stat.moves ?? 0,
      netDays,
      absoluteDays,
      netWeeks: stat.netWeeks ?? null,
      absoluteWeeks: stat.totalAbsoluteWeeks ?? null,
      lastMovedAt,
      history,
      _stat: stat,
    });
  }
  return out;
}

export function computeCalculatedProjectRisk(
  reportedBucket: RiskBucket,
  gateAssessments: ProjectGateAssessment[],
  outstanding: OutstandingBreakdown,
  freshness: { statusUpdateAgeDays: number | null },
  teamRisk: { pathToGreenMissing: boolean; assessmentMissing: boolean },
): CalculatedProjectRisk {
  const gateLagging = gateAssessments.filter(g => g.isOverdue).length;
  const dark = freshness.statusUpdateAgeDays != null && freshness.statusUpdateAgeDays >= 14 ? 1 : 0;
  const pathGap = (reportedBucket === 'yellow' || reportedBucket === 'red') && teamRisk.pathToGreenMissing ? 1 : 0;
  const mustFixLike = outstanding.trulyOpen > 0 && outstanding.byIssueType['Bug'] != null && outstanding.byIssueType['Bug'] > 3 ? 1 : 0;
  // Reuse release verdict with project-scoped inputs
  const health = computeReleaseHealthVerdict({
    openP0Blockers: 0,
    openMustFixTickets: mustFixLike,
    daysToPg: gateAssessments.find(g => g.name === 'PG')?.daysFromToday ?? null,
    gateLaggingCount: gateLagging,
    darkCount: dark,
    committedCount: 1,
    complianceAtRiskCount: 0,
    pathToGreenGapCount: pathGap,
  });
  // Map verdict to per-project rule — health.rule already correct per 6-rule table
  const verdict = health.verdict as CalculatedProjectRisk['verdict'];
  return {
    verdict,
    reason: health.reason,
    rule: health.rule,
    selfReportedBucket: reportedBucket,
    health,
  };
}

// ── main pure builders ─────────────────────────────────────────────────

export function buildProjectAssessmentInput(
  item: Record<string, unknown>,
  opts: {
    release: string;
    todayIso: string;
    checkpointHistory: Record<string, Record<string, Array<{ date?: string; value?: string; from?: string; to?: string; changedAt?: string }>>> | null | undefined;
    breakdownDataMap: Map<string, unknown> | Record<string, unknown> | null | undefined;
    gateDates: Record<string, unknown> | null;
    snapshotGeneratedAt: string;
    ganttSource: string | null;
  },
): ProjectAssessmentInput {
  const key = strVal(item, 'key') || strVal(item, 'Issue Key') || 'UNKNOWN';
  const summary = (strVal(item, 'summary') || strVal(item, 'Summary') || '').slice(0, 120);
  const issueType = strVal(item, 'issueType') || strVal(item, 'Issue Type') || 'Unknown';
  const status = strVal(item, 'status') || strVal(item, 'Status') || 'Unknown';
  const statusCategory = strVal(item, 'statusCategory') || strVal(item, 'Status Category') || '';
  const priority = strVal(item, 'priority') || strVal(item, 'Priority') || '';
  const assignee = strVal(item, 'assignee') || strVal(item, 'Assignee') || 'Unassigned';
  const tpmOwner = strVal(item, 'tpmOwner') || strVal(item, 'TPM Owner') || null;
  const fixVersion = strVal(item, 'fixVersion') || strVal(item, 'Fix Version') || opts.release;
  const componentsTag = strVal(item, 'components') || strVal(item, 'Components') || '';

  const rawRisk = getFieldVal(item, 'riskIndicator') ?? getFieldVal(item, 'Risk Indicator') ?? '';
  const riskStr = typeof rawRisk === 'string' ? rawRisk : (rawRisk as Record<string, unknown>)?.value ? String((rawRisk as Record<string, unknown>).value) : '';
  const riskBucket = classifyRiskIndicator(rawRisk ?? riskStr);
  const rawRA = getFieldVal(item, 'riskAssessment') ?? getFieldVal(item, 'Risk Assessment');
  const rawPTG = getFieldVal(item, 'pathToGreen') ?? getFieldVal(item, 'Path to Green');
  const rawSU = getFieldVal(item, 'statusUpdate') ?? getFieldVal(item, 'Status Update');
  const raText = rawRA != null ? extractNarrativeRiskText(rawRA) : '';
  const ptgText = rawPTG != null ? extractNarrativeRiskText(rawPTG) : '';
  const suText = rawSU != null ? (typeof rawSU === 'string' ? rawSU : extractNarrativeRiskText(rawSU)) : '';
  const hasNarrative = Boolean(suText && suText.trim().length > 10);
  const teamRisk = evaluateTeamRiskContext({ indicator: rawRisk ?? riskStr, assessment: rawRA, pathToGreen: rawPTG });

  const gateAssessments = buildProjectGateAssessments(item, opts.gateDates, opts.todayIso);
  const remaining = gateAssessments.filter(g => {
    // Remaining = not yet Done status and not past binding that is clearly done
    const isDone = statusCategory.toLowerCase() === 'done' || status.toLowerCase() === 'closed' || status.toLowerCase() === 'done';
    if (isDone) return false;
    // For simplicity, consider all gates with future or overdue as remaining
    return true;
  });
  // Next gate = first remaining with value, else first remaining without value
  const nextGate = remaining.find(g => g.value) ?? remaining.find(g => !g.value) ?? null;
  const sequencingOk = gateAssessments.every(g => g.sequencingOk);
  const sequencingNote = gateAssessments.find(g => g.sequencingNote)?.sequencingNote;

  const currentDates = {
    CC: gateAssessments.find(g => g.name === 'CC')?.value ?? null,
    CG: gateAssessments.find(g => g.name === 'CG')?.value ?? null,
    PG: gateAssessments.find(g => g.name === 'PG')?.value ?? null,
  };
  const gateMovements = buildGateMovements(key, opts.checkpointHistory, currentDates);

  // Outstanding — from breakdownDataMap (Map or plain object)
  let breakdownRaw: unknown = null;
  if (opts.breakdownDataMap) {
    if (opts.breakdownDataMap instanceof Map) breakdownRaw = (opts.breakdownDataMap as Map<string, unknown>).get(key);
    else breakdownRaw = (opts.breakdownDataMap as Record<string, unknown>)[key];
  }
  const outstanding = extractOutstanding(breakdownRaw);

  const statusUpdateAgeDays = (() => {
    const d = toIsoDateOnly(strVal(item, 'statusUpdateDate') || getFieldVal(item, 'Status Update Date') as string || null);
    if (!d) return null;
    const b = daysBetween(d, opts.todayIso);
    return b;
  })();
  const updatedAgeDays = (() => {
    const d = toIsoDateOnly(strVal(item, 'updatedDate') || getFieldVal(item, 'Updated Date') as string || null);
    if (!d) return null;
    return daysBetween(d, opts.todayIso);
  })();
  const lastGateMoveAgeDays = (() => {
    const ages = gateMovements.map(m => m.lastMovedAt ? daysBetween(toIsoDateOnly(m.lastMovedAt), opts.todayIso) : null).filter((n): n is number => n != null);
    return ages.length ? Math.min(...ages) : null;
  })();
  const dataGaps: string[] = [];
  if (!opts.gateDates) dataGaps.push(`No gate timeline for ${opts.release}`);
  if (!gateMovements.length) dataGaps.push(`No Gate Date History yet for ${key}`);
  if (!breakdownRaw) dataGaps.push(`No outstanding breakdown for ${key}`);

  const freshness: FreshnessSignals = {
    statusUpdateAgeDays,
    updatedAgeDays,
    lastGateMoveAgeDays,
    lastCommentAgeDays: null,
    snapshotGeneratedAt: opts.snapshotGeneratedAt,
    dataGaps,
  };

  const calculatedRisk = computeCalculatedProjectRisk(riskBucket, gateAssessments, outstanding, { statusUpdateAgeDays }, { pathToGreenMissing: teamRisk.pathToGreenMissing, assessmentMissing: teamRisk.assessmentMissing });

  const citations: ProjectAssessmentInput['citations'] = [];
  if (opts.gateDates) citations.push({ kind: 'gate-timeline', label: `Release gate timeline ${opts.release}`, reference: opts.ganttSource || 'ganttConfig' });
  for (const m of gateMovements) {
    citations.push({ kind: 'gate-history', label: `${m.gate} moved ${m.count} times (${m.netDays != null ? (m.netDays >= 0 ? '+' : '') + m.netDays + 'd' : '—'} net, ${m.absoluteDays ?? '—'}d absolute)`, reference: `GateDateHistory[${m.gate}]` });
  }
  citations.push({ kind: 'outstanding-breakdown', label: `${outstanding.trulyOpen} truly open of ${outstanding.total} total`, reference: 'breakdownDataMap' });
  citations.push({ kind: 'risk-indicator', label: `Reported ${riskStr || 'Not set'} / Calculated ${calculatedRisk.verdict}`, reference: 'customfield_23560 / riskIndicator' });
  if (statusUpdateAgeDays != null) citations.push({ kind: 'status-update', label: `Status update ${statusUpdateAgeDays}d old`, reference: 'customfield_45660' });
  if (teamRisk.gaps.length) citations.push({ kind: 'ra-ptg', label: teamRisk.gaps.join(' '), reference: 'customfield_47780/55664' });

  // Valid keys: project + up to 8 child keys if breakdown has them (we don't have child keys in overallStats, so just project)
  const validTicketKeys = [key];

  return {
    project: { key, summary, issueType, status, statusCategory, priority, assignee, tpmOwner: tpmOwner || null, fixVersion, release: opts.release, componentsTag },
    reported: {
      riskIndicator: riskStr || 'Not set',
      riskIndicatorBucket: riskBucket,
      riskAssessment: raText || null,
      pathToGreen: ptgText || null,
      statusUpdate: suText ? suText.slice(0, 800) : null,
      hasNarrative,
    },
    gates: { all: gateAssessments, remaining, nextGate, sequencingOk, ...(sequencingNote ? { sequencingNote } : {}) },
    gateMovements,
    outstanding,
    calculatedRisk,
    freshness,
    teamRisk: {
      assessmentMissing: teamRisk.assessmentMissing,
      pathToGreenMissing: teamRisk.pathToGreenMissing,
      verdictFloor: teamRisk.verdictFloor as 'RED' | 'YELLOW' | null,
      gaps: teamRisk.gaps,
    },
    validTicketKeys,
    citations,
  };
}

/**
 * Primary entry — builds per-project inputs for N projects.
 * Reuses existing Project Status data: items (h.items.commit),
 * checkpointHistory (h.checkpointHistory), breakdownDataMap (h.breakdownDataMap),
 * gateDates (h.ganttConfig / releaseVersionsEmailConfig), intelligence (releaseIntelligence).
 */
export function buildProjectAssessmentInputs(
  items: Array<Record<string, unknown>>,
  checkpointHistory: Record<string, Record<string, Array<{ date?: string; value?: string; from?: string; to?: string; changedAt?: string }>>> | null | undefined,
  breakdownDataMap: Map<string, unknown> | Record<string, unknown> | null | undefined,
  gateDates: Record<string, unknown> | null | undefined,
  intelligence: { generatedAt?: string } | null | undefined,
  opts: { release: string; today?: Date } = { release: '' },
): ProjectAssessmentInput[] {
  const todayIso = (opts.today ?? new Date()).toISOString().slice(0, 10);
  const snapshotGeneratedAt = (intelligence as Record<string, unknown>)?.generatedAt as string || new Date().toISOString();
  const ganttSource = gateDates ? `ganttConfig ${opts.release || 'unknown'}` : null;
  const list = Array.isArray(items) ? items : [];
  return list.map(item => buildProjectAssessmentInput(item, {
    release: opts.release,
    todayIso,
    checkpointHistory: checkpointHistory as Record<string, Record<string, Array<{ date?: string }>>> | null | undefined,
    breakdownDataMap: breakdownDataMap as Map<string, unknown> | Record<string, unknown> | null | undefined,
    gateDates: (gateDates as Record<string, unknown>) || null,
    snapshotGeneratedAt,
    ganttSource,
  }));
}

export function buildProjectAssessmentBatch(
  release: string,
  items: Array<Record<string, unknown>>,
  checkpointHistory: Record<string, Record<string, Array<{ date?: string; value?: string; from?: string; to?: string; changedAt?: string }>>> | null | undefined,
  breakdownDataMap: Map<string, unknown> | Record<string, unknown> | null | undefined,
  gateDates: Record<string, unknown> | null | undefined,
  intelligence: { generatedAt?: string } | null | undefined,
  opts: { today?: Date; gateTimeline?: { ecDate?: string | null; ccDate?: string | null; cgDate?: string | null; pgDate?: string | null; gaDate?: string | null; source?: string | null } | null } = {},
): ProjectAssessmentBatch {
  const today = opts.today ?? new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const inputs = buildProjectAssessmentInputs(items, checkpointHistory, breakdownDataMap, gateDates, intelligence, { release, today });
  const tl = opts.gateTimeline ?? (gateDates ? {
    ecDate: (gateDates as Record<string, unknown>).ecDate as string | null ?? null,
    ccDate: (gateDates as Record<string, unknown>).currentCCDate as string | null ?? (gateDates as Record<string, unknown>).ccDate as string | null ?? null,
    cgDate: (gateDates as Record<string, unknown>).currentCGDate as string | null ?? (gateDates as Record<string, unknown>).cgDate as string | null ?? null,
    pgDate: (gateDates as Record<string, unknown>).currentPGDate as string | null ?? (gateDates as Record<string, unknown>).pgDate as string | null ?? null,
    gaDate: (gateDates as Record<string, unknown>).gaDate as string | null ?? null,
    source: gateDates ? `ganttConfig ${release}` : null,
  } : null);
  return {
    release,
    generatedAt: (intelligence as Record<string, unknown>)?.generatedAt as string || new Date().toISOString(),
    today: todayIso,
    releaseGateTimeline: tl ? {
      ecDate: tl.ecDate ?? null,
      ccDate: tl.ccDate ?? null,
      cgDate: tl.cgDate ?? null,
      pgDate: tl.pgDate ?? null,
      gaDate: tl.gaDate ?? null,
      source: tl.source ?? (gateDates ? `ganttConfig ${release}` : null),
    } : null,
    items: inputs,
  };
}
