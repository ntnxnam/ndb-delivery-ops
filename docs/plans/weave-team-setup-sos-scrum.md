# Goal Contract — weave-team-setup-sos-scrum
Status: locked — awaiting worktree creation
Branch: weave/team-setup-sos-scrum (from main @ 39db276)
Worktree: ../ndb-delivery-ops-team-setup-sos-scrum
Answer: Main Confluence Base Page = pageId (numeric, stable) — per user 2026-12-15. We derive URL via Confluence base.

## GOAL
Make team setup enforce that every team provides its SoS filter and main scrum page — team supplies main board number (e.g. NDB 2888), we capture main Confluence base pageId + where weekly status base pages are created and base SOS filter as required fields — so SoS weekly status and weekly-base-page publishing never run with missing scope.

## SCOPE
Base: `main` @ `39db276` → Worktree: `../ndb-delivery-ops-team-setup-sos-scrum` → Branch: `weave/team-setup-sos-scrum`
Files:
- `apps/delivery-ops/server/config/teamBoardConfig.json` — add `confluenceWeeklyBasePageId: "577849390"` style (pageId string) + enforce `sosBaseFilter` required (format filter = "NAME"), migrate NDB entry already filter = "NDB-All-SoS"
- `shared/src/types/product.ts` — ProductConfig: `sosBaseFilter: string` (required), `confluenceWeeklyBasePageId: string` (required, pageId), back-compat optional type initially then required
- `shared/src/services/productService.ts` + `teamBaseJqlService.ts` — resolve + validate new fields, expose getSosBaseFilter() + getConfluenceWeeklyBasePageId()
- `apps/delivery-ops/server/services/teamAdminService.js` — createTeam/updateTeam validation: boardId required (team-provided, numeric), sosBaseFilter required (filter = "NAME" quoted, case-sensitive hint), confluenceWeeklyBasePageId required (pageId numeric string) — normalized errors
- `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js` — UI: Board ID (required, numeric), SoS Filter (required, filter = "..." pattern, case hint NDB-All-SoS), Main Confluence Base Page ID (required, numeric pageId) — with preview + validation
- `agent-pack/lighthouse/context/domain/jira-sos-and-base-filters.md` — update with new setup contract (pageId)
- `docs/plans/weave-team-setup-sos-scrum.md` — plan mirror
- `docs/ai-audit/LEARNINGS.md` — if SoS filter/Confluence base was assumed optional

## NON-GOALS
- No change to SoS weekly table rendering — only setup contract that feeds it
- No new JIRA saved-filter creation API — validation only
- No Confluence page creation automation — just capture pageId
- No migration of historic weekly pages — forward-only

## GUARDRAILS
- D1 product-agnostic: No hardcoded NDB board/filter/page — all per-team config
- D3 5 connectors only: no new connector during setup — just store pageId
- D10 citation-first: validation errors cite exact field + expected format
- Minimal-architecture: Types → Services → Admin Service → API → UI

## DONE WHEN (→ KPI / evidence)
- [ ] Team creation fails without boardId + sosBaseFilter + confluenceWeeklyBasePageId — evidence: POST /api/teams without each field → 400 with field name → KPI: `setup-validation`
- [ ] Existing NDB team has sosBaseFilter = "filter = \"NDB-All-SoS\"" and confluenceWeeklyBasePageId set — evidence: cat teamBoardConfig.json | grep sosBaseFilter/confluenceWeekly → KPI: `config-required`
- [ ] Admin UI shows 3 required fields with inline validation + case hint — evidence: screenshot 1280 → KPI: `admin-ui`
- [ ] ProductConfig type requires sosBaseFilter + pageId (no as unknown cast) — evidence: grep + typecheck PASS → KPI: `type-contract`
- [ ] Compile + docs-verify PASS → KPI: `compile-gate` + `link-integrity`

## HELPER PROMPTS
- Dev (backend-dev): Types + productService + teamAdminService validation + TeamForm UI per D1
- Review-lead: adversarial D1 hardcoding + optional-field drift + no-localhost
- Test-lead: bouquet for missing-field 400s, quoted case, boardId numeric, pageId numeric, NDB regression 25 Features
- UX-lead: Admin form density 1280/768, required-field affordance
- PM: goal fit (every team must provide SoS filter + main scrum page)
- Exec: N/A — admin config surface, skip with reason

## HANDOFF
Plain-English outcome + evidence + remaining risk + resume line.
