# LOOM — Failure Mode Analysis (pipeline-traced)

**Date:** 2026-12-09
**Method:** For each user-observed failure signal (challenge preamble) + audit-observed mode, trace the pipeline, identify root cause / hypothesis, responsible component, existing prevention, enforcement, evidence, and minimum correction. No fabricated evidence; hypotheses labelled.

## How a user request flows (for tracing)

```
User ask → (Loom Discovery?) → Goal KPI Card → worktree → Dev (frontend/backend/connector) → Compile Gate 1.7
  → Review (multi-model) → QA (JIRA triple + link integrity) → UX (story-loop) → PM (goal fit)
  → Exec (high-level→detail) → JIRA check → Fix loop → Doc 8.5 (ephemeral journal + LEARNINGS + rules)
  → Final Acceptance 8.6 (QA owns UX) → API Data Gate 8.7 → Retro 8.9 → Merge 10 → handover
```

## 1. User feedback is acknowledged but not implemented

| Field | Detail |
|---|---|
| **Signal** | Repeated feedback not incorporated; prompt corrections without reliable execution |
| **Root cause (verified)** | Two distinct losses: (1) `feedback` skill (`agent-pack/loom/skills/feedback/SKILL.md`) is **explicit-trigger only** (`feedback`/`learn` + `weave`/`session` phrase, no auto-trigger — Hard rules: "Never learn without explicit user trigger"). User corrections in normal chat that don't contain that phrase are not captured. (2) `pm-lead` Discovery skipped for crisp asks (`one-shot.mdc` "ask at most once, then execute" → auto-proceed; Goal KPI Card may be one-liner without traceability). |
| **Responsible** | `feedback` skill gating + `weave.mdc` Discovery conditional + no persistent requirements store |
| **Existing prevention** | `feedback` skill (escape hatch for non-weave sessions) + `ai-audit-docs.mdc` §7 (Mistakes & Corrections per weave) + LEARNINGS.md `Before a weave: read LEARNINGS.md` |
| **Enforced?** | No. Feedback capture requires user to say `feedback`; `ai-audit-docs` only runs for weaves that touch pages; Q&A sessions have no mandatory capture. |
| **Evidence** | `docs/ai-audit/LEARNINGS.md` — 52 entries, last synthetic 2026-12-05; user-reported failures (handover §Outstanding Work: prompt skew still failing after prior fix) show corrections re-appearing. `8266ad1 docs(audit): record user-pointed mistakes — sidebar landing, prompt skew` proves manual post-hoc capture, not pipeline capture. |
| **Minimum correction** | Keep `feedback` explicit-trigger (correct — avoids silent noise). Add: at session end (any session with user corrections), Loom appends verbatim correction to `SESSION_MASTER_HANDOVER.md` §Feedback (already done for 9 corrections — formalise as `weave.mdc` handover rule: "Every user correction → handover verbatim line + link to file:line"). Then next weave's Discovery reads handover, not just LEARNINGS. File: `agent-pack/loom/rules/weave.mdc` + `agent-pack/loom/skills/feedback/SKILL.md` (add handover append step). |

## 2. Developer reports completion without changing expected output

| Field | Detail |
|---|---|
| **Signal** | AI claiming corrections completed when visible results unchanged |
| **Root cause (hypothesis, strongest)** | Compile-only verification: `check-compile.sh` (tsc + node --check) + `check:compile PASS` treated as "done", but rendered product (email HTML, page UI, AI briefing text) not inspected. `weave.mdc` QA stage's JIRA triple applies only to counts/metrics; generic UI/text regressions (e.g. duplicate AI on `/project-status`, human date still `-54d`) have no rendered-output gate. Developer can pass compile and declare success. |
| **Responsible** | Developer stage + QA stage (missing rendered-output check) + no product-level acceptance fixture |
| **Existing prevention** | QA `JQL + live total + timestamp` triple (counts only); API Data Gate (empty AI / dead endpoints); compile gate (types only) |
| **Enforced?** | Yes for types/counts; no for rendered text/HTML |
| **Evidence** | `/tmp/delivery-ops-verify/VALIDATION.md` synthetic unit checks pass, but `SESSION_MASTER_HANDOVER.md` §Outstanding Work 1-2 still requires live NAI proof — synthetic PASS ≠ live render PASS. Prior defect D2 (7-Day summaries) passed prompt grep but still emitted ticket-only lines at NAI runtime. |
| **Minimum correction** | Add **output fixture** per weave: weave writes `fixtures/<slug>/expected-output.md` (golden text/HTML snapshot) during Dev; QA/Final Acceptance `diff` actual rendered output against it (deterministic parts) + spot-check AI parts via `prompt-sync` + `valid-keys` guards. Non-AI deterministic rendering (dense email Breakdown/Highlights/Gaps, date phrasing in `riskIndicator.ts`) already fixture-testable. File: `agent-pack/loom/rules/weave.mdc` Stage 3 QA (add `rendered-output fixture` check) + `scripts/loom/checks/check-rendered-output.sh` (diff fixture). |

## 3. Review and QA fail to detect an unmet requirement

| Field | Detail |
|---|---|
| **Signal** | Review + QA report PASS despite missing acceptance criterion |
| **Root cause (verified)** | `LOOM-E2E-02` not runnable pre-fix: Goal KPI Card's acceptance criteria not bound to a blocking KPI. `weave.mdc` permits `N/A` for any KPI omitted from the card; PM sign-off checks "goal fit" holistically, not per-AC. Review (`multi-model-review`) and Exec (`exec-perspective`) are advisory — `AGENTS.md:1` "Neither replaces the pipeline." Security stage `PAUSED`. So missing AC has no enforced gate. |
| **Responsible** | `weave.mdc` Goal KPI Card builder + PM stage + absent acceptance mapping |
| **Enforced?** | No. |
| **Evidence** | `agent-pack/loom/rules/weave.mdc` table: Code Review + QA + UX + PM all score against Goal KPI Card, but card itself not validated. `SESSION_MASTER_HANDOVER.md` §Acceptance: 3/8 criteria failing → PASS transition required manual handover, not pipeline gate. |
| **Minimum correction** | Require **AC → KPI binding** in Goal KPI Card: every acceptance bullet maps to one stage KPI (QA or API Data or render fixture). PM stage MISS if any AC has no covering KPI. Add `GOAL_KPI_CONTRACT.md` template under `agent-pack/loom/context/` (R01 in backlog). File: `weave.mdc` Stage 0 (validates card shape) + `weave-continuous-improvement.mdc` §3 (retro checks AC coverage). |

## 4. UX requirements regress (layout, density, copy still wrong after fix)

| Field | Detail |
|---|---|
| **Signal** | UX regressions; VP phrasing still generic after fix |
| **Root cause (verified)** | No visual-render gate: `LR-05b` = L1 (defined, not implemented). `weave-continuous-improvement.mdc` §2 three checkpoints (after layout/interactions/before Merge) exist but are deferrable (`CHECKPOINT deferred — user async, proceeding per reason`) and not a QA MISS if skipped. Visual regressions (480px preview, header pills, `57pp gap` phrasing) caught only by human, not by gate. |
| **Responsible** | QA/Final Acceptance + checkpoint enforcement |
| **Enforced?** | No. |
| **Evidence** | Handover §Feedback: `broad schedule compression + stale + missing recovery too generic` re-appeared after prior fix. `denseReleaseEmailHtml.js` `getWhyLines` required ordered `child count → slips → narrative → QI post-CG` to address — prior deterministic field jargon passed QA's generic checks. |
| **Minimum correction** | Enforce checkpoint gates: `weave.mdc` Final Acceptance 8.6 MISS if `CHECKPOINT 1/2` not logged with URL+screenshot+question in journal; optional `scripts/loom/checks/screenshot.sh` Playwright helper flag-gated for page weaves (R05). Add VP copy fixture to LEARNINGS: every Red/Yellow `↳` why must match `getWhyLines` order, checked via `why-lines.json` fixture. |

## 5. Earlier feedback is lost (not durable)

| Field | Detail |
|---|---|
| **Signal** | Loss of context and continuity; requirements lost across harnesses/sessions |
| **Root cause (verified)** | Ephemeral journals deleted by design (`ai-audit-docs.mdc` §7 `git rm` journals after incorporate), so per-page detail lost except durable promotion to LEARNINGS/rules. `SESSION_MASTER_HANDOVER.md` §Feedback is manual, not pipeline-mandatory. Harness chat history not project memory (correct), but no compensating durable correction log per session. |
| **Responsible** | `ai-audit-docs.mdc` ephemeral discipline (correct) + missing handover rule |
| **Enforced?** | Ephemeral delete L6 enforced (M ISS if journal kept); handover append not enforced. |
| **Evidence** | `docs/ai-audit/LEARNINGS.md` collapsed 590 sessions → 52 entries (lossy); `SESSION_MASTER_HANDOVER.md` §Feedback preserves only 9 verbatim corrections — any correction not re-quoted by user in next session and not containing `feedback` trigger is not durable. |
| **Minimum correction** | Same as FM-01: make `SESSION_MASTER_HANDOVER.md` §Feedback append mandatory for every user correction (verbatim line + file:line + date) via `weave.mdc` handover rule, irrespective of `feedback` skill trigger. Next weave Discovery reads handover, not just LEARNINGS. |

## 6. Prompt changes in one harness but not another

| Field | Detail |
|---|---|
| **Signal** | Prompt corrections unreliable across harnesses; repeated prompt corrections |
| **Root cause (verified)** | Canonical `agent-pack/lighthouse/prompts/production/*.md` ↔ `apps/delivery-ops/server/services/naiService.js` JS constants are duplicated, not derived. No CI sync gate exists (G-08). Harness `mcp.json` may cache stale prompt via env-injected NAI vars? No — prompts are file-loaded at request time, not harness-cached. So harness divergence is actually `server/services` drift, not harness store divergence — same code runs on every harness (fixed ports 8899/8001, single React runtime). Harness difference is illusion of drift when `server/services` not yet committed/pushed to other harness's checkout. |
| **Responsible** | `ai-config-sync.mdc` (declares 4-file sync) + missing `check-prompt-sync.sh` |
| **Enforced?** | No CI guard. |
| **Evidence** | `EXECUTION_PROMPT.md` D2: `NEVER output [KEY] without summary` required in both canonical + JS mirror; `SESSION_MASTER_HANDOVER.md` §Decisions acknowledges mirror; `/tmp/delivery-ops-verify/prompt-sync.json` `inSync true` only after manual fix. |
| **Minimum correction** | R01: `scripts/lighthouse/checks/check-prompt-sync.sh` (grep `NEVER output [KEY] without its <summary>` in both, normalized diff empty) wired into `npm run check` chain (P1). |

## 7. Context exhaustion interrupts execution

| Field | Detail |
|---|---|
| **Signal** | Loss of context and continuity; sessions abandoned after repeated failures |
| **Root cause (verified)** | Very large weaves (quality-loop full UI 20+ files, cfdcfi quadrants) hit model token limits mid-pipeline. No exhaustion metric, no auto-split, no `weave <slug> resume` command. Recovery is manual: commit worktree + update plan Status + re-invoke. `weave.mdc` has no `§ Resumption`. |
| **Responsible** | `loom.md` + `weave.mdc` (no resumption contract) + harness model limit (D) |
| **Enforced?** | No. |
| **Evidence** | Quality-loop `lighthouse-loom-bulletproof.md` 24k + 20-file weaves imply large contexts; `EXECUTION_PROMPT.md` 24k-equivalent spec caused NDB-3.0 31-feature payload to timeout muse-spark (analogous exhaustion at product layer). No `resume` command in `weave/SKILL.md`. |
| **Minimum correction** | R07: Document resumption token — `~/.opencode/plan/weave-<slug>.md` + worktree path; `weave <slug> resume` continues from Fix; commit worktree before pause; append `Status: paused at <stage>` to plan. File: `agent-pack/loom/context/architecture.md` + `weave.mdc` appendix. |

## 8. Fresh session cannot resume accurately (requirements lost)

| Field | Detail |
|---|---|
| **Signal** | Difficulty preserving requirements across harnesses/sessions; abandoned sessions |
| **Root cause (verified)** | Plan dir `~/.opencode/plan/` outside repo (not surviving `git worktree move` or harness switch without docs). `SESSION_MASTER_HANDOVER.md` rollover is manual (CONSOLIDATE executed per handover footer). No structured `GOAL_KPI_CONTRACT` artefact in-repo. |
| **Responsible** | Loom plan checkpoint (outside-repo path) + manual handover |
| **Enforced?** | No in-repo checkpoint. |
| **Evidence** | `ls /Users/namratha.singh/.opencode/plan/` 17 files, none in-repo; `main` has no `docs/plans/` or `.opencode/plan` committed; handover is the only cross-session requirements record. |
| **Minimum correction** | Add in-repo fallback: mirror plan to `docs/plans/weave-<slug>.md` (git-ignored? or committed as `docs/plans/` draft) when written to `~/.opencode/plan/`; `weave.mdc` Stage 0 Detect handles both paths. Also formalise handover append (FM-01). File: `weave.mdc` Stage 0 + `loom.md` checkpoint contract. |

## 9. Multiple agents make incompatible changes (conflicting file ownership)

| Field | Detail |
|---|---|
| **Signal** | Manual intervention to coordinate work Loom should manage |
| **Root cause (hypothesis, not observed failure)** | Worktree isolation prevents this for today's usage (15 open weaves, no file conflict observed). Risk arises only if two parallel sub-agents within one weave edit same file (e.g. frontend + backend both touch `shared/src/domain/`). Current guard is "one feature one place" convention + `frontend-dev` owns L5, `backend-dev` L2-4, `connector-dev` L1 — but not linted. |
| **Responsible** | Loom delegation (parallel sub-agents) + missing file-ownership lint |
| **Existing prevention** | `weave.mdc` §0.3 rules: one GOAL per worktree, merge to correct base; `minimal-architecture.mdc` layer ownership; `merge-rebase-policy.mdc` |
| **Enforced?** | Worktree isolation L6 enforced (Blocking STOP on dirty status); intra-weave ownership not enforced. |
| **Evidence** | No incompatible-change incident in git log; `git branch -a` shows isolated weaves; `LOOM_E2E-06` designed to verify non-conflict. |
| **Minimum correction** | Only if FM recurs: add `scripts/loom/checks/check-worktree-ownership.sh` (grep touched files against layer table, fail if L5 file touched by backend-dev without frontend-dev). Today low priority (P3) — monitor via `LOOM_E2E-06` execution. |

## 10. Orchestrator declares success despite missing validation evidence

| Field | Detail |
|---|---|
| **Signal** | Sessions abandoned because AI claimed completion when visible unchanged |
| **Root cause (verified)** | `EXECUTION_PROMPT.md` "Deliver working code + verified evidence" vs `weave.mdc` Retro "ship ≥1 concrete improvement or `none — <reason>`" — Retro can pass with `none` even when KPIs unmet if waived. More concretely, `SESSION_MASTER_HANDOVER.md` §Acceptance shows 8 criteria synthetic PASS but Outstanding Work 1-2 still require live NAI proof — synthetic PASS treated as user-visible success. |
| **Responsible** | `weave.mdc` Fix loop + PM/Exec sign-off + handover writer |
| **Enforced?** | Fix loop enforces KPI MET or waived; PM checks "goal fit" holistically — not per-AC binding, so waived KPIs can hide missing evidence. |
| **Evidence** | `SESSION_MASTER_HANDOVER.md` §Acceptance: all 8 criteria PASS synthetically, yet handover lists one live validation outstanding ("Run one live `POST /api/ai/release-summary NDB-3.0` … not claimed without token"). That live gap is disclosed, but prior sessions may not have disclosed it. |
| **Minimum correction** | FM-02 output fixtures + FM-03 AC→KPI binding: success requires (a) every AC mapped to a KPI, (b) every KPI has blocking evidence (compile/JIRA triple/render fixture/live NAI where applicable), (c) handover Outstanding Work explicitly lists unverified items. File: `weave.mdc` Fix+PM+Retro gates (add `UNVERIFIED` list to handover, never empty on first synthetic PASS). |

## 11. Cross-cutting correction map (minimum, no restructuring)

| Failure mode | Correction | File(s) | Backlog item |
|---|---|---|---|
| FM-01 Feedback acknowledged not implemented | Handover append mandatory for every user correction + next Discovery reads handover | `weave.mdc` handover rule, `feedback/SKILL.md` (add handover step), `loom.md` pre-weave read | P1 (new — reframes R01 sliver) |
| FM-02 Claims success without visible change | Rendered-output fixture + diff in QA/Final Acceptance | `weave.mdc` Stage 3/8.6, `scripts/loom/checks/check-rendered-output.sh` | P1 |
| FM-03 Review/QA miss unmet AC | AC→KPI binding + GOAL_KPI_CONTRACT template | `weave.mdc` Stage 0, `agent-pack/loom/context/goal-kpi-card.md` (new), `weave-continuous-improvement.mdc` | P1 |
| FM-04 UX regresses | Enforce 3 checkpoints (M ISS if missing URL+screenshot) + optional Playwright | `weave.mdc` 8.6, `weave-continuous-improvement.mdc` §2, `screenshot.sh` | P2 (R05) |
| FM-05 Earlier feedback lost | Same as FM-01 (handover durable) + in-repo plan mirror | `weave.mdc`, `loom.md` | P1 |
| FM-06 Prompt drift across checkouts | Prompt-sync CI gate | `scripts/lighthouse/checks/check-prompt-sync.sh` → `npm run check` | P1 (R01) |
| FM-07 Context exhaustion | Resumption token doc, `weave <slug> resume` | `agent-pack/loom/context/architecture.md`, `weave.mdc` appendix | P2 (R07) |
| FM-08 Fresh session can't resume | In-repo plan mirror + handover durable | `weave.mdc` Stage 0, `loom.md` | P2 (R07 variant) |
| FM-09 Incompatible parallel changes | Monitor via E2E-06; ownership lint only if recurs | `check-worktree-ownership.sh` (P3) | P3 |
| FM-10 False success | AC→KPI binding + render fixture + explicit UNVERIFIED list | `weave.mdc` PM/Retro/handover | P1 |

All corrections are rule/check additions (1 template, 2 checks, handover contract) — no restructuring, no Lighthouse logic change, no credential exposure.
