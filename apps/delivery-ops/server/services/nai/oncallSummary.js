const { chatCompletion } = require('./chat');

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

module.exports = {
  ONCALL_SUMMARY_SYSTEM_PROMPT,
  buildOncallSummaryPrompt,
  generateOncallSummary,
};
