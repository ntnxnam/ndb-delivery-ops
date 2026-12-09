# Lighthouse §6 — Per-Project AI Assessment — Design Doc

**Status:** design only, no code changes  
**Scope:** Project Status (`/project-status`) — per-project row assessment (1–2 sentences normally)  
**Author:** subagent design pass — 2026-12-09  
**Precedents inspected:** `agent-pack/lighthouse/prompts/production/release-health-briefing.md`, `agent-pack/lighthouse/prompts/production/feature-exec-summary.md`, `agent-pack/lighthouse/rules/release-gate-aware-reasoning.mdc`, `apps/delivery-ops/server/services/naiService.js` (`RELEASE_SUMMARY_SYSTEM_PROMPT` + `EXEC_SUMMARY_SYSTEM_PROMPT` + `build*Prompt` helpers), `shared/src/services/releaseIntelligence.ts`, `shared/src/services/riskIndicator.ts`, `shared/src/services/releaseDatasetService.ts` (`ProcessedTicket` + `GateDateHistory`), `apps/delivery-ops/server/routes/ai.js`

---

## 1. Requirement restatement (Lighthouse spec §6)

Per-project, **evidence-based** AI assessment rendered inline in the Project Status table (e.g. tooltip / expandable cell / right-rail). Norm is **1–2 sentences**; longer only when a discrepancy must be named explicitly.

Inputs (all-or-nothing not assumed — see §4 insufficient-data rule):

| # | Input | Canonical source | Notes |
|---|-------|------------------|-------|
| 1 | **Project identity / summary** | `ProcessedTicket['Issue Key']`, `Summary`, `Issue Type`, `Priority`, `Assignee`, `TPM Owner`, `Fix Version` | Reuse Project Status shared fields verbatim; summary truncated 120 chars for prompt budget |
| 2 | **Reported status** | `Risk Indicator` (customfield_23560), `Status`, `Status Category`, `Components` (bucket tag) | The team's own attestation. Never overwritten by AI. |
| 3 | **Remaining gates + dates + sequencing + proximity/overdue** | `CC Date` (11067), `CG Date` (35863), `PG Date` (35864), `Due Date` (Epic), plus release-level gate timeline (`useGateTimeline` / `ganttConfig` / `releaseVersionsEmailConfig`) + `deriveSignals` latestPassedMarker logic | Sequencing check: EC→CC→CG→PG→GA; `nextGate` + `daysUntil` + `overshootMarker` + `overdueDays`; flag mis-ordered dates as data-quality, not health |
| 4 | **Gate movements (count / net / absolute)** | `Gate Date History` (changelog-derived per gate: `{value, changedAt}[]`) → derived `count`, `netDays = current - firstSet`, `absoluteDays = sum(abs(delta))`, `lastMoveAt` | Reuse `client/src/utils/dateHistoryDisplay.js` / `shared/src/services/releaseDatasetSync.ts:enrichGateDateHistory` |
| 5 | **Outstanding count + breakdown** | Child aggregation via `Portfolio Parent Key` (20363) + `Epic Link Key` (10361) + `parent` over the release dataset; breakdown by `Status Category` (To Do / In Progress / Done) and by `IssueGroup` / `Work Type` (`top_level_projects` is the project itself) | Truly-open vs `Resolved` awaiting QA (`isDoneResolution` / `statusCategory Done` exclusion per gate-aware-reasoning.mdc) |
| 6 | **Calculated risk indicator** | `shared/src/services/riskIndicator.ts:computeReleaseHealthVerdict` adapted to per-project scope (see §3) + `classifyRiskIndicator` for reported bucket; self-reported counts secondary | Deterministic; LLM must cite, not re-derive |
| 7 | **RA / PTG / SU** | `Risk Assessment` (47780), `Path to Green` (55664), `Status Update` (23073) + `Status Update Date` (45660), `Executive Status Update` (38460) | ADF → plain text via `extractAdfText`; `hasNarrative` check before flagging missing RA/PTG |
| 8 | **Data freshness** | `Updated Date`, `Status Update Date`, `Gate Date History[].changedAt`, `generatedAt` / `snapshotMeta.generatedAt`, `checkpointHistory` recency | Stale = signal (`≥14d` status update → `dark` bucket) |

Hard constraints:

- **Three-way distinction:** `reported status` (team) vs `calculated risk` (deterministic) vs `AI assessment` (narrative). AI never overwrites reported status in JIRA or in the table's RAG chip; it only adds a sibling `assessment` field.
- **Discrepancy detection required:** Green reported despite slips; overdue gate without risk bump; missing credible PTG when Yellow/Red; Yellow/Red without RA; stale SU (>14d) with no comment activity explaining the slip.
- **No invention:** No risks/owners/dates not present in inputs. No gate dates when `ganttConfig` absent. Copy ticket keys verbatim.
- **Insufficient data acknowledged:** If gates/history/outstanding missing, say so in one clause (e.g. "Insufficient gate data to assess sequencing.") rather than hallucinating.

Existing inference to build on (not replace):

- `release-health-briefing.md` → release-level 3-section briefing (health + blockers + 7-day asks) — `RELEASE_SUMMARY_SYSTEM_PROMPT` / `generateReleaseSummary`.
- `releaseIntelligence.ts` → buckets (`clear` / `gate-lagging` / `compliance` / `blocked` / `dark` / `watching`), `health` verdict, `buildFeatureRecord` / `assembleReleaseIntelligence`.

---

## 2. Inspection: existing AI prompt structure

### 2.1 `naiService.js` pattern (both prompts)

Both `EXEC_SUMMARY_SYSTEM_PROMPT` (per-feature, 4 blocks: Date/TLDR/Situation/Asks) and `RELEASE_SUMMARY_SYSTEM_PROMPT` (release-level, 3 sections) share:

- **System prompt = portable canonical** (`agent-pack/lighthouse/prompts/production/*.md` is source; `naiService.js` constant must stay in sync — `loadAgentPack().prompts` future).
- **User prompt = deterministic packet** built by `build*Prompt(intelligence|signals, narrative, rawText)`:
  - `TODAY` / `RELEASE` / header lines with humanized `daysToPg`
  - `COMPUTED_RELEASE_HEALTH` + `COMPUTED_RELEASE_HEALTH_REASON` — LLM must copy, not re-derive (RAG Verdict Rule)
  - `VALID TICKET KEYS` union — ticket-key integrity gate (`ai-ticket-key-integrity.mdc`)
  - `PHASE DISTRIBUTION` / `PHASE_FOCUS|IGNORE|TEAM_NA` (per-feature)
  - `OPEN P0 BLOCKERS` / `OPEN MUST-FIX TICKETS` (release-level) or `TICKET CONTEXT` with `I WAIT ON THEM` / `THEY WAIT ON ME` + `COMPLIANCE TICKETS` + `OUTSTANDING SUBTASKS` + `RECENT COMMENTS` (per-feature)
  - `SCHEDULE PRESSURE` block (`ecDate→gaDate windowDays/elapsedDays/elapsedPct` vs outstanding%)
  - `FEATURE BUCKETS` primary signal (grounded in release calendar dates)
  - Closing reminder + format lock
- **Low-level call:** `chatCompletion(messages, {temperature, maxTokens: NAI_MAX_TOKENS})` via `shared/connectors/aiConnector.ts` (`shared.chatCompletion`).  `EXEC_SUMMARY` T=0.3, `RELEASE_SUMMARY` T=0.25. Reasoning models need uncapped tokens (empty output was reasoning-exhaustion, not content length).
- **Ticket-key integrity:** every `-[KEY] summary` must cite a key from `VALID TICKET KEYS`; keys character-for-character; no generation.

`gate-aware-reasoning.mdc` adds deterministic signals the LLM must not re-derive:
`CC_DATE_MISSING` / `CC_AFTER_GATE` (+N days vs CCM binding gate) / `CAPACITY_INFEASIBLE` (SP vs runway) / `NO_CHILD_TICKETS`; plus dense Yellow/Red why ordering (child count → date slips → narrative gaps → QI post-CG), `isDoneCategory` Done exclusion, and maintenance/patch gate models.

### 2.2 `releaseIntelligence.ts` pattern

Pure SoT (D41): `classifyFeature(signals) → FeatureBucket[]` (MISSED_GATE → gate-lagging; compliance gaps; P0/P1 blocker; dark ≥14d; overshoot markers), `buildFeatureRecord(item, signals) → FeatureRecord` (key/summary/status/jiraRisk/RA/PTG/phase/phaseRationale/latestPassedMarker/criticalRisks/assignee/tpmOwner/statusUpdateAgeDays/dates.buckets), `assembleReleaseIntelligence({version, featureRecords, p0Bugs, mustFixTickets, dateMetrics}) → ReleaseIntelligence` (buckets, phaseDist, selfReportedRisk, `computeReleaseHealthVerdict` with 6-rule table: P0 → RED, mustFix+≤14d→PG → RED, gateLagging>2 → RED, mustFix → YELLOW, gateLagging/dark>20%/compliance/pathGaps → YELLOW, else GREEN).

Per-project assessment should **reuse, not duplicate** these primitives.

---

## 3. Structured assessment input shape

### 3.1 Design goals

- Reuse `ProcessedTicket` field names exactly (see `releaseDatasetService.ts:ProcessedTicket` — 56 columns) so no translation layer.
- Extend with derived per-project rollups that are cheap to compute in shared (no extra JIRA calls in the hot path beyond what Project Status already fetches: release-items + checkpointHistory + gateTimeline + per-release bundle for outstanding breakdown).
- Keep shape serializable and prompt-budget-friendly (~1.5–2k tokens per project after JSON stringify, before LLM).

### 3.2 Proposed TypeScript interfaces (lives in `shared/`)

```ts
// ── shared/src/services/projectAssessment.ts (new) ───────────────────────

/** One gate with calendar math and sequencing validation. */
export interface ProjectGateAssessment {
  /** Gate kind — release-level canonical names. */
  name: 'CC' | 'CG' | 'PG' | 'GA' | 'EC' | ' Due'; // 'Due' only for Epic-type projects via duedate
  /** The date on the project ticket itself (CC/CG/PG) or on the timeline (GA/EC). Null when not set. */
  value: string | null; // YYYY-MM-DD
  /** Release-level binding gate date for this gate (from ganttConfig / releaseVersionsEmailConfig). Null when timeline absent. */
  releaseBindingDate: string | null; // YYYY-MM-DD
  /** Human label of the binding gate (e.g. "Commit Gate 2"). Null when not a binding gate. */
  releaseBindingLabel: string | null;
  /** Calendar proximity: days from today (negative = overdue). Null when value missing. */
  daysFromToday: number | null;
  /** Overdue days vs binding gate (positive = project date slips past gate). Null when either side missing. */
  overshootDays: number | null;
  /** Whether this gate is overdue and not cleared (status/phase has not reached expected clearance). */
  isOverdue: boolean;
  /** Sequencing: true if this gate's date is after the previous gate's date (or nulls ignored). */
  sequencingOk: boolean;
  /** Sequencing detail when not ok (e.g. "CG 2026-07-01 before CC 2026-07-15"). */
  sequencingNote?: string;
}

/** Slip trail for one gate — derived from Gate Date History. */
export interface ProjectGateMovement {
  gate: 'CC' | 'CG' | 'PG';
  /** Number of times the gate field was set/changed (length of GateDateHistory[gate], excluding initial null→first). */
  count: number;
  /** Net calendar drift: current - firstEverSet in days (negative = moved earlier, 0 = reverted). */
  netDays: number | null;
  /** Sum of absolute deltas across the trail — "churn". */
  absoluteDays: number | null;
  /** When the most recent move happened (ISO). Null when count=0. */
  lastMovedAt: string | null;
  /** Full trail preserved for audit/debug (oldest→newest, value+changedAt). Capped to last 6 in prompt. */
  history: Array<{ value: string; changedAt: string }>;
}

export interface OutstandingBreakdown {
  /** Truly open — statusCategory !== Done and resolution !== Done/Fixed. Excludes Resolved awaiting QA per gate-aware-reasoning.mdc. */
  trulyOpen: number;
  /** Awaiting QA verification — JIRA status Resolved, resolution set, not Done. */
  awaitingQa: number;
  /** Total children counted (trulyOpen + awaitingQa + Done) — denominator for context. */
  total: number;
  /** By Status Category — mirrors JIRA statusCategory. */
  byStatusCategory: Record<string, number>; // e.g. { "To Do": 3, "In Progress": 2, Done: 10 }
  /** By Work Type — from issueGroupsService.workTypeFor / groupFor (Story, Bug, Sub-task, Improvement, etc.) */
  byWorkType: Record<string, number>;
  /** By Issue Type (raw JIRA issuetype.name) — for the row's tooltip, not the prompt prose. */
  byIssueType: Record<string, number>;
  /** Closed % — for the chip that already exists on Project Status. */
  closedPct: number | null;
}

/** Deterministic risk — reused from riskIndicator.ts, scoped to one project. */
export interface CalculatedProjectRisk {
  /** Per-project verdict from the same 6-rule table as release health, but with per-project inputs:
   *  P0 on any child → RED, gate-lagging (project date past binding gate + phase not cleared) → RED/YELLOW,
   *  must-fix child (label <prefix>-<release>-mustfix on child) → YELLOW/RED near PG, dark (SU ≥14d) → YELLOW, etc.
   *  Purely deterministic; LLM must not re-derive.
   */
  verdict: 'RED' | 'YELLOW' | 'GREEN';
  reason: string; // e.g. "1 gate-lagging (CG +12d vs CG2) ; path gap"
  rule: 1 | 2 | 3 | 4 | 5 | 6;
  /** Whether the team left Risk Indicator empty — always surfaced as secondary, never as primary. */
  selfReportedBucket: 'red' | 'yellow' | 'green' | 'not_set';
}

export interface FreshnessSignals {
  statusUpdateAgeDays: number | null;
  updatedAgeDays: number | null; // from ProcessedTicket['Updated Date']
  lastGateMoveAgeDays: number | null; // min across ProjectGateMovement[].lastMovedAt recency
  lastCommentAgeDays: number | null; // when narrative available
  snapshotGeneratedAt: string; // server generation time (ISO) — for "as of" line
  /** Whether any gate/outstanding source was absent — drives "Insufficient data" clause. */
  dataGaps: string[]; // e.g. ["No gate timeline for NDB-2.12", "No Gate Date History yet for FEAT-1234"]
}

/** Top-level input packet — one per project row. */
export interface ProjectAssessmentInput {
  /** Identity — verbatim shared fields; summary sliced to 120 chars for prompt. */
  project: {
    key: string; // e.g. FEAT-1234
    summary: string;
    issueType: string; // Feature, Initiative, X-FEAT, Capability, Epic (standalone)
    status: string; // e.g. "In Progress", "CC Met", "CG Met", "PG Met", "Closed"
    statusCategory: string; // To Do / In Progress / Done
    priority: string;
    assignee: string;
    tpmOwner: string | null;
    fixVersion: string;
    release: string; // canonical release name the row belongs to
    componentsTag: string; // ProcessedTicket.Components bucket tag(s)
  };

  /** What the team said in JIRA — never overwritten. */
  reported: {
    riskIndicator: string; // raw value (Green/Yellow/Red/""/not set) — display verbatim
    riskIndicatorBucket: 'red' | 'yellow' | 'green' | 'not_set'; // classifyRiskIndicator(riskIndicator)
    riskAssessment: string | null; // plain text, '' → null, capped 600ch via extractNarrativeRiskText
    pathToGreen: string | null; // same cap
    statusUpdate: string | null; // plain text (or '' → null), truncated 800ch for prompt
    hasNarrative: boolean; // statusUpdate non-blank — gates "missing RA/PTG" hygiene
  };

  /** Remaining gates view — sorted in canonical order EC→CC→CG→PG→GA (Due shown inline when Epic). */
  gates: {
    all: ProjectGateAssessment[]; // every gate row, including achieved ones
    remaining: ProjectGateAssessment[]; // those not yet marked achieved by phase/statusCategory
    nextGate: ProjectGateAssessment | null; // first remaining with a value, else first remaining null
    sequencingOk: boolean; // all gates sequencingOk
    sequencingNote?: string;
  };

  /** Slip trails — one entry per CG/CC/PG that has history; empty array when no changelog enrichment yet. */
  gateMovements: ProjectGateMovement[];

  /** Outstanding children rollup — via parent/parentLink/epicLink join over the release bundle. */
  outstanding: OutstandingBreakdown;

  /** Deterministic verdict — LLM must cite, not replace. */
  calculatedRisk: CalculatedProjectRisk;

  /** Freshness — drives staleness language and "insufficient data" clause. */
  freshness: FreshnessSignals;

  /** Team risk floor — from evaluateTeamRiskContext (RA/PTG gaps when indicator Yellow/Red). */
  teamRisk: {
    assessmentMissing: boolean;
    pathToGreenMissing: boolean;
    verdictFloor: 'RED' | 'YELLOW' | null;
    gaps: string[]; // e.g. "Path to Green not set while Risk Indicator is Yellow…"
  };

  /** Valid keys for anti-hallucination — at minimum the project key + up to 8 outstanding child keys. */
  validTicketKeys: string[];

  /** Trace citations — deterministic facts the LLM must cite when making a claim. */
  citations: Array<{
    kind: 'gate-timeline' | 'gate-history' | 'outstanding-breakdown' | 'risk-indicator' | 'status-update' | 'ra-ptg';
    label: string; // e.g. "CG moved 3 times (+14 net, 21 absolute)"
    reference: string; // e.g. "GateDateHistory[CG]/releaseDatasetService" or JIRA fieldId
  }>;
}

/** Batch envelope — one release × N projects. */
export interface ProjectAssessmentBatch {
  release: string;
  generatedAt: string;
  today: string; // YYYY-MM-DD — anchors "N days to PG" phrasing
  releaseGateTimeline: {
    ecDate?: string | null;
    ccDate?: string | null; // release-level CC (ganttConfig CCM / CCM1)
    cgDate?: string | null; // binding CG
    pgDate?: string | null; // binding PG
    gaDate?: string | null;
    source: string | null; // e.g. "ganttConfig NDB-2.12" or null when absent
  } | null;
  items: ProjectAssessmentInput[];
}

/** LLM output — one assessment string per project key. */
export interface ProjectAssessmentOutput {
  key: string; // matches input project.key
  assessment: string; // 1–2 sentences normally; longer only to name a discrepancy explicitly
  insufficientData?: boolean; // true when LLM invoked the "Insufficient data" clause
  discrepancyFlags?: Array<'green-despite-slips' | 'overdue-without-risk' | 'missing-credible-ptg' | 'stale-su-no-comment' | 'sequencing-violation'>;
}
```

### 3.3 Field reuse map (Project Status → new packet)

| Requirement | Project Status field / service | Mapping |
|-------------|-------------------------------|---------|
| Project identity | `ProcessedTicket['Issue Key'|'Summary'|'Issue Type'|'Priority'|'Assignee'|'TPM Owner']` | Direct copy; summary sliced 120/80 |
| Reported status | `['Risk Indicator'|'Status'|'Status Category']` | `Risk Indicator` raw + bucket via `classifyRiskIndicator` (same as `FeatureRecord.jiraRisk`) |
| Remaining gates + dates + sequencing + proximity/overdue | `['CC Date'|'CG Date'|'PG Date'|'Due Date']` + `useGateTimeline` / `releaseVersionsEmailConfig` + `deriveSignals.latestPassedMarker / criticalRisks` logic pattern | `ProjectGateAssessment` with `daysFromToday` + `overshootDays` + `sequencingOk`; overdue = `today > bindingDate && phase not cleared` (reuse latestPassedMarker pattern but per-project) |
| Gate movements | `['Gate Date History']` (`codeComplete[]/commitGate[]/promotionGate[]`) | `ProjectGateMovement` count/net/absolute (first→current delta = `dateHistoryDisplay.js: moved N times by X weeks` where X=net) |
| Outstanding count+breakdown | Group 1 bundle join on `Portfolio Parent Key`/`Epic Link Key`/`Parent Key` + `statusCategory`/`resolution` + `issueGroupsService` | `OutstandingBreakdown` trulyOpen/awaitingQa/byStatusCategory/byWorkType/closedPct |
| Calculated risk | `riskIndicator.computeReleaseHealthVerdict` (per-project thresholding) + `countSelfReportedRisk` | `CalculatedProjectRisk` verdict/reason/rule — same 6-rule table, project-scoped (gate-lagging replaces P0 at project level; must-fix child mirrors P0 signal) |
| RA/PTG/SU | `['Risk Assessment'|'Path to Green'|'Status Update'|'Status Update Date']` | `reported.riskAssessment/pathToGreen/statusUpdate` + `teamRisk` from `evaluateTeamRiskContext` + `hasNarrative` guard (don't flag PTG gap when SU has recovery text) |
| Data freshness | `['Updated Date'|'Status Update Date']` + `GateDateHistory[*].changedAt` + snapshot `generatedAt` | `FreshnessSignals` + `dataGaps[]` |

---

## 4. Prompt template draft

Canonical location: `agent-pack/lighthouse/prompts/production/project-assessment.md` (new file, mirrors `release-health-briefing.md` structure). Runtime constant: `apps/delivery-ops/server/services/naiService.js#PROJECT_ASSESSMENT_SYSTEM_PROMPT` kept in sync until `loadAgentPack().prompts` lands.

### 4.1 System prompt (verbatim draft — LLM contract)

```
You are a senior technical program manager writing a per-project AI assessment for the Project Status table. Your audience is an RM/TPM/director scanning 20–40 project rows in under 60 seconds. Each assessment renders inline next to a project's reported RAG chip — it does NOT replace that chip.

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

DISCREPANCY RULES (must call out when present — this is the value-add):
- Green reported yet gate overdue (>3d past binding gate) or gate-lagging criticalRisks equivalent: flag as "Team reports Green despite <gate> overdue by <N>d — risks under-reported."
- Overdue gate (>7d) with no Yellow/Red (neither reported nor calculated): flag as "Overdue <gate> without risk elevation."
- Yellow/Red reported but Path to Green blank and hasNarrative false: flag as "No credible Path to Green for attested <Yellow/Red> risk."
- SU stale ≥14d with no recent comment explaining a slip or overdue: note "Status update <N>d old with no comment activity explaining the <slip|overdue>."
- Sequencing violation (e.g. CG before CC): flag as "Gate dates mis-sequenced: <note> — verify dates."

INSUFFICIENT DATA (acknowledge, don't pretend):
When dataGaps is non-empty or a needed gate row is null, include one clause: "Insufficient <gate timeline|gate history|outstanding> data to assess <X>." Then make the best assessment you can from what is present. Never fabricate the missing field.

TONE:
Concise, decisive, chase-ready. No "monitor", "continue to watch", "needs attention" without a named owner. Prefer numbers and dates over adjectives.

WORD LIMIT: Under 60 words per assessment unless a discrepancy clause forces a 3rd sentence (max 85 words then).
```

### 4.2 User prompt contract (built by `buildProjectAssessmentPrompt` in `naiService.js`)

```ts
function buildProjectAssessmentPrompt(batch: ProjectAssessmentBatch): string
```

Must include (order matters — mirrors existing `buildReleaseSummaryPrompt` / `buildUserPrompt`):

```text
TODAY: 2026-12-09
RELEASE: NDB-2.12
RELEASE_GATE_TIMELINE: source=ganttConfig NDB-2.12 | EC 2026-05-01 | CCM 2026-07-10 | CG 2026-08-15 | PG 2026-09-30 | GA 2026-10-15
  (when source is null: "RELEASE_GATE_TIMELINE: not available — do not invent release gate dates. Assess only from project dates, outstanding, RA/PTG, and freshness.")

VALID TICKET KEYS (copy these exactly):
  1. FEAT-1234
  2. ERA-5678
  … (union of every project key + up to 8 outstanding child keys per project, capped at 120 total)

PROJECT <1 of N>: FEAT-1234 — "Add telemetry…"
  REPORTED: Indicator=Yellow (bucket yellow) | Status="In Progress" [In Progress] | Components=top_level_projects
  CALCULATED_RISK: YELLOW (1 gate-lagging; 1 Yellow/Red without Path to Green) [rule 5]
  GATES (all, canonical order):
    - EC: — (releaseBinding — | sequencingOk true)
    - CC: 2026-07-01 | binding CCM 2026-07-10 | -9d to today | overshoot null (CC before binding — ok) | remaining false | sequencingOk true
    - CG: 2026-08-27 | binding CG2 2026-08-15 | -104d to today (OVERDUE +12d past CG2) | isOverdue true | remaining true | sequencingOk true
    - PG: 2026-09-28 | binding PG 2026-09-30 | +2d to PG | isOverdue false | remaining true | sequencingOk true
  GATE_MOVEMENTS:
    - CG: count=3 net=+14d absolute=21d lastMoved 7d ago | history: 2026-07-20 → 2026-08-10 (+21d via changelog) → 2026-08-27 (+14d net)
    - PG: count=1 net=+7d absolute=7d lastMoved 30d ago
    - CC: no history
  OUTSTANDING: trulyOpen 8 / total 15 (closed 47%) | byStatusCategory { To Do:5, In Progress:3, Done:7 } | byWorkType { Bug:6, Task:2 } | breakdown hint: mostly Bugs
  RA/PTG/SU: RiskAssessment="…" (present) | PathToGreen="" (missing, hasNarrative false → credible gap) | StatusUpdate "…" (age 18d, stale) | TeamRisk floor=YELLOW gaps=[Path to Green not set while Risk Indicator is Yellow…]
  FRESHNESS: statusUpdateAgeDays=18 updatedAgeDays=4 lastGateMoveAgeDays=7 dataGaps=[] citations=[…]
  INSTRUCTION: Write 1–2 sentences for this project. Cite evidence for any negative claim. Flag discrepancies per system rules.

PROJECT <2 of N>: FEAT-5678 — "…"
  …

Write the assessments now. Output format: one line per project, exactly:
FEAT-1234: <1–2 sentence assessment>
FEAT-5678: <1–2 sentence assessment>
…
Do not add headers, bullets, or extra sections. When citing ticket keys, use ONLY VALID TICKET KEYS above.
```

Batching: one LLM call per release fetch, N assessments in parallel by the model (cheaper than N×1 calls, preserves release-timeline context). Cap at ~25 projects per call; paginate to a second call when the payload exceeds MAX_BUCKET_LINES-style token budget (mirror `renderBucket` capping). Each output line must start with `KEY:` so the server can validate and re-attach.

---

## 5. Where the AI call should live — placement per minimal-architecture

**Principle:** Components render, hooks fetch, services transform. Connectors own I/O. LLM call is a service-owned transport (`aiConnector`), not a component or an MCP tool on the hot path.

| Layer | Artifact | Responsibility |
|-------|----------|----------------|
| **1 Connector** | `shared/src/connectors/aiConnector.ts` (`chatCompletion`) | Unchanged — transport only, no prompts. Already used by `naiService.chatCompletion` delegating to `@portfolio-delivery-ops/shared`. |
| **3 Service (pure)** | `shared/src/services/projectAssessment.ts` (new) | Pure deterministic derivation: `buildProjectGateAssessments(project, gateTimeline)`, `buildGateMovements(gateHistory)`, `buildOutstandingBreakdown(childTickets)`, `computeCalculatedProjectRisk(project, outstanding, gateAssessments)` (thin wrapper over `riskIndicator.computeReleaseHealthVerdict` with project-scoped inputs), `buildProjectAssessmentInput(...)`, `buildProjectAssessmentBatch(release, projectRecords, timeline, generatedAt)`. No fetch, no LLM. Testable in isolation (table-driven fixtures, like `riskIndicator` tests). |
| **3 Service (app, I/O+LLM)** | `apps/delivery-ops/server/services/naiService.js` → `generateProjectAssessments(batch)` (new) + `buildProjectAssessmentPrompt(batch)` (new) | Hosts the system prompt constant (`PROJECT_ASSESSMENT_SYSTEM_PROMPT` synced with `agent-pack/lighthouse/prompts/production/project-assessment.md`) and the `chatCompletion` call. Temperature 0.25 (same as release summary) for factual stability. Returns `ProjectAssessmentOutput[]` after strict line-parse validation (`KEY: assessment` per line, key ∈ VALID set, word-count guard). |
| **4 API** | `apps/delivery-ops/server/routes/ai.js` → `POST /api/ai/project-assessments` (new) | Thin handler: validate `{ release, productId? }` (or `{ version, teamId }` mirroring `POST /api/ai/release-summary`), call a new app service `releaseProjectAssessmentService.buildBatch(release, jiraToken)` which fans out the already-existing fetchers (`releaseAiSummaryService.buildReleaseIntelligence` reuse or direct `fetchReleaseData` + `gateTimeline` + `checkpointHistory` for per-project rollup), then call `generateProjectAssessments(batch)`, then return `{ assessments: [{key, assessment}], intelligenceMeta: {release, generatedAt, cached}}`. Guards: `validateJiraTokenMiddleware`; 504 on NAI timeout; 400 on missing `NAI_API_KEY` (same as every other AI route). |
| **4 MCP (optional, not primary)** | `mcp/lighthouse/src/tools/projectAssessment.ts` (future, not in scope) | If exposed, it should be a thin adapter over the **same** shared service + AI call (D40 pattern for `move_jira_dates`). Not the initial surface — Project Status table is. |
| **5 Client** | `client/src/hooks/useProjectAssessments.js` (new) + `client/src/components/ProjectStatus/ProjectAssessmentChip.js` (new) | Hook fetches + caches (5-min TTL mirroring `useReleaseItems` / `ReleaseDataContext`; dedupes by `(release, productId)`; returns `{ assessmentsByKey, loading, error, generatedAt }`). Component renders the 1–2 sentence string inline (tooltip on hover, expandable row on click) with a subtle `AI assessment · assessed 2026-12-09` provenance line and a `reported vs calculated vs AI` legend on first use. Clicking the count still does deterministic JQL (dual-action rule); the AI string never becomes the source of truth for counts. |

Why not `shared/agentRuntime`? The per-project assessment is a **deterministic augmentation of a table**, not a conversational turn. It belongs in `POST /api/ai/project-assessments` alongside `POST /api/ai/release-summary` and `POST /api/ai/exec-summary`, not behind `POST /api/ai/chat`'s perceive→memory→tool-loop. The web chat may *read* the same assessments as context later, but it should not be their producer.

Why not an MCP tool only? The table is a web surface; adding an MCP tool as the primary would force the UI to speak stdio. MCP may mirror the assessment later for Cursor/Claude, but the web route is canonical.

---

## 6. Behavioural invariants (LLM must obey — validated server-side)

- Reported status chip never changes: the `Risk Indicator` column keeps rendering `green|yellow|red|not_set` via `riskHistoryDisplay.js`; the AI string lives in a sibling column/tooltip (`assessment`).
- Determinism first: `CRITICAL_RISKS` / `latestPassedMarker` / `computeReleaseHealthVerdict` are computed in TS, not by the LLM. The LLM's job is to turn them into VP-readable prose, not to re-derive a verdict.
- Discrepancy flags are returned as structured `discrepancyFlags[]` alongside the prose so the UI can style them (e.g. amber underline) and so tests can assert them without parsing English.
- Insufficient data is not an error: when `dataGaps` non-empty, the LLM must include the "Insufficient …" clause; the server marks `insufficientData: true` and the UI shows a faded info icon, not a red error.
- Provenance: every response carries `generatedAt` + `releaseGateTimeline.source` + `validTicketKeys` snapshot so the audit log can replay "why did it say that?"

Server-side validation (mirrors release-summary's `[KEY] summary` guard):

- Every output line must match `^([A-Z]+-\d+):\s+\S+` and the key must be in `validTicketKeys`.
- Word count 12–85 (hard fail over 85 → retry once with "shorten to 1–2 sentences" instruction; second fail → fall back to deterministic one-liner from `calculatedRisk.reason` + gate proximity).
- If any discrepancy condition is true in the input but missing from the output, log a warning (don't block render — the deterministic fallback already surfaces it).

---

## 7. Example render

Input fragment:

```json
{
  "project": { "key": "FEAT-20411", "summary": "NDB Fleet telemetry aggregation", "issueType": "Feature", "status": "In Progress", "statusCategory": "In Progress", "priority": "Major - P2", "assignee": "alice", "tpmOwner": "Bob Lee", "fixVersion": "NDB-2.12", "release": "NDB-2.12" },
  "reported": { "riskIndicator": "Green - On Track", "riskIndicatorBucket": "green", "riskAssessment": "", "pathToGreen": "", "statusUpdate": "Working on API.", "hasNarrative": true },
  "gates": { "nextGate": { "name": "CG", "value": "2026-08-27", "releaseBindingDate": "2026-08-15", "releaseBindingLabel": "Commit Gate 2", "daysFromToday": -14, "overshootDays": 12, "isOverdue": true }, "remaining": ["CG","PG"] },
  "gateMovements": [{ "gate": "CG", "count": 3, "netDays": 14, "absoluteDays": 22, "lastMovedAt": "2026-08-20T…", "history": [] }],
  "outstanding": { "trulyOpen": 9, "total": 14, "closedPct": 36, "byWorkType": { "Bug": 6, "Task": 3 } },
  "calculatedRisk": { "verdict": "YELLOW", "reason": "1 gate-lagging (CG +12d vs CG2)", "rule": 5 },
  "freshness": { "statusUpdateAgeDays": 18, "updatedAgeDays": 3, "dataGaps": [] }
}
```

Valid output (1–2 sentences + discrepancy flag):

> FEAT-20411: Team reports Green but calculated risk is YELLOW (CG +12d past Commit Gate 2, moved 3 times for +14d net) with 9 of 14 children still open; status update is 18d old — risks look under-reported.

`discrepancyFlags: ["green-despite-slips"]`, `insufficientData: false`.

Insufficient-data variant (same project, gate timeline missing):

> FEAT-20411: Team reports Green; 9 of 14 children still open and CG has slipped 3 times (+14d net). Insufficient release gate timeline to confirm CG overdue vs release gate.

---

## 8. Risks & follow-ups

- Outstanding breakdown accuracy depends on the bundle being fresh; for live `/project-status` (which is live-JIRA per D11) the server should join against the live `POST /api/jira/release-items` payload when available, not only the cached bundle. The batch builder should prefer live payload when the caller supplies it.
- Token budget: 30 projects × ~180 tokens of gate+outstanding JSON ≈ 5400 tokens input + overhead. Stay under NAI_MAX_TOKENS (4096 output cap is separate; input limit is larger — verify per-model). Paginate at 25.
- Batch latency: one LLM call (~3–6s) beats 30× serial calls; UI should stream or show skeleton rows and fill assessments as they arrive.
- Security: no new auth surface — reuse `validateJiraTokenMiddleware` + `requireAuth` where the table already requires `RELEASE_VERSIONS_VIEW` (ProjectStatus-requirements.md).
- Docs sync: when `project-assessment.md` lands, add it to `agent-pack/lighthouse/context/INDEX.md` and `agent-pack/lighthouse/prompts/INDEX.md` and wire the harness symlink.

---

## 9. File map (no code in this doc — creation order when implemented)

1. `agent-pack/lighthouse/prompts/production/project-assessment.md` — portable canonical prompt (system + user contract) — create first, per sync rule.
2. `shared/src/services/projectAssessment.ts` — pure batch builder + helpers + types.
3. `apps/delivery-ops/server/services/naiService.js` — `PROJECT_ASSESSMENT_SYSTEM_PROMPT` + `buildProjectAssessmentPrompt` + `generateProjectAssessments`.
4. `apps/delivery-ops/server/services/releaseProjectAssessmentService.js` (or fold into `releaseAiSummaryService.js`) — `buildBatch` orchestrator (JIRA bundle + gate timeline + per-project outstanding).
5. `apps/delivery-ops/server/routes/ai.js` — `POST /api/ai/project-assessments`.
6. `apps/delivery-ops/client/src/hooks/useProjectAssessments.js` — fetch + 5-min TTL + dedupe.
7. `apps/delivery-ops/client/src/components/ProjectStatus/ProjectAssessmentCell.jsx` — render 1–2 sentence + discrepancy styling + provenance tooltip.
8. Tests: `shared/src/services/__tests__/projectAssessment.test.ts` (table-driven gate/overdue/sequencing/movement math) + server route fixture test asserting `KEY:` line parse + word-count guard.

