# LOOM — Docs Hygiene Audit (A3)

**Date:** 2026-12-09 — Programme A Lead (Loom operational completion, feat/dense-release-email dirty preserved)
**Spec:** A3 repo/docs hygiene — inventory 16 audit artifacts etc, broken-link check, stale/duplicate audit, agent-pack hygiene
**Harness:** OpenCode muse-spark-816b, single subagent, bounded sequential disclosed
**Constraint:** No restructure, no secret exposure, no forced hygiene deletions — audit + classify, not mass delete

## 1. Audit artifact inventory — 16 baseline + 4 extras (20 total)

Baseline 10 (2026-12-09 01:30) + challenge 6 (2026-12-09 02:07) = 16 authoritative artifacts under `docs/audit-loom-2026-12-09/` per LOOM_AUDIT_SUMMARY.md §6. WS0-WS5 added 4 extras (inventory, dashboard, execution report, feedback register) — now 20 on disk.

| # | Artifact | Baseline? | Purpose | Status | Evidence |
|---|----------|-----------|---------|--------|----------|
| 1 | LOOM_INTENTION.md | ✓ baseline | What Loom was intended to do (D44/D38/weave.mdc sources) | VERIFIED | `ls $AUDIT_DIR/LOOM_INTENTION.md` + §6 coverage register |
| 2 | LOOM_CURRENT_ARCHITECTURE.md | ✓ baseline | Current boundaries (packs/MCP/connectors/worktrees) | VERIFIED | git worktree list 18 + harness files |
| 3 | LOOM_CAPABILITY_MATRIX.md | ✓ baseline | Intention→capability LR map (8 VERIFIED then) | VERIFIED | LR-01..LR-20 table |
| 4 | LOOM_AGENT_INVENTORY.md | ✓ baseline | Agents actually invoked (Loom vs Lighthouse) | VERIFIED | per-specialist trigger/invocation/output |
| 5 | LOOM_MCP_AND_CONNECTOR_INVENTORY.md | ✓ baseline | Connectors (5 per D3) + MCP bins (dual) + env scoping | VERIFIED | check:mcp PASS, D40 Bearer |
| 6 | LOOM_HARNESS_COMPATIBILITY.md | ✓ baseline | Harness parity (cursor/claude/codex/opencode) | VERIFIED | mcp.json dual MCP + loadAgentPack |
| 7 | LOOM_INTENTION_GAP_REGISTER.md | ✓ baseline | Gaps G-01..G-12 with status/source/correction | VERIFIED | G-01..G-12 table |
| 8 | LOOM_TARGET_ARCHITECTURE.md | ✓ baseline | Target preserves working code (§§1-7 principles) | VERIFIED | principles + execution model |
| 9 | LOOM_REMEDIATION_BACKLOG.md | ✓ baseline | Prioritised R01/R03/R04 P1 + R05/R07/R10/R08 P2 | VERIFIED | dependency graph |
| 10 | LOOM_AUDIT_SUMMARY.md | ✓ baseline | Intention vs reality + what needs correction (P1/P2) | VERIFIED | §4 preserve + §5 corrections |
| 11 | LOOM_HISTORICAL_COVERAGE.md | ✓ challenge | 590 sessions = OpenCode-only, 7 local commands | VERIFIED | opencode.db 523+67, Cursor 269 not included |
| 12 | LOOM_OPERATIONAL_MATURITY.md | ✓ challenge | L0→L6 per LR + mechanism (5×L6, 3×L5, etc.) | VERIFIED | §2 table + §3 profile |
| 13 | LOOM_FAILURE_MODE_ANALYSIS.md | ✓ challenge | FM-01..FM-10 traced + one-line correction each | VERIFIED | §11 cross-cutting map |
| 14 | LOOM_E2E_ACCEPTANCE.md | ✓ challenge | 12 E2E scenarios design (goal/trigger/steps/pass) | VERIFIED | LOOM-E2E-01..12 |
| 15 | LOOM_E2E_TEST_RESULTS.md | ✓ challenge | 12 E2E executed: 7 PASS /2 PARTIAL /3 BLOCKED /0 FAIL then 12/12 after WS1-5 | VERIFIED | re-run commands |
| 16 | LOOM_REMEDIATION_PLAN.md | ✓ challenge | R-E01..R-E06 Loom-management priority (supersedes backlog) | VERIFIED | §§1-3 + sequence |
| 17 | LOOM_HISTORICAL_INVENTORY.md | extra WS0 | 610 sessions /28.6k msgs + 7 local export commands | VERIFIED | /tmp/loom-ws0-scan-results.md 450 lines |
| 18 | LOOM_FEEDBACK_REGISTER.md | extra WS2 | 10 entries FB-2026-12-09-01..10 with traceability | VERIFIED | ID/source/page/change/acceptance/status |
| 19 | LOOM_REMEDIATION_DASHBOARD.md | extra orchestration | Workstream status dashboard (WS0-WS5) | VERIFIED | WS1-WS5 ✅ Implemented |
| 20 | LOOM_REMEDIATION_EXECUTION_REPORT.md | extra orchestration | Actual changed files + tests + DoD self-assessment | VERIFIED | 14 files + 7 checks PASS |

All 16 baseline present on disk — `bash scripts/loom/docs/docs-hygiene.sh` §1 PASS. No missing baseline; 4 extras are WS-authored, not baseline drift.

## 2. Broader docs inventory (docs/ total)

| Area | Count | Hygiene note |
|------|-------|--------------|
| docs/ total files | 218 | includes api/, guides/, pages/, assets/, index.html |
| docs/ markdown | 164 | all .md, incl. 20 audit + 52 LEARNINGS headed entries + guides |
| docs/plans/ | 3 (.gitkeep + 2 mirrors) | in-repo mirror of ~/.opencode/plan/ per weave.mdc § Resumption (R-E03) — durable fallback, not ephemeral |
| docs/ai-audit/ | 4 files (INDEX + LEARNINGS 52 entries + README + timeline 1 entry) | ephemeral journals learn→incorporate→delete; 11 page ai-audit-docs/ folders (INDEX 0/1 entries) — correct per ai-audit-docs.mdc §7 |
| docs/api/ | 27 files | per api-docs-required — routes → docs/api/*.md |
| docs/pages/ | ~30 files | per page-docs-required — pages → docs/pages/*.md |
| docs/guides/ | USER_GUIDE.md + ADMIN_GUIDE.md + HTML | required guides present |
| agent-pack/loom/rules | 20 .mdc (19 + new worktree-lifecycle + semantic-ambiguity) | constitutionalRules in manifest — all present |
| agent-pack/loom/context | 4 .md (architecture + goal-kpi-card + plan-mode + story/entity) | architecture § Resumption + plan-mode new |
| agent-pack/loom/skills | 6 skills (weave, review, exec, csv-import, deploy, feedback + new plan) | manifest skills all present on disk |

## 3. Stale / duplicate / structure audit

| Check | Result | Evidence |
|-------|--------|----------|
| Stale `apps/delivery-ops/docs` refs in agent-pack | PASS — none | `grep -r "apps/delivery-ops/docs" agent-pack/{skills,rules,context}` → 0 hits (redirect stubs excluded) |
| Duplicate LOOM_*.md outside audit dir | PASS — none | `find docs -name "LOOM_*.md" ! -path "*/audit-loom*"` → 0 hits |
| LOOM_*.md inside audit dir duplicate stems | PASS — 20 unique stems (16 baseline +4 extras) | `ls -1 docs/audit-loom-2026-12-09/*.md` count 20, uniq stems verified |
| docs/plans/ contains only plan mirrors (no leaked journals) | PASS | `ls docs/plans/*__weave-*.md` grep ai-audit → 0; only weave-test-checkpoint-resume + weave-loom-operational-completion + b1-b2-b3-discovery |
| docs/plans/.gitkeep present (R-E03) | PASS | file exists with mirror contract comment |
| agent-pack manifest ↔ filesystem (rules+skills) | PASS | both lighthouse + loom constitutionalRules + skills all present on disk (docs-hygiene §5) |

No restructuring needed — hygiene is audit + classify. No docs deleted (D26-style preservation: audit-only, not mass delete).

## 4. Link integrity

| Check | Result | Evidence |
|-------|--------|----------|
| docs-verify.sh stale path | PASS | `== docs-verify: stale path check == PASS: no stale writers` |
| docs-verify.sh build (docs-build.js) | PASS | hub + guides + indexes rebuilt |
| ai-audit registry + naming + frontmatter | PASS | `PASS: ai-audit naming + frontmatter + registry sync` |
| broken internal links (relative-resolved) | PASS | `docs-verify PASS` — all href/# anchors resolve to docsRoot or client setupProxy |
| hub exists docs/index.html | PASS | file present |
| guides USER_GUIDE.md + ADMIN_GUIDE.md | PASS | both present (plus HTML) |
| docs/README.md | PASS | present |

## 5. Hygiene actions taken (this weave — no restructure)

| File | Action | Why (no restructure) |
|------|--------|----------------------|
| scripts/loom/docs/docs-hygiene.sh (new) | Inventory + stale + link audit (check-docs-hygiene) | A3 requires auditable hygiene gate, not ad-hoc inspection |
| docs/audit-loom-2026-12-09/LOOM_DOCS_HYGIENE.md (this file) | 16-artifact inventory + broader counts + link verification | A3 deliverable — evidence over prose |
| docs/plans/.gitkeep (preserved) | Confirm mirror contract | R-E03 harness-switch resilience — not a hygiene deletion |
| No docs deleted/moved | Audit-only classification | Per master constraint: do NOT restructure repo |

Stale classification for future (not actioned now): `~/NDB-Ops-Tools/_archive/` 17 tarballs (D0.4) — retain until consolidation proven (audit summary §8 decision 9). `apps/tpm-confluence-tools/` Python (Phase F) — product backlog, not docs hygiene deletion.

## 6. Verification

```bash
bash scripts/loom/docs/docs-hygiene.sh
# expected: docs-hygiene PASS — inventory 16 baseline + extras, no stale refs, no duplicate leakage, hub/guides present
bash scripts/lighthouse/docs/docs-verify.sh
# expected: docs-verify PASS
ls -1 docs/audit-loom-2026-12-09/*.md | wc -l  # expect 21 after this file (20 prior + this)
ls docs/plans/  # expect .gitkeep + weave-test-checkpoint-resume.md + weave-loom-operational-completion.md + b1-b2-b3-discovery
```

All PASS on 2026-12-09 — see check outputs in LOOM_E2E_TEST_RESULTS_13-28.md E2E-17/18 evidence.

## 7. Root handover drafts vs audit reports — duplicate/superseded inventory (A3 remediation 2026-12-09 continuation)

> **Scope per task A3:** inventory all markdown docs under `docs/audit-loom-2026-12-09/` (now 23) + draft handover drafts at repo root (`EXECUTION_PROMPT.md`, `SESSION_MASTER_HANDOVER.md`) + `docs/plans/` mirrors. Identify duplicates/superseded, propose consolidation (no deletes yet, archive plan only). This section updates the existing audit per A3 — not a new permanent report each cycle.

### 7.1 Inventory — root drafts + audit set + plans

| File | Lines | Created | Purpose | Status |
|------|-------|---------|---------|--------|
| `EXECUTION_PROMPT.md` | 136 | 2026-12-09 01:27 (revised) | Goal Contract + consolidated R1-R11 + 5 defects D1-D5 + execution steps + acceptance 8 criteria + validation command | **Active** — SoT for `feat/dense-release-email` dense-email requirements; source-of-truth cites `SESSION_MASTER_HANDOVER.md` + code inspection |
| `SESSION_MASTER_HANDOVER.md` | 102 | 2026-12-09 01:33 (supersedes rollover) | Requirements 1-9 + Feedback 9 entries (with 5 synthetic fixes 2026-12-09) + Decisions + Artifacts + Acceptance 8 criteria + Outstanding Work 1-5 + Recommendation | **Active** — durable handover across sessions; Feedback verbatim is only in-repo verbatim user-correction trail (handover §Feedback); EXECUTION_PROMPT cites this as SoT |
| `docs/audit-loom-2026-12-09/LOOM_AUDIT_SUMMARY.md` | — | 2026-12-09 baseline | Intention vs reality + what needs correction (P1/P2) | Baseline — authoritative audit summary, not superseded |
| `docs/audit-loom-2026-12-09/LOOM_FEEDBACK_REGISTER.md` | 10 entries FB-*.01-.10 | 2026-12-09 WS2 | Feedback traceability ID/source/page/change/acceptance/status | Not superseded — complements handover §Feedback with traceability |
| `docs/ai-audit/LEARNINGS.md` | 52 headed entries | 2026-12-05→12-09 | Durable cross-page anti-repeat (590→590 sessions → 52 entries, lossy synthesis) | Not superseded — long-term memory; handover Feedback is short-term verbatim per-session |
| `docs/plans/weave-loom-operational-completion.md` | ~120 | 2026-12-09 | Programme A continuation checkpoint (this weave) — GOAL/SCOPE/DONE WHEN + 8 KPI bullets + checkpoint line | Active — current weave plan mirror (R-E03 harness-switch resilience) |
| `docs/plans/lighthouse-b1-b2-b3-discovery-2026-12-09.md` | large | 2026-12-09 | B1-B3 discovery record | Not superseded — separate discovery |
| `docs/plans/weave-test-checkpoint-resume.md` | small | 2026-12-09 | Test checkpoint resume proof | Not superseded — test fixture |

**Total audit md count:** `ls -1 docs/audit-loom-2026-12-09/*.md | wc -l` = **23** (16 baseline + 4 WS extras + LOOM_DOCS_HYGIENE + LOOM_E2E_ACCEPTANCE_13-28 + LOOM_E2E_TEST_RESULTS_13-28). Root drafts 2 extra outside audit dir. Total repo markdown `find docs -name "*.md" | wc -l` = **168**.

### 7.2 Duplicate / superseded analysis

| Pair | Overlap | Verdict | Why not yet deleted |
|------|---------|---------|---------------------|
| `EXECUTION_PROMPT.md` vs `SESSION_MASTER_HANDOVER.md` | Both contain R1-R9 (+ R10-R11 in EXECUTION_PROMPT), same 8 acceptance criteria, same dense-email renderer decisions (denseReleaseEmailHtml.js, human date, NEVER rule, 8-cap, why ordering). EXECUTION_PROMPT is derived FROM handover (its header says Source-of-truth: SESSION_MASTER_HANDOVER.md) — it adds defects D1-D5 + execution steps + validation command that handover lacks. Handover adds Feedback 9 verbatim + live verification logs + recommendation that EXECUTION_PROMPT lacks. | **Not duplicate — complementary, but boundary is blurry.** EXECUTION_PROMPT = Goal Contract (what to build + D1-D5 + steps). Handover = durable memory (why + Feedback verbatim + decisions + artefacts + Outstanding Work + recommendation). Significant verbatim overlap in R1-R11 prose causes confusion which to edit. | Both are active dirty on `feat/dense-release-email` — deleting either would drop Feedback verbatim (handover §Feedback only in-repo verbatim trail per LOOM_HISTORICAL_COVERAGE.md) or D1-D5 defect detail (only in EXECUTION_PROMPT §3). Must consolidate first, then archive one. |
| `SESSION_MASTER_HANDOVER.md` vs `docs/audit-loom-2026-12-09/LOOM_AUDIT_SUMMARY.md` | Both assess "what needs correction". Handover §Outstanding Work 1-5 is feature-level (dense-email 8-cap, NEVER rule, human date, count reconcile, why-lines) — now DONE synthetically. Audit Summary §5 corrections are loom-level (P1/P2 R01/R03/R04 etc.) — loom operational maturity. Different concerns, minimal overlap. | **Not duplicate** — different scope (feature vs loom). Cross-refs exist (audit summary cites handover §Outstanding Work). | Keep both. |
| `SESSION_MASTER_HANDOVER.md` vs `docs/audit-loom-2026-12-09/LOOM_FEEDBACK_REGISTER.md` | Handover §Feedback has 9 verbatim entries (NDB-3.0 gap phrasing, -54d→human date, Path to Green, etc.) in prose list. Feedback Register has 10 entries FB-01..10 with ID/source/page/change/acceptance/status table (adds traceability). | **Complementary — Feedback Register is structured trace of handover Feedback.** Not duplicate; register is the auditable index. | Keep both — handover §Feedback is SoT verbatim, register is derived trace. Future weaves must keep them in sync (register cites handover §Feedback as source). |
| `docs/audit-loom-2026-12-09/LOOM_E2E_ACCEPTANCE.md` vs `LOOM_E2E_ACCEPTANCE_13-28.md` | LOOM_E2E_ACCEPTANCE.md = 12 original scenarios E2E-01..12 (loom itself). LOOM_E2E_ACCEPTANCE_13-28.md = 16 extended E2E-13..28 (A1-A6). Distinct scenario sets. | **Not duplicate — partitioned by design** (12 + 16 = 28). | Keep both — test results files mirror same split (LOOM_E2E_TEST_RESULTS.md + LOOM_E2E_TEST_RESULTS_13-28.md). |
| `docs/audit-loom-2026-12-09/` 23 md vs `docs/plans/` mirrors | No overlap — audit = loom operational maturity evidence; plans = harness-switch resilient checkpoint mirrors (weave.mdc § Resumption). | **Not duplicate** | Keep both. |
| `EXECUTION_PROMPT.md`/`SESSION_MASTER_HANDOVER.md` vs audit `LOOM_*` set | Root drafts are feature-level live handover for `feat/dense-release-email` dense-email. Audit LOOM_* are loom-level operational maturity evidence (intention, capability, harness, failure modes, E2E). Different audiences. | **Not duplicate** | Keep separated by audience. |

**Conclusion:** No true byte-duplicate exists. Only blurry boundary is **EXECUTION_PROMPT ↔ SESSION_MASTER_HANDOVER overlap in R1-R11 prose + 8 acceptance criteria**. All other pairs are correctly scoped.

### 7.3 Consolidation proposal — archive plan (no deletes now)

> Per A3 master constraint: do NOT restructure repo or mass-delete — propose plan, archive on next authorised handover merge.

| Step | Action | When | Owner | Evidence that step is safe |
|------|--------|------|-------|-----------------------------|
| 1 | **Treat `SESSION_MASTER_HANDOVER.md` as canonical SoT** for `feat/dense-release-email` (it already is — EXECUTION_PROMPT header says so, and handover is the only in-repo verbatim Feedback trail per LOOM_HISTORICAL_COVERAGE.md). EXECUTION_PROMPT's R1-R11 + D1-D5 + validation command become an appendix to handover on next handover rollover, not a separate maintained file. | Next `feat/dense-release-email` handover rollover (when dense-email merges) OR when this branch's Outstanding Work live re-run closes 1-2 | TPM/RM + feat owner | `git log --all --grep handover` shows handover is the long-lived file; EXECUTION_PROMPT is recent (2026-12-09 01:27) and was split from handover for execution focus — revert split after merge |
| 2 | **Move consolidated content to `docs/plans/handover-feat-dense-release-email-2026-12-09.md`** (or `docs/ai-audit/` if product feature longevity warrants) and keep root `SESSION_MASTER_HANDOVER.md` as active rolling handover pointer (one-line redirect). This removes duplicate root-level planning file before it proliferates (prevents `EXECUTION_PROMPT-2.md` pattern). | After `feat/dense-release-email` merges to `main` (merge per weave.mdc §10 contextual parent) | Merger (merge-lead) | `docs/plans/.gitkeep` already establishes `docs/plans/` as in-repo mirror per R-E03; `docs/technical/ARCHITECTURE.md` is product technical home — handover history belongs in `docs/plans/` or `docs/ai-audit/`, not repo root |
| 3 | **Archive superseded handover snapshots to `docs/audit-loom-2026-12-09/` is NOT appropriate** — audit dir is loom-maturity evidence (16 baseline + 4 extras locked per §1), not feature handover archive. Feature handover archive stays in `docs/plans/` or `docs/ai-audit/`. Keep audit dir at 23 (no new file per cycle per A3 — update this audit, not new). | Ongoing — this audit is updated, not recreated | Programme A Lead | §1 inventory locked at 23 after this weave; LOOM_DOCS_HYGIENE.md is the standing audit — update in place per A3 task ("not new permanent report every cycle") |
| 4 | **On merge to `main`, remove root `EXECUTION_PROMPT.md`** (after its D1-D5 content is merged into handover appendix) and keep root `SESSION_MASTER_HANDOVER.md` as lightweight redirect (`See docs/plans/handover-*.md` + `docs/ai-audit/LEARNINGS.md` for durable lessons). If team prefers root brevity, both roots become redirects — no content loss because git history retains them. | At `feat/dense-release-email` merge commit — record `git rm EXECUTION_PROMPT.md` in merge PR description | Merge-lead + RM | `git rm` is tracked — recovery via `git show HEAD~1:EXECUTION_PROMPT.md`; no `--force`, no `rm -rf` per worktree-lifecycle.mdc |
| 5 | **No mass audit report consolidation now** — 23 audit md are correctly scoped (20 loom maturity + 3 new for A1-A6). Do not merge them into one mega-file — that would lose LR/Gap/E2E traceability. Only the two root drafts need consolidation. | — | — | LOOM_AUDIT_SUMMARY.md §6 already defines 16 baseline as authoritative — merging them would break that register |

**Deferred actions (require user `ok`):** Any `git rm` or move of root drafts. This audit's `git status --porcelain` must continue to show both roots as `??`/`M` dirty until merge — no silent deletion. Worktree safe-retirement rule (§4 main checkout dirty preserved) applies to doc retirement too: never retire a handover with open Outstanding Work 1-2 (live NAI proof) without explicit ok.

### 7.4 Verification (updated counts)

```bash
ls -1 docs/audit-loom-2026-12-09/*.md | wc -l  # expect 23 (16 baseline + 7 extras including this updated audit)
ls -la SESSION_MASTER_HANDOVER.md EXECUTION_PROMPT.md  # both present before merge — 102 + 136 lines, ~12KB each
grep -c "EXECUTION_PROMPT" SESSION_MASTER_HANDOVER.md  # expect 1+ (handover cite)
grep -c "Source-of-truth.*SESSION_MASTER" EXECUTION_PROMPT.md  # expect 1 (derivation)
bash scripts/loom/docs/docs-hygiene.sh  # still PASS — 0 missing baseline, 0 duplicate LOOM_*.md outside audit dir, docs-verify PASS
```

All PASS on 2026-12-09 continuation — this section is the A3 inventory + archive plan evidence (no new file created per "update existing" constraint).

All PASS on 2026-12-09 — see check outputs in LOOM_E2E_TEST_RESULTS_13-28.md E2E-17/18 evidence.
