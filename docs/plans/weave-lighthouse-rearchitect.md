# Weave Plan — Lighthouse Rearchitect: Bounded Agents, Skills, Connectors

Status: dev-complete — implementation done, entering Review → QA → PM → Exec → Fix → Merge
Date: 2026-12-15
Sponsor: Portfolio Manager (non-developer)
Orchestrator: Loom
Branch: `weave/lighthouse-rearchitect`
Base: `ee5ce90` (12/12 Loom bounded on main)
Plan doc: `docs/plans/lighthouse-rearchitect-plan.md` (§0–§14, 832 lines — human approved via "Execute" on 2026-12-15)

## Plain-English Outcome

Lighthouse (product pack) reaches the same bounded-agent discipline Loom already has: every Lighthouse agent has a 12-slot bounded card (falsifiable goals, budgets, evaluators, refusals), deterministic automation is downgraded from agent-costume to workflows, the 3-bucket release model + dependency taxonomy are wired through all skills, and connectors are hardened — so "What are dependencies on NDB-3.0, which team, which release, today's status" returns a JIRA-grounded, cited, two-lane answer instead of file-grep guesswork.

> **Not in this weave — still ahead (AGENTS.md A–H / DECISIONS.md Round 4):**
> - **E** — `release-analytics` Streamlit → React rewrite (release status pages)
> - **F** — `tpm-confluence-tools` Streamlit → React rewrite + Release Gates Checklist (D20)
> - **G** — 5 new MCP-backed pages: Capacity Planner, Bin-Packing, Story Points, Date Mover, Say-vs-Do
> - **H** — Gap features: Sprint Planner, Status Auto-Publisher, and remaining open items
> This weave ships infra/docs only (agents + skills + connectors + service + manifest); no UI.

### Before → After (4 failure modes fixed)

| Failure mode | Before | After |
|---|---|---|
| Companion/dependency conflation | Every `blocks` counted as launch blocker | `classifyCompanionBundle` 3-way heuristic → two-lane UI (companion bundles vs true blockers) |
| PSI/Epics/orphans missed | Only top-level Features counted | `feature-exec-summary` Mode 2 groups PSI → Epics → work items → orphans (56-col derived) |
| Group 1-only | `tpm-phase-fetch` + teamGraph missed Groups 2/3 | `includeBuckets` + `getMovedOutQuery` + 3× `getLongTerm*Query(futureReleases)` per-bucket citations |
| Link-type taxonomy + silent truncation | Taxonomy implicit, depth-5 silent | `getIssueLinkTypes()` catalog (Blocks vs Relates/Cloners lanes) + `truncated:true + warning + maxNodes` budgets |

## The "Something" to Build

A **Lighthouse bounded-agent rearchitect** (D38/D44 portability + D41 one-feature-one-place + D49 verification). One feature, one place — no parallel connector/skill implementations.

**5 phases executed directly on this branch (no worktree needed — this is a doc/service rearchitect on main):**

| Phase | What shipped | Files |
|---|---|---|
| 1 | 7 bounded agent cards (12-slot) | `identity/ops-assistant.md` + 6 `identity/specialists/{team-exec,tpm,rm,triage,dependency,ai-summary}-specialist.md` |
| 2 | 2 workflows (downgrade from agent costume) | `workflows/{confluence-publish,dependency-graph}.md` (7-slot) |
| 3 | 1 new skill + 1 reworked specialist | `skills/feature-exec-summary/SKILL.md` (7-slot, 3-mode) + `dependency-specialist.md` rework |
| 4 | 5 upskilled skills (3-bucket) | `skills/{tpm-phase-fetch,weekly-status-email,dependency-walk,backlog-triage,ticket-insights}/SKILL.md` + 4 `tpm-*` alias dirs |
| 5 | Connector hardening + manifest cleanup | `shared/src/connectors/{jiraConnector,confluenceConnector}.ts` + `shared/src/services/dependencyService.ts` + `manifest.json` (identities/skills/workflows/routing) |

## Goal Contract

**GOAL:** Lighthouse product pack ships 7 bounded agent cards + 2 workflows + 6 bounded skills with 3-bucket awareness, hardened connectors, and a passing manifest — all verified through Review→QA→PM→Exec→Fix→Merge with no waivable gates skipped.

**SCOPE:**
- 7 identity docs → 12-slot bounded cards (Ops front-door with page-context→ai-summary mode routing, team-exec with briefing 3 modes, tpm with tpm-phase-fetch generic, rm with release-gate-ops Routes J/C, triage with D19 5 flavours, dependency with Mode/Partnership taxonomy per dependency_rule.md, ai-summary new with 3 modes per §8)
- 2 workflows: confluence-publish (template→XML→width-cleanup→upsert) + dependency-graph (BFS/teamGraph/cycle/truncation)
- 6 skills: tpm-phase-fetch (scope=team|release|org × phase tag generic, 3-bucket per-bucket breakdown), weekly-status-email (3-tier + D13 active-only + D17 broad_leadership + 3-bucket callout), dependency-walk (link-type catalog + companion heuristic + misused-Blocks + teamGraph real impl + live status + non-silent truncation), backlog-triage (confidence + 3-bucket stale scoping), ticket-insights (3-bucket + per-bucket breakdown), feature-exec-summary new (Mode 1 feature tree / Mode 2 6-bucket Release Payload / Mode 3 Groups 1+2+3 via futureReleases[])
- 2 connectors: jiraConnector.getIssueLinkTypes() per-process cache + budget note, confluenceConnector width-cleanup-always guarantee + upsertPage note
- 1 service: dependencyService.teamGraph real impl + classifyCompanionBundle + detectMisusedBlocks + maxNodes budget + team resolution fallback

**NON-GOALS:**
- No new JIRA field or product literal — all via productService.getXxx(productId) per D1
- No Streamlit or new UI pages — Phases E/F/G/H UI deferred (see "Not in this weave" above)
- No Slack/Email new caller — 6th connector deferred per D3 per plan §1.4
- No doc-specialist resurrection — it lives in Loom as doc-lead per 6c5135f

**GUARDRAILS:**
- No hardcoding product literals outside productService (D1)
- No parallel connector/skill implementations (D41)
- No silent JQL/field-ID edits
- No waiving check:compile or check:api-data

## DONE WHEN → KPI Mapping

| # | Done When (testable) | KPI | Stage | Owner |
|---|---|---|---|---|
| 1 | Every bounded card has 12 slots (0 Meta → 12 Pattern Flavour) with cardId/goal/evaluator/refusals/budget — no legacy narrative remains as primary | `bounded-cards-complete` | Review | review-lead |
| 2 | `check:compile` PASS (shared + mcp + server canary) — no TS errors from new methods | `compile-gate` | Review | review-lead |
| 3 | `check:product-agnostic` PASS — no hardcoded NDB/ERA literals in new/changed code | `no-hardcode-gate` | Review | review-lead |
| 4 | `manifest.json` loads as valid JSON in both packs; Lighthouse has 7 identities + 19 skills + 5 workflows; no stale doc-specialist owner | `manifest-clean` | QA | test-lead |
| 5 | Each new card/skill/workflow has correct frontmatter (name/audience/pack/version/owner/status/decisions) + routing intents | `frontmatter-gate` | QA | test-lead |
| 6 | Goal fit: 7 Lighthouse risks R1–R6 from plan §11 have mitigations and are addressed in card text | `goal-fit` | PM | pm-lead |
| 7 | Executive narrative coherent: what/why/before-after/remaining-phases (E/F React rewrites) | `exec-narrative` | Exec | exec |
| 8 | Old identity files (confluence-publisher, dependency-tracker) retired to _retired/ or marked deprecated — no ghost in manifest routing | `no-ghost-gate` | Fix | merge-lead |

## Risks

- Companion heuristic false positives (3-way AND narrow, overridable via reason string — mitigated in card)
- 3-bucket JQL blow-up (maxIssues 100k + perPageDelayMs + maxNodes + truncated flag — budgeted in cards)
- Legacy identity files still on disk as ghosts (Fix stage retires them)
- dependencyService.getTeamForTicket not in ProductService yet (workaround: components[0].name, documented as TODO)

## Stage Sequence

`1.5 Impact Scout → 1.7 Compile Gate → 2 Review (review-lead, multi-model) → 3 QA (test-lead bouquet) → 4 UX (N/A — no UI) → 5 PM (pm-lead) → 6 Exec (exec) → 7 JIRA Query Check (touched JQLs) → 8 Fix → 8.5 Doc → 8.6 Final Acceptance → 8.7 API Data Gate → 8.9 Retro → 10 Merge → 11 Handoff`

Run: `weave/lighthouse-rearchitect resume`

## 8.9 Retro

**What slowed us:** Branch switch to main mid-Fix lost uncommitted subagent edits (H7 5-file 7-slot rebasing + jiraConnector per-baseUrl cache), requiring re-apply. Fix batch was split across 3 parallel subagents with uncommitted results — vulnerable to any checkout.

**Improvement shipped:** None yet — candidate for follow-up: add `weave.mdc` rule "Commit Fix batch atomically before any `git checkout main` — never checkout with unstaged Fix edits" or use `git stash` guard. For this weave, improvement is the `_retired/` pattern + TODO ticket linking (resolveTeam) that prevents future ghost drift.

**Status:** PM MET 1/1, Exec 3/5→fixed (Blocking + 2 High now addressed), Review 4/4 MET (with Blocking/High fixed), QA 6/6 MET. Compile/Product-agnostic/MCP PASS. Ready for merge gated on sponsor `ok`.
