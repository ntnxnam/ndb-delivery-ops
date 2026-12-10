/**
 * Dense Release Email Renderer — canonical shared implementation (D41, D44).
 *
 * Lighthouse spec §7 — compact dense email table:
 * One logical row per project, single <table> with columns:
 * Ticket/Summary | Status | Remaining gates | Outstanding | Risk/Recovery | AI assessment
 *
 * Gate notation: PG 15 Apr · 3m / +3w / 5w (movements / net / absolute) via
 * shared/src/utils/gateMovement.ts computeGateMovement() — NOT days.
 * Stack PG/CG (and CC if applicable) within same cell with <div>.
 *
 * Outstanding: total bold + breakdown second line "Open 6 · IP 8 · Review 4"
 * from h.breakdownDataMap (taskBreakdownService) categorized (Open/IP/Review/Blocked).
 * Uses existing STATUS_SHORT mapping.
 *
 * Risk/Recovery: Risk Indicator (dot+word) + Assessment/Plan/Update plain-English labels with title a11y; legend at report level uses full names.
 * Email-compatible: outer 100% → 640px centered inner table, all inline styles,
 * Arial, safe escaping, no JS, images optional, no large graphs.
 *
 * One feature, one place. Both `apps/delivery-ops` (Express) and `mcp/lighthouse`
 * (MCP) must import this file — no parallel implementations.
 */

import { computeGateMovement } from '../utils/gateMovement.js';

export type RiskLower = 'green' | 'yellow' | 'red' | 'not_set';

const JIRA_BASE = 'https://jira.nutanix.com';
function ticketUrl(key: string): string { return `${JIRA_BASE}/browse/${encodeURIComponent(String(key).trim())}`; }
function escapeHtml(s: string): string { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

// Minimal getFieldValue shim — works with both mcp/shared and apps/delivery-ops field maps
function getFieldValue(fields: Record<string, unknown> | null | undefined, key: string): { value?: unknown } | null {
  if (!fields) return null;
  const f = (fields as Record<string, unknown>).fields ?? fields;
  try {
    const idMap: Record<string,string> = {
      riskIndicator: 'customfield_23560', riskAssessment: 'customfield_47780', pathToGreen: 'customfield_55664',
      statusUpdate: 'customfield_23073', statusUpdateDate: 'customfield_45660',
      codeComplete: 'customfield_11067', commitGate: 'customfield_35863', promotionGate: 'customfield_35864',
    };
    const id = idMap[key];
    if (id && id in (f as Record<string,unknown>)) {
      const v = (f as Record<string,unknown>)[id];
      if (v && typeof v === 'object' && 'value' in (v as Record<string,unknown>)) return v as {value: unknown};
      return { value: v as unknown };
    }
  } catch {}
  if (key in (f as Record<string,unknown>)) {
    const v = (f as Record<string,unknown>)[key];
    if (v && typeof v === 'object' && 'value' in (v as Record<string,unknown>)) return v as {value: unknown};
    return { value: v };
  }
  return null;
}

function getRiskIndicator(item: Record<string,unknown>): string {
  const fv = getFieldValue((item.fields ?? item) as Record<string,unknown>, 'riskIndicator');
  if (fv && fv.value) return String(fv.value);
  const raw = (item.fields as Record<string,unknown> | undefined)?.['customfield_23560'] ?? (item as Record<string,unknown>)['customfield_23560'];
  if (raw) {
    if (typeof raw === 'object') return String((raw as {value?:string; name?:string}).value ?? (raw as {value?:string; name?:string}).name ?? '');
    return String(raw);
  }
  // ProcessedTicket shape: 'Risk Indicator'
  const alt = (item as Record<string,unknown>)['Risk Indicator'] ?? (item as Record<string,unknown>)['riskIndicator'];
  if (alt) return String(alt);
  return '';
}
function getPriority(item: Record<string,unknown>): string {
  const fv = getFieldValue((item.fields ?? item) as Record<string,unknown>, 'priority');
  if (fv && fv.value != null) {
    const v = fv.value as unknown;
    if (typeof v === 'string') return v;
    if (typeof v === 'object' && v !== null && 'name' in (v as Record<string,unknown>)) return String((v as Record<string,unknown>).name ?? 'Unknown');
    return String(v);
  }
  const raw = (item.fields as Record<string,unknown> | undefined)?.['priority'] ?? (item as Record<string,unknown>)['priority'] ?? (item as Record<string,unknown>)['Priority'] ?? 'Unknown';
  if (raw == null) return 'Unknown';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null && 'name' in (raw as Record<string,unknown>)) return String((raw as Record<string,unknown>).name ?? 'Unknown');
  return String(raw);
}
function getStatus(item: Record<string,unknown>): string {
  const s = (item.fields as Record<string,unknown> | undefined)?.['status'] ?? (item as Record<string,unknown>)['status'] ?? (item as Record<string,unknown>)['Status'] ?? 'Unknown';
  if (s && typeof s === 'object' && 'name' in (s as Record<string,unknown>)) return String((s as Record<string,unknown>).name);
  return String(s);
}
function getDateField(item: Record<string,unknown>, fieldKey: 'codeComplete'|'commitGate'|'promotionGate'): string {
  const fv = getFieldValue((item.fields ?? item) as Record<string,unknown>, fieldKey);
  if (fv && fv.value) return String(fv.value);
  const idMap: Record<string,string> = { codeComplete:'customfield_11067', commitGate:'customfield_35863', promotionGate:'customfield_35864' };
  const id = idMap[fieldKey];
  if (id && (item.fields as Record<string,unknown> | undefined)?.[id]) return String((item.fields as Record<string,unknown>)[id] as string ?? '');
  // ProcessedTicket shape
  const altMap: Record<string,string> = { codeComplete:'CC Date', commitGate:'CG Date', promotionGate:'PG Date' };
  const altKey = altMap[fieldKey];
  if (altKey && (item as Record<string,unknown>)[altKey]) return String((item as Record<string,unknown>)[altKey] ?? '');
  return '';
}
function fmtShortDate(v: string): string | null {
  if (!v || v==='Not Set' || v==='N/A') return null;
  const s=String(v).trim(); const m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m){ const d=new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00`); if(isNaN(d.getTime())) return s; return `${String(d.getDate()).padStart(2,'0')}/${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]}`; }
  return s;
}
function fmtGateDates(item: Record<string,unknown>): string {
  const cc=fmtShortDate(getDateField(item,'codeComplete')); const cg=fmtShortDate(getDateField(item,'commitGate')); const pg=fmtShortDate(getDateField(item,'promotionGate'));
  const parts:string[]=[]; if(cc) parts.push(`Code Complete: ${cc}`); if(cg) parts.push(`CG: ${cg}`); if(pg) parts.push(`PG: ${pg}`); return parts.join(' - ');
}
export function isDoneCategory(item: Record<string,unknown>): boolean {
  const sc=String(((item.fields as Record<string,unknown> | undefined)?.['status'] as Record<string,unknown> | undefined)?.['statusCategory'] ?? ((item.fields as Record<string,unknown> | undefined)?.['statusCategory'] as Record<string,unknown> | undefined)?.['name'] ?? ((item.fields as Record<string,unknown> | undefined)?.['status'] as Record<string,unknown> | undefined)?.['statusCategory'] ?? '');
  const st=String(((item.fields as Record<string,unknown> | undefined)?.['status'] as Record<string,unknown> | undefined)?.['name'] ?? (item as Record<string,unknown>)['status'] ?? '').toLowerCase();
  const rawSc = String(((item as Record<string,unknown>).fields as Record<string,unknown> | undefined)?.['status'] ? (((item as Record<string,unknown>).fields as Record<string,unknown>)['status'] as Record<string,unknown>)['statusCategory'] ? (((((item as Record<string,unknown>).fields as Record<string,unknown>)['status'] as Record<string,unknown>)['statusCategory'] as Record<string,unknown>)['name'] ?? '') : '' : '');
  return sc.toLowerCase()==='done' || rawSc.toLowerCase()==='done' || st==='closed' || st==='done';
}
export function hasMissingGate(item: Record<string,unknown>): boolean {
  if (isDoneCategory(item)) return false;
  return !getDateField(item,'commitGate') || !getDateField(item,'promotionGate');
}
function extractNarrativeSnippet(suValue: unknown): string {
  if (!suValue || typeof suValue!=='string') return '';
  const clean=String(suValue).replace(/\{[^}]+\}/g,' ').replace(/\s+/g,' ').trim(); if(clean.length<20) return '';
  const sentences=clean.split(/(?<=[.!?])\s+/); const hit=sentences.find(s=>/(path to green|recovery|mitigat|next steps|plan|risk|blocker|waiting|pending|target|eta)/i.test(s) && s.length>20);
  const chosen=(hit || sentences.find(s=>s.length>20) || clean).trim(); return chosen.slice(0,140).replace(/,$/,'');
}

/** Shared why/detail lines — parity for green + yellow/red, gate boundary, QI post-CG only */
export function getWhyLines(item: Record<string,unknown>, checkpointHistory: Record<string, Record<string,Array<{date?:string; value?:string; from?:string}>>> | null = null, breakdownDataMap: Record<string, unknown> | null = null, gateDates: Record<string,string> | null = null): string[] {
  const lines:string[]=[]; const ind=getRiskIndicator(item).toLowerCase(); const isGreen=ind.includes('green'); const isYellowRed=ind.includes('yellow')||ind.includes('red'); if(!isGreen && !isYellowRed) return lines;
  try{ let openCount:number|null=null; if(breakdownDataMap && (breakdownDataMap as Record<string,unknown>)[(item as Record<string,unknown>).key as string] != null){ const bd=(breakdownDataMap as Record<string,unknown>)[(item as Record<string,unknown>).key as string] as Record<string,unknown>|number; if(typeof bd==='number') openCount=bd; else if(bd && typeof (bd as Record<string,unknown>).trulyOpenCount==='number') openCount=(bd as Record<string,unknown>).trulyOpenCount as number; else if(bd && typeof (bd as Record<string,unknown>).open==='number') openCount=(bd as Record<string,unknown>).open as number; } else if((item as Record<string,unknown>).breakdown && typeof ((item as Record<string,unknown>).breakdown as Record<string,unknown>).trulyOpenCount==='number') openCount=((item as Record<string,unknown>).breakdown as Record<string,unknown>).trulyOpenCount as number; if(openCount!=null && openCount>0) lines.push(`${openCount} open child ticket${openCount===1?'':'s'} remaining`); }catch{}
  try{
    if (checkpointHistory && checkpointHistory[(item as Record<string,unknown>).key as string]) {
      const hist=checkpointHistory[(item as Record<string,unknown>).key as string]; const gateFields=['codeComplete','commitGate','promotionGate'] as const; const labels={codeComplete:'CC', commitGate:'CG', promotionGate:'PG'} as const;
      for(const f of gateFields){ const arr=hist[f]; if(Array.isArray(arr) && arr.length>1){ const moves=arr.length-1; const uniq=[...new Set(arr.map(e=> (e && (e.date||e.value||e.from||'')) as string).filter(Boolean))]; const weekInfo=uniq.length>1?` · ${uniq.length} distinct dates`:''; let boundary=''; if(gateDates){ const releaseGateKey=f==='codeComplete'?(gateDates.currentCCDate||gateDates.ccDate):f==='commitGate'?(gateDates.currentCGDate||gateDates.cgDate):(gateDates.currentPGDate||gateDates.pgDate); const itemGateVal=getDateField(item as Record<string,unknown>, f as 'codeComplete'|'commitGate'|'promotionGate'); if(releaseGateKey && itemGateVal){ const relD=new Date(String(releaseGateKey).trim()); const itemD=new Date(String(itemGateVal).trim()); if(!isNaN(relD.getTime())&&!isNaN(itemD.getTime())){ if(itemD>relD){ const overDays=Math.round((itemD.getTime()-relD.getTime())/86400000); boundary=` — now ${overDays} days past ${labels[f]} boundary (${fmtShortDate(releaseGateKey)||releaseGateKey})`; } else if(isGreen){ const toDays=Math.round((relD.getTime()-itemD.getTime())/86400000); boundary=` — ${toDays} days to ${labels[f]} boundary (${fmtShortDate(releaseGateKey)||releaseGateKey})`; } } } } lines.push(`${labels[f]} date moved ${moves} time${moves===1?'':'s'}${weekInfo}${boundary}`); } }
    }
    if (gateDates){
      const checks=[{field:'commitGate' as const,label:'CG',releaseVal:gateDates.currentCGDate||gateDates.cgDate},{field:'promotionGate' as const,label:'PG',releaseVal:gateDates.currentPGDate||gateDates.pgDate},{field:'codeComplete' as const,label:'CC',releaseVal:gateDates.currentCCDate||gateDates.ccDate}];
      for(const {field,label,releaseVal} of checks){ if(!releaseVal) continue; const itemGateVal=getDateField(item as Record<string,unknown>, field); if(!itemGateVal) continue; const relD=new Date(String(releaseVal).trim()); const itemD=new Date(String(itemGateVal).trim()); if(isNaN(relD.getTime())||isNaN(itemD.getTime())) continue;
        const histArr = checkpointHistory?.[(item as Record<string,unknown>).key as string]?.[field];
        const wasMoved = Array.isArray(histArr) && histArr.length>1;
        if(wasMoved) continue;
        if(itemD>relD){ const overDays=Math.round((itemD.getTime()-relD.getTime())/86400000); lines.push(`${label} ${fmtShortDate(itemGateVal)} — ${overDays} days past ${label} boundary (${fmtShortDate(releaseVal)})`); } else if(isGreen){ const toDays=Math.round((relD.getTime()-itemD.getTime())/86400000); lines.push(`${label} ${fmtShortDate(itemGateVal)} — ${toDays} days to ${label} boundary (${fmtShortDate(releaseVal)}) — on track`); }
      }
    }
  }catch{}
  const assess=getFieldValue((item.fields ?? item) as Record<string,unknown>, 'riskAssessment'); const ptg=getFieldValue((item.fields ?? item) as Record<string,unknown>, 'pathToGreen'); const suRaw=getFieldValue((item.fields ?? item) as Record<string,unknown>, 'statusUpdate'); const suText=suRaw && typeof suRaw.value==='string' ? String(suRaw.value) : ''; const assessMissing=!assess || !assess.value || String(assess.value).trim()==='' || String(assess.value).trim()==='Not Set'; const ptgMissing=!ptg || !ptg.value || String(ptg.value).trim()==='' || String(ptg.value).trim()==='Not Set'; const snippet=extractNarrativeSnippet(suText); if(isGreen){ if(snippet) lines.push(snippet); } else { if(ptgMissing && assessMissing && snippet) lines.push(snippet); else { if(ptgMissing && snippet) lines.push(snippet); else if(ptgMissing) lines.push('Recovery outlook not yet detailed in tracking fields'); } }
  try{ const phase=String(((item.fields as Record<string,unknown> | undefined)?.['status'] as Record<string,unknown> | undefined)?.['name'] ?? (item as Record<string,unknown>)['status'] ?? (item as Record<string,unknown>)['phase'] ?? '').toLowerCase(); const isPostCg=['cg met','pg met','shipped','commit gate met','promotion gate met'].some(p=>phase.includes(p)); if(isPostCg && breakdownDataMap && (breakdownDataMap as Record<string,unknown>)[(item as Record<string,unknown>).key as string]){ const bd=(breakdownDataMap as Record<string,unknown>)[(item as Record<string,unknown>).key as string] as Record<string,unknown>; const qi=(bd as Record<string,unknown>)['qi'] ?? (bd as Record<string,unknown>)['QI'] ?? (bd as Record<string,unknown>)['qualityIndex']; if(qi==='Not Set'||qi===null||qi===0||qi==='0%') lines.push('QI not yet established post-CG'); } }catch{}
  const sud=getFieldValue((item.fields ?? item) as Record<string,unknown>, 'statusUpdateDate'); if(sud && sud.value && sud.value!=='Not Set'){ const d=new Date(String(sud.value).trim()); if(!isNaN(d.getTime())){ const days=Math.floor((Date.now()-d.getTime())/86400000); if(days>=14) lines.push(`Last update ${days}d ago`); } }
  return lines;
}

export function renderTicketBullet(item: Record<string,unknown>, opts: {showWhy?:boolean; checkpointHistory?: Record<string,unknown>; breakdownDataMap?: Record<string,unknown>; gateDates?: Record<string,string>; dateMetrics?: Record<string,string>; intelligence?: {dateMetrics?: Record<string,string>}} = {}): string {
  const key=String((item as Record<string,unknown>).key ?? (item as Record<string,unknown>)['Issue Key'] ?? ''); const summary=String((item.fields as Record<string,unknown> | undefined)?.['summary'] ?? (item as Record<string,unknown>)['summary'] ?? (item as Record<string,unknown>)['Summary'] ?? ''); const priority=getPriority(item as Record<string,unknown>); const gates=fmtGateDates(item as Record<string,unknown>); const status=getStatus(item as Record<string,unknown>); const whyLines=opts.showWhy ? getWhyLines(item as Record<string,unknown>, opts.checkpointHistory as Record<string,Record<string,Array<{date?:string}>>> | null, opts.breakdownDataMap as Record<string,unknown> | null, (opts.gateDates ?? opts.dateMetrics ?? opts.intelligence?.dateMetrics ?? null) as Record<string,string> | null) : []; const whyHtml=whyLines.length?`<br/><span style="color:#6c757d;font-size:0.8125rem;">↳ ${whyLines.map(l=>escapeHtml(l)).join(' · ')}</span>`:'';
  let extra=''; if(!opts.showWhy){ const suRaw=getFieldValue((item.fields ?? item) as Record<string,unknown>, 'statusUpdate'); if(suRaw && typeof suRaw.value==='string'){ const t=String(suRaw.value).replace(/\{[^}]+\}/g,'').replace(/\s+/g,' ').trim().slice(0,180); if(t) extra=` - ${escapeHtml(t)}`; } }
  return `<p style="margin:6px 0;font-size:0.9375rem;color:#1a1a1a;line-height:1.5;"><span style="color:#0065ff;">•</span> <strong>${escapeHtml(summary)}</strong> (<a href="${ticketUrl(key)}" style="color:#0065ff;text-decoration:none;">${escapeHtml(key)}</a>) - ${escapeHtml(priority)} - ${escapeHtml(status)}${gates?` - ${escapeHtml(gates)}`:''}${whyHtml}${extra}</p>`;
}

// ── Lighthouse §7 — Compact dense table helpers ───────────────────────────

const RAG_COLORS_HEX: Record<string,string> = { Green: '#388e3c', Yellow: '#f57c00', Amber: '#f57c00', Red: '#d32f2f', NotSet: '#9e9e9e', Grey: '#9e9e9e' };

export type RiskBucket = 'green' | 'amber' | 'red' | 'notSet';

const BUCKET_ORDER: RiskBucket[] = ['green', 'amber', 'red', 'notSet'];
const BUCKET_LABEL: Record<RiskBucket, string> = { green: 'Green', amber: 'Amber', red: 'Red', notSet: 'Not Set' };
const BUCKET_COLOR: Record<RiskBucket, string> = { green: RAG_COLORS_HEX.Green, amber: RAG_COLORS_HEX.Amber, red: RAG_COLORS_HEX.Red, notSet: RAG_COLORS_HEX.NotSet };

/** Normalize Risk Indicator → bucket. Reuses getRiskIndicator(); Yellow→amber. */
export function getRiskBucket(item: Record<string, unknown>): RiskBucket {
  const raw = getRiskIndicator(item);
  if (!raw || !String(raw).trim()) return 'notSet';
  const s = String(raw).trim().toLowerCase();
  if (s === 'not set' || s.includes('not set') || s === 'not_set' || s === '—' || s === '-' || s === 'null') return 'notSet';
  if (s.includes('green')) return 'green';
  if (s.includes('yellow') || s.includes('amber')) return 'amber';
  if (s.includes('red')) return 'red';
  const first = s.split(/[\s-]/)[0]?.trim();
  if (first === 'green') return 'green';
  if (first === 'yellow' || first === 'amber') return 'amber';
  if (first === 'red') return 'red';
  if (first === 'not') return 'notSet';
  return 'notSet';
}

function fmtDayMonth(iso: string): string {
  if (!iso || iso==='Not Set' || iso==='N/A') return '—';
  const s = String(iso).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return escapeHtml(s);
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const day = String(parseInt(m[3],10));
  const mon = monthNames[parseInt(m[2],10)-1] ?? m[2];
  return `${day} ${mon}`;
}

function trimWeeks(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  let s = String(rounded);
  if (s.includes('.')) s = s.replace(/\.?0+$/, '');
  return s;
}

function isPresent(val: unknown): boolean {
  if (val == null) return false;
  const s = String(val).trim();
  if (!s) return false;
  const low = s.toLowerCase();
  if (low==='not set' || low==='n/a' || low==='na' || low==='none' || low==='null' || low==='—' || low==='-') return false;
  return true;
}

function buildGateCellHtml(item: Record<string,unknown>, checkpointHistory: Record<string,unknown> | null | undefined): string {
  const itemKey = String((item as Record<string,unknown>).key ?? (item as Record<string,unknown>)['Issue Key'] ?? '');
  const gateDefs: Array<{ label: string; fieldKey: 'promotionGate'|'commitGate'|'codeComplete' }> = [
    { label: 'PG', fieldKey: 'promotionGate' },
    { label: 'CG', fieldKey: 'commitGate' },
    { label: 'CC', fieldKey: 'codeComplete' },
  ];
  const lines: string[] = [];
  for (const { label, fieldKey } of gateDefs) {
    const dateVal = getDateField(item, fieldKey);
    // CC only if applicable — skip when no date and no history
    if (label === 'CC') {
      const histRawCC = (checkpointHistory?.[itemKey] as Record<string,unknown> | undefined)?.[fieldKey];
      const hasHistCC = Array.isArray(histRawCC) && histRawCC.length>0;
      if (!dateVal && !hasHistCC) continue;
    }
    const histRaw = (checkpointHistory?.[itemKey] as Record<string,unknown> | undefined)?.[fieldKey] as Array<{ date?:string; value?:string; from?:string; to?:string; changedAt?:string }> | undefined;
    const hist = Array.isArray(histRaw) ? histRaw : [];
    const stat = computeGateMovement(hist as Array<{ date?:string; value?:string; from?:string; to?:string; changedAt?:string }>, { currentDate: dateVal || null });
    let line: string;
    if (!dateVal) {
      if (stat.hasHistory && stat.latest) {
        const dateStr = fmtDayMonth(stat.latest);
        const moves = stat.moves ?? 0;
        const netVal = stat.netWeeks;
        const absVal = stat.totalAbsoluteWeeks;
        const netStr = netVal == null ? '—' : `${netVal >=0 ? '+' : ''}${trimWeeks(netVal)}w`;
        const absStr = absVal == null ? '—' : `${trimWeeks(absVal)}w`;
        line = `${label} ${dateStr} · ${moves}m / ${netStr} / ${absStr}`;
      } else {
        line = `${label} —`;
      }
    } else {
      const dateStr = fmtDayMonth(dateVal);
      const moves = stat.moves ?? 0;
      const netVal = stat.netWeeks;
      const absVal = stat.totalAbsoluteWeeks;
      const netStr = netVal == null ? '0w' : `${netVal >=0 ? '+' : ''}${trimWeeks(netVal)}w`;
      const absStr = absVal == null ? '0w' : `${trimWeeks(absVal)}w`;
      line = `${label} ${dateStr} · ${moves}m / ${netStr} / ${absStr}`;
    }
    lines.push(line);
  }
  if (!lines.length) return `<span style="color:#9e9e9e">—</span>`;
  return `<div style="font-size:11px;line-height:1.4">${lines.map(l => escapeHtml(l)).join('<br/>')}</div>`;
}

function buildOutstandingCellHtml(itemKey: string, breakdownDataMap: Record<string, unknown> | null | undefined): string {
  if (!breakdownDataMap || breakdownDataMap[itemKey] == null) {
    return `<span style="color:#9e9e9e;font-size:11px">—</span>`;
  }
  const bd = breakdownDataMap[itemKey] as Record<string, unknown>;
  if (typeof bd === 'number') {
    return `<div style="font-weight:700;font-size:12px;text-align:center">${escapeHtml(String(bd))}</div><div style="font-size:10px;color:#9e9e9e;text-align:center">—</div>`;
  }
  // Determine total outstanding count (bold)
  let totalBold: string | null = null;
  const outstandingCount = (bd.outstandingCount as number | undefined) ?? (bd.trulyOpenCount as number | undefined) ?? (bd.totalOutstanding as number | undefined);
  if (typeof outstandingCount === 'number') totalBold = String(outstandingCount);
  else {
    const overallStats = bd.overallStats as Record<string,unknown> | undefined;
    if (overallStats) {
      // overallStats may have outstandingCount synthesized
      const oc = (overallStats.outstandingCount as number | undefined) ?? (bd.outstandingCount as number | undefined);
      if (typeof oc === 'number') totalBold = String(oc);
      else if (typeof bd.total === 'number') totalBold = String(bd.total);
    } else if (typeof bd.total === 'number') totalBold = String(bd.total);
    else if (typeof (bd as Record<string,unknown>).open === 'number') totalBold = String((bd as Record<string,unknown>).open);
  }
  if (totalBold == null) totalBold = '—';

  // Build breakdown second line from categorized counts
  const labelMap: Record<string,string> = { 'To Do': 'Open', 'In Progress': 'IP', 'To Be Verified': 'Review', 'Blocked': 'Blocked', 'Other': 'Other' };
  const parts: string[] = [];
  const stats = bd.overallStats as Record<string,unknown> | undefined;
  if (stats && (typeof stats.toDo === 'number' || typeof stats.inProgress === 'number' || typeof stats.toBeVerified === 'number' || typeof stats.blocked === 'number')) {
    const mapping: Array<[string, unknown]> = [
      ['To Do', stats.toDo],
      ['In Progress', stats.inProgress],
      ['To Be Verified', stats.toBeVerified],
      ['Blocked', stats.blocked],
      ['Other', stats.other],
    ];
    for (const [cat, cnt] of mapping) {
      if (typeof cnt === 'number' && cnt > 0) parts.push(`${labelMap[cat] ?? cat} ${cnt}`);
    }
  } else {
    // Fallback: derive from breakdown array
    const breakdownArr = bd.breakdown as Array<{ type:string; total:number; statusCategories: Record<string, Record<string,number>> }> | undefined;
    if (Array.isArray(breakdownArr)) {
      const catTotals: Record<string,number> = {};
      for (const row of breakdownArr) {
        const sc = row.statusCategories as Record<string, Record<string,number>> | undefined;
        if (!sc) continue;
        for (const [cat, counts] of Object.entries(sc)) {
          const sum = counts ? Object.values(counts).reduce((a,b)=> a + (typeof b==='number'? b:0), 0) : 0;
          catTotals[cat] = (catTotals[cat] ?? 0) + sum;
        }
      }
      for (const cat of ['To Do','In Progress','To Be Verified','Blocked','Other']) {
        const c = catTotals[cat];
        if (c && c>0) parts.push(`${labelMap[cat] ?? cat} ${c}`);
      }
    } else {
      // Last fallback: check direct keys byType or byStatusCategory
      const byStatus = (bd.byStatusCategory ?? bd.totals ?? bd.counts) as Record<string,number> | undefined;
      if (byStatus && typeof byStatus === 'object') {
        for (const [cat, cnt] of Object.entries(byStatus)) {
          if (typeof cnt==='number' && cnt>0) parts.push(`${labelMap[cat] ?? cat} ${cnt}`);
        }
      }
    }
  }

  const secondLine = parts.length ? escapeHtml(parts.join(' · ')) : '<span style="color:#9e9e9e">—</span>';
  return `<div style="font-size:11px;text-align:center"><b style="font-size:12px">${escapeHtml(totalBold)}</b><br/><span style="font-size:10px;color:#495057">${secondLine}</span></div>`;
}

function buildRiskRecoveryCellHtml(item: Record<string,unknown>): string {
  const riRaw = getRiskIndicator(item);
  let riWordRaw = '';
  if (riRaw) riWordRaw = String(riRaw).split(/[\s-]/)[0].trim();
  let riDisplay = '—';
  let riColor = '#9e9e9e';
  if (riWordRaw) {
    const low = riWordRaw.toLowerCase();
    if (low==='green' || low==='on') { riDisplay = 'Green'; riColor = RAG_COLORS_HEX.Green; }
    else if (low==='yellow' || low==='amber') { riDisplay = 'Amber'; riColor = RAG_COLORS_HEX.Yellow; }
    else if (low==='red') { riDisplay = 'Red'; riColor = RAG_COLORS_HEX.Red; }
    else if (low==='not') { riDisplay = 'Not Set'; riColor = RAG_COLORS_HEX.NotSet; }
    else { riDisplay = riWordRaw.charAt(0).toUpperCase()+riWordRaw.slice(1).toLowerCase(); riColor = RAG_COLORS_HEX.NotSet; }
    if (riRaw && String(riRaw).toLowerCase().includes('not set')) { riDisplay='Not Set'; riColor=RAG_COLORS_HEX.NotSet; }
  } else {
    riDisplay = 'Not Set';
  }
  const fields = (item.fields ?? item) as Record<string,unknown>;
  const raVal = getFieldValue(fields, 'riskAssessment')?.value;
  const ptgVal = getFieldValue(fields, 'pathToGreen')?.value;
  const suVal = getFieldValue(fields, 'statusUpdate')?.value;
  // Also check ProcessedTicket alt keys
  const raAlt = (item as Record<string,unknown>)['Risk Assessment'] ?? (item as Record<string,unknown>)['riskAssessment'];
  const ptgAlt = (item as Record<string,unknown>)['Path to Green'] ?? (item as Record<string,unknown>)['pathToGreen'];
  const suAlt = (item as Record<string,unknown>)['Status Update'] ?? (item as Record<string,unknown>)['statusUpdate'];
  const raPresent = isPresent(raVal ?? raAlt);
  const ptgPresent = isPresent(ptgVal ?? ptgAlt);
  const suPresent = isPresent(suVal ?? suAlt);
  const check = (present: boolean) => present ? `<span style="color:#2e7d32;font-weight:700">✓</span>` : `<span style="color:#adb5bd">—</span>`;
  // Option 1 plain-English: dot + word for Risk Indicator, second line Assessment/Plan/Update with title for a11y; Outlook fallback is readable plain text
  return `<div style="font-size:11px;line-height:1.35">`+
    `<div style="color:${riColor};font-weight:700" title="Risk Indicator: ${escapeHtml(riDisplay)}"><span style="color:${riColor}">●</span> ${escapeHtml(riDisplay)}</div>`+
    `<div style="margin-top:3px;font-size:10px;color:#495057"><span title="Risk Assessment — ${raPresent ? 'provided' : 'not set'}">Assessment: ${check(raPresent)}</span> <span style="color:#adb5bd">|</span> <span title="Path to Green — ${ptgPresent ? 'provided' : 'not set'}">Plan: ${check(ptgPresent)}</span> <span style="color:#adb5bd">|</span> <span title="Status Update — ${suPresent ? 'provided' : 'not set'}">Update: ${check(suPresent)}</span></div>`+
  `</div>`;
}

function buildTicketCellHtml(item: Record<string,unknown>): string {
  const key = String((item as Record<string,unknown>).key ?? (item as Record<string,unknown>)['Issue Key'] ?? (item as Record<string,unknown>).issueKey ?? '');
  const summaryRaw = String((item.fields as Record<string,unknown> | undefined)?.['summary'] ?? (item as Record<string,unknown>)['summary'] ?? (item as Record<string,unknown>)['Summary'] ?? '');
  const summary = summaryRaw.length>80 ? summaryRaw.slice(0,77)+'…' : summaryRaw;
  const href = key ? ticketUrl(key) : '#';
  // Always show Assignee + TestLead + QA Contact only (per product requirement) — never TPM as primary owner
  const assignee = (()=>{ const v=getFieldValue(item.fields as Record<string,unknown> | undefined, 'assignee'); if(v?.value) return String((v.value as Record<string,unknown>).displayName ?? (v.value as Record<string,unknown>).name ?? v.value); const raw=(item as Record<string,unknown>)['assignee'] ?? (item.fields as Record<string,unknown> | undefined)?.['assignee'] ?? (item as Record<string,unknown>)['Assignee'] ?? (item as Record<string,unknown>)['customfield_27764']; if(typeof raw==='string' && raw && raw!=='N/A') return raw; if(raw && typeof raw==='object' && 'displayName' in (raw as Record<string,unknown>)) return String((raw as Record<string,unknown>).displayName); if(raw && typeof raw==='object' && 'name' in (raw as Record<string,unknown>)) return String((raw as Record<string,unknown>).name); return ''; })();
  const testLead = (()=>{ const v=getFieldValue(item.fields as Record<string,unknown> | undefined, 'testLead'); if(v?.value && String(v.value)!=='N/A') return String(v.value); const raw=(item as Record<string,unknown>)['customfield_11065'] ?? (item as Record<string,unknown>)['testLead'] ?? (item.fields as Record<string,unknown> | undefined)?.['testLead'] ?? ''; const s=String(raw||''); return s && s!=='N/A' ? s : ''; })();
  const qaContact = (()=>{ const v=getFieldValue(item.fields as Record<string,unknown> | undefined, 'qaContact'); if(v?.value && String(v.value)!=='N/A') return String(v.value); const raw=(item as Record<string,unknown>)['customfield_10860'] ?? (item as Record<string,unknown>)['qaContact'] ?? (item.fields as Record<string,unknown> | undefined)?.['qaContact'] ?? ''; const s=String(raw||''); return s && s!=='N/A' ? s : ''; })();
  const contacts = [
    assignee ? `Assignee: ${escapeHtml(assignee)}` : '',
    testLead ? `Test Lead: ${escapeHtml(testLead)}` : '',
    qaContact ? `QA: ${escapeHtml(qaContact)}` : '',
  ].filter(Boolean).join('<br/>');
  return `<div style="font-size:11px;line-height:1.35">`+
    `<a href="${escapeHtml(href)}" style="color:#0052cc;text-decoration:none;font-weight:700">${escapeHtml(key || '—')}</a>`+
    `<div style="font-weight:600;color:#212529;margin-top:2px">${escapeHtml(summary || '—')}</div>`+
    (contacts ? `<div style="font-size:10px;color:#6c757d;margin-top:3px;line-height:1.3">${contacts}</div>` : '')+
  `</div>`;
}

function buildStatusCellHtml(item: Record<string,unknown>): string {
  // Single source: JIRA workflow status only. RI lives in Risk/Recovery column — no duplication.
  const status = getStatus(item);
  const statusEsc = escapeHtml(status || '—');
  return `<div style="font-size:11px;line-height:1.35;text-align:center;color:#212529">${statusEsc}</div>`;
}

function sanitizeAiAssessmentText(raw: string): string {
  if (!raw) return '';
  let t = String(raw).replace(/\s+/g, ' ').trim();
  // Remaining gates is authoritative (PG/CG/CC + 3m/+3w/5w). Strip any gate-date recapitulation
  // that would duplicate that column — keep only risk/recovery narrative.
  // Remove gate-heavy clauses (overdue/due/moves/slipped/mis-sequenced/GA) before escaping.
  t = t.replace(/\s*\(remaining true\)\s*/gi, ' ');
  t = t.replace(/\b(?:PG|CG|CC)\s+overdue[^.;]*[.;]?/gi, '');
  t = t.replace(/\b(?:PG|CG|CC)\s+due in[^.;]*[.;]?/gi, '');
  t = t.replace(/\bwith\s+(?:PG|CG|CC)\s+due[^.;]*[.;]?/gi, '');
  t = t.replace(/after\s+\d+\s+moves?[^.;]*[.;]?/gi, '');
  t = t.replace(/\(\+\d+d[^)]*net\/absolute[^)]*\)/gi, '');
  t = t.replace(/\(\+\d+d\s+net\)/gi, '');
  t = t.replace(/\b\d+\s+moves?\s*\([^)]*\)\.?/gi, '');
  t = t.replace(/Gate dates mis-sequenced[^.;]*[.;]?/gi, '');
  t = t.replace(/GA in \d+d on [^.;]*[.;]?/gi, '');
  // Remove bare gate-lagging parenthetical but keep leading risk divergence sentence
  t = t.replace(/\(\d+\s+gate-lagging\)\.?/gi, '');
  t = t.replace(/\b(?:PG|CG|CC)\s+slipped[^.;]*[.;]?/gi, '');
  t = t.replace(/\s*—\s*0 open tickets\.?/gi, ' — 0 open tickets.');
  // Drop stray date fragments that remain (YYYY-MM-DD) and collapse spacing
  t = t.replace(/\bon\s+\d{4}-\d{2}-\d{2}\b/gi, '');
  t = t.replace(/\b\d{4}-\d{2}-\d{2}\b/g, '');
  t = t.replace(/\s{2,}/g, ' ').trim();
  t = t.replace(/^[.;·—\s]+/, '').replace(/[·—\s]+$/, '');
  if (/^[.;\s]*$/.test(t)) return '';
  return t.slice(0, 200).trim();
}

function buildAiAssessmentCellHtml(itemKey: string, aiAssessments: Record<string,string> | null | undefined): string {
  if (aiAssessments && typeof aiAssessments[itemKey] === 'string' && aiAssessments[itemKey].trim()) {
    const raw = aiAssessments[itemKey].trim();
    const cleaned = sanitizeAiAssessmentText(raw);
    const txt = (cleaned || raw).trim().slice(0, 90);
    if (!txt) return `<div style="color:#adb5bd;text-align:center">—</div>`;
    return `<div style="font-size:11px;line-height:1.4;color:#212529">${escapeHtml(txt)}</div>`;
  }
  return `<div style="color:#adb5bd;text-align:center">—</div>`;
}

function buildBreakdownChip(selfReportedRisk: Record<string,number>, total: number): string {
  const g = selfReportedRisk.green ?? 0;
  const y = selfReportedRisk.yellow ?? 0;
  const r = selfReportedRisk.red ?? 0;
  const n = selfReportedRisk.notSet ?? (selfReportedRisk as Record<string,number>).not_set ?? 0;
  // Outlook-safe: padding on inner td, no margin on div, inline styles only, Arial
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0"><tr><td align="center" style="padding:8px 0;font-family:Arial,Helvetica,sans-serif">`+
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#495057;padding:6px 10px;background:#f8f9fa;border:1px solid #e9ecef;text-align:center">`+
    `${total} projects · `+
    `<span style="color:${RAG_COLORS_HEX.Green};font-weight:700">● Green ${g}</span> · `+
    `<span style="color:${RAG_COLORS_HEX.Yellow};font-weight:700">● Amber ${y}</span> · `+
    `<span style="color:${RAG_COLORS_HEX.Red};font-weight:700">● Red ${r}</span> · `+
    `<span style="color:${RAG_COLORS_HEX.NotSet};font-weight:700">● Not Set ${n}</span>`+
    `</div>`+
  `</td></tr></table>`;
}

function buildDenseTable(items: Record<string,unknown>[], opts: { checkpointHistory?: Record<string,unknown> | null; breakdownDataMap?: Record<string,unknown> | null; aiAssessments?: Record<string,string> | null }): string {
  if (!items || !items.length) {
    return `<div style="padding:12px;text-align:center;color:#6c757d;font-size:11px;border:1px solid #e9ecef;background:#fff">No projects in this release.</div>`;
  }
  const headerCells = [
    'Ticket / Summary',
    'Status',
    'Remaining gates',
    'Outstanding',
    'Risk / Recovery',
    'AI assessment',
  ];
  const colWidths = ['24%','12%','22%','16%','13%','13%'];
  const thStyle = 'padding:6px 8px;text-align:left;font-size:10px;font-weight:700;color:#495057;background:#f1f3f5;border:1px solid #dee2e6';
  const headerHtml = headerCells.map((h,i)=> `<th width="${colWidths[i]}" style="${thStyle}">${escapeHtml(h)}</th>`).join('');
  const rowsHtml = items.map(item=>{
    const key = String((item as Record<string,unknown>).key ?? (item as Record<string,unknown>)['Issue Key'] ?? '');
    const ticketCell = buildTicketCellHtml(item as Record<string,unknown>);
    const statusCell = buildStatusCellHtml(item as Record<string,unknown>);
    const gateCell = buildGateCellHtml(item as Record<string,unknown>, opts.checkpointHistory as Record<string,unknown> | null | undefined);
    const outstandingCell = buildOutstandingCellHtml(key, opts.breakdownDataMap as Record<string,unknown> | null | undefined);
    const riskCell = buildRiskRecoveryCellHtml(item as Record<string,unknown>);
    const aiCell = buildAiAssessmentCellHtml(key, opts.aiAssessments);
    const tdBase = 'padding:6px 8px;vertical-align:top;border:1px solid #e9ecef;font-size:11px';
    return `<tr>`+
      `<td style="${tdBase}">${ticketCell}</td>`+
      `<td style="${tdBase};text-align:center">${statusCell}</td>`+
      `<td style="${tdBase}">${gateCell}</td>`+
      `<td style="${tdBase}">${outstandingCell}</td>`+
      `<td style="${tdBase}">${riskCell}</td>`+
      `<td style="${tdBase}">${aiCell}</td>`+
    `</tr>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;background:#fff;font-family:Arial,Helvetica,sans-serif">`+
    `<thead><tr>${headerHtml}</tr></thead>`+
    `<tbody>${rowsHtml}</tbody>`+
  `</table>`;
}

/** Sectioned rendering: group by Risk bucket → section header + smaller table per bucket. */
export function buildSectionedDenseTables(items: Record<string, unknown>[], opts: { checkpointHistory?: Record<string, unknown> | null; breakdownDataMap?: Record<string, unknown> | null; aiAssessments?: Record<string, string> | null }): string {
  if (!items || !items.length) {
    return buildDenseTable([], opts);
  }
  const buckets: Record<RiskBucket, Record<string, unknown>[]> = { green: [], amber: [], red: [], notSet: [] };
  for (const it of items) {
    const b = getRiskBucket(it as Record<string, unknown>);
    buckets[b].push(it as Record<string, unknown>);
  }
  let html = '';
  for (const bucket of BUCKET_ORDER) {
    const bucketItems = buckets[bucket];
    if (!bucketItems.length) continue;
    const label = BUCKET_LABEL[bucket];
    const color = BUCKET_COLOR[bucket];
    const count = bucketItems.length;
    const dot = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;vertical-align:middle"></span>`;
    const header = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:#212529;margin:14px 0 6px">${dot}${escapeHtml(label)} (${count})</div>`;
    html += header;
    html += buildDenseTable(bucketItems as Record<string, unknown>[], opts);
  }
  if (!html) return buildDenseTable(items as Record<string, unknown>[], opts);
  return html;
}

export function buildDenseReleaseEmailHtml(opts: {version:string; intelligence: {totalFeatures?:number; selfReportedRisk?: Record<string,number>; dateMetrics?: Record<string,string>}; items: Record<string,unknown>[]; aiSummary?: string|null; checkpointHistory?: Record<string,unknown>|null; breakdownDataMap?: Record<string,unknown>|null; gateDates?: Record<string,string>|null; dateMetrics?: Record<string,string>|null; ganttConfig?: Record<string,unknown>|null; aiAssessments?: Record<string,string>|null}): string {
  const {version, intelligence, items, aiSummary} = opts;
  const total=opts.intelligence?.totalFeatures ?? (items ? items.length : 0);
  const selfRisk=opts.intelligence?.selfReportedRisk ?? {green:0,yellow:0,red:0,notSet:0};
  // Normalize notSet alias
  const normalizedRisk: Record<string,number> = {
    green: (selfRisk as Record<string,number>).green ?? 0,
    yellow: (selfRisk as Record<string,number>).yellow ?? 0,
    red: (selfRisk as Record<string,number>).red ?? 0,
    notSet: (selfRisk as Record<string,number>).notSet ?? (selfRisk as Record<string,number>).not_set ?? 0,
  };
  // Invariant: Total == sum of RAG buckets (D10 citation: chip must match grouped buckets)
  try {
    const ragSum = (normalizedRisk.green ?? 0) + (normalizedRisk.yellow ?? 0) + (normalizedRisk.red ?? 0) + (normalizedRisk.notSet ?? 0);
    if (total !== ragSum) {
      console.warn(`[denseReleaseEmailRenderer] total-vs-RAG invariant: Total ${total} != sum(RAG) ${ragSum} (Green ${normalizedRisk.green} + Amber ${normalizedRisk.yellow} + Red ${normalizedRisk.red} + Not Set ${normalizedRisk.notSet}) — chip will not match sections`);
    }
  } catch {}

  const chipHtml = buildBreakdownChip(normalizedRisk, total);
  const execHtml = aiSummary
    ? `<div style="background:#f8f9fa;border-left:4px solid #0052cc;padding:10px 14px;margin:10px 0;font-size:12px;line-height:1.6;color:#212529;font-family:Arial,Helvetica,sans-serif">${escapeHtml(aiSummary).replace(/\n/g,'<br/>')}</div>`
    : `<div style="background:#fff3cd;border:1px solid #ffc107;padding:8px 10px;margin:10px 0;font-size:11px;color:#856404;font-family:Arial,Helvetica,sans-serif">AI executive summary not generated — click <strong>✦ AI Briefing</strong> on the Project Status page first, then retry dense email.</div>`;

  // Verify chip counts vs actual grouped counts — prefer actual, warn if mismatch
  try {
    const actualBuckets: Record<string, number> = { green: 0, amber: 0, red: 0, notSet: 0 };
    for (const it of (items || [])) {
      const b = getRiskBucket(it as Record<string, unknown>);
      actualBuckets[b] = (actualBuckets[b] ?? 0) + 1;
    }
    const chipMatches = normalizedRisk.green === actualBuckets.green && normalizedRisk.yellow === actualBuckets.amber && normalizedRisk.red === actualBuckets.red && normalizedRisk.notSet === actualBuckets.notSet;
    if (!chipMatches && (items || []).length > 0) {
      console.warn(`[denseReleaseEmailRenderer] chip vs grouped mismatch — chip ${JSON.stringify(normalizedRisk)} vs actual ${JSON.stringify({ green: actualBuckets.green, yellow: actualBuckets.amber, red: actualBuckets.red, notSet: actualBuckets.notSet })} — using actual grouped counts for sections`);
    }
  } catch {}

  const denseTableHtml = buildSectionedDenseTables(items || [], {
    checkpointHistory: opts.checkpointHistory as Record<string,unknown> | null,
    breakdownDataMap: opts.breakdownDataMap as Record<string,unknown> | null,
    aiAssessments: opts.aiAssessments as Record<string,string> | null,
  });

  // Outlook-safe legend: td padding carries spacing (no margin, no border-radius reliance)
  const legendHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr><td style="padding:10px 0 0 0;font-family:Arial,Helvetica,sans-serif">`+
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#6c757d;padding:8px 10px;background:#f8f9fa;border:1px solid #e9ecef;line-height:1.5">`+
    `<strong>Legend:</strong> `+
    `Risk Indicator <span style="color:#adb5bd">·</span> Risk Assessment <span style="color:#adb5bd">·</span> Path to Green <span style="color:#adb5bd">·</span> Status Update &nbsp;|&nbsp; `+
    `Gates: <span style="white-space:nowrap">PG 15 Apr · 3m / +3w / 5w</span> = date · movements / net shift / absolute churn (weeks) `+
    `&nbsp;|&nbsp; Outstanding: <span style="white-space:nowrap">Open 6 · IP 8 · Review 4</span> = `+
    `<span style="color:#6c757d">Open</span>=To Do, <span style="color:#007bff">IP</span>=In Progress, <span style="color:#fd7e14">Review</span>=To Be Verified, <span style="color:#dc3545">Blocked</span>=Blocked`+
    `</div>`+
  `</td></tr></table>`;

  // Outer 100% → 640px centered inner table, all inline styles, Arial, email-compatible
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(version)} — Release Status</title></head>`+
`<body style="margin:0;padding:0;background:#f5f5f5">`+
`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:#f5f5f5">`+
`<tr><td align="center" style="padding:12px">`+
`<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:640px;background:#fff;border:1px solid #dee2e6;font-family:Arial,Helvetica,sans-serif">`+
`<tr><td style="padding:16px 16px 8px">`+
`<div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6c757d;margin:0 0 6px">Release: <strong style="color:#212529">${escapeHtml(version)}</strong> &middot; ${total} committed projects &middot; Live JIRA</div>`+
`<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;color:#212529;margin:0 0 6px">Executive Summary</div>`+
`${execHtml}`+
`${chipHtml}`+
`</td></tr>`+
`<tr><td style="padding:0 16px">`+
`${denseTableHtml}`+
`${legendHtml}`+
`</td></tr>`+
`<tr><td style="padding:12px 16px;border-top:1px solid #e9ecef">`+
`<div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#868e96;text-align:center;padding-top:6px">Dense format — no Gantt PNG attached. Add Gantt manually in Outlook if needed. Review before sending.</div>`+
`<div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#868e96;text-align:center;padding-top:4px">This is an automated status update email &middot; ${escapeHtml(version)} &middot; ${escapeHtml(new Date().toLocaleDateString())}</div>`+
`</td></tr>`+
`</table>`+
`</td></tr>`+
`</table>`+
`</body></html>`;
}
export { extractNarrativeSnippet, ticketUrl };
