const { MAX_STATUS_TEXT_CHARS, chatCompletion } = require('./chat');
const { EXEC_SUMMARY_SYSTEM_PROMPT } = require('./prompts/execSummaryPrompt');

// ── Ticket context builder ──────────────────────────────────────────────────
// Formats the narrative object (from jiraTicketNarrative.js) into a
// human-readable block the AI can scan top-to-bottom. Returns a string with
// only the populated sections — empty narrative pieces are omitted so the
// model doesn't see noise like "RECENT COMMENTS: (empty)".
function buildTicketContext(narrative) {
  if (!narrative) {
    return 'TICKET CONTEXT: not available (narrative fetch failed or empty — rely on SIGNALS and RAW STATUS UPDATE only).';
  }

  const sections = [];

  if (narrative.description) {
    sections.push(`DESCRIPTION:\n${narrative.description}`);
  }

  if (Array.isArray(narrative.comments) && narrative.comments.length > 0) {
    const lines = narrative.comments.map(c => {
      const age = c.ageDays != null ? `${c.ageDays}d ago` : 'recent';
      return `  [${age}, ${c.author}] ${c.body}`;
    });
    sections.push(`RECENT COMMENTS (most recent first, last ${narrative.comments.length}):\n${lines.join('\n')}`);
  } else {
    // Comment silence is itself a signal — surface it explicitly.
    sections.push('RECENT COMMENTS: none in the last 90 days. Long comment silence may itself indicate the work has stalled or moved off-ticket.');
  }

  if (Array.isArray(narrative.blockers) && narrative.blockers.length > 0) {
    const iWaitOnThem = [];
    const theyWaitOnMe = [];
    for (const b of narrative.blockers) {
      const rel = (b.relationship || '').toLowerCase();
      const line = `  - ${b.key} (${b.status}): ${b.summary}`;
      if (rel === 'blocks') {
        theyWaitOnMe.push(line);
      } else {
        // is blocked by / depends on / unknown → we wait on them
        iWaitOnThem.push(line);
      }
    }
    if (iWaitOnThem.length > 0) {
      sections.push(
        `I WAIT ON THEM (is blocked by / depends on — we need their delivery; I need them):\n${iWaitOnThem.join('\n')}`
      );
    }
    if (theyWaitOnMe.length > 0) {
      sections.push(
        `THEY WAIT ON ME (blocks — they need our delivery; they need me):\n${theyWaitOnMe.join('\n')}`
      );
    }
  }

  // Compliance tickets (SDL/LEG/TECHPUBS) — authoritative source for
  // "is security/legal/docs filed and closed?". When these tickets exist
  // and are Closed, the AI must NOT report security/legal as "unfiled" —
  // the deterministic CRITICAL_RISKS list is built to honour that, and
  // this block gives the model the evidence to reason from.
  if (narrative.compliance && typeof narrative.compliance === 'object') {
    const areas = [
      { key: 'security', label: 'Security (SDL)' },
      { key: 'legal', label: 'Legal (LEG)' },
      { key: 'docs', label: 'Documentation (TECHPUBS)' },
    ];
    const complianceLines = [];
    for (const { key, label } of areas) {
      const tickets = Array.isArray(narrative.compliance[key]) ? narrative.compliance[key] : [];
      if (tickets.length === 0) {
        complianceLines.push(`  - ${label}: no linked tickets found.`);
        continue;
      }
      const allClosed = tickets.every(t => t.closed);
      const verdict = allClosed
        ? 'all CLOSED — treat as complete, do not flag as unfiled'
        : 'some still open — mention as in-flight, do not flag as unfiled';
      const ticketStr = tickets.map(t => `${t.key} (${t.status})`).join(', ');
      complianceLines.push(`  - ${label}: ${ticketStr} — ${verdict}.`);
    }
    sections.push(`COMPLIANCE TICKETS (authoritative — overrides any label-based "unfiled" hint):\n${complianceLines.join('\n')}`);
  }

  if (Array.isArray(narrative.outstandingSubtasks) && narrative.outstandingSubtasks.length > 0) {
    const lines = narrative.outstandingSubtasks.map(s =>
      `  - ${s.key} (${s.status}): ${s.summary}`
    );
    sections.push(`OUTSTANDING SUBTASKS (top ${narrative.outstandingSubtasks.length}):\n${lines.join('\n')}`);
  }

  if (Array.isArray(narrative.recentStatusTransitions) && narrative.recentStatusTransitions.length > 0) {
    const lines = narrative.recentStatusTransitions.map(t => {
      const age = t.ageDays != null ? `${t.ageDays} days ago` : 'recent';
      return `  - ${age}: ${t.from} -> ${t.to} (by ${t.by})`;
    });
    sections.push(`RECENT STATUS TRANSITIONS:\n${lines.join('\n')}`);
  }

  if (narrative.lastCommentAgeDays != null && narrative.lastCommentAgeDays >= 14) {
    sections.push(`COMMENT FRESHNESS: last comment was ${narrative.lastCommentAgeDays} days ago — consider whether the team has lost engagement on this ticket.`);
  }

  return `TICKET CONTEXT (read this first — this is what is actually happening, the WHY behind the numbers):\n\n${sections.join('\n\n')}`;
}

// Build a one-line summary of the release-level runway between consecutive
// binding gates. Surfaces schedule compression to the model without it having
// to dig into the raw JSON. Returns null when no gaps could be computed.
function buildGateGapsLine(gateGaps) {
  if (!Array.isArray(gateGaps) || gateGaps.length === 0) return null;
  const parts = gateGaps.map(g => `${g.from}→${g.to}: ${g.weeks}w`);
  return `RELEASE RUNWAY (binding gates only): ${parts.join(' | ')}. Comment on compression if any gap is under 3 weeks; ~6 weeks is typical.`;
}

// ── User message builder ────────────────────────────────────────────────────
function buildReleaseContextBlock(releaseContext) {
  if (!releaseContext) return null;
  const { totalProjects, riskCounts, p0BugsCount, daysFromPG, currentPGDate, currentCGDate } = releaseContext;
  const rc = riskCounts || {};
  const lines = [
    `Total commit projects: ${totalProjects ?? 'unknown'}`,
    rc.red != null || rc.yellow != null || rc.green != null
      ? `Portfolio risk distribution: ${rc.red ?? 0} RED / ${rc.yellow ?? 0} YELLOW / ${rc.green ?? 0} GREEN${rc.notSet != null ? ` / ${rc.notSet} not set` : ''}`
      : null,
    p0BugsCount != null ? `Release-wide P0 blockers: ${p0BugsCount}` : null,
    daysFromPG != null
      ? `Days to Promotion Gate: ${daysFromPG}${currentPGDate ? ` (${currentPGDate})` : ''}`
      : currentPGDate
        ? `Promotion Gate: ${currentPGDate}`
        : null,
    currentCGDate ? `Commit Gate: ${currentCGDate}` : null,
  ].filter(Boolean);

  if (lines.length === 0) return null;

  return [
    'RELEASE CONTEXT (portfolio health for this release — use to calibrate urgency, do NOT recite counts verbatim in prose):',
    ...lines.map(l => `  - ${l}`),
    '  Calibration rule: a RED feature in a mostly-green release (≤2 RED of 25+) signals isolated risk requiring targeted escalation; a RED feature in a release where 8+ projects are RED signals systemic delivery pressure — phrase urgency accordingly.',
  ].join('\n');
}

function buildUserPrompt(signals, narrative, rawStatusText) {
  const today = new Date().toISOString().slice(0, 10);
  const phaseFocusList = (signals.phaseFocus || []).join(', ') || 'none';
  const phaseIgnoreList = (signals.phaseIgnore || []).join(', ') || 'none';
  const teamNAList = (signals.teamNA || []).join(', ') || 'none';
  const gateGapsLine = buildGateGapsLine(signals.gateGaps);
  const releaseContextBlock = buildReleaseContextBlock(signals.releaseContext);

  const lpm = signals.latestPassedMarker;
  const latestPassedMarkerLine = lpm
    ? `LATEST_PASSED_GATE: ${lpm.label} (${lpm.date}) — passed ${lpm.daysAgo === 0 ? 'today' : lpm.daysAgo === 1 ? '1 day ago' : `${lpm.daysAgo} days ago`}. Expected feature phase: ${lpm.expectedPhase}. Actual phase: ${signals.phase}. ${signals.phase === lpm.expectedPhase || (lpm.expectedPhase === 'CC Met' && ['CC Met','CG Met','PG Met','Shipped'].includes(signals.phase)) || (lpm.expectedPhase === 'CG Met' && ['CG Met','PG Met','Shipped'].includes(signals.phase)) || (lpm.expectedPhase === 'PG Met' && ['PG Met','Shipped'].includes(signals.phase)) ? 'Gate CLEARED ✓' : 'Gate NOT confirmed — see CRITICAL_RISKS.'}`
    : null;

  const trimmedText = rawStatusText
    ? rawStatusText.length > MAX_STATUS_TEXT_CHARS
      ? rawStatusText.slice(0, MAX_STATUS_TEXT_CHARS) + '\n[... truncated ...]'
      : rawStatusText
    : null;

  const ageInfo = signals.statusUpdate?.ageDays != null
    ? `last edited ${signals.statusUpdate.ageDays} day${signals.statusUpdate.ageDays === 1 ? '' : 's'} ago`
    : 'edit date unknown';

  const rawBlock = trimmedText
    ? `RAW STATUS UPDATE (${ageInfo}) — the team's 20-point self-attestation. Treat it as one input among many; comments and links often have fresher truth:\n${trimmedText}`
    : `RAW STATUS UPDATE: Not provided or empty.`;

  // Critical risks float to the top — these must be addressed in the TLDR
  // when present (per the system prompt's CRITICAL RISKS rule).
  const risks = signals.criticalRisks || [];
  const criticalBlock = risks.length > 0
    ? `CRITICAL_RISKS (deterministic; TLDR must lead with the most severe):\n${risks.map((r, i) => `  ${i + 1}. ${r}`).join('\n')}`
    : `CRITICAL_RISKS: none`;

  const ticketContextBlock = buildTicketContext(narrative);

  // Collect all blocker keys from narrative for ticket key integrity reference
  const blockerKeys = Array.isArray(narrative?.blockers)
    ? narrative.blockers.map(b => b.key).filter(Boolean)
    : [];
  const validKeysBlock = blockerKeys.length > 0
    ? `VALID TICKET KEYS (copy these exactly when citing blockers — do not alter, combine, or generate new ones):\n${blockerKeys.map((k, i) => `  ${i + 1}. ${k}`).join('\n')}`
    : `VALID TICKET KEYS: none provided (no linked blockers found — do not fabricate ticket keys)`;

  return `TODAY: ${today}
PHASE: ${signals.phase}
PHASE_RATIONALE: ${signals.phaseRationale}
PHASE_FOCUS: ${phaseFocusList}
PHASE_IGNORE: ${phaseIgnoreList}
TEAM_NA: ${teamNAList}
${latestPassedMarkerLine ? latestPassedMarkerLine + '\n' : ''}${gateGapsLine ? gateGapsLine + '\n' : ''}${releaseContextBlock ? releaseContextBlock + '\n\n' : ''}
${validKeysBlock}

${criticalBlock}

${ticketContextBlock}

SIGNALS (supporting evidence — DO NOT recite verbatim or print SIGNALS paths in output; use to populate Date, TLDR, Situation, and Asks):
${JSON.stringify(signals, null, 2)}

${rawBlock}

Write the executive summary now using the four-block format from the system prompt (Date, TLDR, Situation, Asks).

REMEMBER:
- Output plain headers only: Date, TLDR, Situation, Asks. NO emoji section labels.
- DO NOT output any AI banner, feature key header, scoring rationale, generated-on timestamp, or raw SIGNALS paths.
- TLDR is ≤ 2 sentences. RAG word first, then the story in plain English.
- Situation: gate-aware call-outs from CRITICAL_RISKS / markers first when present; then direction-labeled deps (I wait on them / They wait on me); fold related hygiene into story bullets; never "Test plan not defined".
- Asks: REQUIRED if Situation or CRITICAL_RISKS has content — 2–3 bullets, named owner, concrete action, deadline when known; match dependency direction and gate asks (set CC / clear status / scope cut / chase upstream).
- Never merge I-wait and They-wait into one "Blocked by…" bullet.
- Never invent release gate dates when markers are absent from SIGNALS.

When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}


// ── Public API ──────────────────────────────────────────────────────────────
/**
 * Generate an executive summary for a single JIRA item using phase-aware
 * signals plus ticket narrative.
 *
 * @param {object} signals - Output of execSummarySignals.deriveSignals(...)
 * @param {object|null} [narrative] - Output of jiraTicketNarrative.fetchTicketNarrative(...).
 *   Pass null if narrative fetch failed — the prompt falls back to signals-only
 *   reasoning and the model is instructed to note the absence rather than fabricate.
 * @param {string} [rawStatusText] - Raw status update text (statusUpdate)
 * @returns {Promise<string>} Hybrid-format exec summary (non-empty, trimmed)
 */
async function generateExecSummary(signals, narrative = null, rawStatusText = null) {
  const messages = [
    { role: 'system', content: EXEC_SUMMARY_SYSTEM_PROMPT },
    { role: 'user', content: buildUserPrompt(signals, narrative, rawStatusText) },
  ];
  // Don't cap max_tokens below NAI_MAX_TOKENS (env default = 4096). eng-pool-05
  // is a reasoning model that consumes large amounts of tokens on hidden internal
  // reasoning before emitting any visible content. A 600-token cap was burned
  // entirely by reasoning, leaving empty visible content (finish_reason=length).
  // The actual prose output is ≤80 words (~120 tokens); the rest is reasoning room.
  const text = await chatCompletion(messages, { temperature: 0.3 });
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('NAI returned an empty executive summary after trim');
  }
  return trimmed;
}

module.exports = {
  EXEC_SUMMARY_SYSTEM_PROMPT,
  buildTicketContext,
  buildGateGapsLine,
  buildReleaseContextBlock,
  buildUserPrompt,
  generateExecSummary,
};
