# Handoff — capacity-planning / feature/capacity-planning — 2026-12-21 Inc 5b done (no push)

State now: Inc 5b Backlog+Sync UI done @334ffeb — BacklogTab ranked table (priority/jiraKey/manual/title/kind/workstream/size-buffer-effort-qa-status+reason/finish, badges removedFromJira/unsized/unmatchedRelease, filters release/status/kind), HTML5 drag+keyboard reorder renumber 1..n within release with overrides, inline edit size/buckets/buffer/qa/kind/release as overrides, add/delete manual (optimistic+rollback), header Sync from Jira + Force + syncedAt, 400 manual-only hint, 502 cached banner, warnings collapsible grouped, Overview StackedBar no-commit amber segment (§9, summary.noCommitEffort); 11 new client tests (BacklogTab 6 + CapacitySync 5) + KpiTiles; gates compile/hardcoding(181)/no-localhost PASS; full suite 7 failed / 58 passed / 49 failing (baseline 7 suites unchanged). Branch `feature/capacity-planning` @334ffeb, backup tag `backup/capacity-pre-rebase@c76b725` retained. Worktree `lighthouse-capacity` @334ffeb.

Spec: `docs/specs/capacity-planning.md` — single-team FY-half page, product-agnostic, flag `FEATURE_CAPACITY_PLANNING`, calc in `shared/src/domain/capacity/`, store `server/data/capacity/<teamId>/<fyHalf>.json`, API 8 routes, 5 UI tabs, config `teamBoardConfig.capacity` via Admin. Releases: Admin holds gate *labels* only; gate *dates* per release in-page (Releases tab, RM+EM, 6 releases/6mo, dropdown elsewhere) — amended 2026-12-21.

Increments (one session each, commit per step, ≤3 items then /handoff, no push/deploy unless told):
- [x] Inc 1 — Domain calc lib: `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6, no I/O — done @f6308f6
- [x] Inc 2 — Store + API (manual only): `capacityStore, capacityService, routes` (no /sync), flag-gated 404 when off, atomic tmp+rename, round-trip + env test — done @b0d47e8
- [x] Inc 3 — Admin UI config: `teamBoardConfig.capacity` in TeamForm + loader defaults/[] for missing, hardcoding clean — done @44b7107 (fixtures team-a)
- [x] Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, tabs vs API, empty-state, tile component tests — done @2a63ab9 (KpiTiles 4 tests, hardcoding/no-localhost pass, server canary pass)
- [x] Inc 4.1 — Fix-ups: flag SoT hook (server flag only, fallback on catch), FY half → shared with exports+tests, CapacityPlanningPage tests (flag off/404/roster→tiles), KPICard testid forward, guard fetch on flagEnabled — done @9ac9b2d (compile PASS, hardcoding PASS, domain 46 pass, page 7 pass)
- [x] Inc 5a — Jira sync (server-only): `POST /plans/:fyHalf/sync` via `capacityJiraSync.js` + shared `jiraClient.searchAll`, `capacityStore` jira-cache 15m TTL, `capacityService.mergeJiraItems` + `syncPlan` — done @39be5e7 (cc0909b+9e5e4b0+39be5e7; mapping/overrides/idempotent/removed/manual/warnings/502/400/404/cache 11 pass)
- [x] Inc 5b — Backlog UI + drag priority: Backlog tab with Jira vs manual table, drag-reorder priority (persisted), removedFromJira badge, sync button with cachedAt/warnings — done @334ffeb (640eefe table+filters, 243d0e8 edit+reorder+add/delete, 334ffeb sync+no-commit+tests; 11 client tests pass)
- [ ] Inc 6 — Timeline + FY split + QA spill: Gantt bars vs gates, half boundary shade, split column, QA after CC spill indicator
- [ ] Inc 7 — Actuals + KTLO hint + export: doneRules 5.8, remaining effort, suggested reserve% via ktloJql (read-only), CSV export

Next: Inc 6 — Timeline + FY split + QA spill (Gantt bars vs gates, half boundary shade, split column, QA after CC spill). Rebase done: main@9a58f56 auto-merged (no manual conflicts; TeamForm/teamConfig/server/index capacity blocks preserved, main audit A10-A13 kept).

Files that matter:
- docs/specs/capacity-planning.md (SoT, §6 table = TeamForm source) + _archive/docs/specs/capacity-planning-workbook.md (archived 42-line workbook)
- docs/handoffs/capacity-planning.md (this file, canonical) + docs/handoffs/hand-off-capacity.md (alias, typo kept from user input 2026-12-21)
- shared/src/domain/capacity/** (Inc1+fyHalf, 46 pass) + shared/tests/capacity.{domain,fyHalf}.test.mjs + shared/src/domain/capacity/fyHalf.js (single source) + shared/package.json exports ./capacity/fyHalf
- shared/src/types/product.ts (CapacityConfig) + shared/src/services/productService.ts (getCapacityConfig, DEFAULT_CAPACITY_CONFIG)
- apps/delivery-ops/server/{utils/teamConfig.js (DEFAULT_CAPACITY_CONFIG + getCapacityConfig loader), services/teamAdminService.js (normalizeCapacityConfig), services/capacityService.js (delegates to teamConfig + mergeJiraItems/syncPlan), services/capacityJiraSync.js (field mapping, warnings), utils/capacityStore.js (+jira-cache.json 15m TTL), routes/capacity.js (+POST /sync), __tests__/capacity.{test.js,inc2.cjs,config.inc3.cjs,sync.test.js (11 pass)}}
- apps/delivery-ops/server/{index.js (mounted /api/capacity), .env.example (FEATURE_CAPACITY_PLANNING + CAPACITY_DATA_DIR), data/capacity/ (gitignored via server/data/*)}
- apps/delivery-ops/client/src/{hooks/useCapacityFlag.js (SoT: fetch /api/capacity/flag, fallback on catch), services/capacityService.js (re-exports fyHalf + saveItems/syncPlan), pages/capacity-planning/{CapacityPlanningPage.jsx (header sync+force+syncedAt+warnings+502 banner, gated fetch on flagEnabled), BacklogTab.jsx (table+filters+drag/keyboard reorder+inline edit overrides+add/delete manual, optimistic rollback), EmptyState.jsx, KpiTiles.jsx (StackedBar no-commit amber), OverviewTab.jsx, RosterTab.jsx, ReleasesTab.jsx, __tests__/{KpiTiles.test.jsx, CapacityPlanningPage.test.jsx, BacklogTab.test.jsx (6 pass), CapacitySync.test.jsx (5 pass)}}, components/AdminPanel/TeamForm.js (Capacity Planning collapsible)}

Guardrails: check:hardcoding PASS (181 allowlisted after main audit, fixtures team-a/Release A — no new entries added per AGENTS.md), domain 46 pass (35+11 fyHalf), Inc2 5 checks pass, Inc3 loader 3 cases pass (missing→defaults, never throw), Inc4.1 page tests 7 pass + flag guard + KPICard forward, Inc5a sync 11 pass + Inc5b backlog 6 + sync 5 (11 new client) + KpiTiles no-commit amber, check:compile PASS, no-localhost PASS, no personal names, no new packages, server/data/capacity gitignored, backup tag backup/capacity-pre-rebase retained (c76b725), full suite 7 failed / 58 passed / 49 failing (baseline 7 suites unchanged, +1 capacity.sync suite).
Baseline failing suites (2026-12-21, 7 suites / 49 tests):
server/__tests__/connectors/aiConnector.test.js
server/__tests__/routes/qualityLoop.test.js
server/__tests__/routes/teamOverallReport.test.js
server/__tests__/services/releaseItemsLive.test.js
server/__tests__/services/teamOverallReportService.test.js
server/__tests__/skills/skill-contract.test.js
server/__tests__/utils/teamScope.test.js

User orients next increment via this handoff. No push until told.
