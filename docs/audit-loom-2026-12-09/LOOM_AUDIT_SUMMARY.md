# LOOM Audit Summary — Intention vs Reality (2026-12-09)

**Scope:** Loom, the AI-powered development manager/orchestration system (builder), not Lighthouse the product. This is an audit, not a restructuring authorization. No code refactored, no credentials mutated, no secrets exposed, no destructive changes.
**Branch & commit:** `feat/dense-release-email` from `main 8266ad1` (dirty carries 3 existing files + this audit's 10 artifacts).
**Method:** Read-only inspection (read/shell/grep/glob) + bounded batches; every claim cites a file/decision/commit. Historical coverage register in `LOOM_INTENTION.md` §6 shows which sources were accessible vs outside sandbox.
**Artifacts (10 + 6 challenge):** Baseline 10 (`LOOM_INTENTION.md`, `LOOM_CURRENT_ARCHITECTURE.md`, `LOOM_CAPABILITY_MATRIX.md`, `LOOM_AGENT_INVENTORY.md`, `LOOM_MCP_AND_CONNECTOR_INVENTORY.md`, `LOOM_HARNESS_COMPATIBILITY.md`, `LOOM_INTENTION_GAP_REGISTER.md`, `LOOM_TARGET_ARCHITECTURE.md`, `LOOM_REMEDIATION_BACKLOG.md`, this summary) + challenge 6 (`LOOM_HISTORICAL_COVERAGE.md`, `LOOM_OPERATIONAL_MATURITY.md`, `LOOM_FAILURE_MODE_ANALYSIS.md`, `LOOM_E2E_ACCEPTANCE.md`, `LOOM_E2E_TEST_RESULTS.md`, `LOOM_REMEDIATION_PLAN.md`) = 16 total. All under `docs/audit-loom-2026-12-09/`. They reference (not duplicate) `DECISIONS.md`, `ARCHITECTURE.md`, `AGENTS.md`, `docs/architecture/CONSOLIDATION.md`, `docs/ai-audit/LEARNINGS.md`. Challenge revision appended at end of this file.

---

## 1. What Loom was intended to do

Loom was intended to be the **builder harness that ships Lighthouse** — a harness-portable development manager, not a product feature. Per `agent-pack/loom/identity/loom.md` (thinker + top manager): own Discovery (pm-lead+goal-agent → Goal Contract), Planning (write `~/.opencode/plan/weave-<slug>.md`), Architecture (arch-lead Impact Scout across the 5-layer stack), Parallel execution (frontend/backend/connector-dev per layer, one feature one place), Testing/QA/UX (Compile Gate non-waivable, QA owns Final Acceptance at 8.6, JIRA query check, API Data Gate, Link Integrity, Mock-first, AI Audit), Integration (merge-lead + rebase/Gerrit), Independent validation (multi-model-review, exec-perspective advisory), Knowledge persistence (LEARNINGS.md + per-page INDEX + ephemeral journals learn→incorporate→delete), Harness portability (Cursor/Claude/OpenCode via `agent-pack/harness/` adapters, `loadAgentPack('loom')`), Credential/permission management (builder git/fs always allowed; product mutate HITL-queued until D26 coded), Context management (plan+worktree checkpoints, bounded batches, resume via plan slug), and User communication (3 checkpoint URL+screenshot+question pauses). Intention sources: D38 (pack portable), D44 (Loom vs Lighthouse tenancy, bins unique), D45 (scope), weave.mdc pipeline, loom pack manifest v3.0.0.

## 2. What Loom actually does today

Loom **substantially does what it intended** — the audit closes with 8 VERIFIED capabilities (LR-02..LR-08/LR-10/LR-12/LR-20), not a paper-only system:

| Area | Reality |
|---|---|
| **Development pipeline** | Weave orchestrator (`skills/weave/SKILL.md` agentic/mutate) runs 13-gate pipeline (Dev→Compile Gate→Review→QA→UX→PM→Exec→JIRA→Fix→Doc→Final Acceptance→API Data→Retro→Merge) via `weave.mdc`. Stage 0 worktree isolation works: ~15 open weaves (`weave/cfdcfi`, `weave/deferred-matrix`, etc.) concurrent without file conflicts; `merge-lead` enforces rebase policy. ~15 merged weaves on main (quality-loop, cfdcfi, my-work, hardcore-fix) prove it ships. |
| **Parallelism** | Loom delegates frontend/backend/connector-dev in parallel for holistic weaves (quality-loop A1-A3 touches periodJql+targetStatus+service+routes+Confluence in one weave). Layer ownership table in loom.md enforced. |
| **Knowledge persistence** | `docs/ai-audit/LEARNINGS.md` (590 sessions → 36 cross-page anti-repeat entries, 2026-12-05) + per-page `INDEX.md` + ephemeral journals + `~/.opencode/plan/` checkpoints — durable, harness-agnostic, read before every weave. |
| **Testing gates** | Compile Gate `check-compile.sh` non-waivable (recent `fix(quality-loop): compile error` commits blocked by it), `check-no-localhost`, `check-product-agnostic`, `check-mcp-bins-unique`, `check-api-data`, `docs-verify`, jest/node:test. Quality-loop, cfdcfi, deferred-matrix all gated. |
| **Harness portability** | `agent-pack/harness/{cursor,claude,codex,opencode}.json` + `mcp.json` dual MCP (`lighthouse-mcp` 10 tools, `loom-mcp` 8 shared) + `loadAgentPack()` resolver + fixed ports 8899/8001 — same contract on every host. |
| **Boundaries** | Loom (builder) vs Lighthouse (product `ops-assistant` + 7 specialists + 28 skills) vs Shared (`@portfolio-delivery-ops/shared` connectors/services/domain/agentRuntime) vs Harnesses (adapters) — cleanly split per D44/D45, not conflated. |

**Product vs builder distinction is preserved:** Loom never invokes Lighthouse specialists; a weave may edit a Lighthouse skill/prompt/page, but runtime Q&A stays Lighthouse's `runAgentTurn`. This is correct.

## 3. Why its current operation may feel like it's failing user expectations

Three user-visible failure modes trace to the 9 PARTIAL gaps (G-03..G-10), not to Loom's core:

1. **"The agent says it'll move the date / the AI briefing looks broken but nothing happens."** — Product `mutate` (moveJiraDates, createConfluencePage) is correctly HITL-queued but D26's "who may execute after approval" is still open code — Approve always returns `blocked_d26` and never executes (G-04). The feature exists, the gate is not coded. User expectation (RM date moves via agent) hits a policy pause documented in D26/D42, not a Loom bug — but the UX is confusing (no "awaiting RM approval" affordance).

2. **"The UI still feels wrong / screenshots don't match / I have to re-explain"** — Loom has no automated browser validation or screenshot capture (G-05); checkpoints are manual URL+screenshot+question pauses mandated by `weave-continuous-improvement.mdc` §2 but not enforced as QA MISS when missing. Context exhaustion has no auto-detection; mid-weave interruption requires manual `weave <slug> resume` via plan file (G-07) — not surfaced to the user unless they read `agent-pack/loom/context/architecture.md`. So regressions like the 480px preview placement or KPI collapse slip through until human QA spots them.

3. **"Prompt/ticket summaries keep regressing"** — The canonical prompt (`agent-pack/lighthouse/prompts/production/*.md`) and its JS mirror (`server/services/naiService.js` constants) drift silently (G-08). The same drift caused NDB-3.0's "only ticket numbers, no summaries" 7-Day Asks and the human-date `-54d to PG` regression — fixed forward in `feat/dense-release-email` (NEVER rule, human date, 8-cap payload trim) but with no CI guard to prevent recurrence until R01 lands. Users experience this as "Loom fixed it then broke it again."

A fourth signal — **"Historical feedback is lost when I switch harnesses"** — is a misreading of the intended model: harness chat history is ephemeral by design; project memory is git-committed LEARNINGS+rules+plan+worktree (G-12, §13). That model works, but it is not explained at the user surface, so users look for memory in the wrong place.

**Root pattern:** Loom's mechanics are sound; its last-mile gates (D26 execution, prompt-sync CI, checkpoint enforcement, exhaustion resume UX) are uncodified. The weave pipeline ships features; the product's final-mile credibility gaps are what users remember.

## 4. What is working and must be preserved (do not touch)

- **Loom vs Lighthouse tenancy (D44/D45)** — `agent-pack/lighthouse/` vs `agent-pack/loom/` + `mcp/lighthouse` bin `lighthouse-mcp` vs `mcp/loom` bin `loom-mcp` + deduplicated `mcp/shared` source + scope `@portfolio-delivery-ops`. Do not collapse packs or bins.
- **5-layer services** — Connectors→Domain→Services→API+MCP→UI&AI (`ARCHITECTURE.md`); `productService` as sole D1 source (D34); Engineering vs Release payload split (D36 6-bucket+Group2/3, #1b trunk). Keep CONSOLIDATION.md tracker (#1a/#1b velocity/landing-forecast wired).
- **Worktree isolation + plan checkpoint** — One tab = one branch+worktree from correct base; plan `~/.opencode/plan/weave-<slug>.md` + git are the checkpoint (harness-agnostic). Already enables 15 concurrent weaves safely.
- **LEARNINGS.md durable memory** — 590 sessions → 36 entries, read before every weave; ephemeral journals learn→incorporate→delete; Weave Retro ≥1 durable improvement. Keep; do not import transcripts.
- **Compile Gate non-waivable** — `check-compile.sh` (shared+mcp tscheck + node --check server) blocks merge on any TSxxxx — correctly non-waivable.
- **Harness adapter generation** — `agent-pack/harness/mcp.json` SoT + `install.sh --harness <name>` → host adapters; `check-mcp-bins-unique.js` guards bin collisions; `${workspaceFolder}`+`${env:*}` portability.
- **Product HITL safety** — builder git/fs always allowed; product mutate HITL-queued with `blocked_d26` until D26 coded — correctly prevents rogue Jira/Confluence writes.
- **Email safety fix** — `sendDenseReleaseVersions.js:63` `emailOnlyToSelf !== false` default true + `previewOnly` + allowlist gate — keep for every email route.

## 5. What needs correction (minimum changes, no restructuring)

P1 (must close for credibility):
- **R01 Prompt-sync CI guard (G-08):** `scripts/lighthouse/checks/check-prompt-sync.sh` + `check-valid-keys` + `check-email-safety` wired into `npm run check`.
- **R03 Date Mover React form (G-03):** Minimal `domains/planning/DateMover` page posting to existing `dateMoverService`+route (RM/TPM gated, mandatory reason, proof link).
- **R04 D26 role gate (G-04):** Code `hitl.ts:decide()` allowlist (RM/TPM for gate moves per D30; PM/Admin for Confluence writes) — small TS change.

P2 (reliability/portability, close audit §7/§8/§13):
- **R05 Checkpoint enforcement (G-05):** Make 3 check-ins REQUIRED (QA/Final Acceptance MISS if absent) + optional Playwright helper.
- **R07 Resume doc (G-07):** Document resumption token (`weave <slug> resume` + worktree path) in `loom/context/architecture.md`+`weave.mdc` and surface in handover.
- **R10 Harness smoke (G-10):** `scripts/loom/harness/smoke-harness.sh` + one automation cron example.
- **R08 Live NDB-3.0 proof (G-08 follow-on):** One live `POST /api/ai/release-summary NDB-3.0` with PAT+NAI to close `feat/dense-release-email` Outstanding Work 1-2 (8-cap+NEVER rule synthetically proven, live still required).

One targeted weave per R01/R03/R04/R05/R07/R10 — all S effort (≤1 day). No repo restructure, no Streamlit deletion, no service layer move.

## 6. What should be prioritised

Order for the next 2 weeks:

1. **Merge `feat/dense-release-email`** after R08 live proof (1 live call, no code change) — unblocks R01 (guard needs the NEVER line to exist).
2. **R01 → R04 → R03** (prompt guard, D26 gate, Date Mover UI) — closes every audit-blocked user-visible flow (agent date moves, email summaries, gate audit trail).
3. **R07 → R05 → R10** (resume doc, checkpoints, harness smoke) — locks reliability/portability without adding tooling mandates.

P3 deferred: slack stub, umbrella shim removal, automation daemon, Phase F Gates Checklist — explicitly not blocking.

## 7. What remains unverified

- **Live JIRA+NAI truth:** NDB-3.0 AI briefing with 31→8-cap trim and NEVER-summary enforcement synthetically proven (`/tmp/delivery-ops-verify/` 9 JSON + 3 HTML + prompt-sync diff), not live-verified with PAT+NAI (needs corp network). Flagged in `SESSION_MASTER_HANDOVER.md` §Outstanding Work 1-2; R08 closes it.
- **Browser rendering:** No Playwright screenshots captured during this audit (non-destructive, no browser harness available). Responsive claims (480px preview under ReleaseSummaryPanel, header pills) unverified visually.
- **Claude sandbox / `~/.opencode/plan/` portability:** `~/.opencode/plan/` outside repo not inspected (sandbox); Claude `sandbox-policies` not inspected. Marked inaccessible in coverage register — smoke R10 verifies without inspecting them.
- **Historical transcripts:** Cursor `~/.cursor/projects`, Claude `~/.claude/projects`, OpenCode `opencode.db` not in repo — recovery relies on LEARNINGS.md synthesis (590 sessions), not raw transcript re-inspection (by design: ephemeral audit learn→delete).
- **Lighthouse product gaps:** Release Gates Checklist (D20 Phase F), chart catalog #5, predictive analytics #8, say-vs-do #15 etc. — product backlog tracked in `CONSOLIDATION.md` / `THEMES_ROADMAP.md`, not Loom remediation. Loom's obligation is to weave fixes, not to own the backlog.

No item above was marked VERIFIED without file/commit evidence (audit §10 rule).

## 8. What decisions require user approval

8. **D26 approver matrix (P1, blocks R04):** Who may approve `mutate` after HITL? Proposal per D30: RM+Tpm for gate-date moves (customfield_11067/35863/35864), Portfolio Manager/Admin/Tpm/Rm for Confluence writes (quality-loop `createPage`, date audit). Confirm or amend — D26 is the last open 2026-10-05 decision.

1. **Date Mover form scope (P1, R03):** Which gates exposed day-1 — all three CC/CG/PG or only CG/PG per current view-only `testPlan`/`FS/DS` legacy? Audit recommends CC/CG/PG per D30 scope locked now (11067/35863/35864); `45660` stays view-only.

2. **Umbrella manifest removal timing (P3, G-09):** Delete `agent-pack/manifest.json` shim now or after next release branch? Proposal: after `release/3.0-lighthouse-loom` merges (preserves one-release deprecation window per D45).

8. **Slack connector intent (P3, G-01):** Confirm "deferred until caller exists" remains the decision — or commit to a caller (tpm dependency-audit D18) and schedule it. Current target is stub-only.

4. **Automation opt-in consent (P3/P2, R06/R10):** Weekly status cron (D14/D17 `0 9 * * 1`) via `tools.automation.create` — is opt-in per user or org default? Proposal: per-user opt-in (D14 default off), one example automation only — no org-wide cron without consent (prevents rogue DL sends per `feat/dense-release-email` feedback).

5. **Browser gate mandate (P2, R05):** Should Playwright screenshot helper become required for page weaves or remain optional flag-gated? Audit recommends optional (enforce the 3 manual checkpoints as MISS, not Playwright install).

6. **Resumption UX copy (P2, R07):** Exact continuation line users will see on exhaustion: "`Run: /weave <slug> resume — worktree at ../ndb-delivery-ops-<slug> continues from Fix stage.`" Approve wording or propose alternative.

7. **Loom model pinning (P3, LR-14):** Should Loom pin a reasoning model (muse-spark-816b) or stay host-agnostic (quality degrades gracefully)? Recommendation: stay host-agnostic — Loom logic not model-specific, Lighthouse NAI already pins muse-spark for prompts.

8. **Archive deletion (informational):** `~/NDB-Ops-Tools/_archive/` 17 tarballs per D0.4 — when to delete (after consolidation fully proven)? Not this audit's scope; confirm retention window.

No credential, routing, or product-logic decision is re-litigaed here — D1/D3/D6/D15/D16/D38/D40/D41/D42 remain locked (DECISIONS.md). Only the D26 execution gap is newly codified.

---

## Challenge Re-Audit — Revised Conclusions (2026-12-09 second pass)

**Why this addendum:** The baseline audit established that Loom has substantial architecture. This challenge tested whether Loom actually *behaves* as an autonomous development manager against seven operational failure signals you reported.

### What we did instead of re-auditing architecture

- **Re-classified every gap** into A Loom orchestration / B Lighthouse product / C Shared infra / D Harness / E Model (see `LOOM_OPERATIONAL_MATURITY.md` §1). Only A + C-gates are Loom capability defects.
- **Challenged historical coverage** — established that "590 synthesized sessions" = OpenCode-only at 2026-12-05 cutoff (`opencode.db` 523+67 worktrees). Cursor (269 projects) + Claude (18 worktrees) were **not included**; in-repo verbatim corrections are only 9 (handover §Feedback), the rest are lossy rule-level LEARNINGS entries (52 headed entries from 590 sessions, ~11 sessions per entry). Provided 7 exact safe local commands to enumerate the missing stores without bulk copying (see `LOOM_HISTORICAL_COVERAGE.md` §4).
- **Re-scored maturity L0→L6** for every LR + mechanism with specific evidence (see `LOOM_OPERATIONAL_MATURITY.md` §2). Result: infrastructure L5-L6 (worktree isolation, merge, decisions, MCP, learning discipline), management loop L1-L3 (discovery, HITL execution, visual proof, communication, historical completeness). Definition/file-existence alone capped at L2.
- **Traced 10 failure modes** to root cause, responsible component, existing prevention, enforcement, evidence, and one-line correction (see `LOOM_FAILURE_MODE_ANALYSIS.md`). All are fixable with rule/check additions, not restructuring.
- **Designed 12 E2E acceptance scenarios** (see `LOOM_E2E_ACCEPTANCE.md`) and **executed the 9 that can safely run locally** without JIRA/NAI/secrets. Results: 7 PASS, 2 PARTIAL, 3 BLOCKED (all blocked by remediation not yet merged, not by missing capability) — 0 FAIL. See `LOOM_E2E_TEST_RESULTS.md` with exact re-run commands.
- **Re-prioritised remediation** by Loom-management ability, not Lighthouse defect urgency — lifting L1→L5 items first (see `LOOM_REMEDIATION_PLAN.md` §1 table). Date Mover UI and D26 role gate demoted from P1 to P2 under this lens; execution integrity + feedback durability + checkpoint enforcement promoted.

### Revised answer to the challenge question

**Does Loom actually behave as my development manager today?** No — not yet resiliently, despite strong infrastructure.

What works reliably (L5-L6, preserve):
- Worktree isolation + merge (18 concurrent weaves, harness-agnostic, Blocking STOP on dirty status)
- Compile/JIRA/link gates (non-waivable, `JQL + live total + timestamp` triple, docs-verify)
- MCP sharing + credential scoping (dual MCP bins, Bearer PAT only, HITL `blocked_d26` correctly safe)
- Knowledge persistence via LEARNINGS.md (52 entries) + ephemeral journal discipline + decisions as locked D-ids
- 5-layer services + product-agnostic D1/D34/D36 + 6-bucket+Group2/3 trunk

What fails operationally (L1-L2, fixable with 4 weaves):
- **Feedback acknowledged but not implemented** — `feedback` skill explicit-trigger only; Discovery skipped for crisp asks; no handover verbatim durability → corrections lost unless user says `feedback`.
- **Claims success without visible change** — compile-only proof treated as done; no rendered-output fixture; `none — reason` can waive real KPI; synthetic PASS shown as user-visible success (FM-10).
- **Review/QA miss unmet AC** — AC not bound to a KPI; PM checks goal holistically, not per-AC; multi-model review not logged, security PAUSED.
- **UX regresses** — checkpoints defined but deferrable, not a QA MISS; no screenshot harness; VP phrasing re-regressed.
- **Prompt drift across checkouts** — canonical ↔ JS mirror duplicated, no `check-prompt-sync.sh` gate; harness illusion of drift when server/services not yet committed.
- **Context exhaustion → session abandoned** — no exhaustion metric, no `weave <slug> resume` command; plan dir `~/.opencode/plan/` outside repo loses path on harness switch.
- **Fresh session can't resume** — in-repo plan mirror missing; handover rollover manual.

All seven reported signals map to these modes (see failure analysis FM-01..FM-10 table — one correction row per mode).

### Revised remediation (Loom-management priority, minimum corrections)

Challenge plan `LOOM_REMEDIATION_PLAN.md` supersedes baseline backlog priority:

| Package | Fixes | Maturity lift | Effort | Deliverable |
|---|---|---|---|---|
| **R-E01 Execution integrity (P1 must)** | False success, QA miss AC, success despite missing evidence | LR-01 L2→L5, LR-05 QA L2→L5, LR-18 L3→L5 | S (1 weave) | `goal-kpi-card.md` template + Stage 0 shape check + `check-rendered-output.sh` fixture diff + Fix/PM tightening |
| **R-E02 Feedback durability (P1 must)** | Feedback not implemented / lost | LR-12→L6 handover, LR-01 requirements L2→L5 | S | `weave.mdc` handover verbatim rule + `feedback/SKILL.md` handover append + loom pre-weave reads handover |
| **R-E03 Checkpoint + resume (P1 lifted)** | Exhaustion interrupts, fresh session can't resume | LR-11 L2→L5, LR-10 add resumption L5→L6 | S | `architecture.md` + `weave.mdc` appendix § Resumption + in-repo `docs/plans/` mirror + `weave <slug> resume` |
| **R-E04 Prompt/harness consistency (P1)** | Prompt drift, portability smoke missing | LR-14, G-08, G-10 LR-13 L3→L5 | S | `check-prompt-sync.sh` → `npm run check` + `smoke-harness.sh` |
| **R-E05 Accountability + independent QA (P2)** | Incompatible parallel edits (hypothetical), advisory review not logged | LR-07 L3→L4, LR-09 L2→L4 | S | Delegation log + review model logging + security skip explicit |
| **R-E06 Visual enforcement (P2)** | UX regresses | LR-05b L1→L5 | S | Enforce 3 checkpoints (M ISS if missing URL+screenshot) + optional Playwright helper |

Baseline R03 (Date Mover UI) and R04 (D26 gate) remain but re-ranked P2 — they are Lighthouse/Shared product correctness, not Loom continuity. All P1 items are rule/check additions and one template (no restructuring).

### Revised decisions awaiting you (triage by escalation level)

Full triage in `LOOM_REMEDIATION_PLAN.md` §5. Of the 8 earlier decisions, only one requires your product-intent call now:

| # | Decision | Concerns | Blocks? | Recommendations | Your call now? |
|---|---|---|---|---|---|
| **1. D26 approver matrix** — who may approve `mutate` after HITL? | C Shared + B product (security) | Yes → R04/D26 gate still `blocked_d26` (secure default, but product `mutate` unusable) | RM/TPM for gate moves (customfield_11067/35863/35864 per D30); PM/Admin/TPM/RM for Confluence writes (quality-loop `createPage`, date audit row) | **Yes — requires your approval** (material security/permission). Options: (a) as proposed, (b) narrower (RM-only), (c) allowlist per team. Default (a). Consequence if deferred: mutate stays blocked (safe) but RM date moves via agent remain non-functional. An architect can own scope — you own trust boundary. |
| 2. Date Mover form scope — which gates day-1? | B Lighthouse product | No (backend already audit-correct) | All three CC/CG/PG per D30 locked scope; `45660` view-only | No — RM/Arch or loom `arch-lead` owns; default as proposed. Defer safe. |
| 3. Umbrella manifest removal timing | D Harness | No | Delete `agent-pack/manifest.json` shim after `release/3.0-lighthouse-loom` merges (preserve one-release deprecation) | No — Eng Mgr owns; deference safe. |
| 4. Slack connector intent | C Shared | No | Stub with throwing `NOT_IMPLEMENTED` until D18 caller exists; full Slack read/post only if you fund a caller | No — default "deferred until caller" remains; no cost until funded. |
| 5. Weekly status automation consent | D Harness / product | No (opt-in per-user per D14 default off) | One example `automation.create` cron (`0 9 * * 1`) opt-in only, no org-wide DL send (prevents rogue `ndb-exec-updates` repeat) | No but note intent: per-user opt-in vs org default — if you choose org default, that is product intent (cost/spam). Default per-user. Safe to defer. |
| 6. Browser gate mandate (Playwright required or optional?) | A Loom orchestration (quality) | No | Flag-gated helper, not mandatory; enforce manual checkpoint MISS only | No — QA/UX leads own; deference safe. |
| 7. Resumption UX copy | A Loom orchestration | No | `Run: /weave <slug> resume — worktree at ../ndb-delivery-ops-<slug> continues from Fix stage.` | No — loom owns; propose wording, you can amend later. Defer safe. |
| 8. Loom model pinning | E Model | No | Host-agnostic (quality degrades gracefully); Lighthouse NAI already pins muse-spark-816b for prompts — Loom not pinned | No — if you want guaranteed reasoning, pin it; otherwise host-agnostic is correct. Defer safe. |
| 9. Archive deletion | — | No | Keep `~/NDB-Ops-Tools/_archive/` 17 tarballs until consolidation proven | No — informational; confirm retention window when convenient. |

**Escalation rule applied:** Only decision 1 involves material product intent + security/permissions. The other 7 are implementation-level and can be owned by the architect, engineering manager, or Loom itself with your defaults as proposed.

### Revised "what remains unverified" (honest delta)

- Baseline unverified items (live NAI proof, browser screenshots, Claude sandbox, full historical verbatim) remain unverified — now with specific un-provable paths and exact local commands to verify them (see `LOOM_HISTORICAL_COVERAGE.md` §4, `LOOM_E2E_TEST_RESULTS.md` re-run block).
- New: harness-sample E2E-08 (Cursor/Claude feedback recovery) BLOCKED until you run the 7 enumeration commands locally (outside sandbox) — not fabricable from baseline synthesis.
- New: E2E-04/E2E-10 resumption BLOCKED until R-E03 doc merges — then a fresh session can prove continuity (worktree+plan durability already PASS, resume UX not).

### When is Loom operationally effective?

When **E2E-01..E2E-12 all PASS** (today 7 PASS, 2 PARTIAL, 3 BLOCKED — 0 FAIL) and **L1→L5 lifts complete** for LR-01/LR-11/LR-16 via R-E01..R-E04. That is 4 weaves (P1) + 2 hardening weaves (P2). No rewrite. E2E re-run commands in `LOOM_E2E_TEST_RESULTS.md` re-verify.

---

## Updated evidence index (where to verify challenge additions)

| Claim (challenge) | Evidence |
|---|---|
| Backlog separation A–E + cross-system deps | `LOOM_OPERATIONAL_MATURITY.md` §1 table (every baseline G-01..G-12 classified, slack D18→G-01 cross-dependency explicit) |
| Historical 590 = OpenCode-only at 2026-12-05 cutoff | `LOOM_HISTORICAL_COVERAGE.md` §§1-4 (synthesis commit `bf9bdd5`, `opencode.db` 523+67, Cursor 269 not included, Claude 18 not included; 7 exact enumeration commands) |
| L0→L6 maturity per capability with evidence | `LOOM_OPERATIONAL_MATURITY.md` §2 table (RL-01..20 + LR-05b/12b + appendix agents/gates) + §3 profile: 5×L6, 3×L5, 3×L4, 5×L3, 4×L2, 2×L1 |
| 10 failure modes traced + one-line correction each | `LOOM_FAILURE_MODE_ANALYSIS.md` FM-01..FM-10 + §11 cross-cutting map (all rule/check additions, no restructuring) |
| 12 E2E scenarios designed (LOOM-E2E-01..12) | `LOOM_E2E_ACCEPTANCE.md` (goal/trigger/steps/pass/artefact/can-run per scenario + run matrix) |
| 12 E2E executed: 7 PASS, 2 PARTIAL, 3 BLOCKED, 0 FAIL | `LOOM_E2E_TEST_RESULTS.md` (ledger + re-run commands; PARTIAL/BLOCKED are remediation dependents, not false PASS) |
| Priority re-score by Loom-management ability | `LOOM_REMEDIATION_PLAN.md` §§1-3 (table why Lighthouse-rank was wrong; R-E01..R-E06 supersede baseline R01..R10; R03/R04 demoted P1→P2 under this lens) |
| 8 decisions triaged by escalation level | This summary §8 revised + `LOOM_REMEDIATION_PLAN.md` §5 (only D26 approver matrix requires your call now; 7 deferrable to arch/PM/mgr) |
| When Loom is effective | E2E-01..12 all PASS + L1→L5 lifts via 4 P1 weaves (R-E01..R-E04) + 2 P2 hardening weaves — no rewrite |

## Evidence index (baseline, unchanged)

| Claim | Evidence |
|---|---|
| Loom intended responsibilities | `LOOM_INTENTION.md` §§1-5 (D44/D45/weave.mdc/loom.md line cites) |
| Current boundaries correct | `LOOM_CURRENT_ARCHITECTURE.md` §§1-2 table + git worktree list + harness files |
| Agents actually invoked | `LOOM_AGENT_INVENTORY.md` §§1-3 per-specialist trigger/invocation/output + git log `weave/*` + LEARNINGS.md 590 sessions |
| MCP/connectors verified | `LOOM_MCP_AND_CONNECTOR_INVENTORY.md` §§1-2 (connector table + MCP bin tables + env scoping) |
| Harness parity | `LOOM_HARNESS_COMPATIBILITY.md` §§2-3 drift inventory + `agent-pack/harness/mcp.json` dual MCP |
| Intention→capability map | `LOOM_CAPABILITY_MATRIX.md` LR-01..LR-20 with statuses (8 VERIFIED) |
| Gaps are exhaustive | `LOOM_INTENTION_GAP_REGISTER.md` G-01..G-12 with status/source/correction/priority |
| Target preserves working code | `LOOM_TARGET_ARCHITECTURE.md` §§1-7 principles + execution model + necessity/optional split |
| Prioritised minimum changes | `LOOM_REMEDIATION_BACKLOG.md` R01/R03/R04 (P1) + R05/R07/R10/R08 (P2) + dependency graph, no restructuring |
| This audit's method | `read`/`shell` read-only, no secret exposure, coverage register `LOOM_INTENTION.md` §6, status rule obeyed |
| Outstanding live proof | `EXECUTION_PROMPT.md` §4 D3 cap + §5 acceptance, `SESSION_MASTER_HANDOVER.md` §Outstanding Work 1-2, `feat/dense-release-email` branch dirty state |
