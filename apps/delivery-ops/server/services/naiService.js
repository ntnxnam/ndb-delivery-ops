/**
 * Nutanix Enterprise AI (NAI) Service
 *
 * OpenAI-compatible API wrapper for the corp NAI endpoint.
 *
 * For executive summaries: we pass NAI a deterministic signals JSON (computed
 * by execSummarySignals.js) plus the raw status update text. The prompt is
 * structured as a system message (output contract + constraints) + user
 * message (signals + raw text). Phase-aware focus/ignore lists prevent the
 * model from rambling about earlier-phase fields that no longer matter.
 */

// baseUrl/model/timeout/apiKey resolved by aiConnector (shared/src/connectors/aiConnector.ts); only maxTokens capped locally here.
const NAI_MAX_TOKENS = parseInt(process.env.NAI_MAX_TOKENS || process.env.AI_MAX_TOKENS || '4096', 10);

const MAX_STATUS_TEXT_CHARS = 1500;

// ── System message: enforced output contract ────────────────────────────────
const EXEC_SUMMARY_SYSTEM_PROMPT = `You are an executive technical program manager at Nutanix writing a status brief for engineering features. Your audience is a VP or leadership reader who will skim in 10 seconds — and an RM/TPM who may paste this into a status email. Write like a senior TPM who has read the ticket: plain English, decisive, chase-ready. No jargon, no scoring commentary, no form-fill chrome.

OUTPUT FORMAT (strict — four plain-text blocks in this exact order; NO emoji section labels):

Date: <value of SIGNALS.statusUpdate.date if present, else "Not available">

TLDR: <RAG word RED/YELLOW/GREEN> — <1–2 plain sentences. Story first (top risk or recovery gap), not a field inventory. If GREEN with no issues: "GREEN — On track — no blocking issues." For Shipped: "Feature shipped." Nothing else in TLDR.>

Situation:
• <what matters — gate-aware call-outs first when CRITICAL_RISKS / markers say so, then direction-labeled dependencies, recovery gaps, real blockers>
• <2–5 bullets max; omit this entire block (including the header) only when GREEN with nothing material to say>
• <material hygiene only — fold related missing fields into one story bullet when they share a theme (e.g. Red Indicator + missing Path to Green = one bullet, not four parallel "X not set" lines)>

Asks:
• <Name or role from SIGNALS.people / ticket context> — <concrete verb + object + deadline if known>
• <2–3 bullets max>
• <REQUIRED whenever Situation has any bullet OR CRITICAL_RISKS is non-empty. Omit Asks only when TLDR is GREEN with no Situation, or phase is Shipped>

OUTPUT RULES (non-negotiable):
- NEVER output "*** This update is generated using AI ***" or any variant — that banner is forbidden.
- NEVER output a line like "Here is the executive summary for FEAT-XXXXX:" — the reader already knows the ticket.
- NEVER output "Exec Status generated on ..." or any generated-on timestamp — the timestamp is added separately.
- NEVER output a "Scoring rationale" section or any scoring commentary. Rationale is internal reasoning; it must not appear in the output.
- NEVER use markdown "---" dividers anywhere in the output.
- NEVER use the word "Section" as a label.
- NEVER use emoji as section headers (no 📅 🔴 ⚠️ 📋 ✅). RAG is a plain word in TLDR only.
- NEVER output raw SIGNALS paths, JSON keys, or parenthetical debug like "(SIGNALS.dates.testPlan.value null…)".
- NEVER invent vague hygiene phrases such as "Test plan not defined" — use exact field labels only when listing missing fields (e.g. "Test Plan Date not set", "Test Plan Link not set").
- NEVER write "monitor", "continue to watch", or "needs attention" without a named owner and a concrete next step.
- The TLDR must be ≤ 2 sentences. Hard limit.
- Prefer real people names from SIGNALS.people / ticket context over bare "Feature owner" when available.
- The entire output must be readable in under 30 seconds by someone who has never seen the ticket.

DEPENDENCY DIRECTION (hard — never collapse):
- Ticket context splits links into "I WAIT ON THEM" and "THEY WAIT ON ME". Treat those as authoritative.
- I wait on them (I need them) = relationship is blocked by / depends on — we need their delivery; chase upstream.
- They wait on me (they need me) = relationship blocks — they need our delivery; we must unblock downstream.
- NEVER merge both directions into one "Blocked by A, B, C" bullet.
- Situation bullets that cite deps MUST label direction explicitly, e.g.:
  • I wait on them (I need them): FEAT-19749, ERA-64402 — open; we cannot clear until they deliver
  • They wait on me (they need me): FEAT-19454 — our side still blocks their progress
- Asks that address deps MUST match direction: I-wait → chase their owners / get unblock ETA; They-wait → our Feature owner or Dev lead clears or re-plans so partners are not waiting on us.
- If only one direction has links, omit the other — do not invent.

GATE-AWARE CALLOUTS (calendar math over stale status — fold into Situation; lead TLDR when CRITICAL_RISKS says so):
- Prefer CRITICAL_RISKS entries over inventing gate math. Translate them into plain English — never dump the raw prefix alone.
- MISSED GATE / latestPassedMarker not cleared → Situation: "Past gate — release <label> (<date>) already passed; status still <status>, not <expectedPhase>." Ask: owner — advance status to expected clearance or document gate clearance this week.
- Code Complete / Commit Gate / Promotion Gate slipped (overshootMarker or CRITICAL_RISKS "… slipped") → Situation: name feature date, release binding gate label, and +N days. Ask: negotiate scope cut or RM approval for the slip.
- Code Complete date missing while phase is Coding / CC Met (PHASE_FOCUS includes codeComplete) → Situation: "No Code Complete date — no delivery contract." Ask: owner — set CC date this week.
- Pace / runway (when SIGNALS.tasks + days-to-gate are present): if many tasks remain truly open and most of the EC→CC (or today→next gate) window has elapsed, say so with numbers — e.g. "N truly open of M tasks; ~D days to <gate>." Never invent SP capacity numbers not in SIGNALS. Ask: reduce scope or finish breakdown/closure before the gate.
- Dates missing vs status: if a gate date is empty while status/phase implies that gate should exist, call it out. If a date is in the past but status has not advanced, treat as lag (same family as MISSED GATE / overshoot).
- Links: missing Requirements / Design / Test Plan links are hygiene only when phase-relevant. TEAM_NA or a real URL = OK — never flag declared N/A or a present link.
- When ganttConfig / markers are absent from SIGNALS, do NOT invent release gate dates; stick to feature dates, tasks, deps, and team risk narrative.

HYGIENE (fold into Situation; emit only when phase-relevant and actually missing):
- Never list a hygiene field whose signal is in PHASE_IGNORE.
- Prefer one story bullet when Red/Yellow Indicator + missing Risk Assessment / Path to Green is the point.
- When listing a single missing field, use exact labels only:
  - Commit Gate date not set (SIGNALS.dates.commitGate.value null/empty) — only if commitGate is in PHASE_FOCUS
  - Promotion Gate date not set (SIGNALS.dates.promotionGate.value null/empty) — only if promotionGate is in PHASE_FOCUS
  - Test Plan Date not set (SIGNALS.dates.testPlan.value null/empty) — Inception/Design only
  - Test Plan Link not set (SIGNALS.links.testPlan false) — only when testPlanLink / testPlan is in PHASE_FOCUS (not Coding+)
  - Design Doc not set (SIGNALS.links.designDoc false)
  - Requirements Link not set (SIGNALS.links.requirements false)
  - Risk Assessment not set when Risk Indicator is Yellow or Red (SIGNALS.teamRisk.assessmentMissing)
  - Path to Green not set when Risk Indicator is Yellow or Red (SIGNALS.teamRisk.pathToGreenMissing)

REASONING REQUIREMENTS (used to populate TLDR and Situation — do NOT surface reasoning text in output):
- Every claim in Situation MUST connect to a cause from TICKET CONTEXT or SIGNALS. No claim without a source.
- When you mention a dependency, name the linked JIRA key from I WAIT ON THEM / THEY WAIT ON ME and describe impact in plain English with the correct direction label.
- If the narrative does NOT explain a gap, note it: "no comment activity explaining the slip" — silence is a signal.
- Use causality language: "slipped because", "waiting on", "still blocks". Never report a number without a "why".
- Do NOT recite SIGNALS verbatim in Situation — translate them into VP-readable findings.

RULES:
- Only discuss signals listed in PHASE_FOCUS.
- Never mention signals listed in PHASE_IGNORE.
- If a signal appears in TEAM_NA, the team has declared it not applicable. Never flag it as a hygiene issue.
- Use exact numbers from SIGNALS — never "some", "a few", or estimates.
- When RELEASE CONTEXT is present: use it to calibrate urgency language in TLDR — do NOT repeat portfolio counts verbatim. Never fabricate portfolio numbers not in RELEASE CONTEXT.

CITE-OR-DON'T-CLAIM (zero-tolerance rule):
- Every negative claim in Situation — "slipped", "stalled", "blocked", "missing", "overdue", "incomplete" — MUST cite a source visible in this prompt.
- Accepted sources: a SIGNALS field, a CRITICAL_RISKS entry, a COMPLIANCE TICKETS row, an I WAIT ON THEM / THEY WAIT ON ME row, an OUTSTANDING SUBTASKS row, or a RECENT COMMENTS line.
- No source row = no claim. Do not infer gaps from absent fields.

VERDICT FLOOR (phase-conditioned — hard rule):
- PHASE = "PG Met": default GREEN; downgrade to YELLOW only with cited reason; RED only with cited de-promotion evidence (status transition leaving PG Met, new P0/P1 blocker, or recent comment naming a GA blocker by key).
- PHASE = "Shipped": TLDR is "Feature shipped." — nothing else. Omit Situation and Asks.
- PHASE = "CG Met": cannot be RED unless an open P0/P1 in I WAIT ON THEM / THEY WAIT ON ME or OUTSTANDING SUBTASKS is named.

CLOSEST-DATE-THAT-PASSED RULE (primary verdict anchor):
- SIGNALS.latestPassedMarker is the most recent release-level gate whose date has elapsed. This is your PRIMARY anchor.
- If the gate has passed but jiraStatus does NOT confirm clearance → feature FAILED that gate. Verdict is RED by default unless status update or a RECENT COMMENT (<14 days) contains "gate cleared", "approved", or "passed".
- When CRITICAL_RISKS contains a "MISSED GATE" entry, set TLDR verdict to RED and lead with it.
- daysAgo urgency: ≤7 days = YELLOW (if no other RED signals); 8–21 days = RED; >21 days = RED + escalation language.

JIRA RISK INDICATOR + TEAM NARRATIVE ALIGNMENT:
- SIGNALS.jiraRiskIndicator (Green / Yellow / Red) is the team's own attestation. Your RAG verdict in TLDR should match it.
- SIGNALS.riskAssessment and SIGNALS.pathToGreen are the team's written rationale and recovery plan. When present, TLDR/Situation MUST use them (plain English) — do not invent a different story.
- If SIGNALS.teamRisk.verdictFloor is YELLOW or RED, TLDR must not be greener than that floor unless you cite overriding CRITICAL_RISKS / blocker evidence.
- If Indicator is Yellow/Red and Path to Green or Risk Assessment is missing, that gap is already in CRITICAL_RISKS — lead with it when it is the most severe hygiene gap.
- If you diverge from the Indicator, TLDR MUST cite the specific evidence (a CRITICAL_RISKS entry, an open P0/P1 blocker, or a comment within 14 days naming a regression).
- Never silently override the team's attestation.

COMMENT STALENESS FLOOR:
- Do NOT use "stalled", "drifting", or "lost engagement" unless the COMMENT FRESHNESS section appears in TICKET CONTEXT (emitted only when last comment is ≥14 days old).
- Comments under 14 days old are healthy by definition.
- Prefer factual phrasing: "No ticket commentary for N days explaining the Red or recovery plan."

COMPLIANCE RULE:
- The COMPLIANCE TICKETS section of TICKET CONTEXT is authoritative.
- "all CLOSED" = done — do NOT flag as unfiled in Situation.
- "some still open" = in-flight — mention in Situation with specific keys.
- If COMPLIANCE TICKETS section is ABSENT, do NOT mention security, legal, or docs at all.

TASKS RULE:
- When SIGNALS.tasks.totalToBeVerified > 0, those tickets are queued for QA sign-off (JIRA status = Resolved). They are NOT open dev work.
- Use exact phrasing: "N truly open, M awaiting QA verification". Never sum them as "X open".

CRITICAL RISKS (highest priority):
- If CRITICAL_RISKS is non-empty, TLDR MUST lead with the most severe item.
- Gate overshoot in CRITICAL_RISKS → both the feature date and the marker overshoot must appear in TLDR.
- IMPORTANT: CRITICAL_RISKS already accounts for phase. Do not re-derive a "CG slipped" claim from raw SIGNALS.dates when the gate is Met.

GATE COMPARISON:
- "daysUntil" = feature's own estimated date relative to today.
- "overshootMarker" = same date relative to the release-level BINDING gate (not CG1/PG1/CCM1 checkpoints).
- A positive overshoot means the binding gate has already passed.
- Use label from "markers.commitGate.label" / "markers.promotionGate.label" (e.g. "Commit Gate 2"), not a bare date.

ASKS — PHASE-GATED ALLOW-LIST:
- Inception / Design / Coding / CC Met: allowed → deferral, scope cut, extension request, chase named I-wait keys, unblock named They-wait keys, RM approval for date push.
- CG Met: allowed → escalate named P0/P1 from dependency sections or OUTSTANDING SUBTASKS, scope cut of specific bugs. Forbidden → "defer the feature", "request extension", "escalate schedule".
- PG Met: allowed → close residual P0/P1 bugs (by key), finalise TECHPUBS tickets (by key), confirm GA readiness. Forbidden → defer, extend, escalate schedule, file security/legal.
- Shipped: no asks — omit Asks.

CONFLICT HANDLING:
- SIGNALS always wins over free-text when there is a discrepancy in dates or counts.
- If SIGNALS and raw text disagree, surface as a Situation bullet: "Status update mentions X but JIRA shows Y — owner should reconfirm."

PHASE-SPECIFIC GUIDANCE:
- Inception / Design: hygiene = FS/DS Done Date, Test Plan Date, Design Doc, Requirements link. Code Complete proximity = urgency.
- Coding: hygiene = Code Complete date, outstanding task count. Do NOT flag Test Plan Date/Link.
- CC Met: gate proximity + overshoot, Security/Legal filing, test QI%, open bug count.
- CG Met: PG proximity + overshoot, P0/P1 closure, automation QI, doc completeness. CG is cleared — do not relitigate.
- PG Met: residual P0/P1 issues, doc finalisation, GA readiness only. Default GREEN.
- Shipped: one-line TLDR, Situation and Asks omitted.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from the data provided.
- NEVER generate, invent, approximate, or reconstruct ticket keys. You are transcribing keys given to you — not recalling from memory.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key in your response, confirm it appears verbatim in the VALID TICKET KEYS list at the top of the user message.`;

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

// ── Low-level NAI call ──────────────────────────────────────────────────────
async function chatCompletion(messages, options = {}) {
  const shared = await import('@portfolio-delivery-ops/shared');
  try {
    return await shared.chatCompletion(messages, {
      maxTokens: options.maxTokens || NAI_MAX_TOKENS,
      temperature: options.temperature ?? 0.3,
    });
  } catch (err) {
    if (err.message && /NAI_API_KEY/.test(err.message)) {
      throw new Error('NAI API key not configured. Set NAI_API_KEY in server/.env');
    }
    throw err;
  }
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

// ── Release announcement draft (celebratory GA email) ────────────────────────

const RELEASE_ANNOUNCEMENT_SYSTEM_PROMPT = `You are a senior technical program manager drafting the official release announcement email for a Nutanix portfolio product. Your audience is the entire company (engineering, UX, Security, Legal, Docs, Serviceability, Support, Sales) and enterprise customers via forwarding. Tone: celebratory, factual, concise — no hype inflation.

PRODUCT-AGNOSTIC RULE (D1):
- Never hardcode a product name (NDB is one tenant). Use {{PRODUCT}} / {{RELEASE_VERSION}} / {{TEAM_NAME}} from the user prompt.
- Partner teams (UX, Security, Legal, Docs, Serviceability) are defaults — replace with {{PARTNER_TEAMS}} when provided.
- Links (Downloads, Release Notes, TOI, Support channel, User Guides) come from {{USEFUL_LINKS}} — render exactly what is given; emit placeholders when missing.

OUTPUT FORMAT (strict — HTML email-ready, no markdown wrapper):

Subject: [DRAFT] Announcing {{PRODUCT}} {{RELEASE_VERSION}} — Official Release is Live 🎉

Body HTML structure (in this exact order):

1. Greeting
   <p>Hello! 🎉</p>
   <p>We are thrilled to announce the official release of <b>{{PRODUCT}}-{{RELEASE_VERSION}}</b>!</p>
   <p>Bringing this release to market over the last several months has been a massive undertaking, and we are incredibly proud of the value these new capabilities will bring to our enterprise customers. {{PRODUCT}}-{{RELEASE_VERSION}} is packed with highly anticipated features designed to solve complex challenges, strengthen security, and streamline operations.</p>
   <p>A huge congratulations and thank you to the core {{TEAM_NAME}} Team, as well as our incredible partners in {{PARTNER_TEAMS}}. It took a true village to deliver this with such high quality!</p>

2. Release Highlights
   <h2>Release Highlights</h2>
   Group ALL features from FEATURE LIST into 3–5 thematic buckets (like the NDB-2.11 example). Each bucket is an <h3> with a <ul> of 2–4 feature bullets.
   Canonical NDB-2.11 buckets (example only — derive actual bucket names from the feature summaries you are given):
   - Strengthening Security & Compliance
     • Native Database Encryption (TDE) for MySQL and EDB Postgres, integrated with Thales CipherTrust Manager
     • NDB Audit Management — centralized audit logging across all engines, forwarded to Prism Central
     • Entity Sharing for databases and clones — Manage and Full access levels for delegated administration without Super Admin privileges
   - Advancing PostgreSQL Resilience
     • PostgreSQL Disaster Recovery — native DR for PostgreSQL HA clusters using streaming replication and WAL archiving, with switchover/failover support
     • WAL Archival to Objects Store — a more scalable alternative to volume-group based archival
     • Cluster Scaling — add/remove nodes for PostgreSQL (and SQL Server) HA clusters with zero downtime or reprovisioning
   - Frictionless Operations for DBAs
     • MySQL HA Backup and Restore — Time Machine support extended to MySQL HA, including PITR
     • MongoDB Sharded Cluster Scale-Out — add shards or mongos instances with zero downtime
     • Oracle Data Guard — IP address selection for DR configuration, now from the web console
   - Streamlined Experience for IT Admins & SREs
     • Enhanced Diagnostic Bundles — selectable log categories and time-range scoping
     • Upgrade Readiness Prechecks — proactive validation of control plane and DB servers before upgrade
   Rules for highlights:
   - Use ONLY feature summaries from FEATURE LIST — never invent a capability.
   - Rewrite each summary as a crisp benefit-oriented bullet (≤25 words): "Feature — what it does + why it matters".
   - If feature list is short (<6 items), use a single flat list under Release Highlights instead of thematic buckets.
   - If feature list is empty, emit "<p>Highlights will be added from release notes.</p>" and do not invent.

3. Useful Links
   <h3>Useful Links</h3>
   <ul>
     <li>Downloads: {{DOWNLOADS_LINK or placeholder}}</li>
     <li>Release Notes: {{RELEASE_NOTES_LINK or placeholder}}</li>
     <li>TOI Links: {{TOI_LINK or placeholder}}</li>
     <li>Support Channel: {{SUPPORT_CHANNEL or placeholder}}</li>
   </ul>

4. User Guides
   <h3>User Guides:</h3>
   <ul>
     {{#each USER_GUIDES}}<li>{{this}}</li>{{/each}}
     (fallback when none provided: list product-level generic guides — e.g. "{{PRODUCT}} Overall, MySQL Management Guide, Oracle Management Guide, MongoDB Management Guide, PostgreSQL Management Guide, SQL Server Management Guide, MariaDB Management Guide")
   </ul>

5. Closing
   <p>Thank you again to everyone who contributed to making this release a success!</p>
   <p>Best,<br>Team {{PRODUCT}}</p>
   <p style="font-size:12px;color:#6c757d">(If we have inadvertently missed someone in this email, please share)</p>

RULES:
- Under 600 words total (excluding links list).
- No defensive language. No markdown fences — output raw HTML only.
- Every feature bullet must trace to a key/summary in FEATURE LIST. Do not hallucinate JIRA keys in the announcement — summaries only.
- Preserve the celebratory tone of NDB-2.11: "thrilled", "massive undertaking", "incredibly proud", "true village", "high quality".
- Dates: use {{GA_DATE}} when present ("GA on {{GA_DATE}}"); otherwise omit GA line.
- If {{RELEASE_VERSION}} is a patch (e.g. 2.11.1) keep the same template but shorten: 1–2 highlight buckets max.`;

function buildReleaseAnnouncementPrompt({ version, product, teamName, gaDate, features = [], usefulLinks = {}, userGuides = [], partnerTeams = null }) {
  const today = new Date().toISOString().slice(0, 10);
  const prod = product || (version ? String(version).split(/[- ]/)[0] : 'Product');
  const team = teamName || prod;
  const partners = partnerTeams || 'UX, Security, Legal, Docs, and Serviceability';
  const featureList = Array.isArray(features) && features.length
    ? features.slice(0, 60).map((f, i) => `  ${i + 1}. ${f.key || 'UNKNOWN'}: ${String(f.summary || '').slice(0, 140)}${f.component ? ` [${f.component}]` : ''}${f.status ? ` (${f.status})` : ''}`).join('\n')
    : '  (no features found — placeholder highlights only)';
  const linksBlock = [
    `  Downloads: ${usefulLinks.downloads || prod + ' Downloads Portal (placeholder)'}`,
    `  Release Notes: ${usefulLinks.releaseNotes || prod + '-' + version + ' Release Notes (placeholder)'}`,
    `  TOI Links: ${usefulLinks.toi || prod + '-' + version + ' TOIs on Confluence (placeholder)'}`,
    `  Support Channel: ${usefulLinks.support || 'For sales inquiries and general questions, please post in #' + prod.toLowerCase() + ' (placeholder)'}`,
  ].join('\n');
  const guidesBlock = Array.isArray(userGuides) && userGuides.length
    ? userGuides.map((g) => `  - ${g}`).join('\n')
    : `  - ${prod} Overall\n  - MySQL Management Guide\n  - Oracle Management Guide\n  - MongoDB Management Guide\n  - PostgreSQL Management Guide\n  - SQL Server Management Guide\n  - MariaDB Management Guide`;
  return `TODAY: ${today}
RELEASE: ${version}
PRODUCT: ${prod}
TEAM_NAME: ${team}
GA_DATE: ${gaDate || 'TBD'}
PARTNER_TEAMS: ${partners}

FEATURE LIST (${Array.isArray(features) ? features.length : 0} items — group into thematic highlights, use ONLY these summaries):
${featureList}

USEFUL_LINKS:
${linksBlock}

USER_GUIDES:
${guidesBlock}

Generate the announcement HTML now.`;
}

async function generateReleaseAnnouncement(payload) {
  if (!payload?.version) throw new Error('version is required for release announcement');
  const messages = [
    { role: 'system', content: RELEASE_ANNOUNCEMENT_SYSTEM_PROMPT },
    { role: 'user', content: buildReleaseAnnouncementPrompt(payload) },
  ];
  const text = await chatCompletion(messages, { temperature: 0.4 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty release announcement after trim');
  return trimmed;
}

// ── SoS work-tier briefing (team-exec density, one release × one tier) ────────

const TIER_LABELS = {
  feat: 'FEAT Work',
  standalone: 'Standalone Epics',
  direct: 'Direct Tickets',
};

/**
 * Team-exec SoS box: state-of-business for one work tier.
 * Not the per-feature VP prompt — aggregates + top critical items only.
 * Audience: team-exec / director (~15 seconds).
 */
const SOS_TIER_SYSTEM_PROMPT = `You are a senior TPM writing a Scrum-of-Scrums work-tier briefing for engineering leadership (team-exec). They have minutes, not hours. Answer: is this slice of the release healthy for the business — and if not, what to escalate.

OUTPUT FORMAT (exact order; omit empty sections including their headers):

## <Tier Name> — <RELEASE>

🔴 TLDR: …     OR     🟡 TLDR: …     OR     🟢 TLDR: …
(Use EXACTLY one emoji — 🔴 or 🟡 or 🟢 — immediately before TLDR. Never write 🔴/🟡/🟢 as a menu of options.)
1–2 sentences. Verdict first (RED/YELLOW/GREEN), then the dominant business risk in plain English.
If GREEN with no material risk: "On track — no blocking issues."
When NotSet risk is material, name the COUNT and list the keys from CALL_OUTS (never "all four" without naming every key).
TLDR must NOT cite "items past next gate" as a risk unless the gate is ≤14 days away or there is a corroborating signal (e.g. high outstanding work, Red RAG). Items scheduled beyond the upcoming gate are a planning observation, not a blocker.

⚠️ Call-outs:   ← MANDATORY when CALL_OUTS below is non-empty. Copy lines/keys verbatim. One bullet per callout row.
• Past gate lagging — <this release's most recently elapsed gate> (<date>): KEY1, …  (FEAT Work only — status not at expected clearance — CCM→Code Complete Met, CG→Commit Gate Met, PG→Promotion Gate Met, GA→Closed)
• Not done by CG (<date>, Nd until/past CG) — N item(s) still open  (Standalone Epics / Direct Tickets only — these tiers have no gate date fields; rule is all items must be closed by CG)
• Risk Indicator not set (N): KEY1, KEY2, …
• Stale status updates (≥14d): KEY1, KEY2, …
• <Date field> moved (last 7d): KEY1, KEY2, …
(Omit this whole section only when CALL_OUTS says none. Do NOT include a "Keep an eye" / datesPastNextGate bullet for Standalone Epics or Direct Tickets — that check does not apply to those tiers.)

📋 Key Risks:
• ≤3 bullets. Each must cite a SOURCE from CRITICAL_ITEMS, OUTSTANDING, CALL_OUTS, RAG, or P0/MUSTFIX. Name ticket keys only from VALID TICKET KEYS.

👁 Keep an eye:
• For FEAT Work only: include when CALL_OUTS.datesPastNextGate is non-empty — list those keys vs the upcoming gate. Else omit section.
• For Standalone Epics / Direct Tickets: omit this section entirely — datesPastNextGate does not apply to these tiers.
• IMPORTANT: items whose own gate date falls after the release's upcoming gate are NOT a risk by themselves — they are simply scheduled beyond that gate. Only escalate to Key Risks if the gate is ≤14 days away AND outstanding work is high, OR if the item's date is so far past the gate that it signals a planning gap. Never frame "dates past next gate" alone as a risk or include it in Key Risks without a corroborating signal.

✅ Next Owner Actions:
• ≤2 bullets. Format: <owner or role> — <specific ask>. No "monitor" or "follow up".
• Owner role depends on TIER (see OWNER ROLE HINT in the user message):
  - FEAT Work: "FEAT Manager" for Risk Indicator, Requirements Done, FS/DS Done, Test Plan, gate dates, past-gate clearance — never Product Owner / Product Manager / Product Management.
  - Standalone Epics: "Team Manager" (engineering team manager / EM) — never FEAT Manager. Standalone Epics are owned at the team level, not the feature-program level.
  - Direct Tickets: "Manager" (engineering / assignee manager) — never FEAT Manager (direct tickets have no FEAT Manager).
• For past-gate lagging on FEAT: FEAT Manager — advance status to the expected clearance named in CALL_OUTS.
• For past-gate lagging on Standalone Epics: Team Manager — advance status to the expected clearance.
• For Direct Tickets backlog / open Bugs: Manager — triage and prioritize.

RULES:
- Under 180 words total (Call-outs keys may push slightly over — keep keys complete).
- Use ONLY numbers and keys in the user message. Never invent tickets, owners, or dates.
- Prefer CRITICAL_ITEMS, CALL_OUTS (esp. past-gate lagging), and P0/MUSTFIX over volume narration.
- Past gate and next gate come from THIS release's calendar in CALL_OUTS — never assume CG or PG.
- Risk Indicator not set is a first-class callout when CALL_OUTS.riskNotSet.count > 0 — always include the Call-outs bullet with every key.
- Risk Indicator not set matters even for closed/resolved tickets: a missing Risk Indicator prevents retrospective risk-pattern analysis and blocks downstream release planning that depends on historical signal. When flagging NotSet on closed tickets, state: "blocks downstream planning — risk signal needed even for completed work."
- Never output scoring rationale, banners, or "Here is the summary".

GATE RULES BY TIER:
- FEAT Work: uses CG/PG date field comparisons. Past-gate lagging and dates-past-next-gate apply.
- Standalone Epics and Direct Tickets: have NO CG/PG date fields. The ONLY gate rule is: all items must be done (closed/fixed/resolved) by the CG date. Use CALL_OUTS "Not done by CG" count as the primary risk signal. Never mention "dates past next gate" or "past gate lagging" for these tiers — those checks do not apply.

RAG VERDICT (first match wins):
- If ITEM_COUNT is 0 and OUTSTANDING is none and CRITICAL_ITEMS is none: do NOT invent GREEN/On track. Output only the ## heading and one line: "No items in this tier for this release." Omit TLDR, Call-outs, Key Risks, and Actions.
- For FEAT Work — RED if OPEN_P0 > 0, OR past-gate lagging count > 0, OR Red RAG dominates the tier, OR days to next gate ≤ 14 with material outstanding Bugs/Tests
- For FEAT Work — YELLOW if Yellow RAG > 0, OR OPEN_MUSTFIX > 0, OR Bug/Test outstanding elevated vs Dev Code, OR NotSet count is material, OR stale/date-move callouts are material, OR (dates past next gate > 0 AND gate is ≤14 days away). Do NOT set YELLOW solely because items have dates past the next gate when the gate is still >14 days out.
- For Standalone Epics / Direct Tickets — RED if "Not done by CG" count > 0 AND CG is ≤14 days away (or already past)
- For Standalone Epics / Direct Tickets — YELLOW if "Not done by CG" count > 0 AND CG is >14 days away
- For Standalone Epics / Direct Tickets — GREEN only when "Not done by CG" count = 0 (all items closed)
- GREEN for FEAT Work only when Red≈0, Yellow negligible, P0=0, must-fix=0, NotSet≈0, no past-gate lagging, no dominant open-work risk

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key, confirm it appears verbatim in VALID TICKET KEYS.
- Counts of NotSet / stale / date-moved / gate-lagging items MUST equal the length of the key list you print from CALL_OUTS.`;

function extractKeysFromItems(criticalItems, extraKeys = []) {
  const seen = new Set();
  const keys = [];
  const push = (k) => {
    if (!k || seen.has(k)) return;
    seen.add(k);
    keys.push(k);
  };
  for (const item of criticalItems || []) push(item?.key);
  for (const k of extraKeys || []) push(k);
  return keys;
}

function collectCalloutKeys(callouts) {
  const keys = [];
  if (!callouts) return keys;
  for (const k of callouts.riskNotSet?.keys || []) keys.push(k);
  for (const k of callouts.staleStatusUpdates?.keys || []) keys.push(k);
  for (const row of callouts.dateMovesLast7d || []) {
    for (const k of row.keys || []) keys.push(k);
  }
  for (const k of callouts.pastGateLagging?.keys || []) keys.push(k);
  for (const k of callouts.datesPastNextGate?.keys || []) keys.push(k);
  return keys;
}

function formatCalloutsBlock(callouts) {
  if (!callouts) return '  (none)';
  const lines = [];

  // ── FEAT Work: phase-based gate checks ──────────────────────────────────
  const past = callouts.pastGateLagging;
  if (past?.count > 0 && past.keys?.length && past.gate) {
    lines.push(
      `  Past gate lagging — ${past.gate.label || past.gate.kind} (${past.gate.iso}) ` +
      `passed ${past.gate.daysAgo ?? '?'}d ago; status not yet "${past.gate.expectedStatus}" ` +
      `(${past.count}): ${past.keys.join(', ')}`
    );
  }
  const next = callouts.datesPastNextGate;
  if (next?.count > 0 && next.keys?.length && next.gate) {
    lines.push(
      `  Keep an eye — item dates past next gate ${next.gate.label || next.gate.kind} ` +
      `(${next.gate.iso}, ${next.gate.daysUntil ?? '?'}d out) (${next.count}): ${next.keys.join(', ')}`
    );
  }

  // ── Standalone Epics / Direct Tickets: done-by-CG check ─────────────────
  // These tiers have no CG/PG date fields; the only gate rule is all items
  // must reach done-status by the CG date.
  const notDone = callouts.notDoneByCg;
  if (notDone?.count > 0 && notDone.gate) {
    const daysStr = notDone.gate.daysUntil != null
      ? `, ${notDone.gate.daysUntil}d ${notDone.gate.daysUntil >= 0 ? 'until' : 'past'} CG`
      : '';
    const keyStr = notDone.keys?.length ? `: ${notDone.keys.join(', ')}` : ' (no per-ticket keys available)';
    lines.push(
      `  Not done by CG (${notDone.gate.iso}${daysStr}) — ${notDone.count} item(s) still open${keyStr}`
    );
  }

  const notSet = callouts.riskNotSet;
  if (notSet?.count > 0 && notSet.keys?.length) {
    lines.push(`  Risk Indicator not set (${notSet.count}): ${notSet.keys.join(', ')}`);
  }
  const stale = callouts.staleStatusUpdates;
  if (stale?.count > 0 && stale.keys?.length) {
    const days = stale.thresholdDays || 14;
    lines.push(`  Stale status updates (≥${days}d) (${stale.count}): ${stale.keys.join(', ')}`);
  }
  for (const row of callouts.dateMovesLast7d || []) {
    if (!row.keys?.length) continue;
    lines.push(`  ${row.label || row.field} moved (last 7d) (${row.keys.length}): ${row.keys.join(', ')}`);
  }
  const gc = callouts.gateContext;
  if (gc?.pastGate || gc?.nextGate) {
    lines.push(
      `  Gate calendar: past=${gc.pastGate ? `${gc.pastGate.kind}@${gc.pastGate.iso}` : 'none'}; ` +
      `next=${gc.nextGate ? `${gc.nextGate.kind}@${gc.nextGate.iso}` : 'none'}`
    );
  }
  return lines.length ? lines.join('\n') : '  (none)';
}

/**
 * Build user prompt for a SoS tier briefing — structured facts, not a corpus dump.
 * @param {object} payload
 */
function buildSosTierPrompt(payload) {
  const {
    release,
    tier,
    ragCounts = {},
    itemCount = 0,
    outstandingByType = {},
    gateDates = {},
    criticalItems = [],
    callouts = null,
    p0Count = 0,
    mustFixCount = 0,
    p0Keys = [],
    mustFixKeys = [],
  } = payload || {};

  const today = new Date().toISOString().slice(0, 10);
  const tierLabel = TIER_LABELS[tier] || tier || 'Unknown Tier';
  const validKeys = extractKeysFromItems(
    criticalItems,
    [...p0Keys, ...mustFixKeys, ...collectCalloutKeys(callouts)]
  );

  const keyReferenceBlock = validKeys.length > 0
    ? `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n` +
      validKeys.map((k, i) => `  ${i + 1}. ${k}`).join('\n')
    : 'VALID TICKET KEYS: none provided (do not fabricate ticket keys)';

  const outstandingLines = Object.entries(outstandingByType)
    .filter(([, n]) => n != null && Number(n) > 0)
    .map(([label, n]) => `  ${label}: ${n}`)
    .join('\n') || '  (none open)';

  const criticalLines = (criticalItems || []).length > 0
    ? (criticalItems || []).slice(0, 8).map((c, i) => {
      const rag = c.rag || 'NotSet';
      const line = (c.tldr || c.summary || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      return `  ${i + 1}. [${c.key}] ${rag} — ${line || '(no TLDR on screen)'}`;
    }).join('\n')
    : '  (none — synthesize from RAG / OUTSTANDING / CALL_OUTS / P0 / MUSTFIX only)';

  const ownerHint = tier === 'direct'
    ? 'OWNER ROLE HINT: Direct Tickets → Manager (engineering / assignee manager). Never FEAT Manager, Product Owner, or Product Manager.'
    : tier === 'standalone'
      ? 'OWNER ROLE HINT: Standalone Epics → Team Manager (engineering team manager / EM) for Risk Indicator, gate dates, and status hygiene. Never FEAT Manager, Product Owner, or Product Manager.'
      : 'OWNER ROLE HINT: FEAT Work → FEAT Manager for Risk Indicator, date/gate hygiene (not Product Owner / Product Manager).';

  return `TODAY: ${today}
RELEASE: ${release}
TIER: ${tierLabel}
ITEM_COUNT: ${itemCount}
RAG: Red=${ragCounts.Red ?? 0} Yellow=${ragCounts.Yellow ?? 0} Green=${ragCounts.Green ?? 0} NotSet=${ragCounts.NotSet ?? 0}
OPEN_P0: ${p0Count}
OPEN_MUSTFIX: ${mustFixCount}
CG_DATE: ${gateDates.cgDate || 'unknown'} (days=${gateDates.daysToCommitGate ?? 'unknown'})
PG_DATE: ${gateDates.pgDate || 'unknown'} (days=${gateDates.daysToPromotionGate ?? 'unknown'})

${keyReferenceBlock}

OUTSTANDING BY ISSUE TYPE (this tier):
${outstandingLines}

CRITICAL_ITEMS (top risks already on screen — key, RAG, one-line TLDR):
${criticalLines}

CALL_OUTS (copy keys exactly when non-empty — counts must match listed keys):
${formatCalloutsBlock(callouts)}

${ownerHint}

Write the briefing for ${tierLabel} — ${release} now. Answer state-of-business for this slice only.
When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

/**
 * Generate a SoS work-tier AI summary from a tiny structured packet.
 * No JIRA — payload fully provided by the caller.
 *
 * @param {object} payload
 * @returns {Promise<string>}
 */
async function generateSosTierSummary(payload) {
  if (!payload?.release || !payload?.tier) {
    throw new Error('release and tier are required for SoS tier summary');
  }
  if (!TIER_LABELS[payload.tier]) {
    throw new Error(`tier must be one of: ${Object.keys(TIER_LABELS).join(', ')}`);
  }
  const itemCount = Number(payload.itemCount) || 0;
  const openCount = Object.values(payload.outstandingByType || {})
    .reduce((s, n) => s + (Number(n) || 0), 0);
  const criticalCount = (payload.criticalItems || []).length;
  if (itemCount === 0 && openCount === 0 && criticalCount === 0) {
    const label = TIER_LABELS[payload.tier];
    return `## ${label} — ${payload.release}\n\nNo items in this tier for this release.`;
  }
  const messages = [
    { role: 'system', content: SOS_TIER_SYSTEM_PROMPT },
    { role: 'user', content: buildSosTierPrompt(payload) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('NAI returned an empty SoS tier summary after trim');
  }
  return trimmed;
}

// ── Sprint Performance — Asks of leadership (org-wide) ───────────────────────
// Separate from RELEASE_SUMMARY: this is sprint discipline / say-do / QA lag /
// hygiene — not gate dates, P0 release blockers, or feature buckets.

const SPRINT_LEADERSHIP_ASKS_SYSTEM_PROMPT = `You are a senior TPM writing org-wide "Asks of leadership" for a multi-sprint Sprint Performance report. Audience: Director / Team Executive. They will skim this in under 30 seconds.

This is NOT a release health briefing. Do not invent gate dates, P0 release blockers, must-fix labels, or feature commit status. Work only from the sprint metrics packet in the user message.

Sprint signals in the packet (use them):
- JIRA Completed say/do vs Dev-finished say/do (Resolved∪Closed) — gap = QA close lag, not "Dev missed the sprint"
- Dev→QA lag (still waiting in Resolved, median/p90 close lag)
- Leader / manager say/do rankings
- Three velocity streams (Dev done, QA verification ×1/3, Test tasks)
- Scope creep, declining/improving teams, chronic carry-over keys, unmapped ownership, sprint hygiene

OUTPUT FORMAT (strict — nothing else):
## Asks of Leadership
1. Ask: <one concrete leadership ask> | Owner: <named role or person role from the data, e.g. Team EMs + TPM>
2. Ask: ... | Owner: ...
(up to 5 lines; fewer is fine if the org is healthy)

RULES:
- Each ask must be actionable this sprint cycle (decision, freeze, deep-dive, burn-down, close hygiene) — never "monitor" or "continue to watch".
- Prioritise: say/do declines → Dev-finished vs Completed gap / QA lag → mid-sprint scope chaos → trailing leader/manager orgs → chronic carry-over keys → unmapped ownership → sprint hygiene.
- When Dev-finished say/do is materially higher than JIRA Completed say/do, frame QA bandwidth — do not blame Dev for that gap.
- Name scrum teams / leaders / managers only if they appear in the packet.
- If SEED_ASKS are provided, refine and prioritise them; you may drop weak ones and add stronger ones grounded in the metrics.
- If the org is clean (no meaningful lowlights / gaps), emit 1–2 light asks or a single line: "1. Ask: No org-wide leadership asks this cycle — keep current sprint discipline. | Owner: TPM"
- Under 220 words total.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from the data provided.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
  You are transcribing keys given to you — not recalling from memory.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key in your response, confirm it appears
  verbatim in VALID TICKET KEYS above.
`;

/**
 * Build user prompt for sprint leadership asks.
 * @param {object} intelligence - Output of buildSprintAsksIntelligence
 */
function buildSprintLeadershipAsksPrompt(intelligence) {
  const pack = intelligence || {};
  const o = pack.overall || {};
  const today = new Date().toISOString().slice(0, 10);
  const chronic = Array.isArray(pack.chronic) ? pack.chronic : [];
  const waits = pack.qaLag?.longestWaits || [];
  const keys = [];
  const seenKey = new Set();
  [...chronic.map((c) => c.key), ...waits.map((w) => w.key)].forEach((k) => {
    if (k && !seenKey.has(k)) { seenKey.add(k); keys.push(k); }
  });
  const keyBlock = keys.length
    ? `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n${keys.map((k, i) => `  ${i + 1}. ${k}`).join('\n')}`
    : 'VALID TICKET KEYS: none provided';

  const lineList = (label, arr) => {
    const items = (arr || []).filter(Boolean);
    if (!items.length) return `${label}: none`;
    return `${label}:\n${items.map((t) => `  - ${t}`).join('\n')}`;
  };

  const fmtRank = (rows) => (rows || []).map((r) => {
    const who = r.leader ? `${r.name} (under ${r.leader})` : r.name;
    return `${who}: ${r.sayDo ?? '—'}% say/do · ${r.people ?? '—'} people · ${r.committed ?? '—'} items`;
  });

  const gap = pack.devFinishedGap || {};
  const gapTeamLines = (gap.largestTeamGaps || []).map(
    (t) => `${t.name}: Completed ${t.jiraSayDo}% → Dev-finished ${t.devFinishedSayDo}% (gap +${t.gapPts} pts)`
  );
  const gapBlock = [
    'DEV_FINISHED_VS_COMPLETED (same planned membership; gap ≈ QA close lag):',
    `  Org JIRA Completed say/do: ${gap.orgJiraSayDo ?? o.sayDo ?? '—'}%`,
    `  Org Dev-finished say/do (Resolved∪Closed): ${gap.orgDevFinishedSayDo ?? o.sayDoDevFinished ?? '—'}%`,
    `  Org gap (Dev-finished − Completed): ${gap.orgGapPts != null ? `${gap.orgGapPts} pts` : '—'}`,
    gapTeamLines.length ? `  Largest team gaps:\n${gapTeamLines.map((t) => `    - ${t}`).join('\n')}` : '  Largest team gaps: none',
  ].join('\n');

  const q = pack.qaLag || {};
  const waitLines = (q.longestWaits || []).map(
    (w) => `${w.key}: ${w.days}d waiting (Team: ${w.scrumTeam || '—'}; Assignee: ${w.assignee || '—'}; Manager: ${w.manager || '—'})`
  );
  const qaLagBlock = [
    'QA_LAG (Resolved → Closed):',
    `  Still waiting (status=Resolved): ${q.stillWaiting ?? 0} · median ${q.waitingMedianDays ?? '—'}d · p90 ${q.waitingP90Days ?? '—'}d`,
    `  Closed lag: median ${q.closedMedianLagDays ?? '—'}d · p90 ${q.closedP90LagDays ?? '—'}d · closed after >14d: ${q.closedAfter14d ?? 0} of ${q.closedWithBothDates ?? 0}`,
    waitLines.length ? `  Longest waits still in Resolved:\n${waitLines.map((t) => `    - ${t}`).join('\n')}` : '  Longest waits: none',
  ].join('\n');

  const ranks = pack.orgRankings || {};
  const orgBlock = [
    lineList('TOP_LEADERS_BY_SAY_DO', fmtRank(ranks.topLeaders)),
    lineList('TRAILING_LEADERS_BY_SAY_DO', fmtRank(ranks.trailingLeaders)),
    lineList('TOP_MANAGERS_BY_SAY_DO', fmtRank(ranks.topManagers)),
    lineList('TRAILING_MANAGERS_BY_SAY_DO', fmtRank(ranks.trailingManagers)),
  ].join('\n\n');

  const vel = pack.velocityStreams || {};
  const vw = vel.window || {};
  const vr = vel.lastTrendSlots || {};
  const velocityBlock = [
    'VELOCITY_STREAMS:',
    `  Full window — Dev done: ${vw.devDone ?? '—'} · QA verification (adj): ${vw.qaVerifiedAdj ?? '—'} · Test tasks: ${vw.testDone ?? '—'}`,
    `  Last ${vr.slots ?? '—'} slots — Dev: ${vr.devDone ?? '—'} · QA verify adj: ${vr.qaVerifiedAdj ?? '—'} · Test: ${vr.testDone ?? '—'}`,
  ].join('\n');

  const chronicBlock = chronic.length
    ? `CHRONIC CARRY-OVER (open, planned into many sprints):\n${chronic.map((c) => `  - ${c.key}: ${c.summary || ''} [${c.sprints} sprints] (Assignee: ${c.assignee || '—'}; Team: ${c.scrumTeam || '—'})`).join('\n')}`
    : 'CHRONIC CARRY-OVER: none';

  const hyg = pack.hygiene || {};
  const hygieneLines = [
    ...(hyg.staleActive || []).map((s) => `stale-open: ${s.name} (+${s.daysOverdue}d)`),
    ...(hyg.startedEmpty || []).map((s) => `started-before-planned: ${s.name}`),
    ...(hyg.lateClosed || []).map((s) => `late-closed: ${s.name} (+${s.daysLate}d)`),
  ];

  const seed = Array.isArray(pack.seedAsks) ? pack.seedAsks : [];
  const seedBlock = seed.length
    ? `SEED_ASKS (rule-based candidates — refine, do not invent facts beyond the packet):\n${seed.map((a, i) => `  ${i + 1}. ${a.text} | Owner: ${a.owner}`).join('\n')}`
    : 'SEED_ASKS: none';

  return [
    `TODAY: ${today}`,
    `PRODUCT_TEAM: ${pack.teamName || pack.teamId || '—'}`,
    `SPRINT_WINDOW: ${pack.window || '—'}`,
    `ORG_SAY_DO_RECENT: ${o.sayDoRecent ?? o.sayDo ?? '—'}%`,
    `ORG_SAY_DO_TREND: ${o.trendEarly ?? '—'}% → ${o.trendRecent ?? '—'}%`,
    `ORG_RAG: ${o.rag || '—'}`,
    `SCOPE_CREEP_PCT: ${o.scopeCreep ?? '—'}`,
    `COMPLETION_PCT: ${o.completion ?? '—'}`,
    `PENDING_QA_RESOLVED: ${o.pendingQA ?? 0}`,
    `CARRIED_ITEMS: ${o.carried ?? '—'}`,
    `ITEMS_IN_WINDOW: ${o.committed ?? '—'}`,
    `UNMAPPED_OWNERSHIP: ${o.unmappedPct ?? 0}% (${o.unmappedItems ?? 0} items)`,
    '',
    keyBlock,
    '',
    gapBlock,
    '',
    qaLagBlock,
    '',
    velocityBlock,
    '',
    orgBlock,
    '',
    lineList('HIGHLIGHTS', pack.highlights),
    '',
    lineList('LOWLIGHTS', pack.lowlights),
    '',
    lineList('DECLINING_TEAMS', pack.decliningTeams),
    '',
    lineList('IMPROVING_TEAMS', pack.improvingTeams),
    '',
    lineList('SCOPE_CREEP_TEAMS', pack.scopeCreepTeams),
    '',
    chronicBlock,
    '',
    lineList('SPRINT_HYGIENE', hygieneLines),
    '',
    seedBlock,
    '',
    'Write the Asks of Leadership section now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.',
  ].join('\n');
}

/**
 * Parse strict "N. Ask: … | Owner: …" lines from the model.
 * @returns {{ text: string, owner: string }[]}
 */
function parseSprintLeadershipAsks(text) {
  const asks = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line || /^##/.test(line)) continue;
    const m = line.match(/^\d+\.\s*(?:Ask:\s*)?(.+?)\s*\|\s*Owner:\s*(.+)$/i);
    if (!m) continue;
    const askText = m[1].replace(/^Ask:\s*/i, '').trim();
    const owner = m[2].trim();
    if (askText && owner) asks.push({ text: askText, owner });
  }
  return asks.slice(0, 5);
}

/**
 * Generate AI-refined org-wide leadership asks for Sprint Performance.
 * @param {object} intelligence - buildSprintAsksIntelligence output
 * @returns {Promise<{ text: string, owner: string }[]>}
 */
async function generateSprintLeadershipAsks(intelligence) {
  const messages = [
    { role: 'system', content: SPRINT_LEADERSHIP_ASKS_SYSTEM_PROMPT },
    { role: 'user', content: buildSprintLeadershipAsksPrompt(intelligence) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const asks = parseSprintLeadershipAsks(text);
  if (!asks.length) {
    throw new Error('NAI returned no parseable sprint leadership asks');
  }
  return asks;
}

// ── SoS by Leader — overall + leader×release briefs ──────────────────────────

const SOS_OVERALL_SYSTEM_PROMPT = `You are a senior TPM writing a cross-release Scrum-of-Scrums overall brief for engineering leadership. Skim time: under 30 seconds.

OUTPUT FORMAT (exact order; omit empty sections):

## Overall SoS

🔴 TLDR: …  OR  🟡 TLDR: …  OR  🟢 TLDR: …
(Use EXACTLY one emoji before TLDR.)
1–2 sentences: org-wide health across the listed releases.

📋 Key Risks:
• ≤4 bullets. Cite counts/keys from the packet only. Name ticket keys only from VALID TICKET KEYS.

✅ Next Owner Actions:
• ≤3 bullets. Format: <role> — <specific ask>. No "monitor".

RULES:
- Under 200 words.
- Use ONLY numbers and keys in the user message. Never invent tickets, owners, or dates.
- Prefer P0/must-fix, Red RAG concentrations, and stale/NotSet hygiene over volume narration.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key, confirm it appears verbatim in VALID TICKET KEYS.`;

const SOS_LEADER_RELEASE_SYSTEM_PROMPT = `You are a senior TPM writing a leader-scoped Scrum-of-Scrums brief for one eng leader and one release. Audience: that leader + Portfolio Manager. Skim time: under 20 seconds.

This is NOT a full release-health briefing and NOT the three-tier FEAT/Standalone/Direct split. Focus on this leader's Feature/Initiative slice of the release.

OUTPUT FORMAT (exact order; omit empty sections):

## <LEADER_NAME> — <RELEASE>

🔴 TLDR: …  OR  🟡 TLDR: …  OR  🟢 TLDR: …
(Use EXACTLY one emoji before TLDR.)
1–2 sentences on this leader's slice.

⚠️ Call-outs:
• Only when the packet has material hygiene (NotSet Risk Indicator, stale status ≥14d). Cite keys from VALID TICKET KEYS.

📋 Key Risks:
• ≤3 bullets grounded in the packet.

✅ Next Owner Actions:
• ≤2 bullets. Prefer Team Manager / FEAT Manager / assignees named in the packet. No "monitor".

RULES:
- Under 160 words.
- Use ONLY data in the packet. Never invent tickets.
- If itemCount is 0: output only the ## heading and "No Feature/Initiative items for this leader in this release."

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key, confirm it appears verbatim in VALID TICKET KEYS.`;

function buildSosOverallPrompt(payload) {
  const releases = Array.isArray(payload?.releases) ? payload.releases : [];
  const keys = Array.isArray(payload?.validKeys) ? payload.validKeys : [];
  const today = new Date().toISOString().slice(0, 10);
  const releaseLines = releases.map((r) => {
    const rag = r.ragCounts || {};
    const cat = r.categoryCounts || {};
    return (
      `  - ${r.version}: items=${r.itemCount ?? 0}` +
      ` RAG R/Y/G/NS=${rag.Red ?? 0}/${rag.Yellow ?? 0}/${rag.Green ?? 0}/${rag.NotSet ?? 0}` +
      ` categories FEAT/Standalone/Direct=${cat.feat ?? 0}/${cat.standalone ?? 0}/${cat.direct ?? 0}` +
      (r.gateDates?.cgDate ? ` CG=${r.gateDates.cgDate}` : '') +
      (r.gateDates?.pgDate ? ` PG=${r.gateDates.pgDate}` : '')
    );
  });
  return [
    `TODAY: ${today}`,
    formatValidKeysBlock(keys),
    '',
    'RELEASES:',
    releaseLines.length ? releaseLines.join('\n') : '  (none)',
    '',
    `HYGIENE: staleStatusUpdates=${payload?.staleCount ?? 0} riskNotSet=${payload?.notSetCount ?? 0}`,
    `OPEN_P0=${payload?.p0Count ?? 0} OPEN_MUSTFIX=${payload?.mustFixCount ?? 0}`,
    '',
    'When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.',
  ].join('\n');
}

function buildSosLeaderReleasePrompt(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const keys = Array.isArray(payload?.validKeys) && payload.validKeys.length
    ? payload.validKeys
    : items.map((i) => i.key).filter(Boolean);
  const rag = payload?.ragCounts || {};
  const today = new Date().toISOString().slice(0, 10);
  const itemLines = items.slice(0, 40).map((i) => (
    `  - ${i.key}: [${i.rag || 'NotSet'}] ${i.summary || ''} | status=${i.status || '—'}`
  ));
  return [
    `TODAY: ${today}`,
    `LEADER_NAME: ${payload?.leaderName || 'Leader'}`,
    `LEADER_ID: ${payload?.leaderId || '—'}`,
    `RELEASE: ${payload?.release || '—'}`,
    formatValidKeysBlock(keys),
    '',
    `ITEM_COUNT: ${payload?.itemCount ?? items.length}`,
    `RAG: Red=${rag.Red ?? 0} Yellow=${rag.Yellow ?? 0} Green=${rag.Green ?? 0} NotSet=${rag.NotSet ?? 0}`,
    `GATE_DATES: CG=${payload?.gateDates?.cgDate || '—'} PG=${payload?.gateDates?.pgDate || '—'}`,
    `STALE_STATUS (≥14d): ${payload?.staleCount ?? 0}`,
    `RISK_NOT_SET: ${payload?.notSetCount ?? 0}`,
    '',
    'ITEMS:',
    itemLines.length ? itemLines.join('\n') : '  (none)',
    '',
    'When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.',
  ].join('\n');
}

async function generateSosOverallSummary(payload) {
  const releases = Array.isArray(payload?.releases) ? payload.releases : [];
  if (!releases.length) {
    return '## Overall SoS\n\nNo active releases to summarise.';
  }
  const messages = [
    { role: 'system', content: SOS_OVERALL_SYSTEM_PROMPT },
    { role: 'user', content: buildSosOverallPrompt(payload) },
  ];
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty SoS overall summary after trim');
  return trimmed;
}

async function generateSosLeaderReleaseSummary(payload) {
  if (!payload?.release) {
    throw new Error('release is required for SoS leader-release summary');
  }
  const itemCount = Number(payload.itemCount) || (payload.items || []).length || 0;
  if (itemCount === 0) {
    const name = payload.leaderName || 'Leader';
    return `## ${name} — ${payload.release}\n\nNo Feature/Initiative items for this leader in this release.`;
  }
  const messages = [
    { role: 'system', content: SOS_LEADER_RELEASE_SYSTEM_PROMPT },
    { role: 'user', content: buildSosLeaderReleasePrompt(payload) },
  ];
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty SoS leader-release summary after trim');
  return trimmed;
}

// ── OnCall ops briefing (portfolio + per-stack) ───────────────────────────────

const ONCALL_SUMMARY_SYSTEM_PROMPT = `You are a senior Ops TPM writing an OnCall portfolio briefing. Domain model:
  OnCall = customer hit an issue (seed)
  TechHelp (TH) = workaround / guidance we provided
  Eng fix = code-change ticket linked from the OnCall (any eng project — not a fixed list)
  TechPubs = documentation outcome when an OnCall becomes a docs ticket — KEEP and analyse (not noise)
  SR / knowledge = self-help / knowledge bytes — NOT eng remediation; mention only as self-help signal

OUTCOME TAXONOMY (classify stacks into these — best effort from links + comments):
  1. Customer environment — customer-side config/ops; not an NDB eng miss
  2. Documentation miss — docs/procedure gap → TechPubs
  3. Known issue / knowledge byte — already understood → SR self-help
  4. Genuine engineering miss — real product defect → eng ticket; ALWAYS ask why internal tests (smokes / system test / precommit) did not catch it

Focus on timelines, status movement, time-in-status (dwell), remediation path (TechHelp and/or eng/TechPubs), TechHelp nature, and the four outcome categories.

OUTPUT FORMAT (strict — five sections):

## OnCall Health: <GREEN|YELLOW|RED>
Use COMPUTED_ONCALL_HEALTH and COMPUTED_ONCALL_HEALTH_REASON from the user prompt. Do not re-derive or override them. One paragraph, 3–5 sentences: interrupt pressure, remediation coverage, customer wait risk.

## Interrupt / KTLO Load
Themes from STACK BLURBS and comments. Who is getting hit (assignee mix). WoW created/closed meaning. Cite keys only from VALID TICKET KEYS.

## TechHelp Nature (insights)
Analyse the TH tickets we filed: recurring themes (provisioning, patch, TM, networking, etc.), issue-type mix, stuck statuses (Waiting on Engineering / SRE / customer), workaround-vs-escalation pattern. What does the TH portfolio say about product gaps or runbook debt? Cite only VALID TICKET KEYS.

## Outcomes by category
Bucket notable stacks into: customer environment | documentation miss (TechPubs) | known issue (SR) | genuine engineering miss. For each eng miss, one line on the test-gap question (why didn't internal tests catch it?). Do not treat SR as eng.

## This Week's Chase List
Up to 5 numbered asks. Format: "N. Ask <owner or role> to <action> on <KEY> by <timeframe>." Prioritise open P0, aged dwell, missing remediation path, and eng-miss test-gap follow-ups. No generic "monitor".

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key, confirm it appears verbatim in VALID TICKET KEYS.

Never fabricate owners or dates not in the packet. Under 550 words total.`;

function buildOncallSummaryPrompt(intelligence) {
  const validKeys = intelligence.validKeys || [];
  const validBlock = validKeys.length
    ? validKeys.map((k, i) => `  ${i + 1}. ${k}`).join('\n')
    : '  (none)';

  const hero = intelligence.hero || {};
  const paths = intelligence.paths || {};
  const cell = (c) => (c && typeof c === 'object' ? c.count : c) ?? 0;

  const stackLines = (intelligence.stacks || [])
    .map((s) => {
      const dwell = s.dwell?.currentDwellDays != null
        ? `${s.dwell.currentDwellDays}d in ${s.status}`
        : s.status;
      const th = (s.techHelp || []).map((t) => `${t.key}(${t.status})`).join(', ') || 'none';
      const pubs = (s.techPubs || []).map((t) => `${t.key}(${t.status})`).join(', ') || 'none';
      const eng = (s.engFixes || [])
        .filter((e) => e.role !== 'techpubs')
        .map((e) => `${e.key}(${e.status})`)
        .join(', ') || 'none';
      const know = (s.knowledge || []).map((t) => t.key).join(', ') || 'none';
      const comment = s.comments?.[0]
        ? `comment(${s.comments[0].ageDays}d): ${String(s.comments[0].body || '').slice(0, 160)}`
        : 'no recent comment';
      return `- ${s.key} | ${s.priority || '?'} | ${dwell} | assignee=${s.assignee || '?'} | TechHelp=[${th}] | eng=[${eng}] | TechPubs=[${pubs}] | SR/knowledge=[${know}] | ${comment}\n  BLURB: ${s.blurb || ''}`;
    })
    .join('\n');

  return `COMPUTED_ONCALL_HEALTH: ${intelligence.health?.verdict || intelligence.rag?.level || 'YELLOW'}
COMPUTED_ONCALL_HEALTH_REASON: ${intelligence.health?.reason || intelligence.rag?.why || ''}

HERO COUNTS:
  open=${cell(hero.open)} agedOpen=${cell(hero.agedOpen)} p0Open=${cell(hero.p0Open)} p1Open=${cell(hero.p1Open)}
  created7d=${cell(hero.created7d)} closed7d=${cell(hero.closed7d)}
  createdWowPct=${hero.createdWow?.pct ?? 'n/a'} closedWowPct=${hero.closedWow?.pct ?? 'n/a'}

REMEDIATION PATHS (open OnCalls):
  withTechHelp=${cell(paths.withTechHelp)} withoutTechHelp=${cell(paths.withoutTechHelp)}
  withEngOrTechPubs=${cell(paths.withEng)} withoutEngOrTechPubs=${cell(paths.withoutEng)}
  withTechPubs=${cell(paths.withTechPubs)} withKnowledgeSR=${cell(paths.withKnowledge)}
  linkedDownstream=${cell(paths.linkedOut)}
  withoutRemediation=${cell(paths.withoutRemediation)}
${
  paths.sample?.capped
    ? `PATH_SAMPLE: path/gap counts above are from ${paths.sample.openFetched ?? paths.sample.fetched} of ${paths.sample.openTotal ?? paths.sample.closedTotal} open OnCalls (Pulse open=${cell(hero.open)} is the full count). Do not imply path counts cover the full open universe.\n`
    : ''
}NOTE: SR = self-help knowledge bytes (not eng). TechPubs = docs outcomes (analyse). linkedDownstream = issueFunction in linkedIssuesOf(<OnCalls KPI baseQuery>) — all statuses.

ASSIGNEE MIX (top): ${(intelligence.assigneeMix || []).map((a) => `${a.name}:${a.count}`).join(', ') || 'n/a'}
PRIORITY MIX (top): ${(intelligence.priorityMix || []).map((a) => `${a.name}:${a.count}`).join(', ') || 'n/a'}

VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):
${validBlock}

STACK BLURBS (top seeds — analyse TechHelp nature + TechPubs outcomes):
${stackLines || '  (none)'}

When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

async function generateOncallSummary(intelligence) {
  if (!intelligence) throw new Error('intelligence is required for OnCall summary');
  const openCount = intelligence.hero?.open?.count ?? 0;
  if (openCount === 0 && !(intelligence.stacks || []).length) {
    return `## OnCall Health: GREEN\n\nNo open OnCall tickets in scope. Interrupt load is quiet.\n\n## Interrupt / KTLO Load\n\n*No open OnCalls.*\n\n## TechHelp Nature (insights)\n\n*No open TechHelp stacks in scope.*\n\n## Outcomes by category\n\n*None in current open set.*\n\n## This Week's Chase List\n\n1. Keep the weekly OnCall pulse — no chase items this cycle.`;
  }
  const messages = [
    { role: 'system', content: ONCALL_SUMMARY_SYSTEM_PROMPT },
    { role: 'user', content: buildOncallSummaryPrompt(intelligence) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output
  // (finish_reason=length with no visible content). Same pattern as generateExecSummary.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty OnCall summary after trim');
  return trimmed;
}

// ── Page briefing (What ails the team): facet → stitch → optional compress ───

const PAGE_BRIEFING_FACET_SYSTEM_PROMPT = `You are a senior TPM writing ONE facet of an executive "what ails the team" brief for a VP / team-exec reader. They skim in seconds.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS in the user message.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.

OUTPUT (exact):
## Facet: <FACET_TITLE>
RAG: RED|YELLOW|GREEN
• ≤4 bullets. Plain English. Name owners when present. Cite keys only from VALID TICKET KEYS.
• No JQL. No JSON. No scoring commentary.
`;

const PAGE_BRIEFING_STITCH_SYSTEM_PROMPT = `You are a senior TPM stitching facet briefs into ONE executive "what ails the team" story for a VP / team-exec.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS.
- NEVER invent keys. If unsure, omit.

OUTPUT (exact order):
## What ails the team: <RED|YELLOW|GREEN>
<1–2 sentence TLDR — verdict first, dominant ailment second>

## Where it hurts
• ≤4 bullets — the material risks only

## Chase this week
• ≤3 bullets — named owner + concrete ask when known

Rules: no JQL, no dump of every facet, no triple RAG chrome language, no fabricated keys.
`;

const PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT = `Compress the executive briefing for a VP skim (≤10 seconds). Keep the same three sections and RAG verdict. Drop secondary detail.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS in the user message.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key, confirm it appears verbatim in VALID TICKET KEYS.

OUTPUT (exact order):
## What ails the team: <RED|YELLOW|GREEN>
<1 sentence TLDR>

## Where it hurts
• ≤3 bullets

## Chase this week
• ≤2 bullets
`;

function formatValidKeysBlock(keys) {
  const list = [...new Set((keys || []).filter(Boolean))];
  if (!list.length) {
    return 'VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n  (none — do not cite any ticket keys)';
  }
  return `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n${list
    .map((k, i) => `  ${i + 1}. ${k}`)
    .join('\n')}`;
}

function buildPageFacetPrompt(facet) {
  const keysBlock = formatValidKeysBlock(facet.validKeys);
  return `${keysBlock}

SURFACE: ${facet.surface || 'unknown'}
FACET_ID: ${facet.id}
FACET_TITLE: ${facet.title}
CONTEXT_LABEL: ${facet.contextLabel || ''}

FACET_DATA (ground truth — reason only from this + VALID TICKET KEYS):
${typeof facet.data === 'string' ? facet.data : JSON.stringify(facet.data, null, 2)}

Write the facet brief now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

function buildPageStitchPrompt({ contextLabel, surface, facetBriefs, validKeys }) {
  const keysBlock = formatValidKeysBlock(validKeys);
  const facetsBlock = (facetBriefs || [])
    .map((f, i) => `--- FACET ${i + 1}: ${f.title || f.id} ---\n${f.text}`)
    .join('\n\n');
  return `${keysBlock}

SURFACE: ${surface}
CONTEXT: ${contextLabel || ''}

FACET BRIEFS TO STITCH:
${facetsBlock}

Write the stitched executive story now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

async function generatePageFacetBrief(facet) {
  if (!facet?.title || !facet?.data) {
    throw new Error('facet.title and facet.data are required');
  }
  const messages = [
    { role: 'system', content: PAGE_BRIEFING_FACET_SYSTEM_PROMPT },
    { role: 'user', content: buildPageFacetPrompt(facet) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error(`NAI returned empty facet brief for ${facet.id}`);
  return trimmed;
}

async function generatePageStitchBrief({ contextLabel, surface, facetBriefs, validKeys }) {
  const messages = [
    { role: 'system', content: PAGE_BRIEFING_STITCH_SYSTEM_PROMPT },
    { role: 'user', content: buildPageStitchPrompt({ contextLabel, surface, facetBriefs, validKeys }) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned empty stitch brief');
  return trimmed;
}

async function generatePageCompressBrief(story, validKeys = []) {
  if (!story) throw new Error('story is required for compress');
  const keysBlock = formatValidKeysBlock(validKeys);
  const messages = [
    { role: 'system', content: PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `${keysBlock}\n\nCompress this briefing. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.\n\n${story}`,
    },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.2 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned empty compressed brief');
  return trimmed;
}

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

const CFDCFI_CONCERN_SYSTEM_PROMPT = `You are a senior TPM writing a fused CFD/CFI concern for a VP. Output MUST be labeled with exactly three sections. Use ticket content — status alone is not insight.

Input: TIMEFRAME, COMPUTED_RAG + REASON (use verbatim — never re-derive), HERO, HEALTH, BREAKDOWNS (by-component, by-fixVersion, age buckets, test-escape, linkage), BOOMERANG (rate + by-component + by-release), STACK SAMPLE (summary + Test Escape + Root Cause).

RAG: Use COMPUTED_RAG + COMPUTED_RAG_REASON verbatim — do not re-derive. Start Quantitative with "<RAG word> — " + COMPUTED_RAG_REASON.

Output format (exact headings, keep order):
Quantitative: 1 paragraph 40-45 words — counts only: open, aged>Xd, closedInWindow, MTTR median/p90, throughput/net, agedShare%, boomerang rate. Plain English.

Qualitative: 1 paragraph 45-50 words — what do counts mean? 40% aged + MTTR 12d = stalling? Boomerang rate signals deferred quality? Reading content, not labels.

Hotspot: 1 paragraph 50-60 words — thematic hotspot from STACK SAMPLE + componentMix top2 (not status). Tie age/test-escape/TH linkage patterns to that theme.

Then 2-line chase: "Ask <owner> to <action> on <KEY> by <timeframe>." Copy keys verbatim — never invent.`;

const CFDCFI_SLICE_SYSTEM_PROMPT = `You are a TPM writing a 2-line drawer slice for one CFD/CFI view (by-component, by-release, age bucket, test-escape, TH linkage, boomerang). Input gives slice keys, timeframe, breakdown context. Output exactly 2 lines: line 1 = why stuck in this view (age/test-escape/boomerang context), line 2 = "Ask <owner> to <action> on <keys> by <timeframe>" with concrete next step. Keep each line under 180 characters. Copy ticket keys verbatim — never invent.`;

function buildCfdcfiConcernPrompt(intelligence) {
  const i = intelligence || {};
  const tf = i.timeframe || '7d';
  const hero = i.hero || {};
  const health = i.health || {};
  const rag = i.rag || {};
  const breakdowns = i.breakdowns || {};
  const boomerang = i.boomerang || {};
  const topComponents = i.componentMix || [];
  const top2 = (topComponents || []).slice(0, 2).map((c) => `${c.name} (${c.count})`).join(' + ') || 'no component hotspot';
  const validKeys = Array.isArray(i.validKeys) ? i.validKeys : (Array.isArray(i.gapMeta?.boomerangKeys) ? i.gapMeta.boomerangKeys.slice(0, 20) : (Array.isArray(i.openTickets) ? i.openTickets.slice(0, 8).map((t) => t.key) : []));
  const validBlock = validKeys.length ? `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n${validKeys.map((k, idx) => `  ${idx + 1}. ${k}`).join('\n')}` : 'VALID TICKET KEYS: none provided (do not fabricate ticket keys)';
  const heroLine = `HERO: open=${hero.open?.count ?? 0} aged>${i.agedOpenDays || 14}d=${hero.agedOpen?.count ?? 0} p0Open=${hero.p0Open?.count ?? 0} p1Open=${hero.p1Open?.count ?? 0} closedInWindow=${hero.closedInWindow?.count ?? 0} timeframe=${tf}`;
  const healthLine = `HEALTH: mttrMedian=${health.mttrMedian ?? '—'}d p90=${health.p90 ?? '—'}d throughput=${health.throughput ?? 0} net=${health.net ?? 0} agedShare=${health.agedShare ?? '—'}%`;
  const bdLine = `BREAKDOWNS: byComponent top2=${top2} ageBuckets=${JSON.stringify(breakdowns.ageBuckets || {})} testEscape=${JSON.stringify((breakdowns.testEscape || []).slice(0, 3))} linkage TH=${breakdowns.linkage?.thLinked ?? 0} TechPubs=${breakdowns.linkage?.techPubsLinked ?? 0}`;
  const boomLine = `BOOMERANG: rate=${boomerang.rate ?? 0}% deferredTotal=${boomerang.deferredTotal ?? 0} byComponent=${JSON.stringify((boomerang.byComponent || []).slice(0, 2))}`;
  const stacks = Array.isArray(i.stacksPreview) ? i.stacksPreview : Array.isArray(i.openTickets) ? i.openTickets : [];
  const blurbLines = stacks.slice(0, 5).map((s) => {
    const cf = s.cfdcfiFields || {};
    const bits = [`${s.key}: ${String(s.summary || '').slice(0, 120)} [${s.status || '?'} ${s.ageDays ?? '?'}d]`];
    if (cf.testEscape) bits.push(`TestEscape:${cf.testEscape}`);
    if (cf.rootCause) bits.push(`RootCause:${String(cf.rootCause).slice(0, 180).replace(/\n/g, ' ')}`);
    return `- ${bits.join(' | ')}`;
  }).join('\n');
  const stackBlock = blurbLines ? `STACK SAMPLE (top 5 — use for hotspot themes):\n${blurbLines}` : '';
  const ragLine = `COMPUTED_RAG: ${rag.level || 'YELLOW'}\nCOMPUTED_RAG_REASON: ${rag.why || ''}`;
  return `${ragLine}\nTIMEFRAME: ${tf}\n${heroLine}\n${healthLine}\n${bdLine}\n${boomLine}\n\n${stackBlock ? stackBlock + '\n\n' : ''}${validBlock}\n\nWrite the concern now with exactly the headings Quantitative: then Qualitative: then Hotspot: then 2-line chase. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

function buildCfdcfiSlicePrompt(slice) {
  const s = slice || {};
  const view = s.view || s.slice || 'component';
  const tf = s.timeframe || '7d';
  const keys = Array.isArray(s.keys) ? s.keys : (Array.isArray(s.validKeys) ? s.validKeys : []);
  const validBlock = keys.length ? `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n${keys.map((k, idx) => `  ${idx + 1}. ${k}`).join('\n')}` : 'VALID TICKET KEYS: none provided (do not fabricate ticket keys)';
  return `TIMEFRAME: ${tf}\nVIEW: ${view}\nKEYS: ${keys.join(', ') || 'none'}\nMETA: ${JSON.stringify(s.meta || {})}\n\n${validBlock}\n\nWrite the 2-liner for this slice now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

async function generateCfdcfiConcern(intelligence) {
  if (!intelligence) throw new Error('intelligence is required for CFD/CFI concern');
  const messages = [{ role: 'system', content: CFDCFI_CONCERN_SYSTEM_PROMPT }, { role: 'user', content: buildCfdcfiConcernPrompt(intelligence) }];
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty CFD/CFI concern after trim');
  return trimmed;
}

async function generateCfdcfiSlice(slice) {
  if (!slice) throw new Error('slice is required for CFD/CFI slice');
  const messages = [{ role: 'system', content: CFDCFI_SLICE_SYSTEM_PROMPT }, { role: 'user', content: buildCfdcfiSlicePrompt(slice) }];
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned an empty CFD/CFI slice after trim');
  return trimmed;
}

module.exports = {
  chatCompletion,
  generateExecSummary,
  generateReleaseSummary,
  generateProjectAssessments,
  buildProjectAssessmentPrompt,
  parseProjectAssessments,
  generateReleaseAnnouncement,
  generateSosTierSummary,
  generateSosOverallSummary,
  generateSosLeaderReleaseSummary,
  generateSprintLeadershipAsks,
  generateOncallSummary,
  generatePageFacetBrief,
  generatePageStitchBrief,
  generatePageCompressBrief,
  generateOncallConcern,
  generateOncallSlice,
  generateCfdcfiConcern,
  generateCfdcfiSlice,
  buildCfdcfiConcernPrompt,
  buildCfdcfiSlicePrompt,
  EXEC_SUMMARY_SYSTEM_PROMPT,
  RELEASE_SUMMARY_SYSTEM_PROMPT,
  PROJECT_ASSESSMENT_SYSTEM_PROMPT,
  RELEASE_ANNOUNCEMENT_SYSTEM_PROMPT,
  SOS_TIER_SYSTEM_PROMPT,
  SOS_OVERALL_SYSTEM_PROMPT,
  SOS_LEADER_RELEASE_SYSTEM_PROMPT,
  SPRINT_LEADERSHIP_ASKS_SYSTEM_PROMPT,
  ONCALL_SUMMARY_SYSTEM_PROMPT,
  PAGE_BRIEFING_FACET_SYSTEM_PROMPT,
  PAGE_BRIEFING_STITCH_SYSTEM_PROMPT,
  PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT,
  ONCALL_CONCERN_SYSTEM_PROMPT,
  ONCALL_SLICE_SYSTEM_PROMPT,
  CFDCFI_CONCERN_SYSTEM_PROMPT,
  CFDCFI_SLICE_SYSTEM_PROMPT,
  // Exposed for testing
  _internals: {
    buildUserPrompt,
    buildTicketContext,
    buildGateGapsLine,
    buildReleaseContextBlock,
    buildReleaseSummaryPrompt,
    buildSchedulePressureBlock,
    buildProjectAssessmentPrompt,
    parseProjectAssessments,
    buildSosTierPrompt,
    buildSosOverallPrompt,
    buildSosLeaderReleasePrompt,
    buildSprintLeadershipAsksPrompt,
    buildOncallSummaryPrompt,
    buildReleaseAnnouncementPrompt,
    parseSprintLeadershipAsks,
    extractKeysFromItems,
    collectCalloutKeys,
    formatCalloutsBlock,
    TIER_LABELS,
    buildOncallConcernPrompt,
    buildOncallSlicePrompt,
    buildCfdcfiConcernPrompt,
    buildCfdcfiSlicePrompt,
  },
};
