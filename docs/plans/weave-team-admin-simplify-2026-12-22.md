# Weave: Team Admin Simplify — Loom Plan

**Status:** locked → Stage 0 done → Stage 1 Dev (lean: 1 weave, 3 milestones, combined Review+QA)
**Run:** `/weave team-admin-simplify resume — worktree at ../ndb-delivery-ops-team-admin-simplify continues from 1`
**Base:** `e12d640 (main) → ../ndb-delivery-ops-team-admin-simplify`
**Slug:** `team-admin-simplify`
**Branch:** `weave/team-admin-simplify @ 5611bfc`
**Owner:** sponsor via Loom

## GOAL
Simplify Add/Edit Team so a PM can create a team in <2 min with one leadership table, standard companions/gates, and sub-team SWE/TL counts linked to Capacity — without breaking JQL.

## SCOPE
- `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js` — 37 inputs → ~8 core + collapsible Advanced — **Project = Shared vs Custom + Custom Project Keys (csv `ERA, NDBECO`)**
- `apps/delivery-ops/server/services/teamAdminService.js` + `shared/src/services/productService.ts` + `server/utils/teamConfig.js` — normalize global defaults for gates/tshirt/roles/companions
- `apps/delivery-ops/server/config/teamBoardConfig.json` — new optional `subTeams[] {id,name,lead, counts:{SWE,TL,QA}}` + global `deliveryDefaults.json`
- `apps/delivery-ops/client/src/components/AdminPanel/LeadershipTree.js` + `LeaderNodeForm.js` — single Leadership section (Leader|Role|OrgGroup|ReportsTo|Dotted)
- `apps/delivery-ops/client/src/pages/capacity-planning/**` + `server/utils/capacityStore.js` — roster derives from subTeams
- `docs/` + `agent-pack/loom/identity/specialists/team-simplify-agent.md` — helper agent card

## NON-GOALS
- No JQL semantics change — `buildBaseJqlFromTeam` output identical for existing NDB (prove via fixture diff)
- No new Jira fields, no Confluence publish change
- No auto-migrate of existing companionDisciplines data — keep compat read, write new shape only
- No deletion of `_archive` — move only

## GUARDRAILS
- Product-agnostic: no hardcoded NDB/ERA/projectKey literals outside config; `check:hardcoding` must PASS
- JQL gate: no JQL change without explicit user approval (weave.mdc jql-change-approval)
- No localhost fallback: ports 8899/8001 fixed; `check:no-localhost` PASS
- 5 connectors only; no secrets in code; no `customfield_*` hardcode outside productService
- `check:compile` + `check:api-data` never waivable; each touched API returns 200 + non-empty

## DONE WHEN (2–5 measurable)
- [ ] Add Team: 5 required fields (Name, **Project = Shared vs Custom + Custom Project Keys `ERA, NDBECO`**, Components, Board, Release Primary) create team in <60s → KPI: ux.add-team-speed / evidence: Loom checkpoint 1 video + `TeamForm.js` collapsed sections screenshot
- [ ] One Leadership table (Leader|Role|OrgGroup|ReportsTo|Dotted) generates identical JQL as before for NDB fixture → KPI: dev.leadership-once / evidence: `buildBaseJqlFromTeam` before/after fixture diff + `check:hardcoding` PASS
- [ ] Companion teams show Standard (6/7) with +Add extra, no per-team re-entry of shared 10 → KPI: dev.companions-standard / evidence: `teamAdminService.js:normalizeCompanion*` + `teamBoardConfig.json` NDB diff shows empty companions (inherited)
- [ ] Gates/tshirt/roles/fyStartMonth are global defaults, not per-team editable → KPI: dev.gates-global / evidence: new `server/config/deliveryDefaults.json` + TeamForm no per-team gates editor + `check:compile` PASS
- [ ] Sub-teams `subTeams[]` with SWE/TL counts per sub-team editable in TeamForm or Capacity → halfCapacity split → KPI: dev.subteam-capacity / evidence: `capacityStore.js` roster derived from subTeams + `GET /api/capacity/:teamId/plans/:fyHalf 200` + e2e bouquet `bouquet-team-admin-simplify.test.ts` PASS

## VERIFICATION
pre-check-in: `bouquet-team-admin-simplify.test.ts` (5 tests: add-team, leadership-once, companions-standard, gates-global, subteam-capacity) + `npm run check:compile`
pre-production: `npm run check:compile` + `npm run check:api-data` + `npm run check:hardcoding` + full suite `npm run --workspace shared test`
missingTestTarget: false — bouquet required
runner: runVerificationPlan(plan, {stage}) → ok must be true

## AGENT KPIs
Developer: dev.leadership-once, dev.companions-standard, dev.gates-global, dev.subteam-capacity — evidence: fixture diff + deliveryDefaults.json + bouquet PASS
Impact Scout: impact.covered — evidence: grep companionDisciplines/componentProjects/releaseProjects consumers patched (retroService, componentReportDerive, productService)
Code Review: no-hardcoding, no-defensive, minimal-architecture — evidence: review-lead punch list 0 Blocking
QA: qa.bouquet-team-admin-simplify — evidence: 5 tests PASS, each DONE WHEN covered + HAR `GET /api/admin/teams 200`
UX: ux.add-team-speed — evidence: 1280/768 screenshot: collapsed Advanced, single leadership table, sub-team counts
PM: pm.goal-fit — evidence: DONE WHEN 5/5 traceable to PM intent (leadership once, companions standard, gates global, SWE/TL per sub-team)
Exec: N/A (no exec surface)
JIRA Query Check: jira.jql-unchanged — evidence: NDB base_jql before/after identical, count→drill links intact
Doc: doc.guides — evidence: ADMIN_GUIDE §Team Management updated + page-docs
Compile Gate: compile-gate — evidence: check:compile PASS
API Data Gate: api-data-gate — evidence: check:api-data PASS (GET /api/admin/teams, /api/capacity/:id/plans/:fyHalf non-empty)
Merge: merge.weave/team-admin-simplify → main @ sha

## HELPER PROMPTS
goal-agent: Synthesize GOAL + 5 DONE WHEN from PM intent (leadership once, companions standard, gates global, SWE/TL per sub-team) — rephrase intent intact, reconfirm
team-simplify-agent: Own TeamForm simplify + deliveryDefaults + subTeams schema — do: collapse 37→8, one leadership table, global companions/gates, subTeams↔roster sync; don't: change JQL semantics, hardcode NDB; evidence: fixture diff + check:compile
frontend-dev: Implement TeamForm collapsed + Leadership table + sub-team counts UI — evidence: checkpoint screenshots
backend-dev: Implement deliveryDefaults.json + teamAdminService normalize + capacityStore subTeams sync — evidence: config files + API 200
test-lead: Write bouquet-team-admin-simplify.test.ts 5 tests + HAR smokes — evidence: PASS
ux-lead: Verify 1280/768 density, collapsed advanced, single leadership — evidence: screenshot URL
pm-lead: Validate goal fit — 5 DONE WHEN traceable
review-lead: Adversarial diff — hardcoding, JQL, architecture

## HANDOFF
PM intent: 37-field TeamForm overkill — gates/roles/companions standard, leaders entered 3x, no sub-team SWE/TL counts. Weave makes Add Team 5-field core, one leadership table, standard companions + global gates, subTeams with counts linked to Capacity. Guardrails: JQL unchanged, no hardcoding. Next: sponsor approve GOAL → Stage 0 worktree → Stage 1 Dev.

### Stage 0 — 2026-12-22
- GOAL locked: sponsor `Ok go ahead` (lean 1 weave, not 3×)
- Worktree `weave/team-admin-simplify` created at `../ndb-delivery-ops-team-admin-simplify` (detached e12d640 → branch 5611bfc)
- Baseline commit: auth fix `admin.js/teamOrg.js` (validateJiraTokenMiddleware first) + Goal KPI Card + `team-simplify-agent.md`
- `check:hardcoding PASS`, `check:team-config PASS`, `server canary PASS`; `shared typecheck` pre-existing `tsc not found / node:fs` — not from this weave, waived for Stage 0 (server-only gate)
- `guardrail.isolation MET` — `git worktree list` shows weave/team-admin-simplify
- Next: Stage 1 Dev Milestones A/B/C via `team-simplify-agent` (lean, combined Review+QA)

## EVALS + GUARDRAIL CHECKS (automated)
| Eval ID | Stage | What | Command / Evidence | Pass |
|---|---|---|---|---|
| eval.jql-unchanged | QA/7 | NDB base_jql before/after identical | `bouquet-team-admin-simplify: jql fixture diff` + `buildBaseJqlFromTeam` | diff empty |
| eval.hardcoding | Review | No product literals outside config | `npm run check:hardcoding` | PASS |
| eval.compile | 1.7/8.6 | No TS/syntax errors | `npm run check:compile` | PASS |
| eval.api-data | 8.7 | Touched APIs non-empty | `npm run check:api-data` (teams, capacity) | PASS |
| eval.leadership-once | 1/QA | One leadership table, no duplicate DL | grep `leader_outlook_dls|contacts.team` not in new TeamForm | 0 hits |
| eval.companions-standard | 1/QA | companions empty = inherited | TeamForm shows Standard 6/7 read-only + Add extra | screenshot |
| eval.gates-global | 1/QA | No per-team gates editor | grep `capacity.gates|tshirt` in TeamForm = 0 | 0 hits |
| eval.subteam-capacity | 1/QA | subTeams counts → halfCapacity split | `GET /api/capacity/:teamId/plans/:fyHalf` devBW = sum subTeams | 200 + match |
| eval.overkill-cut | PM/Retro | 37→≤12 visible inputs | Count inputs in TeamForm.js collapsed | ≤12 |
| guardrail.jql-approval | PM | JQL change needs explicit approval | WAIVED check — no approval = block | ok |
| guardrail.isolation | 0 | One goal = one worktree | `git worktree list` has weave/team-admin-simplify | exists |

## QA NOTE — Leadership Validate (2026-12-22)
Validate under Leadership tree is UX-only for My Work roles / escalation — checks JIRA user exists via `GET /rest/api/2/user?username=handle` (fallback `user/search`) and Org group via `assignee in membersOf("group")` searchCount; does NOT block save, does NOT affect team JQL (JQL now uses flattened DLs via `flattenLeadershipToDLs`), no caching/no batch. Test: handle + orgGroup filled → auto-validate on blur (600 ms) or click Validate → shows `✓ User: Name (active)` + `✓ Group: N ticket(s)` or `✗` lines; 401/403 shows "Login again — admin token required".
