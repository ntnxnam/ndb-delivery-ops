# LOOM — Remediation Plan (Loom-management priority, minimum corrections)

**Date:** 2026-12-09 — challenge audit, supersedes `LOOM_REMEDIATION_BACKLOG.md` ordering (content retained, priority re-scored by Loom-management ability, not Lighthouse defect urgency).
**Constraint:** Preserve working architecture; one feature one place; no restructuring; no Lighthouse logic change beyond prompt-sync guard; no credential exposure.
**Maturity lens:** Elevate L1→L5 items first (execution integrity), then L2→L5 (continuity), then L6 hardening.

## 1. Priority re-score (why Lighthouse-priority order was wrong)

Baseline backlog scored P1 by Lighthouse visible defect (e.g. Date Mover UI). Challenge re-scores by Loom's ability to reliably manage development:

| Rank driver (challenge §6) | Why it outranks Lighthouse UI | Baseline rank | Challenge rank |
|---|---|---|---|
| **Execution integrity** (FM-02/FM-03/FM-10: claims success without visible change; Review/QA miss AC; false success) | If Loom declares success falsely, every Lighthouse fix is suspect | P1 but split across R01/R03 | **P1** (R-E01) |
| **Persistent requirements / feedback durability** (FM-01/FM-05: feedback acknowledged not implemented; earlier feedback lost) | If requirements don't survive sessions, Loom cannot be a manager — it is a per-turn assistant | Not in baseline (implicit in R01) | **P1** (R-E02) |
| **Context checkpoint enforcement** (FM-07/FM-08: exhaustion interrupts, fresh session can't resume) | If context lost = sessions abandoned (user's top pain) | P2 (R07) | **P1** (R-E03) — lifted |
| **Harness-independent rules / prompt consistency** (FM-06: prompt drift across checkouts; G-10 portability smoke missing) | If prompts diverge across harnesses, Loom's own rules are non-deterministic | P1 (R01) | **P1** (R-E04) — grouped |
| **Stakeholder accountability** (who owns what AC, AC→KPI binding) | If no one owns an AC, no one can be asked | Implicit | **P1** (part of R-E01) |
| **Independent QA** (LR-09 L2, security PAUSED) | Advisory review not enforced = gaps pass | P2 | **P2** |
| **Browser / visual validation** (LR-05b L1) | Important for Lighthouse quality, but not Loom's management continuity | P2 (R05) | **P2** (unchanged) |
| **Parallel execution / integration safety** (LR-04 already L6) | Already resilient; monitoring only | P3 | **P3** |

## 2. Plan — 6 work packages (each = one weave, S ≤1 day unless noted)

### R-E01 — Execution integrity (P1 — must)

**Failure modes:** FM-02 (false success), FM-03 (QA miss AC), FM-10 (success despite missing evidence)
**Maturity lift:** LR-01 Discovery L2→L5, LR-05 QA L2→L5 for rendered output, LR-18 deliverable L3→L5

**Deliverables:**
1. **`agent-pack/loom/context/goal-kpi-card.md` (new)** — Goal KPI Card template: `GOAL / SCOPE base / DONE WHEN` bullets each with `→ KPI: <stage> / <evidence>` binding. Example: `R6 Every [KEY] has summary → KPI: prompt-sync gate (canonical+JS grep) + render fixture why-lines.json`. PM stage MISS if any DONE WHEN lacks a KPI.
2. **`agent-pack/loom/rules/weave.mdc` — Stage 0 validates card shape** — add `Goal KPI Card Shape Check` before Dev: fail if card lacks GOAL, DONE WHEN, SCOPE base, or unbound AC.
3. **`scripts/loom/checks/check-rendered-output.sh` (new)** — diff deterministic fixtures: `denseReleaseEmailHtml` `buildDenseReleaseEmailHtml` output (NDB-2.12 fixtures) vs `fixtures/expected/NDB-2.12-dense.expected.html`; `riskIndicator` human date assertions (`-54→54 past, 10→10 to`). Run in QA + Final Acceptance 8.6. Blocking for deterministic parts; AI parts via prompt-sync guard.
4. **`weave.mdc` Fix loop + PM gates tightened** — `none — reason` cannot waive a KPI that was MET=0; handover `UNVERIFIED` list must enumerate any synthetic-only evidence (e.g. live NAI outstanding). PM stage owns AC→KPI coverage.

**Evidence:** Next `weave e2e-02-*` synthetic AC miss stays MISS; `weave e2e-12-*` must emit artefacts + fixture diff PASS.

### R-E02 — Persistent requirements & feedback durability (P1 — must)

**Failure modes:** FM-01, FM-05 (feedback not implemented / lost)
**Maturity lift:** LR-12 knowledge L5→L6 for handover, LR-01 requirements durability L2→L5

**Deliverables:**
1. **`agent-pack/loom/rules/weave.mdc` — Handover rule** — "Every user correction in this session (bug report, re-steer, 'don't do X again') → verbatim line appended to `SESSION_MASTER_HANDOVER.md` §Feedback: `YYYY-MM-DD — <one-line correction> — <file:line or <page> route> — session <slug>`". Irrespective of `feedback` skill trigger. Handover is the only in-repo verbatim trail that survives harness switches.
2. **`agent-pack/loom/skills/feedback/SKILL.md` — add handover append** — step 5 now also appends to handover verbatim (one line per correction) + existing LEARNINGS patch.
3. **`loom.md` pre-weave read expanded** — before Discovery, read `SESSION_MASTER_HANDOVER.md` §Feedback + `docs/ai-audit/LEARNINGS.md` (both). One line in loom.md, not a new skill.

**Evidence:** After R-E02, `grep -c "YYYY-MM-DD —" SESSION_MASTER_HANDOVER.md` grows per session with verbatim corrections; next weave's Discovery cites handover entry for scoped work.

### R-E03 — Context checkpoint enforcement + resume UX (P1 — lifted from P2)

**Failure modes:** FM-07, FM-08 (exhaustion interrupts, fresh session can't resume)
**Maturity lift:** LR-11 recovery L2→L5, LR-10 context mgmt add resumption L5→L6

**Deliverables:**
1. **`agent-pack/loom/context/architecture.md` + `weave.mdc` appendix — § Resumption** — exact contract:
   - Checkpoint = `~/.opencode/plan/weave-<slug>.md` Status field + `git worktree list` entry + last committed worktree.
   - On pause: `git add -A && git commit -m "WIP: paused at <stage>"` in worktree, append `Status: paused at <stage> — resume with \`weave <slug> resume\`` to plan, reply continuation line.
   - Resume command: `weave <slug> resume` (or `/weave resume <slug>` per harness) — loads plan, `cd` to worktree, continues from Fix/QA as per Status.
   - In-repo mirror: plan also written to `docs/plans/weave-<slug>.md` (git-ignored draft) for harness switch (loom.md checkpoint fallback).
2. **`agent-pack/loom/identity/loom.md` — add resume invocation** — loom recognises `resume` suffix, skips Discovery, loads plan.

**Evidence:** `weave e2e-04-*` pause → fresh shell `weave e2e-04-* resume` continues from QA without re-ask (E2E-04 PASS).

### R-E04 — Harness-independent prompt/rule consistency (P1)

**Failure modes:** FM-06 (prompt drift across checkouts), G-10 portability smoke missing, LR-13 portability L3→L5
**Maturity lift:** LR-14 model-adjacent consistency, G-08 prompt-sync P1, G-10 harness L3→L5

**Deliverables:**
1. **`scripts/lighthouse/checks/check-prompt-sync.sh` (new, P1)** — asserts: (a) `agent-pack/lighthouse/prompts/production/release-health-briefing.md` contains `NEVER output [KEY] without its <summary>`; (b) `apps/delivery-ops/server/services/naiService.js` contains same; (c) normalized diff of the NEVER block empty. Fail CI if any false. Wire into `npm run check` (= `npm run check:prompt-sync && …`).
2. **`scripts/loom/harness/smoke-harness.sh` (new, P1-lite)** — loads `loadAgentPack('loom')` + `loadAgentPack('lighthouse')`, asserts `check-mcp-bins-unique`, `check-no-localhost`, port contracts (`grep PORT client/package.json` 8899, `grep PORT apps/delivery-ops/server/.env.example` 8001). Run before any `weave` that touches harness adapters; not every weave.
3. **`agent-pack/harness/install.sh` — ensure idempotency** — document that switching harnesses requires re-running `install.sh --harness <name>` to regenerate adapters (already true, add to `agent-pack/lighthouse/adapters/future-host.md` § Harness portability).

**Evidence:** `npm run check` fails on prompt skew; `smoke-harness.sh PASS` on Cursor + OpenCode.

### R-E05 — Stakeholder accountability + independent QA (P2)

**Failure modes:** FM-09 hypothetical (incompatible parallel edits) not yet observed; LR-09 independent validation L2
**Maturity lift:** LR-07 delegation L3→L4, LR-09 L2→L4

**Deliverables:**
1. **`weave.mdc` — delegation log** — after Dev, emit `DELEGATION: <file> → <specialist>` (frontend-dev L5 vs backend-dev L2-4) in journal. Not a new specialist — just a log line enabling FM-09 monitoring via E2E-06. If conflict recurs, promote to `check-worktree-ownership.sh` (P3).
2. **Re-enable security sub-agent explicitly or document `PAUSED` reason** — `AGENTS.md` header `<!-- PAUSED: Security stage -->` stays, but Retro must state `none — security PAUSED until <date/reason>` (no silent skip). `skills/review` (multi-model) and `skills/exec` log model list in journal `Review models: <list>` (one line, not essay).

**Evidence:** E2E-06 parallel isolation still PASS; review models logged per weave; security skip explicit not silent.

### R-E06 — Browser / visual validation (P2 — unchanged)

**Failure modes:** FM-04 UX regresses, LR-05b L1
**Deliverables:** Enforce `weave-continuous-improvement.mdc` §2 checkpoints: Final Acceptance 8.6 MISS if `CHECKPOINT 1/2` not logged with URL+screenshot+question. Optional `scripts/loom/checks/screenshot.sh` Playwright helper flag-gated for page weaves (not mandatory install). Deterministic fixture diff (R-E01) already covers non-visual regressions.

## 3. What moves to P3 / deferred (with reason)

| Baseline item | New rank | Why deferred under challenge lens |
|---|---|---|
| Slack connector G-01 stub | P3 | Shared transport C, no Loom management impact until D18 caller exists; stub still useful but not P1 |
| Date Mover React form G-03 (R03) | **P2** (was P1) | Lighthouse product UI, not Loom management; backend already wired (audit trail exists via service), UI is valuable but not blocking Loom continuity |
| D26 role gate G-04 (R04) | **P2** (was P1) | Shared/P1 for product `mutate` correctness, but not Loom management continuity — HITL correctly blocks (secure default); role gate is small TS change but needs decision 1 |
| Umbrella manifest shim G-09 | P3 | Harness migration housekeeping, no management impact |
| Automation daemon G-06 | P3 | Post-merge auto-reopen is enhancement, not continuity |
| Phase F Gates Checklist G-11 / chart catalog | P3 (Lighthouse product backlog) | Not Loom remediation |
| In-repo historical re-extraction (full) | P3 | One sampled `feedback` sweep (E2E-08) sufficient; full re-import is bounded-batch anti-pattern |

## 4. Sequence (next 2 weeks, S ≤1 day per weave)

```
Week 1: R-E01 Goal KPI Card template + check-rendered-output (execution integrity)
Week 1: R-E02 Handover durability + pre-weave read (feedback persistence)
Week 1: R-E04 prompt-sync CI + harness smoke (consistency)
Week 2: R-E03 resumption contract + in-repo plan mirror (checkpoint enforcement)
Week 2: R-E05 delegation log + review model logging + R-E06 checkpoint enforcement
        → run E2E suite E2E-01..E2E-12 (expect 12 PASS after sequence)
        → one live NAI proof for synthetic→live gap (FM-10 UNVERIFIED → verified)
```

All weaves land on `main` sequentially; no parallel weaves editing `weave.mdc` concurrently (to avoid merge conflict).

## 5. Dependencies on external decisions (challenge §8 filter)

Only decision 1 (D26 approver matrix: RM/TPM for gate moves 11067/35863/35864 vs PM/Admin for Confluence writes) blocks R-E04→R-E05 execution of `mutate` gates; the rest of remediation proceeds without user input. All other 7 decisions are safe to defer to PM/Arch/Eng Mgr (see updated audit summary §8 for full triage).

## 6. Acceptance — when is Loom operationally effective?

Loom is effective when **E2E-01..E2E-12 all PASS** (including partials E2E-04/E2E-07/E2E-10 now PASS after R-E03/R-E06) and **maturity L1→L5 lifts complete** for LR-01/LR-11/LR-16. That is 4 weaves (R-E01..R-E04) + 2 hardening weaves (R-E05/R-E06). No rewrite.

## 7. Comparison to baseline backlog (traceability)

| Challenge work package | Covers baseline R* | Covers gaps | Covers failure modes |
|---|---|---|---|
| R-E01 execution integrity | R01 sliver (AC→KPI), new | G-03/08 slivers, LR-01/18 | FM-02/03/10 |
| R-E02 handover durability | New (was implicit) | G-12, LR-19/12 | FM-01/05 |
| R-E03 checkpoint resumption | R07 (+ mirror) | G-07, LR-11/10 | FM-07/08 |
| R-E04 prompt/harness consistency | R01 + R10 | G-08/10, LR-13/14 | FM-06 |
| R-E05 accountability / QA | New | LR-07/09, FM-09 | FM-03 sliver |
| R-E06 visual checkpoint enforcement | R05 | G-05, LR-05b | FM-04 |

Baseline R03 (Date Mover UI) and R04 (D26 gate) retained as P2 Lighthouse/shared follow-ons, not removed.
