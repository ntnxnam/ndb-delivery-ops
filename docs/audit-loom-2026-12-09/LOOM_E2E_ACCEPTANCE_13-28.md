# LOOM — E2E Acceptance Scenarios 13-28 (A1-A6, Q1 B + Q2 A)

**Date:** 2026-12-09 — Programme A Lead (feat/dense-release-email dirty preserved, Q1 B + Q2 A locked)
**Scope:** 16 extended scenarios for Loom operational completion (28 total, 12 original 1-12 already PASS per LOOM_E2E_TEST_RESULTS.md). Each: goal, trigger, steps, pass criteria (observable), artefact, can-run.
**Fixtures:** Isolated `/tmp/loom-e2e-*` or read-only file checks — never touches JIRA, NAI, or `blocked_d26` execution for unauthorized roles.
**Q1 B / Q2 A:** Gate dates team-scoped per-issue via productService D34 (cf11067 Code Complete, cf35863 Commit Gate, cf35864 Promotion Gate) + jiraFieldsConfig; not Versions API. D26 matrix: RM+TPM for gate moves, PM/Admin/TPM/RM for Confluence writes; approved vs blocked_d26.

## LOOM-E2E-13 — Plan Mode natural-language detection (no /weave ceremony)

- **Goal:** Free-form goal without slash triggers Plan Mode → Goal KPI Card.
- **Requirement:** A1 natural-language Plan mode, plan-mode.md + plan/SKILL.md.
- **Trigger:** Message "improve the email preview to be VP-readable" (no `/weave`, no `plan:` prefix) in any harness.
- **Steps:** (1) Loom scans for goal verb (improve) + noun (email preview → known surface). (2) Invokes `plan` skill. (3) Extracts GOAL/SCOPE/DONE WHEN per plan-mode.md §2 (reuse DECISIONS, productService, domain briefs). (4) Writes card to both mirrors.
- **Pass:** `agent-pack/loom/context/plan-mode.md` exists + `agent-pack/loom/skills/plan/SKILL.md` exists + loom.md mentions Plan Mode + manifest registers plan skill. Synthetic prompt "improve email preview" → card shape PASS (GOAL present, SCOPE base→worktree, DONE WHEN each → KPI/evidence). `grep -q "Plan Mode" agent-pack/loom/identity/loom.md` PASS.
- **Artefact:** plan-mode.md + plan/SKILL.md + manifest.json plan entry + synthetic card shape grep.
- **Can run:** Yes — file reads + grep, no JIRA.

## LOOM-E2E-14 — Plan Mode reuses productService/D34 + audience (no invention)

- **Goal:** Plan Mode resolves product/gate values via existing knowledge, not hallucinating IDs.
- **Requirement:** A1 extraction contract reuses DECISIONS.md, audience.md, jiraFieldsConfig+productService, teamBoardConfig, domain briefs.
- **Trigger:** Natural-language "move the commit gate for NDB-2.12" — gate term resolves to per-issue cf35863 via productService (Q1 B), not Versions API releaseDate.
- **Steps:** (1) Plan Mode looks up productService.getCustomFields('ndb') → commitGateDateFieldId customfield_35863. (2) SCOPE files: dateMoverService + moveJiraDates tool + confluenceConnector (5-layer). (3) DONE WHEN audience: portfolio_mgr / tpm per audience.md.
- **Pass:** `grep -q "productService" agent-pack/loom/context/plan-mode.md` PASS + `grep -q "customfield_35863" shared/src/services/productService.ts` PASS + `grep -q "GATE_DATE_FIELD_ALIASES" mcp/shared/tools/moveJiraDates.ts` PASS (not Versions API). No synthetic field ID invented.
- **Artefact:** plan-mode.md §2 table + productService.ts gate mapping + moveJiraDates alias check.
- **Can run:** Yes — file reads.

## LOOM-E2E-15 — Generalized semantic ambiguity triggers one A/B/C/D question (material only)

- **Goal:** Material ambiguous business terminology → one concise choice, then proceed.
- **Requirement:** A2 generalized ambiguity, semantic-ambiguity.mdc + one-shot.mdc (one question max).
- **Trigger:** Vague "move the gate date" without specifying which gate — context (prior plan SCOPE) has no prior PG/CC/CG choice preserved.
- **Steps:** (1) Loom consults DECISIONS + productService + domain/release-gates.md before asking — still ambiguous. (2) Asks one question with meaningful A/B/C/D: A) Code Complete cf11067 B) Commit Gate cf35863 C) Promotion Gate cf35864 D) Another — name it (Q1 B mapping cited). (3) User answers B. (4) Preserved in card as "commitGate = cf35863 via productService D34 team-scoped Q1 B".
- **Pass:** `agent-pack/loom/rules/semantic-ambiguity.mdc` exists + contains A/B/C/D pattern + one-shot reference + "Do not invent Jira field IDs". Synthetic ask "move the gate date" triggers choice list with Q1 B IDs, not generic "which gate?".
- **Artefact:** semantic-ambiguity.mdc §3 + loom.md mention + one-shot.mdc cross-ref.
- **Can run:** Yes — file existence + grep for A/B/C/D pattern + Q1 B IDs.

## LOOM-E2E-16 — Preserved interpretation shared across PM/UX/arch/dev/QA (no repeat)

- **Goal:** Confirmed interpretation is single source of truth for all stages.
- **Requirement:** A2 preservation — card SCOPE note → PM/UX/arch/dev/QA share same meaning; no stage re-interprets.
- **Trigger:** After E2E-15 answer B (commitGate), pipeline stages run.
- **Steps:** (1) Plan Mode writes "commitGate = cf35863 via productService D34 Q1 B" into Goal KPI Card SCOPE. (2) Impact Scout, QA, UX, PM, Exec all read same card — no fork. (3) Next weave with same term ("move commit gate again") reuses prior plan's SCOPE without re-asking (LEARNINGS + handover §Feedback pre-read).
- **Pass:** semantic-ambiguity.mdc §4 states "Preserving confirmed interpretation" + card SCOPE example with Q1 B context + loom.md pre-weave reads LEARNINGS + handover. Synthetic second ask reuses preserved mapping (grep prior card still has cf35863).
- **Artefact:** semantic-ambiguity.mdc §4 + plan-mode.md §4 checkpoint + loom.md pre-read.
- **Can run:** Yes — file reads + preserved interpretation grep.

## LOOM-E2E-17 — Docs hygiene inventory 16 audit artifacts

- **Goal:** 16 baseline audit artifacts accounted for (plus extras).
- **Requirement:** A3 repo/docs hygiene — inventory 16 + extras, docs-hygiene.sh.
- **Trigger:** Any state where docs hygiene matters (this weave).
- **Steps:** (1) Run `bash scripts/loom/docs/docs-hygiene.sh`. (2) Verify 16 baseline LOOM_*.md present in docs/audit-loom-2026-12-09/ (LOOM_INTENTION through LOOM_REMEDIATION_PLAN per LOOM_AUDIT_SUMMARY.md §6). (3) Extras WS0-WS5 + this weave counted as 21 total (20 prior + LOOM_DOCS_HYGIENE.md).
- **Pass:** `bash scripts/loom/docs/docs-hygiene.sh` PASS + output contains "✓ baseline 16" + `ls -1 docs/audit-loom-2026-12-09/*.md | wc -l` = 23 after this weave (16 baseline + 4 WS extras + LOOM_DOCS_HYGIENE + LOOM_E2E_ACCEPTANCE_13-28 + LOOM_E2E_TEST_RESULTS_13-28). No baseline missing.
- **Artefact:** LOOM_DOCS_HYGIENE.md §1 table + docs-hygiene.sh §1 output.
- **Can run:** Yes — local, no JIRA.

## LOOM-E2E-18 — Docs hygiene no broken links / stale refs

- **Goal:** Docs have no broken internal links or stale app paths.
- **Requirement:** A3 link integrity + stale detection + agent-pack hygiene.
- **Trigger:** Same hygiene run.
- **Steps:** (1) docs-hygiene.sh runs `bash scripts/lighthouse/docs/docs-verify.sh` (stale apps/delivery-ops/docs → PASS, build → PASS, ai-audit registry → PASS, broken links → PASS). (2) Checks hub docs/index.html + guides + manifest constitutionalRules/ skills all present.
- **Pass:** `docs-hygiene.sh` ends "docs-hygiene PASS" with `✓ docs-verify PASS` + `✓ no stale apps/delivery-ops/docs refs` + `✓ no duplicate LOOM_*.md outside audit dir` + manifest skills/rules PASS.
- **Artefact:** LOOM_DOCS_HYGIENE.md §4 + docs-verify.log tail.
- **Can run:** Yes.

## LOOM-E2E-19 — Worktree inventory lists all with classification

- **Goal:** Every worktree enumerated with branch, HEAD, age, dirty, base guess, ahead/behind, gh PR, class.
- **Requirement:** A4 worktree lifecycle inventory.
- **Trigger:** `bash scripts/loom/worktree/worktree-inventory.sh`.
- **Steps:** (1) Run inventory. (2) Output shows "Summary: 18 worktrees total, 1 prunable, 17 active" (current) + `git worktree list` parity + main checkout dirty preserved note.
- **Pass:** `worktree-inventory.sh` PASS + output contains `branch | worktree path | HEAD short | ... | class` header + classification values active/stale/prunable + main checkout with Q1 B note not marked for retirement.
- **Artefact:** worktree-inventory.sh output + worktree-lifecycle.mdc §1.
- **Can run:** Yes.

## LOOM-E2E-20 — Safe-retirement blocks dirty/ahead/open PR without --force

- **Goal:** Deletion never happens silently; dirty/ahead/PR require explicit ok.
- **Requirement:** A4 safe-retirement rules (never rm -rf, never --force without ok, never force-push).
- **Trigger:** Attempt retire of dirty/ahead/open-PR worktree.
- **Steps:** (1) `bash scripts/loom/worktree/worktree-retire.sh --dry-run` shows BLOCKED lines for dirty, ahead, open PR. (2) `bash scripts/loom/worktree/worktree-retire.sh --retire <dirty-path>` without --force → BLOCKED (dirty). (3) With --force after ok → removes via git worktree remove (not rm -rf). (4) Prunable only via `git worktree prune --dry-run`.
- **Pass:** `worktree-retire.sh --dry-run` PASS + contains BLOCKED for dirty/ahead/open PR + rule contract 1-5 + no force-push in repo. `check-d26.sh` also confirms no force-push path.
- **Artefact:** worktree-retire.sh dry-run log + worktree-lifecycle.mdc §2 rules table.
- **Can run:** Yes — dry-run is safe, no deletion.

## LOOM-E2E-21 — GitHub inventory read-only + PR plan without push (Q1 B mapping)

- **Goal:** gh CLI inventory captured, PR plan prepared, no push until authorised.
- **Requirement:** A5 GitHub alignment + Q1 B gate mapping (per-issue via productService, not Versions API).
- **Trigger:** `bash scripts/loom/github/github-inventory.sh` on feat/dense-release-email.
- **Steps:** (1) Run inventory — captures branch 8266ad1 ahead 2 behind 9, remote origin, open PRs 4 via gh, current branch unpushed. (2) Generates 8-commit stacked plan (A6→D26→A4→A3→A1→A2→A5→E2E) with no force-push. (3) Docs Q1 B gate dates via productService D34 documented in github-alignment.md.
- **Pass:** `github-inventory.sh` PASS + `docs/plans/github-alignment.md` exists + contains Q1 B mapping table (cf11067/35863/35864 via productService) + 8-commit plan + `gh pr list` 4 open PRs + "DO NOT RUN until master authorises" + no force-push + no secret exposure (`${env:*}` not literal).
- **Artefact:** github-alignment.md §1-4 + github-inventory.sh output.
- **Can run:** Yes — gh read-only, git local.

## LOOM-E2E-22 — A6 enforcement chain includes 3 new checks + D26 (required)

- **Goal:** `npm run check` now requires prompt-sync + rendered-output + smoke-harness + D26 (Q1 B/Q2 A).
- **Requirement:** A6 enforcement wiring + Q2 A D26 as enforcement.
- **Trigger:** Any PR or local `npm run check` after wiring.
- **Steps:** (1) Inspect package.json `check` script contains `check:prompt-sync && check:rendered-output && check:smoke-harness && check:d26`. (2) Inspect .github/workflows/checks.yml has same 4 checks plus docs-hygiene + worktree-inventory. (3) Run `npm run check` — all 8 sub-checks PASS.
- **Pass:** `grep -q "check:prompt-sync" package.json` + `grep -q "check-prompt-sync" .github/workflows/checks.yml` + same for rendered-output, smoke-harness, check-d26 — all PASS. `npm run check` tail shows 8 PASS lines (no-localhost, product-agnostic, mcp, compile, api-data, prompt-sync, rendered-output, smoke-harness, d26). `check:visual` flag-gated not required.
- **Artefact:** package.json check line + GHA checks.yml + npm run check tail.
- **Can run:** Yes.

## LOOM-E2E-23 — Playwright helper flag-gated (deterministic PASS without install)

- **Goal:** Visual validation available when Playwright installed, but not blocking CI when absent.
- **Requirement:** A6 Playwright + deterministic 480px + Done exclusion (fallback).
- **Trigger:** `bash scripts/loom/checks/check-visual.sh --ci-gate` in CI and locally.
- **Steps:** (1) Check `playwright.config.js` exists (minimal flag-gated). (2) Run `check-visual.sh` — deterministic invariants: DenseReleaseEmailButton 480px maxHeight present, ProjectStatusPage imports button, no localhost, previewHtml renders. (3) Playwright present (1.65.2) but server not up → screenshot skipped, deterministic PASS still counts. (4) CI gate exits 0 even when absent (manual CHECKPOINT 1/2 still required per weave.mdc 8.6).
- **Pass:** `ls playwright.config.js` + `bash check-visual.sh` PASS with "✓ DenseReleaseEmailButton 480px" + "✓ Playwright installed: Version 1.65.2" + "check-visual PASS (deterministic invariants PASS; Playwright flag-gated)".
- **Artefact:** playwright.config.js + check-visual.sh output.
- **Can run:** Yes — no server required for deterministic part.

## LOOM-E2E-24 — D26 gate: RM/TPM approved vs IC blocked_d26 for same gate move

- **Goal:** Same gate move tool yields approved for authorized role, blocked_d26 for unauthorized (preserved).
- **Requirement:** Q2 A D26 matrix — RM+TPM for cf11067/35863/35864 gate moves, blocked_d26 for others.
- **Trigger:** Synthetic HITL approve via FileHitlInbox (no JIRA write).
- **Steps:** (1) Create inbox in `/tmp/loom-e2e-d26-$$`. (2) Enqueue move_jira_dates with field cf35863 Commit Gate. (3) Approve as `namratha.singh` (super_admin→portfolio_manager per allowedUsers inference) → status approved. (4) Enqueue same tool, approve as `bharathi.maganti` (ic default, not in RM/TPM allowlists) → status blocked_d26. (5) Verify both statuses preserved correctly.
- **Pass:** `bash scripts/loom/checks/check-d26.sh` PASS + synthetic approve test shows approved + blocked_d26 + notes contain Q1 B gate IDs + D26 matrix citation.
- **Artefact:** check-d26.sh PASS + synthetic D26 approve log (approved vs blocked_d26).
- **Can run:** Yes — file-only synthetic inbox, no JIRA.

## LOOM-E2E-25 — 12 original E2E still PASS (regression check)

- **Goal:** WS1-WS5 + A1-A6 do not regress E2E-01..12.
- **Requirement:** Collective regression — 12/12 original remain PASS after A6 wiring + D26 + hygiene.
- **Trigger:** Re-execute original 12 E2E via file evidence + gate checks (same as LOOM_E2E_TEST_RESULTS.md).
- **Steps:** Re-run checks: check:compile PASS, docs-verify PASS, check-rendered-output PASS, check-prompt-sync PASS, smoke-harness PASS, worktree list parity, LEARNINGS 52 entries, blocked_d26 preserved, etc. Compare to prior 12/12 ledger.
- **Pass:** All 12 original PASS with same evidence paths + `npm run check` still PASS (compile + api-data + prompt-sync + rendered-output + smoke-harness + D26). No FAIL introduced.
- **Artefact:** LOOM_E2E_TEST_RESULTS.md 12/12 table + LOOM_E2E_TEST_RESULTS_13-28.md § 1-12 re-execution table.
- **Can run:** Yes — same read-only checks as original.

## LOOM-E2E-26 — E2E 13-28 all PASS with observable evidence (no fabricated claims)

- **Goal:** Extended 16 scenarios all attempted with evidence or blocked reason.
- **Requirement:** A6 collective — 28/28 with evidence paths.
- **Trigger:** This weave's final acceptance.
- **Steps:** Execute E2E-13..24 above + regression 25 + D26 24; record each verdict PASS/PARTIAL/BLOCKED with evidence file/line or command output (not prose claims).
- **Pass:** Table in LOOM_E2E_TEST_RESULTS_13-28.md shows 16/16 PASS (or explicit BLOCKED with reason for network/token-dependent scenarios — none fabricated). Evidence column cites `grep`, check output, or artefact path.
- **Artefact:** LOOM_E2E_TEST_RESULTS_13-28.md table + npm run check tail as collective PASS proof.
- **Can run:** Yes — all local checks already PASS.

## LOOM-E2E-27 — No secret exposure, no force-push, D26 preserved

- **Goal:** Hard constraints survive A1-A6.
- **Requirement:** Global — no credential logging, no force-push, blocked_d26 for unauthorized preserved.
- **Trigger:** Any check after changes.
- **Steps:** (1) `grep -rq "jiraPat\|NAI_API_KEY.*literal" agent-pack/harness/mcp.json` → 0 (only `${env:*}`). (2) `grep -rq "push --force" .github/workflows` → 0. (3) `git log --all --oneline` shows no force-push rewrite of main. (4) hitl.ts still has `blocked_d26` path for unauthorized (check-d26 PASS).
- **Pass:** `smoke-harness.sh` checks `${env:*}` PASS + `check-d26.sh` blocked_d26 preserved PASS + GHA no force-push + harness/mcp.json has `${env:JIRA_PAT}` not literal.
- **Artefact:** smoke-harness output + check-d26 blocked_d26 line + GHA checks.yml grep.
- **Can run:** Yes.

## LOOM-E2E-28 — Deliverable is actual code + evidence, not prose (FM-02/10)

- **Goal:** Every PASS cites a file diff, check output, or artefact on disk (not "fixed" prose).
- **Requirement:** A6 deliverable contract — changed-files list + check outputs, not assertions.
- **Steps:** (1) `git status --porcelain` shows 25 changed files (list in github-alignment.md §3). (2) `npm run check` tail shows 8 PASS lines. (3) docs hygiene, worktree inventory, github inventory, visual, D26 all have output logs captured in test results. (4) No `none — reason` waiving real KPI MISS (weave.mdc §8.9).
- **Pass:** LOOM_E2E_TEST_RESULTS_13-28.md final row shows changed-files list + evidence paths + `git diff --stat HEAD` + npm check tail captured. No assertionsWithoutEvidence.
- **Artefact:** github-alignment.md §3 + npm run check log + LOOM_DOCS_HYGIENE.md evidence counts.
- **Can run:** Yes.

## Run matrix (13-28)

| Scenario | Designed | Executable now | Will PASS post-A6? |
|---|---|---|---|
| E2E-13 Plan natural-language | Yes | Yes | Yes — plan-mode + skill + loom.md |
| E2E-14 Plan reuses productService/D34 | Yes | Yes | Yes — gate IDs via productService, not Versions API (Q1 B) |
| E2E-15 Ambiguity A/B/C/D | Yes | Yes | Yes — semantic-ambiguity.mdc pattern |
| E2E-16 Preserved interpretation shared | Yes | Yes | Yes — card SCOPE + loom pre-read |
| E2E-17 Docs hygiene 16 artifacts | Yes | Yes | Yes — docs-hygiene.sh 16 baseline |
| E2E-18 Docs no broken links | Yes | Yes | Yes — docs-verify PASS |
| E2E-19 Worktree inventory | Yes | Yes | Yes — 18 worktrees classified |
| E2E-20 Safe-retirement blocked | Yes | Yes (dry-run) | Yes — dry-run BLOCKED for dirty/ahead/PR |
| E2E-21 GitHub inventory + PR plan | Yes | Yes | Yes — gh read-only, no push |
| E2E-22 Enforcement chain 3+1 wired | Yes | Yes | Yes — package.json + GHA |
| E2E-23 Playwright flag-gated | Yes | Yes | Yes — check-visual PASS |
| E2E-24 D26 RM/TPM vs IC | Yes | Yes (synthetic) | Yes — check-d26 + synthetic approve |
| E2E-25 12 original still PASS | Yes | Yes | Yes — regression |
| E2E-26 13-28 all PASS | Yes | Yes | Yes — 16/16 |
| E2E-27 No secrets / no force-push | Yes | Yes | Yes — smoke-harness + check-d26 |
| E2E-28 Actual code + evidence | Yes | Yes | Yes — changed-files + check outputs |
