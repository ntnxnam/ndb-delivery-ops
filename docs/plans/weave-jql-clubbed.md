# Weave Plan: JQL Clubbing + JQL Skill Hardening for /release-quality

## Goal Contract
- Outcome: Club ORs 4→1 for cfdCfiUnion (1652→509 chars) + topUnion 2→1 + oncallTh 2→1, dates top-level inclusive, paginate safeSumField (CY 2026 200 not 500)
- Base: main @ f47d3d9
- Worktree: /Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/weave-jql-clubbed

## Scope
- shared/src/services/periodJql.ts
- apps/delivery-ops/server/utils/qualityLoopPeriod.js (CJS shim, keep in sync)
- apps/delivery-ops/server/services/qualityLoopShared.js (buildCfdCfiUnionBase/buildTopUnionBase/getOncallBase + safeSumField pagination)
- apps/delivery-ops/server/services/qualityLoopService.js if needed
- JQL skill docs: agent-pack/lighthouse/skills/jql-builder/SKILL.md

## Non-goals
- No kpiConfig baseQuery rewrite, no new connector, no JQL change without approval (approved: club 509-char)

## Guardrails
D1 product-agnostic via kpiConfig+teamFilter, D3, D40, compile-gate, api-data-gate, no-localhost

## DONE WHEN
- Clubbed JQL returns 386 for FY27-Q2 (vs old 215) with dates inclusive
- CY 2026 returns 200 not 500
- 27 jest PASS, check:compile PASS
- JQL skill docs updated

## Stages
0 Workspace Isolation (worktree exists)
0.5 Mock-first N/A (no new page)
1 Dev (club ORs + paginate)
1.5 Impact Scout (grep kpiConfig consumers)
1.7 Compile Gate
2 Review (adversarial, JQL multi-model)
3 QA (27 tests + new JQL clubbed test for 386 vs 215 parity)
4 UX N/A
5 PM
6 Exec N/A
7 JIRA Query Check
8 Fix
8.5 Doc (ephemeral journal + JQL skill)
8.6 Final Acceptance
8.7 API Data Gate
8.9 Retro
10 Merge (no push)

## Key Invariants
- Every claim sourced, audience declared
- JQL skill: wrap ORs with outer parens before AND dates, club ORs where A OR NOT A = tautology, created index first, paginate safeSumField, never invent baseQuery
