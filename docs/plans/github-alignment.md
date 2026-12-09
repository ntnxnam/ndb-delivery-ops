# GitHub Alignment — Loom Operational Completion (A5)

**Date:** 2026-12-09 — Programme A Lead (feat/dense-release-email dirty preserved)
**Branch:** `feat/dense-release-email` — HEAD `8266ad1` (2 ahead / 9 behind `origin/main`, unpushed)
**Remote:** `https://github.com/ntnxnam/ndb-delivery-ops.git` — default `main`, no force-push
**Constraints:** No restructure, no secret exposure (`${env:*}` not literal PAT), no bypass D26 (blocked_d26 preserved for unauthorized), no force-push, bounded sequential disclosed

## 1. Q1 / Q2 locked decisions (applied here)

- **Q1 B — Gate field dates via productService D34 (team-scoped, not release-level Versions API):** Code Complete `customfield_11067`, Commit Gate `customfield_35863`, Promotion Gate `customfield_35864` are per-issue fields resolved via `shared/src/services/productService.ts:getCustomFields()` (D1 product-agnostic, D34 SoT) + `apps/delivery-ops/server/config/jiraFieldsConfig.json` checkpointDates. No release-level date page needed. All gate terminology (EC/CC/CCM/CG/PG/GA) goes via productService + jiraFieldsConfig. Tool `mcp/shared/tools/moveJiraDates.ts` uses `GATE_DATE_FIELD_ALIASES + DateMoverService`, not `getProjectVersions` Versions API (verified by `check-d26.sh`).
- **Q2 A — D26 approver matrix approved:** RM + TPM for gate moves (cf11067/35863/35864), PM/Admin/TPM/RM for Confluence writes. Implemented in `shared/src/agentRuntime/hitl.ts:decide()` with role inference via `allowedUsers.json` (RM → releaseSetupAllowedUsers, TPM → tpmPulseAllowedUsers, Admin → adminUsers, super_admin → portfolio_manager). Unauthorized stays `blocked_d26`. Enforced via `check-d26.sh` wired into required chain (A6).

Gate terminology in any docs/checks in this repo must reference productService D34 path, not Versions API — this doc and A5 mapping do.

## 2. Git state inventory (gh CLI read-only)

| Item | Value |
|------|-------|
| Branch | `feat/dense-release-email` |
| HEAD | `8266ad1 [feat/dense-release-email]` (dirty carries 11+ legacy dense-email files + 14 loom A1-A6 files) |
| Ahead / behind main | ahead 2 (dense-email commits) behind 9 (main has moved — rebase may be needed before merge per merge-rebase-policy.mdc) |
| Dirty files | 17 M + 22 ?? (see `git status --porcelain` — all A1-A6 + D26 files below) |
| Remote origin | `https://github.com/ntnxnam/ndb-delivery-ops.git` — origin HEAD `eaf030c` |
| origin/feat/dense-release-email | does not exist yet (unpushed — PR will be new, not an update) |
| Open PRs (gh) | 4 open: #21 weave/deferred-insights, #10 fix/branding, #9 fix/weave NCN portability, #8 reorg shared/mcp |
| Current branch PR | none yet (expected — branch unpushed) |
| Force-push | never — master constraint + worktree-lifecycle.mdc forbids `git push --force` |

Full `bash scripts/loom/github/github-inventory.sh` output is evidence (git log, dirty list, gh pr list, remote ls-remote).

## 3. Changed files (this loom operational completion patch — incremental on top of dirty)

| # | File | Workstream | Type |
|---|------|------------|------|
| 1 | `package.json` | A6 | Edit — wire check:prompt-sync + check:rendered-output + smoke-harness + check:d26 into `npm run check` required chain; add check:docs-hygiene/worktree-inventory/visual scripts |
| 2 | `.github/workflows/checks.yml` | A6 | Edit — add 3 new checks + D26 + docs-hygiene + worktree-inventory to GHA required chain (mirror npm check) |
| 3 | `shared/src/agentRuntime/hitl.ts` | Q2 A D26 | Edit — implement D26 matrix (GATE_MOVE_ROLES RM+TPM, CONFLUENCE_WRITE_ROLES PM/Admin/TPM/RM, blocked_d26 preserved, Q1 B gate IDs cf11067/35863/35864 noted) |
| 4 | `scripts/loom/checks/check-d26.sh` | Q2 A / A6 | New — D26 + Q1 B gate mapping verifier |
| 5 | `scripts/lighthouse/checks/check-prompt-sync.sh` | A6 (existing, now wired) | Existing — canonical ↔ JS NEVER rule sync (already PASS) |
| 6 | `scripts/loom/checks/check-rendered-output.sh` | A6 (existing, now wired) | Existing — human date + Done exclusion + why ordering fixtures |
| 7 | `scripts/loom/harness/smoke-harness.sh` | A6 (existing, now wired) | Existing — pack + MCP + port + no-localhost smoke |
| 8 | `scripts/loom/checks/check-visual.sh` | A6 | New — Playwright-gated visual helper (deterministic 480px + Done exclusion, flag-gated screenshot) |
| 9 | `playwright.config.js` | A6 | New — minimal flag-gated Playwright config (not mandatory install) |
| 10 | `scripts/loom/docs/docs-hygiene.sh` | A3 | New — inventory 16 baseline audit artifacts + link + stale audit |
| 11 | `docs/audit-loom-2026-12-09/LOOM_DOCS_HYGIENE.md` | A3 | New — 16-artifact inventory + broader docs + link verification report |
| 12 | `scripts/loom/worktree/worktree-inventory.sh` | A4 | New — worktree list + classification (active/stale/prunable) |
| 13 | `scripts/loom/worktree/worktree-retire.sh` | A4 | New — safe-retirement dry-run + gated retire (never force on dirty/ahead/open PR) |
| 14 | `agent-pack/loom/rules/worktree-lifecycle.mdc` | A4 | New — inventory + retirement rules + harness-switch resilience |
| 15 | `agent-pack/loom/context/plan-mode.md` | A1 | New — natural-language Plan Mode contract (goal → card, reuse DECISIONS/productService/domain briefs) |
| 16 | `agent-pack/loom/skills/plan/SKILL.md` | A1 | New — Plan skill (detect → extract GOAL/SCOPE/DONE WHEN → base → shape check → dual mirror → hand off) |
| 17 | `agent-pack/loom/rules/semantic-ambiguity.mdc` | A2 | New — generalized ambiguity (material only, A/B/C/D one question, reuse productService/jiraFieldsConfig/teamBoardConfig/domain, preserve interpretation, no invented field IDs, PG illustrative only) |
| 18 | `agent-pack/loom/identity/loom.md` | A1/A2 | Edit — Principles add Plan Mode + semantic ambiguity, keep one-shot harness-agnostic product-agnostic |
| 19 | `agent-pack/loom/rules/one-shot.mdc` | A2 | Preserved (cross-ref by semantic-ambiguity) — ask at most once, then proceed |
| 20 | `agent-pack/loom/manifest.json` | A1/A2/A4 | Edit — register plan skill, plan-mode + goal-kpi-card contexts, worktree-lifecycle + semantic-ambiguity rules |
| 21 | `scripts/loom/github/github-inventory.sh` | A5 | New — gh CLI inventory (branch/remote/PR plan, no push) |
| 22 | `docs/plans/github-alignment.md` | A5 | New — this file (Q1 B gate mapping + Q2 A matrix + commit/PR plan) |
| 23 | `docs/plans/weave-loom-operational-completion.md` | Checkpoint | New — dual mirror plan (this weave) |
| 24 | `docs/audit-loom-2026-12-09/LOOM_E2E_ACCEPTANCE_13-28.md` | A6 | New — 16 scenarios 13-28 design (A1-A6) |
| 25 | `docs/audit-loom-2026-12-09/LOOM_E2E_TEST_RESULTS_13-28.md` | A6 | New — re-execution 28/28 with evidence |

All files are actual changes on disk (not proposals) — see `git status --porcelain` + `git diff --stat HEAD`.

## 4. Commit / PR plan (prepared, NOT pushed — awaiting master authorisation)

Commits are stacked in dependency order, no force-push, each commit is one A-workstream (preserves bisect + review):

```
1) chore(a6): wire check-prompt-sync + check-rendered-output + smoke-harness + check-d26 into npm check + GHA required chain + Playwright helper
   — files: package.json, .github/workflows/checks.yml, scripts/lighthouse/checks/check-prompt-sync.sh, scripts/loom/checks/check-rendered-output.sh, scripts/loom/harness/smoke-harness.sh, scripts/loom/checks/check-visual.sh, playwright.config.js

2) chore(d26): implement D26 approver matrix hitl.ts approve→execute for RM+TPM gate moves + PM/Admin/TPM/RM Confluence (Q2 A, Q1 B gate fields via productService)
   — files: shared/src/agentRuntime/hitl.ts, scripts/loom/checks/check-d26.sh

3) chore(a4): worktree lifecycle inventory + safe-retirement rules
   — files: scripts/loom/worktree/worktree-inventory.sh, scripts/loom/worktree/worktree-retire.sh, agent-pack/loom/rules/worktree-lifecycle.mdc

4) chore(a3): docs hygiene audit inventory 16 audit artifacts + report
   — files: scripts/loom/docs/docs-hygiene.sh, docs/audit-loom-2026-12-09/LOOM_DOCS_HYGIENE.md

5) feat(a1): natural-language Plan mode context + skill + loom.md integration
   — files: agent-pack/loom/context/plan-mode.md, agent-pack/loom/skills/plan/SKILL.md, agent-pack/loom/identity/loom.md (partial), agent-pack/loom/manifest.json (partial)

6) feat(a2): generalized semantic ambiguity rule + one-shot integration
   — files: agent-pack/loom/rules/semantic-ambiguity.mdc, agent-pack/loom/rules/one-shot.mdc (cross-ref), agent-pack/loom/identity/loom.md (partial)

7) chore(a5): GitHub alignment inventory + PR plan doc (Q1 B mapping)
   — files: scripts/loom/github/github-inventory.sh, docs/plans/github-alignment.md

8) test(e2e): E2E 13-28 acceptance + re-execution results (28/28)
   — files: docs/audit-loom-2026-12-09/LOOM_E2E_ACCEPTANCE_13-28.md, docs/audit-loom-2026-12-09/LOOM_E2E_TEST_RESULTS_13-28.md, docs/plans/weave-loom-operational-completion.md
```

Push + PR creation (DO NOT RUN until master authorises):

```bash
# After user says ok to merge / authorises push:
git add -A  # or per-commit staged add per plan above
git commit -m "chore(a6): wire 3 new checks + D26 into required chain + Playwright"
# ... repeat per commit group ...
git push -u origin feat/dense-release-email
gh pr create --draft --title "loom: operational completion A1-A6 + D26 (28 E2E)" --body "$(cat docs/plans/github-alignment.md)" --base main
# Never: git push --force, git push --force-with-lease on main, gh pr merge --auto without ok
```

No secret exposure: `agent-pack/harness/mcp.json` stays `${env:JIRA_PAT}` / `${env:NAI_API_KEY}` — grep in checks verifies `${env:*}` not literal. HITL approval notes do not log PATs (check-d26 verifies no jiraPat/NAI_API_KEY in hitl.ts).

## 5. Branch hygiene before merge (rebase note)

- Current ahead 2 behind 9 vs origin/main — before merging to main, sync per `merge-rebase-policy.mdc`: `git fetch origin main && git rebase origin/main` in worktree, re-run `npm run check` (now includes D26), then `git push` (no --force on main, only feature branch --force-with-lease if rebase rewrites).
- If rebase needed, preserve dirty carries by rebasing loom A1-A6 commits on top of rebased base — do not squash dense-email history.
- Merge target is contextual per `weave.mdc` §10: this is `feat/*` off `origin/main` → merges to `main` (not parent feature).

## 6. Verification (evidence)

```bash
bash scripts/loom/github/github-inventory.sh
gh pr list --state open --limit 20 --json number,title,headRefName,state,url
git log --oneline -5 --graph
git diff --stat HEAD  # shows 25 changed files
git status --porcelain | wc -l  # dirty count
```

All read-only; no push performed. Master orchestrator to authorise next.
