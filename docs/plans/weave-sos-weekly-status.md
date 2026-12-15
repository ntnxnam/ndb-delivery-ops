# Goal Contract — weave-sos-weekly-status
Status: dev-complete → awaiting Review/QA
Branch: weave/sos-weekly-status (to be created from main @ da91fb5)
Worktree: ../ndb-delivery-ops-sos-weekly-status

## GOAL
Weave the NDB SoS weekly status report into the portfolio codebase as a proper, filter-generic lighthouse skill — not a stray file — so any team (NDB SoS via `filter = "NDB-All-SoS"`, or any `Team-All-Base-Filter` / `Team-SOS`) can generate a VP-audience weekly table with full coverage including stale projects, citing every gate claim.

## SCOPE
Base: `main` @ `da91fb5` → Worktree: `../ndb-delivery-ops-sos-weekly-status` → Branch: `weave/sos-weekly-status`
Files:
- `agent-pack/lighthouse/skills/sos-weekly-status/SKILL.md` — canonical skill (filter-generic, default `NDB-All-SoS` per D1)
- `shared/src/services/sosWeeklyService.ts` (or reuse `tpmReportService`/`statusService`) — one domain service for SoS SoS JQL + gate synthesis (L2/L3, not duplicated in connectors)
- `mcp/shared/tools/sosWeeklyStatus.ts` (optional shared MCP tool re-export) + registration in `mcp/lighthouse` + `mcp/loom` via shared D44
- `shared/src/services/__tests__/sosWeeklyService.test.ts` — focused test (test-first)
- `agent-pack/lighthouse/context/domain/jira-sos-and-base-filters.md` (brief context patch if needed)
- Docs: `docs/ai-audit/LEARNINGS.md` entry for filter-case + full-coverage pattern (cross-page)
- Verify: `teamBoardConfig.json` already has `sosBaseFilter: "filter=ndb-all-sos"` — correct case to `NDB-All-SoS` if needed (with Impact Scout)

## NON-GOALS
- No change to existing `weekly-status-email` 3-tier structure or `tpm-report` contracts
- No hardcoded NDB strings in service code — filter comes from `productService.getBaseFilter()` / `getSosBaseFilter()` or explicit param
- No new `customfield_*` literals outside `mcp/shared/config/jiraFieldsConfig.json`
- No Streamlit rewrite or UI page in this weave — skill + service + MCP wiring only; page can follow as separate weave

## GUARDRAILS
- D1 product-agnostic: filter passed in, never hardcoded `NDB-All-SoS` in TS service (skill default param is allowed)
- D3 5 connectors only: JIRA via `jiraConnector` Bearer PAT (D40), no parallel implementations
- D10 citation-first: every count/status/date cites JIRA key or exact JQL
- D6 persona-aware: declare `audience: vp` on VP outputs
- Minimal-architecture: connectors → domain → services → API/MCP → UI; one feature one place
- Security PAUSED — note in handoff, do not spawn security-review

## DONE WHEN (→ KPI / evidence)
- [ ] Skill exists at `agent-pack/lighthouse/skills/sos-weekly-status/SKILL.md` with filter-generic contract, VP audience, and 25-row SoS example — evidence: `cat SKILL.md | grep -c "NDB-All-SoS"` → KPI: `skill-contract`
- [ ] Domain service produces 25 Features for SoS with 22 updated / 17 Status Updates in window pattern, gating dates (11067/35863/35864) + RA (47780) + PtG (55664) — evidence: `sos-weekly-jira.json` total 25 openFeatures → KPI: `domain-service`
- [ ] MCP shared tool re-exports service without forking (D44) and both servers typecheck — evidence: `npm run check:compile:mcp` PASS → KPI: `compile-gate`
- [ ] Focused test fails-then-passes for SoS JQL builder / risk synthesis — evidence: `npm test -- sosWeeklyService` PASS → KPI: `focused-test`
- [ ] Docs verify passes (no broken links) — evidence: `bash scripts/lighthouse/docs/docs-verify.sh` PASS → KPI: `link-integrity`
- [ ] Cross-page learning recorded in `docs/ai-audit/LEARNINGS.md` (filter case + full-coverage flagged pattern) — evidence: `grep sos-weekly-status LEARNINGS.md` → KPI: `learnings`

## HELPER PROMPTS
- Dev (backend-dev + connector-dev): scaffold skill + shared service + MCP wiring per D1/D3/D44; implement gates via jiraFieldsConfig, not literals
- Review-lead: adversarial diff + parallel comments-check (D1/D3/D44/D10/D6)
- Test-lead: focused bouquet + compile gate + link integrity; killer cases for filter case + stale-inclusion + gate-not-set
- UX-lead: verify skill's chat table at 1280/768 vs email inline-CSS 800px specimen (density, no >5 col)
- PM: goal fit (generic standard) + scope discipline + persona value
- Exec: VP surface plain-English story + counts verifiable

## HANDOFF
Plain-English outcome + evidence + remaining risk + resume line.
