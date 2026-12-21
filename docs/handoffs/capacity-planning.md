# Handoff — capacity-planning / feature/capacity-planning — 2026-12-21 Inc 4.2 rebased onto main (no push)

State now: Inc 4.2 rebase done @7c55925 — rebased 11 commits onto main@9a58f56 (prev c76b725 → backup/capacity-pre-rebase); flag SoT GET /api/capacity/flag, FY helpers shared/fyHalf (11 tests), CapacityPlanningPage 3 tests + KpiTiles 4 (7 total), domain 46 pass; check:compile PASS, hardcoding 181 allowlisted (main pruned 240→181), no-localhost PASS. Branch `feature/capacity-planning` @7c55925 fast-forwardable to main. Worktree `lighthouse-capacity` @7c55925.

Spec: `docs/specs/capacity-planning.md` — single-team FY-half page, product-agnostic, flag `FEATURE_CAPACITY_PLANNING`, calc in `shared/src/domain/capacity/`, store `server/data/capacity/<teamId>/<fyHalf>.json`, API 8 routes, 5 UI tabs, config `teamBoardConfig.capacity` via Admin. Releases: Admin holds gate *labels* only; gate *dates* per release in-page (Releases tab, RM+EM, 6 releases/6mo, dropdown elsewhere) — amended 2026-12-21.

Increments (one session each, commit per step, ≤3 items then /handoff, no push/deploy unless told):
- [x] Inc 1 — Domain calc lib: `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6, no I/O — done @f6308f6
- [x] Inc 2 — Store + API (manual only): `capacityStore, capacityService, routes` (no /sync), flag-gated 404 when off, atomic tmp+rename, round-trip + env test — done @b0d47e8
- [x] Inc 3 — Admin UI config: `teamBoardConfig.capacity` in TeamForm + loader defaults/[] for missing, hardcoding clean — done @44b7107 (fixtures team-a)
- [x] Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, tabs vs API, empty-state, tile component tests — done @2a63ab9 (KpiTiles 4 tests, hardcoding/no-localhost pass, server canary pass)
- [x] Inc 4.1 — Fix-ups: flag SoT hook (server flag only, fallback on catch), FY half → shared with exports+tests, CapacityPlanningPage tests (flag off/404/roster→tiles), KPICard testid forward, guard fetch on flagEnabled — done @9ac9b2d (compile PASS, hardcoding PASS, domain 46 pass, page 7 pass)
- [ ] Inc 5 — Backlog + Jira sync: `POST /sync` via shared Jira v2 + demandJql/fields, override merge (manual wins), drag priority, idempotent
- [ ] Inc 6 — Timeline + FY split + QA spill: Gantt bars vs gates, half boundary shade, split column, QA after CC spill indicator
- [ ] Inc 7 — Actuals + KTLO hint + export: doneRules 5.8, remaining effort, suggested reserve% via ktloJql (read-only), CSV export

Next: Inc 5 — Backlog + Jira sync: POST /sync via shared Jira v2 + demandJql/fields, override merge, drag priority. Rebase done: main@9a58f56 auto-merged (no manual conflicts; TeamForm/teamConfig/server/index capacity blocks preserved, main audit A10-A13 kept).

Files that matter:
- docs/specs/capacity-planning.md (SoT, §6 table = TeamForm source) + _archive/docs/specs/capacity-planning-workbook.md (archived 42-line workbook)
- docs/handoffs/capacity-planning.md (this file, canonical) + docs/handoffs/hand-off-capacity.md (alias, typo kept from user input 2026-12-21)
- shared/src/domain/capacity/** (Inc1+fyHalf, 46 pass) + shared/tests/capacity.{domain,fyHalf}.test.mjs + shared/src/domain/capacity/fyHalf.js (single source) + shared/package.json exports ./capacity/fyHalf
- shared/src/types/product.ts (CapacityConfig) + shared/src/services/productService.ts (getCapacityConfig, DEFAULT_CAPACITY_CONFIG)
- apps/delivery-ops/server/{utils/teamConfig.js (DEFAULT_CAPACITY_CONFIG + getCapacityConfig loader), services/teamAdminService.js (normalizeCapacityConfig), services/capacityService.js (delegates to teamConfig), utils/capacityStore.js, services/capacityService.js, routes/capacity.js, __tests__/capacity.{test.js,inc2.cjs,config.inc3.cjs}}
- apps/delivery-ops/server/{index.js (mounted /api/capacity), .env.example (FEATURE_CAPACITY_PLANNING + CAPACITY_DATA_DIR), data/capacity/ (gitignored via server/data/*)}
- apps/delivery-ops/client/src/{hooks/useCapacityFlag.js (SoT: fetch /api/capacity/flag, fallback on catch), services/capacityService.js (re-exports fyHalf from shared), pages/capacity-planning/{CapacityPlanningPage.jsx (gated fetch on flagEnabled), EmptyState.jsx, KpiTiles.jsx, OverviewTab.jsx, RosterTab.jsx, ReleasesTab.jsx, __tests__/{KpiTiles.test.jsx, CapacityPlanningPage.test.jsx}}, components/AdminPanel/TeamForm.js (Capacity Planning collapsible)}

Guardrails: check:hardcoding PASS (181 allowlisted after main audit, fixtures team-a/Release A — no new entries added per AGENTS.md), domain 46 pass (35+11 fyHalf), Inc2 5 checks pass, Inc3 loader 3 cases pass (missing→defaults, never throw), Inc4.1 page tests 7 pass + flag guard + KPICard forward, check:compile PASS, no-localhost PASS, no personal names, no new packages, server/data/capacity gitignored, backup tag backup/capacity-pre-rebase retained (c76b725), full suite 57 pass / 7 fail / 49 failing tests (same suites as baseline, not capacity).
Baseline failing suites (2026-12-21, 7 suites / 49 tests):
server/__tests__/connectors/aiConnector.test.js
server/__tests__/routes/qualityLoop.test.js
server/__tests__/routes/teamOverallReport.test.js
server/__tests__/services/releaseItemsLive.test.js
server/__tests__/services/teamOverallReportService.test.js
server/__tests__/skills/skill-contract.test.js
server/__tests__/utils/teamScope.test.js

User orients next increment via this handoff. No push until told.
