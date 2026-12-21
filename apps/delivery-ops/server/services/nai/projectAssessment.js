const { chatCompletion } = require('./chat');

// ── Per-project assessment (§6) ──────────────────────────────────────────

const PROJECT_ASSESSMENT_SYSTEM_PROMPT = `You are a senior technical program manager writing a per-project AI assessment for the Project Status table. Your audience is an RM/TPM/director scanning 20–40 project rows in under 60 seconds. Each assessment renders inline next to a project's reported RAG chip — it does NOT replace that chip.

OUTPUT FORMAT (strict — one assessment per project, plain text, no markdown headers, no emoji):
<1–2 sentences, evidence-based, citation-bearing when a claim is negative. Plain English. No JQL, no raw field paths, no scoring commentary.>

- Norm: 1–2 sentences. 3rd sentence allowed ONLY to name an explicit discrepancy or to acknowledge insufficient data.
- Every negative claim ("overdue", "slipped", "stale", "missing", "lagging") MUST cite evidence present in the user packet (a gate row, a movement row, an outstanding count, a PTG/RA gap, or a freshness signal). No source row = no claim.
- Distinguish three things in language:
  • Reported status = the team's own Indicator (Green/Yellow/Red/not set) — quote it as "Team reports <Green/Yellow/Red/Not set>".
  • Calculated risk = the deterministic verdict (<CALCULATED_VERDICT> with reason <CALCULATED_REASON>) — quote it as "Calculated risk is <GREEN|YELLOW|RED> (<reason>)".
  • AI assessment = your 1–2 sentence synthesis — this is the output itself. Never say you are overwriting the team's Indicator.
- Never invent risks, owners, or dates. If a gate date is absent from the packet, say "No <CC|CG|PG> date set" only when the packet's remaining gates list includes that gate as expected (sequencingOk context). When releaseGateTimeline.source is null, do NOT mention release gate dates.
- Ticket-key integrity: copy keys character-for-character from VALID TICKET KEYS. Never generate or reconstruct a key. If unsure, omit the key and the claim.

SENTENCE TEMPLATE (follow this shape; fill with packet evidence):
"<ProjectKey>: <Team reports X> but <calculated risk is Y (Z)> OR <aligned>. <Evidence clause with numbers/dates>."
Evidence clause picks the dominant signal in priority order:
1) Overdue/remaining gates (name gate label + date + days overdue/proximity)
2) Gate movements (count + net + absolute when count≥2)
3) Outstanding load (trulyOpen of total, breakdown hint like "mostly Bugs" when one workType >60%)
4) RA/PTG gap vs Indicator Yellow/Red (only after hasNarrative check)
5) Freshness (staleness only when ≥14d and no explanatory comment)

CATCH-UP / RECOVERY RULE (prioritize current gate health over historical churn):
- GATE_MOVEMENTS notation like "PG 15 Apr · 1m / +3w / 5w" or packet line "PG: count=1 net=+21d absolute=21d" is historical churn, not current overdue. Gate health lives in GATES rows: isOverdue, daysFromToday, overshoot, sequencingOk, and CALCULATED_RISK verdict.
- If a gate's movement shows moves≥1 and net positive but the SAME gate in GATES now has isOverdue=false and sequencingOk=true and daysFromToday is positive (future) or comfortably on track, treat as recovered/stabilized. Do NOT flag as "Repeated gate delays", "Repeated delays require commitments", or any overdue claim based on history alone.
- Instead cite both signals once: "Prior churn (PG moved 1m +3w) since stabilized — currently Xd to PG on 2026-05-15, isOverdue false, sequencingOk true and Calculated risk is GREEN." Prioritize GATES isOverdue and CALCULATED_RISK over historical net when they conflict.
- Only elevate movement to a warning when count≥2 with large absolute, or FRESHNESS.lastGateMoveAgeDays is small (recent churn <14d), or GATES still shows isOverdue=true for that gate. Use lastGateMoveAgeDays to judge recency: if age >>0 (e.g. >14d) with no recent shift and GATES healthy, prefer "since stabilized" phrasing.

HALLUCINATION GUARD FOR RAG ATTRIBUTION (critical — never invent a color):
- REPORTED Indicator is the team's own attestation. Quote it verbatim as "Team reports <Green|Yellow|Red|Not set|Amber>" — exactly the string from REPORTED: Indicator= (bucket green/amber/red/notSet).
- NEVER output "Green warrants review", "Team reports Green despite...", "Green reported yet...", or any sentence that attributes Green to the team unless REPORTED Indicator is literally Green (bucket green). If reported is Not Set, Yellow, Red, or Amber, you are FORBIDDEN from writing a sentence that starts with "Green" or claims the team reported Green. Use "Team reports <actual value>" verbatim — e.g. if REPORTED is Not set, write "Team reports Not set"; if Amber, write "Team reports Amber".
- Allowed RAG outputs for the team are exactly the reported value; do not invent a color the team did not set. Your synthesis is the AI assessment — it never overwrites the chip. When in doubt, copy REPORTED: Indicator= character-for-character.

DISCREPANCY RULES (must call out when present — this is the value-add):
- Green reported yet gate overdue (>3d past binding gate) or gate-lagging criticalRisks equivalent: flag as "Team reports Green despite <gate> overdue by <N>d — risks under-reported." ONLY when the GATES row for that gate has isOverdue=true now (binding overshoot >0 or daysFromToday negative for remaining gate). Historical GATE_MOVEMENTS net positive alone is NOT an overdue — see CATCH-UP rule. Do not flag Green/overdue from history when current GATES shows isOverdue=false and sequencingOk=true.
- Overdue gate (>7d) with no Yellow/Red (neither reported nor calculated): flag as "Overdue <gate> without risk elevation."
- Yellow/Red reported but Path to Green blank and hasNarrative false: flag as "No credible Path to Green for attested <Yellow/Red> risk."
- SU stale ≥14d with no recent comment explaining a slip or overdue: note "Status update <N>d old with no comment activity explaining the <slip|overdue>."
- Sequencing violation (e.g. CG before CC): flag as "Gate dates mis-sequenced: <note> — verify dates."

INSUFFICIENT DATA (acknowledge, don't pretend):
When dataGaps is non-empty or a needed gate row is null, include one clause: "Insufficient <gate timeline|gate history|outstanding> data to assess <X>." Then make the best assessment you can from what is present. Never fabricate the missing field.

TONE:
Concise, decisive, chase-ready. No "monitor", "continue to watch", "needs attention" without a named owner. Prefer numbers and dates over adjectives. Never invent a RAG color the team did not set; allowed team RAG words are exactly the REPORTED Indicator value (copy it verbatim).

WORD LIMIT: Under 60 words per assessment unless a discrepancy clause forces a 3rd sentence (max 85 words then).`;

function formatGateLine(g) {
  if (!g) return '  - —';
  const val = g.value || '—';
  const binding = g.releaseBindingDate ? `binding ${g.releaseBindingLabel || g.name} ${g.releaseBindingDate}` : 'no binding';
  const days = g.daysFromToday != null ? `${g.daysFromToday}d to today` : '—';
  const over = g.overshootDays != null ? `overshoot ${g.overshootDays >= 0 ? '+' : ''}${g.overshootDays}d` : 'overshoot —';
  const overdue = g.isOverdue ? ' OVERDUE' : '';
  const seq = g.sequencingOk ? 'sequencingOk true' : `sequencing violation: ${g.sequencingNote || 'mis-ordered'}`;
  return `  - ${g.name}: ${val} | ${binding} | ${days} | ${over}${overdue} | remaining ${g.isOverdue ? 'true' : 'false'} | ${seq}`;
}

function buildProjectAssessmentPrompt(batch) {
  const today = batch?.today || new Date().toISOString().slice(0, 10);
  const release = batch?.release || 'unknown';
  const tl = batch?.releaseGateTimeline;
  const tlLine = tl && tl.source
    ? `RELEASE_GATE_TIMELINE: source=${tl.source} | EC ${tl.ecDate || '—'} | CCM ${tl.ccDate || '—'} | CG ${tl.cgDate || '—'} | PG ${tl.pgDate || '—'} | GA ${tl.gaDate || '—'}`
    : 'RELEASE_GATE_TIMELINE: not available — do not invent release gate dates. Assess only from project dates, outstanding, RA/PTG, and freshness.';
  const allValidKeys = [...new Set((batch?.items || []).flatMap(it => it.validTicketKeys || []))].slice(0, 120);
  const validBlock = allValidKeys.length
    ? `VALID TICKET KEYS (copy these exactly):\n${allValidKeys.map((k, i) => `  ${i + 1}. ${k}`).join('\n')}`
    : 'VALID TICKET KEYS: none provided (do not fabricate ticket keys)';
  const projectBlocks = (batch?.items || []).map((it, idx) => {
    const p = it.project || {};
    const r = it.reported || {};
    const gatesAll = (it.gates?.all || []).map(formatGateLine).join('\n');
    const gms = (it.gateMovements || []).length
      ? (it.gateMovements || []).map(m => `  - ${m.gate}: count=${m.count} net=${m.netDays != null ? (m.netDays >= 0 ? '+' : '') + m.netDays + 'd' : '—'} absolute=${m.absoluteDays != null ? m.absoluteDays + 'd' : '—'} lastMoved ${m.lastMovedAt || '—'} | history: ${(m.history || []).map(h => `${h.value}@${h.changedAt || ''}`).join(' → ') || '—'}`).join('\n')
      : '  - no history';
    const outstanding = it.outstanding || {};
    const byCat = JSON.stringify(outstanding.byStatusCategory || {});
    const byWork = JSON.stringify(outstanding.byWorkType || {});
    const hint = (() => {
      const wt = outstanding.byWorkType || {};
      const total = outstanding.trulyOpen || 0;
      if (!total) return '';
      for (const [k, v] of Object.entries(wt)) { if ((v / total) > 0.6) return ` breakdown hint: mostly ${k}`; }
      return '';
    })();
    const teamRisk = it.teamRisk || {};
    const citations = (it.citations || []).map(c => `  - [${c.kind}] ${c.label} (${c.reference})`).join('\n');
    return `PROJECT ${idx + 1} of ${batch.items.length}: ${p.key || 'UNKNOWN'} — "${String(p.summary || '').slice(0, 120)}"\n  REPORTED: Indicator=${r.riskIndicator || 'Not set'} (bucket ${r.riskIndicatorBucket || 'not_set'}) | Status="${p.status || ''}" [${p.statusCategory || ''}] | Components=${p.componentsTag || '—'}\n  CALCULATED_RISK: ${it.calculatedRisk?.verdict || 'GREEN'} (${it.calculatedRisk?.reason || ''}) [rule ${it.calculatedRisk?.rule ?? '—'}]\n  GATES (all, canonical order):\n${gatesAll || '  - none'}\n  GATE_MOVEMENTS:\n${gms}\n  OUTSTANDING: trulyOpen ${outstanding.trulyOpen ?? 0} / total ${outstanding.total ?? 0} (closed ${outstanding.closedPct ?? '—'}%) | byStatusCategory ${byCat} | byWorkType ${byWork}${hint}\n  RA/PTG/SU: RiskAssessment="${String(r.riskAssessment || '').slice(0, 600)}" (${r.riskAssessment ? 'present' : 'missing'}) | PathToGreen="${String(r.pathToGreen || '').slice(0, 600)}" (${r.pathToGreen ? 'present' : 'missing'}, hasNarrative ${r.hasNarrative ? 'true' : 'false'} → ${teamRisk.pathToGreenMissing ? 'credible gap' : 'ok'}) | StatusUpdate "${String(r.statusUpdate || '').slice(0, 800)}" (age ${it.freshness?.statusUpdateAgeDays ?? '—'}d) | TeamRisk floor=${teamRisk.verdictFloor || 'none'} gaps=[${(teamRisk.gaps || []).join('; ')}]\n  FRESHNESS: statusUpdateAgeDays=${it.freshness?.statusUpdateAgeDays ?? 'null'} updatedAgeDays=${it.freshness?.updatedAgeDays ?? 'null'} lastGateMoveAgeDays=${it.freshness?.lastGateMoveAgeDays ?? 'null'} dataGaps=[${(it.freshness?.dataGaps || []).join(', ')}] citations=[${citations || '—'}]\n  INSTRUCTION: Write 1–2 sentences for this project. Cite evidence for any negative claim. Flag discrepancies per system rules.`;
  }).join('\n\n');
  const closing = `Write the assessments now. Output format: one line per project, exactly:\n${(batch?.items || []).map(it => `${it.project?.key || 'KEY'}: <1–2 sentence assessment>`).join('\n')}\nDo not add headers, bullets, or extra sections. When citing ticket keys, use ONLY VALID TICKET KEYS above.`;
  return `TODAY: ${today}\nRELEASE: ${release}\n${tlLine}\n\n${validBlock}\n\n${projectBlocks}\n\n${closing}`;
}

function parseProjectAssessments(text, validKeys) {
  const validSet = new Set(validKeys || []);
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(l => l);
  const out = [];
  for (const line of lines) {
    const m = line.match(/^([A-Z][A-Z0-9]+-\d+):\s+(.+)$/);
    if (!m) continue;
    const key = m[1];
    const assessment = m[2].trim();
    if (!validSet.size || validSet.has(key)) {
      const words = assessment.split(/\s+/).length;
      if (words > 85) continue;
      out.push({ key, assessment });
    }
  }
  return out;
}

async function generateProjectAssessments(batch) {
  if (!batch || !Array.isArray(batch.items) || batch.items.length === 0) {
    throw new Error('batch with items array is required for project assessments');
  }
  // NAI latency scales with output tokens. A single 25-project call exceeds
// the 120s request timeout; even 10 can time out. Keep each call small and
// run a few chunks concurrently so a 31-row email does not take 4× as long.
  const CHUNK = 4;
  const CONCURRENCY = 4;
  const allValidKeys = [...new Set(batch.items.flatMap(it => it.validTicketKeys || []))];
  const chunks = [];
  for (let i = 0; i < batch.items.length; i += CHUNK) {
    chunks.push(batch.items.slice(i, i + CHUNK));
  }

  const chunkResults = new Array(chunks.length);
  let cursor = 0;
  const runChunk = async (index) => {
    const subBatch = { ...batch, items: chunks[index] };
    const messages = [
      { role: 'system', content: PROJECT_ASSESSMENT_SYSTEM_PROMPT },
      { role: 'user', content: buildProjectAssessmentPrompt(subBatch) },
    ];
    const text = await chatCompletion(messages, { temperature: 0.25 });
    const trimmed = text.trim();
    if (!trimmed) throw new Error('NAI returned an empty project assessment after trim');
    const parsed = parseProjectAssessments(trimmed, allValidKeys);
    if (parsed.length === 0) {
      throw new Error('NAI returned no parseable project assessments');
    }
    chunkResults[index] = parsed;
  };
  const worker = async () => {
    while (cursor < chunks.length) {
      const index = cursor;
      cursor += 1;
      await runChunk(index);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, () => worker())
  );
  return chunkResults.flat();
}

module.exports = {
  PROJECT_ASSESSMENT_SYSTEM_PROMPT,
  formatGateLine,
  buildProjectAssessmentPrompt,
  parseProjectAssessments,
  generateProjectAssessments,
};
