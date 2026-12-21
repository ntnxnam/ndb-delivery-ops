# Handoff — capacity-planning / feature/capacity-planning — 2026-12-21 Inc 6 done (no push)

State now: Inc 6 Timeline+FY split+QA spill done @4a3a9d3 — server derivePlan schedule per §5.7 (devStart/devFinish/qaStart=CC/qaFinish/fySplit{half/devDays/qaDays/inHalf/spill}/spillsToNextHalf, committed fill from allocationStart, No-Commit null, zero-capacity skip; 5 domain tests half-boundary/QA-at-CC/QA-spill/zero-capacity/No-Commit), TimelineTab SVG Gantt (dev blue+QA green bars, gate lines, half shade, No-Commit greyed+toggle default on, hover dates+fySplit), Backlog FY split column + spill badge; Timeline tests 6 pass (bars/gates/shade/spill/toggle/hover + Backlog split) + 11 prior client tests; fixes teamAdminService TCMS merge brace, productService brace, jest.setup JIRA_BASE_URL fallback; gates compile/hardcoding(181)/no-localhost PASS; full suite 7 failed / 58 passed baseline unchanged (+capacity.schedule.inc6 5 pass). Branch `feature/capacity-planning` @4a3a9d3, backup tags `backup/capacity-pre-inc6` + `backup/capacity-pre-rebase@c76b725` retained. Worktree `lighthouse-capacity` @4a3a9d3.

Spec: `docs/specs/capacity-planning.md` — single-team FY-half page, product-agnostic, flag `FEATURE_CAPACITY_PLANNING`, calc in `shared/src/domain/capacity/`, store `server/data/capacity/<teamId>/<fyHalf>.json`, API 8 routes, 5 UI tabs, config `teamBoardConfig.capacity` via Admin. Releases: Admin holds gate *labels* only; gate *dates* per release in-page (Releases tab, RM+EM, 6 releases/6mo, dropdown elsewhere) — amended 2026-12-21.

Increments (one session each, commit per step, ≤3 items then /handoff, no push/deploy unless told):
- [x] Inc 1 — Domain calc lib: `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6, no I/O — done @f6308f6
- [x] Inc 2 — Store + API (manual only): `capacityStore, capacityService, routes` (no /sync), flag-gated 404 when off, atomic tmp+rename, round-trip + env test — done @b0d47e8
- [x] Inc 3 — Admin UI config: `teamBoardConfig.capacity` in TeamForm + loader defaults/[] for missing, hardcoding clean — done @44b7107 (fixtures team-a)
- [x] Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, tabs vs API, empty-state, tile component tests — done @2a63ab9 (KpiTiles 4 tests, hardcoding/no-localhost pass, server canary pass)
- [x] Inc 4.1 — Fix-ups: flag SoT hook (server flag only, fallback on catch), FY half → shared with exports+tests, CapacityPlanningPage tests (flag off/404/roster→tiles), KPICard testid forward, guard fetch on flagEnabled — done @9ac9b2d (compile PASS, hardcoding PASS, domain 46 pass, page 7 pass)
- [x] Inc 5a — Jira sync (server-only): `POST /plans/:fyHalf/sync` via `capacityJiraSync.js` + shared `jiraClient.searchAll`, `capacityStore` jira-cache 15m TTL, `capacityService.mergeJiraItems` + `syncPlan` — done @39be5e7 (cc0909b+9e5e4b0+39be5e7; mapping/overrides/idempotent/removed/manual/warnings/502/400/404/cache 11 pass)
- [x] Inc 5b — Backlog UI + drag priority: Backlog tab with Jira vs manual table, drag-reorder priority (persisted), removedFromJira badge, sync button with cachedAt/warnings — done @334ffeb (640eefe table+filters, 243d0e8 edit+reorder+add/delete, 334ffeb sync+no-commit+tests; 11 client tests pass)
- [x] Inc 6 — Timeline + FY split + QA spill: Gantt bars vs gates, half boundary shade, split column, QA after CC spill — done @4a3a9d3 (computeSchedules 5 pass + TimelineTab 6 pass, compile/hardcoding/no-localhost PASS, teamAdminService+productService fixes)
- [ ] Inc 7 — Actuals + KTLO hint + export: doneRules 5.8, remaining effort, suggested reserve% via ktloJql (read-only), CSV export

Next: Inc 7 — Actuals + KTLO hint + export (doneRules 5.8, remaining effort, suggested reserve% via ktloJql read-only, CSV export). Inc 6 PARKED for LOCALHOST TEST CHECKPOINT — verify at http://localhost:8899/capacity-planning.

Files that matter:
- docs/specs/capacity-planning.md (SoT, §6 table = TeamForm source) + _archive/docs/specs/capacity-planning-workbook.md (archived 42-line workbook)
- docs/handoffs/capacity-planning.md (this file, canonical) + docs/handoffs/hand-off-capacity.md (alias, typo kept from user input 2026-12-21)
- shared/src/domain/capacity/** (Inc1+fyHalf, 46 pass) + shared/tests/capacity.{domain,fyHalf}.test.mjs + shared/src/domain/capacity/fyHalf.js (single source) + shared/package.json exports ./capacity/fyHalf
- shared/src/types/product.ts (CapacityConfig) + shared/src/services/productService.ts (getCapacityConfig, DEFAULT_CAPACITY_CONFIG)
- apps/delivery-ops/server/{utils/teamConfig.js (DEFAULT_CAPACITY_CONFIG + getCapacityConfig loader), services/teamAdminService.js (normalizeCapacityConfig), services/capacityService.js (delegates to teamConfig + mergeJiraItems/syncPlan), services/capacityJiraSync.js (field mapping, warnings), utils/capacityStore.js (+jira-cache.json 15m TTL), routes/capacity.js (+POST /sync), __tests__/capacity.{test.js,inc2.cjs,config.inc3.cjs,sync.test.js (11 pass)}}
- apps/delivery-ops/server/{index.js (mounted /api/capacity), .env.example (FEATURE_CAPACITY_PLANNING + CAPACITY_DATA_DIR), data/capacity/ (gitignored via server/data/*)}
- apps/delivery-ops/client/src/{hooks/useCapacityFlag.js (SoT: fetch /api/capacity/flag, fallback on catch), services/capacityService.js (re-exports fyHalf + saveItems/syncPlan), pages/capacity-planning/{CapacityPlanningPage.jsx (header sync+force+syncedAt+warnings+502 banner, gated fetch on flagEnabled), BacklogTab.jsx (table+filters+drag/keyboard reorder+inline edit overrides+add/delete manual, optimistic rollback), EmptyState.jsx, KpiTiles.jsx (StackedBar no-commit amber), OverviewTab.jsx, RosterTab.jsx, ReleasesTab.jsx, __tests__/{KpiTiles.test.jsx, CapacityPlanningPage.test.jsx, BacklogTab.test.jsx (6 pass), CapacitySync.test.jsx (5 pass)}}, components/AdminPanel/TeamForm.js (Capacity Planning collapsible)}

Guardrails: check:hardcoding PASS (181 allowlisted, no new entries), domain 51 pass (35+11 fyHalf+5 Inc6), Inc2 5 checks pass, Inc3 loader 3 cases pass, Inc4.1 page 7 pass, Inc5a sync 11 pass + Inc5b backlog 6+sync 5 (11 new client) + Inc6 Timeline 6 pass (5 domain + Timeline 6 incl Backlog split) + KpiTiles no-commit amber, check:compile PASS, no-localhost PASS, B1 nutanixQuarters vs fyHalf.js no overlap (FY Q vs H isolated to utils), no personal names, no new packages, plain SVG only (no chart lib), server/data/capacity gitignored, backup tags backup/capacity-pre-inc6 + backup/capacity-pre-rebase@c76b725 retained, full suite 7 failed / 58 passed baseline unchanged.
Baseline failing suites (2026-12-21, 7 suites / 49 tests):
server/__tests__/connectors/aiConnector.test.js
server/__tests__/routes/qualityLoop.test.js
server/__tests__/routes/teamOverallReport.test.js
server/__tests__/services/releaseItemsLive.test.js
server/__tests__/services/teamOverallReportService.test.js
server/__tests__/skills/skill-contract.test.js
server/__tests__/utils/teamScope.test.js

User orients next increment via this handoff. No push until told.
