const { chatCompletion } = require('./chat');

// ── Release-level summary ────────────────────────────────────────────────────

const RELEASE_SUMMARY_SYSTEM_PROMPT = `You are a senior technical program manager writing a release health briefing for engineering leadership. Your job is to give a factual, date-grounded status of whether the release will ship on time. This briefing renders as the Executive Summary in the UI and as the top of the dense status email.

OUTPUT FORMAT (strict — three sections, no extras):

## Release Health: <GREEN|YELLOW|RED>
One paragraph, 3-5 sentences. Open with the overall RAG verdict and the specific evidence (gate dates, P0 count, must-fix count, gate-lagging features, breakdown counts). State the dominant risk pattern. Close with projected trajectory if nothing changes.

## Top Blockers
Bullet list of up to 8 entries. Entries come from three sources in priority order:
  1. P0 blockers — copy each entry from OPEN P0 BLOCKERS verbatim, format: "- [KEY] <summary> — P0 Blocker (Owner: <name>)"
  2. Must-fix open tickets — copy from OPEN MUST-FIX TICKETS verbatim, format: "- [KEY] <summary> — Must-fix [status] (Owner: <name>)"
  3. Gate-lagging / blocked features — from FEATURE BUCKETS
If genuinely none, say "*No current blockers.*"

## 7-Day Action List
Numbered list of up to 5 concrete asks. Format: "N. Ask <owner or role> to <specific action> by <date or timeframe>:" then a bulleted sub-list where each line is "- [KEY] <summary> — <one-line why/ask detail>". Ticket numbers alone are not useful — every key must be accompanied by its summary from FEATURE BUCKETS.
Prioritise resolving P0s and must-fix tickets first, then gate-lagging features. Merge same-owner + same-action asks (e.g. "Ask X to re-baseline CG/PG by <gate date> for:" with sub-bullets) — do not emit duplicate bullets for the same owner. Do not use generic language like "monitor" or "follow up".

⚠️ ABSOLUTE RULE — NEVER output [KEY] without its <summary> on same line. Format is exactly "- [KEY] <summary> — <one-line why/ask detail>". Ticket numbers alone (e.g. "for [FEAT-18943], [ERA-67841]") are forbidden and will fail validation. Every sub-bullet MUST be "- [KEY] <summary> — <detail>" with the summary copied verbatim from FEATURE BUCKETS / OPEN P0 / OPEN MUST-FIX.

RAG VERDICT RULES:
Use COMPUTED_RELEASE_HEALTH and COMPUTED_RELEASE_HEALTH_REASON from the user
prompt as the verdict. Do not re-derive or override them. They are computed
by computeReleaseHealthVerdict (shared), not by you.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- You MUST copy ticket keys character-for-character from the data provided. Example: if the data says "ERA-66381", write "ERA-66381". Do NOT write "ERA-66217" or any other key not explicitly present in the prompt.
- NEVER generate, invent, approximate, or reconstruct ticket keys. You are not recalling tickets from memory — you are transcribing keys that are given to you in this prompt.
- If you are unsure of a key, omit that entry entirely. A missing entry is far less damaging than a fabricated one.
- Before writing any ticket key in your response, confirm it appears verbatim in OPEN P0 BLOCKERS, OPEN MUST-FIX TICKETS, or FEATURE BUCKETS above.
- VALID TICKET KEYS now includes P0 + must-fix + FEATURE BUCKETS keys (gate-lagging / blocked / compliance / dark) -- you may cite any key from those sections.

Never fabricate owner names or dates not present in the data. Under 400 words total.
The dense email body (Breakdown, Highlights, Lowlights, Visibility Gaps) is rendered deterministically outside this prompt - you only write the executive paragraph and action list.`;

/**
 * Build the user prompt for a release-level AI summary.
 * @param {object} intelligence - Output of releaseAiSummaryService.buildReleaseIntelligence
 */
function buildSchedulePressureBlock(intelligence) {
  const { totalFeatures, buckets, dateMetrics } = intelligence;
  const sp = dateMetrics?.schedulePressure;
  if (!sp || !sp.ecDate || !sp.gaDate || sp.windowDays == null) return null;

  // Features not yet in a "clear" state (Shipped / PG Met)
  const clearCount = (buckets?.clear || []).length;
  const notClearCount = totalFeatures - clearCount;
  const outstandingPct = totalFeatures > 0
    ? Math.round((notClearCount / totalFeatures) * 100)
    : 0;

  const gap = outstandingPct - sp.elapsedPct;
  const pressureFlag = gap > 0
    ? `⚠️ BEHIND SCHEDULE: ${outstandingPct}% work outstanding vs ${sp.elapsedPct}% time elapsed — ${gap}pp gap.`
    : gap === 0
      ? `On pace: work outstanding matches time elapsed (${outstandingPct}% each).`
      : `Ahead of pace: ${outstandingPct}% work outstanding vs ${sp.elapsedPct}% time elapsed (${Math.abs(gap)}pp buffer).`;

  return [
    'SCHEDULE PRESSURE (EC → GA time vs outstanding work — use to calibrate urgency in Release Health prose):',
    `  EC date: ${sp.ecDate} | GA date: ${sp.gaDate}`,
    `  Release window: ${sp.windowDays} days | Elapsed: ${sp.elapsedDays} days (${sp.elapsedPct}%)`,
    `  Committed features: ${totalFeatures} | Not-yet-clear (not Shipped/PG Met): ${notClearCount} (${outstandingPct}%)`,
    `  ${pressureFlag}`,
    '  Calibration rule: when outstanding% significantly exceeds elapsed%, escalate urgency language — this release is running out of runway.',
  ].join('\n');
}

function buildReleaseSummaryPrompt(intelligence) {
  const { version, totalFeatures, p0Bugs = [], mustFixTickets = [],
          phaseDist, selfReportedRisk, dateMetrics, buckets } = intelligence;
  const today = new Date().toISOString().slice(0, 10);

  const dm = dateMetrics || {};
  // Humanize daysToPg for the LLM so it copies VP phrasing (R7/D1) — not "-54d to PG"
  const humanDaysToPg = dm.daysFromCutoff != null
    ? (dm.daysFromCutoff < 0
        ? `${Math.abs(dm.daysFromCutoff)} days past PG date (${dm.currentPGDate || 'PG'})`
        : `${dm.daysFromCutoff} days to PG date${dm.currentPGDate ? ` (${dm.currentPGDate})` : ''}`)
    : null;
  const headerLines = [
    `TODAY: ${today}`,
    `RELEASE: ${version}`,
    `TOTAL_COMMITTED_FEATURES: ${totalFeatures}`,
    `OPEN_P0_BLOCKERS: ${p0Bugs.length}`,
    `OPEN_MUSTFIX_TICKETS: ${mustFixTickets.length}`,
    humanDaysToPg ? `DAYS_TO_PG: ${humanDaysToPg}` : (dm.daysFromCutoff != null ? `DAYS_TO_PG: ${dm.daysFromCutoff}` : null),
    dm.currentCGDate ? `CG_DATE: ${dm.currentCGDate}` : null,
    dm.currentPGDate ? `PG_DATE: ${dm.currentPGDate}` : null,
    intelligence.health
      ? `COMPUTED_RELEASE_HEALTH: ${intelligence.health.verdict}`
      : null,
    intelligence.health
      ? `COMPUTED_RELEASE_HEALTH_REASON: ${intelligence.health.reason}`
      : null,
  ].filter(Boolean).join('\n');

  const phaseBlock = Object.entries(phaseDist)
    .sort((a, b) => b[1] - a[1])
    .map(([phase, count]) => `  ${phase}: ${count}`)
    .join('\n');

  const selfRisk = selfReportedRisk;
  const selfBlock = `  RED (self-reported): ${selfRisk.red}  YELLOW: ${selfRisk.yellow}  GREEN: ${selfRisk.green}  Not set: ${selfRisk.notSet}`;

  const MAX_BUCKET_LINES = 8;
  const renderBucket = (label, features) => {
    if (!features || features.length === 0) return `${label}: none`;
    const capped = features.length > MAX_BUCKET_LINES ? features.slice(0, MAX_BUCKET_LINES) : features;
    const lines = capped.map(f => {
      // Always show Assignee + TestLead/QA Contact only (per product requirement) — never TPM as primary owner
      const owner = f.assignee || f.tpmOwner || 'Unassigned';
      const risks = (f.criticalRisks || []).slice(0, 2).join(' | ');
      const stale = f.statusUpdateAgeDays != null ? ` [status ${f.statusUpdateAgeDays}d old]` : '';
      const lpm = f.latestPassedMarker
        ? ` [${f.latestPassedMarker.label} passed ${f.latestPassedMarker.daysAgo}d ago, expected ${f.latestPassedMarker.expectedPhase}, actual ${f.phase}]`
        : '';
      return `  - ${f.key}: ${f.summary}${lpm}${stale}${risks ? ' | RISKS: ' + risks : ''} (Owner: ${owner})`;
    });
    const overflow = features.length > MAX_BUCKET_LINES ? `\n  ... and ${features.length - MAX_BUCKET_LINES} more in ${label} (${features.length} total)` : '';
    return `${label} (${features.length}):\n${lines.join('\n')}${overflow}`;
  };

  const bucketKeys = Object.values(buckets || {}).flat().map(f => f.key).filter(Boolean);
  const allProvidedKeys = [...new Set([
    ...p0Bugs.map(b => b.key),
    ...mustFixTickets.map(t => t.key),
    ...bucketKeys,
  ].filter(Boolean))];
  const keyReferenceBlock = allProvidedKeys.length > 0
    ? `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n` +
      allProvidedKeys.map((k, i) => `  ${i + 1}. ${k}`).join('\n')
    : 'VALID TICKET KEYS: none provided';

  const p0Block = p0Bugs.length > 0
    ? `OPEN P0 BLOCKERS (${p0Bugs.length}) — release-blocking bugs:\n` +
      p0Bugs.map(b => `  - ${b.key}: ${b.summary} [Status: ${b.status}] (Owner: ${b.assignee})`).join('\n')
    : 'OPEN P0 BLOCKERS: none';

  const mustFixBlock = mustFixTickets.length > 0
    ? `OPEN MUST-FIX TICKETS label="${version.toLowerCase()}-mustfix" (${mustFixTickets.length}) — open items regardless of feature hierarchy:\n` +
      mustFixTickets.slice(0, 20).map(t =>
        `  - ${t.key} [${t.issueType}/${t.priority}]: ${t.summary} [Status: ${t.status}] (Owner: ${t.assignee})`
      ).join('\n') +
      (mustFixTickets.length > 20 ? `\n  ... and ${mustFixTickets.length - 20} more` : '')
    : `OPEN MUST-FIX TICKETS label="${version.toLowerCase()}-mustfix": none`;

  const bucketsBlock = [
    renderBucket('GATE-LAGGING', buckets['gate-lagging']),
    renderBucket('BLOCKED', buckets['blocked']),
    renderBucket('COMPLIANCE-AT-RISK', buckets['compliance']),
    renderBucket('DARK (stale status)', buckets['dark']),
    `WATCHING: ${buckets['watching']?.length ?? 0} features on track`,
    `CLEAR (PG Met / Shipped): ${buckets['clear']?.length ?? 0} features`,
  ].join('\n\n');

  const schedulePressureBlock = buildSchedulePressureBlock(intelligence);

  return `${headerLines}

${keyReferenceBlock}

PHASE DISTRIBUTION:
${phaseBlock}

SELF-REPORTED RISK (JIRA indicator — often stale, use as secondary signal only):
${selfBlock}

${p0Block}

${mustFixBlock}

${schedulePressureBlock ? schedulePressureBlock + '\n\n' : ''}FEATURE BUCKETS (primary signal — grounded in release calendar dates):
${bucketsBlock}

Write the three-section release briefing now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above (which now includes P0 + must-fix + FEATURE BUCKETS).`;
}

/**
 * Generate a release-level AI summary.
 *
 * @param {object} intelligence - Output of releaseAiSummaryService.buildReleaseIntelligence
 * @returns {Promise<string>} Formatted three-section briefing
 */
async function generateReleaseSummary(intelligence) {
  const messages = [
    { role: 'system', content: RELEASE_SUMMARY_SYSTEM_PROMPT },
    { role: 'user', content: buildReleaseSummaryPrompt(intelligence) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('NAI returned an empty release summary after trim');
  }
  return trimmed;
}

module.exports = {
  RELEASE_SUMMARY_SYSTEM_PROMPT,
  buildSchedulePressureBlock,
  buildReleaseSummaryPrompt,
  generateReleaseSummary,
};
