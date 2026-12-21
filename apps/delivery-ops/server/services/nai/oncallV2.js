const { chatCompletion } = require('./chat');

// ── OnCall V2 — Concern (fused quant+qual) + Slice prompts ──────────────────

const ONCALL_CONCERN_SYSTEM_PROMPT = `You are a senior TPM writing a fused OnCalls concern for a VP. Output MUST be labeled with exactly three sections. Use ticket content — status alone is not insight.

Input: TIMEFRAME, HERO, HEALTH, WORKFLOW, GAP_TAXONOMY, HOTSPOT_COMPONENTS top2, STACK SAMPLE (top5 open tickets: summary + assignee + status + ageDays + OnCall Relief + Corrective + Root Cause + Workaround + Preliminary Analysis). Summaries carry product signals (e.g. oracle, upgrade on 2.11 family).

Output format (exact headings, keep order):
Quantitative: 1 paragraph 40-45 words — counts only: open, aged>Xd, closedInWindow, MTTR median/p90, throughput/net, agedShare%. Plain English.

Qualitative: 1 paragraph 45-50 words — what do counts mean? 58% aged + MTTR 15d = stalling? throughput covers net? Reading content, not labels.

Hotspot: 1 paragraph 50-60 words — thematic hotspot from STACK SAMPLE content (not status). Name recurring Technical Category/Problem + concrete pattern e.g. "oracle + upgrade infra on 2.11 family — MPLS 130m timeout + stale PRE_REBOOT marker + PYTHON_BIN gap" vs "diffuse — no concentration". Tie gap (duds vs NDB other) + workflow pressure to that theme. Do not quote full Workaround commands.

Then 2-line chase: "Ask <assignee> to <action> on <KEY> by <deadline>." — chase ONLY open tickets needing action (Need Info = ask assignee to get info from reporter, 3d; Waiting for Customer = ask assignee to ping customer, 5d; Aged>Xd = ask assignee to triage/close loop, 7d). Use assignee from STACK SAMPLE as owner; if Unassigned use "owner". Copy keys verbatim — never invent or chase closed/dud tickets.`;

const ONCALL_SLICE_SYSTEM_PROMPT = `You are a TPM writing a 2-line drawer slice for one OnCalls view (Need Info, Waiting for Customer, Duds, NDB gaps, Other-team, or NDB sub-drill). Input gives slice keys, timeframe, ages, and owners. Output exactly 2 lines: line 1 = why stuck in this view (status dwell + gap% context), line 2 = "Ask <owner> to <action> on <keys> by <timeframe>" with concrete next step. Keep each line under 180 characters. Copy ticket keys verbatim — never invent or paraphrase keys.`;

function buildOncallConcernPrompt(intelligence) {
  const i = intelligence || {};
  const tf = i.timeframe || i.windowLabel || '2Q';
  const hero = i.hero || {};
  const health = i.health || {};
  const workflow = i.workflow || i.gapTaxonomy || {};
  const gap = i.gapTaxonomy || {};
  const topComponents = i.componentMix || i.topComponents || [];
  // no priority fallback — that leaked P2/P1 as fake hotspot "Major - P2 (9)"
  const top2 = (topComponents || []).slice(0, 2).map((c) => `${c.name || c.component || c.key} (${c.count})`).join(' + ') || 'no component hotspot';
  // Chase must be open tickets needing action, not closed gap taxonomy. Build validKeys from openTickets prioritized by aged/needInfo/waiting.
  let validKeys = Array.isArray(i.validKeys) ? i.validKeys : [];
  if (!validKeys.length && Array.isArray(i.openTickets) && i.openTickets.length) {
    const agedDays = i.agedOpenDays || 14;
    const ranked = [...i.openTickets].sort((a, b) => {
      const score = (t) => (t.status === 'Need Info' ? 3 : t.status === 'Waiting for Customer' ? 2 : (t.ageDays ?? 0) >= agedDays ? 1 : 0);
      return score(b) - score(a) || (b.ageDays ?? 0) - (a.ageDays ?? 0);
    });
    validKeys = ranked.slice(0, 8).map((t) => t.key).filter(Boolean);
  }
  const validBlock = validKeys.length
    ? `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n${validKeys.map((k, idx) => `  ${idx + 1}. ${k}`).join('\n')}`
    : 'VALID TICKET KEYS: none provided (do not fabricate ticket keys)';
  const heroLine = `HERO: open=${hero.open?.count ?? hero.open ?? 0} aged>${i.agedOpenDays || 14}d=${hero.agedOpen?.count ?? 0} needInfo=${hero.needInfoOpen?.count ?? workflow.needInfo?.count ?? 0} waitingCustomer=${hero.waitingCustomerOpen?.count ?? workflow.waiting?.count ?? 0} closedInWindow=${hero.closedInWindow?.count ?? 0} timeframe=${tf}`;
  const healthLine = `HEALTH: mttrMedian=${health.mttrMedian ?? health.medianDays ?? '—'}d p90=${health.p90 ?? health.p90Days ?? '—'}d throughput=${health.throughput ?? 0} net=${health.net ?? 0} agedShare=${health.agedShare ?? '—'}%`;
  const wfLine = `WORKFLOW: needInfo=${workflow.needInfo?.count ?? 0} waitingCustomer=${workflow.waiting?.count ?? 0}`;
  const gapLine = `GAP_TAXONOMY: duds=${gap.duds?.count ?? 0} ndbGaps=${gap.ndbGaps?.count ?? 0} otherTeamGaps=${gap.otherTeamGaps?.count ?? 0} ndbSub TH=${gap.ndbSub?.thLinked?.count ?? 0} bugs=${gap.ndbSub?.bugs?.count ?? 0} improvements=${gap.ndbSub?.improvements?.count ?? 0} other=${gap.ndbSub?.other?.count ?? 0}`;
  const hotspotLine = `HOTSPOT_COMPONENTS top2: ${top2}`;
  // Enriched stack blurbs — top 5 open OnCalls with OnCall screen fields (Loom-discovered CFs via oncallConfig.customFields)
  const stacks = Array.isArray(i.stacksPreview) ? i.stacksPreview : Array.isArray(i.openTickets) ? i.openTickets : [];
  const blurbLines = stacks.slice(0, 5).map((s) => {
    const oc = s.onCallFields || {};
    const bits = [`${s.key}: ${String(s.summary || '').slice(0, 120)} [${s.status || '?'} ${s.ageDays ?? '?'}d assignee:${s.assignee || 'Unassigned'} priority:${s.priority || '?'}]`];
    if (oc.onCallRelief) bits.push(`Relief:${oc.onCallRelief}`);
    if (oc.correctiveActionCompleted) bits.push(`Corrective:${oc.correctiveActionCompleted}`);
    if (oc.rootCause) bits.push(`RootCause:${String(oc.rootCause).slice(0, 180).replace(/\n/g,' ')}`);
    if (oc.workaroundUsed) bits.push(`Workaround:${String(oc.workaroundUsed).slice(0, 200).replace(/\n/g,' ')}`);
    if (oc.rcaStatus) bits.push(`RCA:${oc.rcaStatus}`);
    if (oc.testEscape) bits.push(`TestEscape:${oc.testEscape}`);
    return `- ${bits.join(' | ')}`;
  }).join('\n');
  const stackBlock = blurbLines ? `STACK SAMPLE (top 5 open — use for qualitative hotspot/gap themes, not just counts):\n${blurbLines}` : '';
  return `TIMEFRAME: ${tf}\n${heroLine}\n${healthLine}\n${wfLine}\n${gapLine}\n${hotspotLine}\n\n${stackBlock ? stackBlock + '\n\n' : ''}${validBlock}\n\nWrite the concern now with exactly the headings Quantitative: then Qualitative: then Hotspot: then 2-line chase. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

function buildOncallSlicePrompt(slice) {
  const s = slice || {};
  const view = s.view || s.slice || 'Need Info';
  const tf = s.timeframe || '2Q';
  const keys = Array.isArray(s.keys) ? s.keys : (Array.isArray(s.validKeys) ? s.validKeys : []);
  const validBlock = keys.length
    ? `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n${keys.map((k, idx) => `  ${idx + 1}. ${k}`).join('\n')}`
    : 'VALID TICKET KEYS: none provided (do not fabricate ticket keys)';
  const meta = s.meta || {};
  return `TIMEFRAME: ${tf}\nVIEW: ${view}\nKEYS: ${keys.join(', ') || 'none'}\nMETA: ${JSON.stringify(meta)}\n\n${validBlock}\n\nWrite the 2-liner for this slice now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

async function generateOncallConcern(intelligence) {
  if (!intelligence) throw new Error('intelligence is required for OnCall concern');
  const messages = [
    { role: 'system', content: ONCALL_CONCERN_SYSTEM_PROMPT },
    { role: 'user', content: buildOncallConcernPrompt(intelligence) },
  ];
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty OnCall concern after trim');
  return trimmed;
}

async function generateOncallSlice(slice) {
  if (!slice) throw new Error('slice is required for OnCall slice');
  const messages = [
    { role: 'system', content: ONCALL_SLICE_SYSTEM_PROMPT },
    { role: 'user', content: buildOncallSlicePrompt(slice) },
  ];
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty OnCall slice after trim');
  return trimmed;
}

module.exports = {
  ONCALL_CONCERN_SYSTEM_PROMPT,
  ONCALL_SLICE_SYSTEM_PROMPT,
  buildOncallConcernPrompt,
  buildOncallSlicePrompt,
  generateOncallConcern,
  generateOncallSlice,
};
