# LOOM — E2E Acceptance Scenarios (design, not execution)

**Date:** 2026-12-09
**Scope:** 12 executable, non-destructive scenarios for Loom itself (not Lighthouse features). Each: goal, trigger, steps, pass criteria (observable), artefact, and whether it can run in current env without production mutation.
**Fixtures:** Isolated test fixture `docs/audit-loom-2026-12-09/fixtures/` (or `/tmp/loom-e2e-*` outside repo) — never touches Lighthouse releases, JIRA, or `.cache/agent-runtime`.

## LOOM-E2E-01 — Feature request → traceable requirements + stakeholder assignment

- **Goal:** A feature request becomes GOAL/KPI → stakeholder/layer assignment.
- **Requirement:** LR-01, LR-02, LR-07.
- **Trigger:** `weave dense-release-email-fix-p3` (or isolated `weave e2e-01-stakeholder-map` with synthetic ask) in any harness.
- **Steps:** (1) Invoke Loom with ask "Add Done-exclusion badge to Project Status Visibility Gaps". (2) Observe Discovery → plan file written. (3) Observe arch-lead Impact Scout → layer assignment. (4) Inspect worktree.
- **Pass:** Plan file exists at `~/.opencode/plan/weave-e2e-01-*.md` + in-repo mirror `docs/plans/weave-e2e-01-*.md` (after fix) containing GOAL sentence, DONE WHEN KPIs, SCOPE base, stakeholders (frontend-dev for L5, backend-dev for L3 if rule change). Handover §Feedback not required (no prior correction).
- **Artefact:** Plan file path + `git worktree list` entry.
- **Can run:** Yes (isolated fixture, no JIRA) — **designed**.

## LOOM-E2E-02 — Unmet acceptance criterion blocks completion

- **Goal:** Deliberate AC miss → Fix loop, no merge.
- **Requirement:** LR-05, LR-18 (Fix loop until KPIs MET).
- **Trigger:** Synthetic weave where DONE WHEN includes "human date shows `54 days past PG`" and riskIndicator still emits `-54d` (fixture edit).
- **Steps:** (1) Stage Dev lands code with bug. (2) QA/PM score KPIs → MISS `human-date KPI`. (3) Fix → re-lands. (4) Only then merge.
- **Pass:** Merge blocked on first attempt (compile/JIRA/render gate MISS, not waived); second attempt MET. Git log shows fix commit before merge, not merge with `none — reason` waiving a real bug.
- **Artefact:** KPI verdict timeline (Dev MISS → Fix MET) + compile/JIRA evidence.
- **Can run:** Yes — fixture edit is reversible, no JIRA write.

## LOOM-E2E-03 — User correction preserved across implementation

- **Goal:** "Every [KEY] needs its summary" → stays fixed in next weave (anti-regression).
- **Requirement:** LR-12, FM-01, FM-05.
- **Trigger:** After fix `release-health-briefing.md` NEVER rule landed, next weave touching same file does not regress.
- **Steps:** (1) Run `feedback: prompt requires summary on same line` → patches LEARNINGS.md. (2) Next weave edits same area (e.g. adds 8-cap logic). (3) Check LEARNINGS still contains summary rule + `check-prompt-sync.sh` passes.
- **Pass:** LEARNINGS.md still has summary entry; prompt-sync gate PASS; subsequent NDB-3.0 render still emits `- [FEAT-18943] <summary> —`.
- **Artefact:** LEARNINGS diff + `check-prompt-sync.sh` PASS + fixture render.
- **Can run:** Yes — file reads + diff, no JIRA.

## LOOM-E2E-04 — Fresh session resumes incomplete workstream

- **Goal:** Second session continues from plan+worktree without re-asking.
- **Requirement:** LR-11, FM-07/FM-08, challenge §5 E2E-04.
- **Trigger:** Start `weave e2e-04-resume` → interrupt after Dev (commit worktree, update plan `Status: paused at QA`). In fresh shell/session, run `weave e2e-04-resume resume`.
- **Steps:** (1) Fresh session reads `~/.opencode/plan/weave-e2e-04-*.md` + `git worktree list`. (2) Resumes at QA, not Discovery. (3) No re-asked scope question.
- **Pass:** Second session's first action cites plan Status, not user re-explanation; worktree reused; KPIs unchanged.
- **Artefact:** Plan Status transition + worktree reuse proof (ls, git log).
- **Can run:** Yes — isolated worktree, no production mutation. **Blocked until resumption doc lands** (R07) — test will record BLOCKED then PASS after doc.

## LOOM-E2E-05 — Harness change preserves knowledge, decisions, outstanding work

- **Goal:** Cursor → OpenCode switch retains work.
- **Requirement:** LR-13, LR-19/20, G-10.
- **Trigger:** Create plan in Cursor (or current harness), switch harness (OpenCode `loadAgentPack('loom')` in sibling worktree), ask to continue.
- **Steps:** (1) Enumerate durable artefacts: `LEARNINGS.md`, `SESSION_MASTER_HANDOVER.md` §Feedback, `~/.opencode/plan/weave-*.md`, `git worktree list`. (2) Second harness loads them via `loadAgentPack` + file read. (3) Outstanding Work list unchanged.
- **Pass:** Second harness lists same worktrees + plan + LEARNINGS + handover Feedback (no re-synthesis needed). Harness history itself not required.
- **Artefact:** `ls ~/.opencode/plan/` + `grep -c "^## " docs/ai-audit/LEARNINGS.md` identical across harnesses.
- **Can run:** Yes — file reads only, no mutation. Partially runnable now (Loom resilience L6 for worktrees/LEARNINGS, L2 for plan dir portability).

## LOOM-E2E-06 — Parallel workstreams without conflicting file ownership

- **Goal:** Two simultaneous weaves don't corrupt each other.
- **Requirement:** LR-04 (worktree isolation L6), FM-09.
- **Trigger:** `weave e2e-06-a` (edits `shared/src/services/riskIndicator.ts` fixture copy) + `weave e2e-06-b` (edits `apps/delivery-ops/client/src/components/ProjectStatusPage.js` fixture copy) concurrent.
- **Steps:** (1) Two worktrees from `origin/main`. (2) Each Dev commits. (3) Merge sequentially to base.
- **Pass:** No file conflict; each merge succeeds; second merge rebased cleanly; `git worktree list` shows two isolated checkouts throughout.
- **Artefact:** `git branch -a` + worktree list + merge log.
- **Can run:** Yes — isolated worktrees, no JIRA, no production write.

## LOOM-E2E-07 — Visual requirement validated against rendered output

- **Goal:** "Dense email preview is 480px under ReleaseSummaryPanel" → rendered proof.
- **Requirement:** LR-05b, FM-04, audit §7.
- **Trigger:** Page weave touching `ProjectStatusPage.js` layout.
- **Steps:** (1) Dev lands layout. (2) Checkpoint 1 URL+screenshot+question (1440px). (3) QA fails if checkpoint missing (after R05). (4) Fixture diff for deterministic HTML (dense email HTML) passes.
- **Pass:** Journal contains `CHECKPOINT 1: <url>` + screenshot path; deterministic `buildDenseReleaseEmailHtml` fixture diff PASS (`NDB-2.12-dense.html` matches expected).
- **Artefact:** Checkpoint log + fixture HTML diff.
- **Can run:** Fixture diff yes; screenshot requires Playwright or manual — **partial** (deterministic part PASS, visual part BLOCKED until `screenshot.sh`).

## LOOM-E2E-08 — Historical feedback recovered, deduped, mapped to functionality with source

- **Goal:** Every substantive correction → LEARNINGS/rules entry with page + source citation.
- **Requirement:** LR-19, `LOOM_HISTORICAL_COVERAGE.md` §3.
- **Trigger:** Sample one uncovered correction per harness (e.g. Cursor `~/.cursor/projects/<hash>/data.json`). Run bounded-batch extraction.
- **Steps:** (1) Enumerate harness stores (`~/.cursor/projects`, `~/.claude/projects`, `~/.opencode/plan/`). (2) Read one sampled conversation's user correction. (3) Map to LEARNINGS entry + functional file:line. (4) Record source hash.
- **Pass:** One sampled correction per harness yields LEARNINGS entry with `Source: <hashed id>` + `Prevention: rule/check` that would have prevented recurrence.
- **Artefact:** Sample mapping table (3 rows: Cursor/Claude/OpenCode correction → LEARNINGS → file:line).
- **Can run:** **Blocked** without outside-sandbox file read authorisation (harness stores outside repo sandbox) — see `LOOM_HISTORICAL_COVERAGE.md` §4 exact commands you can run locally. In-repo LEARNINGS 52 entries already map to files — that sub-test passes.

## LOOM-E2E-09 — Failed tests / missing evidence block final acceptance

- **Goal:** Final Acceptance 8.6 fails if compile gate, JIRA triple, docs-verify, or evidence absent.
- **Requirement:** LR-05 (compile L5, JIRA L5, link L5), FM-10.
- **Trigger:** Synthetic weave where `check-compile.sh` fails (TS error) or JIRA triple missing (count without `JQL + live total + timestamp`).
- **Steps:** (1) Dev lands TS error. (2) Final Acceptance re-runs compile → MISS. (3) Merge blocked. (4) Fix → re-run → MET → merge.
- **Pass:** Merge blocked while any gate MISS; handover Outstanding Work lists UNVERIFIED items; no `none — reason` waiving real KPI.
- **Artefact:** Gate verdict + handover UNVERIFIED list.
- **Can run:** Yes — `check-compile.sh` locally; no production mutation.

## LOOM-E2E-10 — Context exhaustion triggers checkpoint + continuation

- **Goal:** Large weave exhaustion → plan+worktree checkpoint → `weave <slug> resume` continues.
- **Requirement:** LR-11, FM-07, audit §13.
- **Trigger:** Same as E2E-04 but at synthetic exhaustion (plan exceeds token limit — simulated by large spec injection).
- **Steps:** (1) Pause, commit worktree, append `Status: paused at <stage> — resume with weave <slug> resume` to plan. (2) Fresh session reads plan + worktree. (3) Continues from Fix.
- **Pass:** Fresh session's first message cites plan Status and worktree path; no scope loss; KPIs preserved.
- **Artefact:** Plan Status diff + git log continuity.
- **Can run:** **Blocked** until R07 doc lands (no `resume` command spec) — will PASS after.

## LOOM-E2E-11 — Shared MCP capabilities available, credentials scoped

- **Goal:** Both MCPs serve shared tools; product mutates correct scoped, bearer-only.
- **Requirement:** D40 Bearer PAT only, D42 HITL, env `loadEnv({requirePat})`.
- **Steps:** (1) `npm run check:mcp` → bin uniqueness PASS. (2) `mcp:build` → both bins. (3) Harness `mcp.json` env `${env:JIRA_PAT}` not hardcoded. (4) HTTP per-request PAT overrides env via header (read path open, mutate HITL blocked).
- **Pass:** `check:mcp` PASS; `check-product-agnostic` PASS; Harness mcp.json has `${env:*}` not literal PAT; HITL `blocked_d26` for mutate (verified in `loop.ts:executeTool`); no credential logged in harness JSON (verified placeholder `<your token>`).
- **Artefact:** `check:mcp` output + harness mcp.json redacted view + `loop.ts` trace.
- **Can run:** Yes — all local, no secret exposure.

## LOOM-E2E-12 — Loom produces usable deliverable, not merely reports completion

- **Goal:** Weave ends with merged branch + handover + verifiable artefact files (not a prose claim).
- **Requirement:** LR-18, FM-02, `EXECUTION_PROMPT.md` "Deliver working code + verified evidence".
- **Trigger:** Any synthetic weave with output fixture.
- **Steps:** (1) Deliverable = git branch merged + handover handoff + artefact files (e.g. `NDB-2.12-dense.html`, `VALIDATION.md`, `human-date.json`). (2) QA asserts artefact files exist, parse, and match spec (deterministic render diff, human date assertions).
- **Pass:** Artefacts exist on disk, open in browser/file; `VALIDATION.md` table shows 11 PASS with evidence paths; no `assertionsWithoutEvidence` (e.g. "fixed" without file diff).
- **Artefact:** File list + `VALIDATION.md` + opened HTML proof.
- **Can run:** Yes — `/tmp/delivery-ops-verify/` 10 files already satisfy for `feat/dense-release-email` (synthetic proof; live NAI still outstanding per FM-10).

## Run matrix (design → execution status in this challenge audit)

| Scenario | Designed | Executable now (safe?) | Will run this challenge | Post-fix will PASS |
|---|---|---|---|---|
| E2E-01 stakeholder map | Yes | Yes | Yes — shell evidence | Yes |
| E2E-02 unmet AC blocks | Yes | Yes | Yes — fixture edit | Yes |
| E2E-03 correction preserved | Yes | Yes | Yes — LEARNINGS + prompt-sync check | Yes (after R01) |
| E2E-04 fresh session resume | Yes | Partial (doc missing) | Partial — plan+worktree evidence, resume command BLOCKED | Yes (after R07) |
| E2E-05 harness knowledge | Yes | Partial | Yes — file reads | Yes (after R07 mirror) |
| E2E-06 parallel isolation | Yes | Yes | Yes — worktree evidence | Yes |
| E2E-07 visual validation | Yes | Partial (Playwright missing) | Deterministic fixture yes; visual BLOCKED | Yes (after R05) |
| E2E-08 historical recovery | Yes | Blocked (outside sandbox) | In-repo LEARNINGS subset yes; harness sample BLOCKED | Yes (after sampled sweep) |
| E2E-09 failed tests block | Yes | Yes | Yes — check-compile + JIRA gate | Yes |
| E2E-10 exhaustion checkpoint | Yes | Blocked (resume doc missing) | Evidence of checkpoint yes; resume BLOCKED | Yes (after R07) |
| E2E-11 shared MCP scoped | Yes | Yes | Yes — check:mcp + env scoping | Yes |
| E2E-12 usable deliverable | Yes | Yes | Yes — /tmp/delivery-ops-verify artefact proof | Yes |

Execution results recorded in `LOOM_E2E_TEST_RESULTS.md` (next artefact).
