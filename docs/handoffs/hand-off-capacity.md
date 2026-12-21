# Handoff — capacity-planning / feature/capacity-planning — 2026-12-21 Inc 4 done (no push)

State now: Inc 4 Page shell done @2a63ab9 — React `/capacity-planning` with TeamContext/FY-half header, tabs Roster/Releases/Overview vs live API, empty-state setup flow, Overview tiles match API numbers + stacked bar/gate timeline with formula tooltips, sidebar flagged by FEATURE_CAPACITY_PLANNING, flag+capacity.enabled 404, tile component tests (4 pass). Inc 1–3 still green. Branch `feature/capacity-planning` ahead of main @9168a04 (no push). Worktree `lighthouse-capacity` @2a63ab9.

Spec: `docs/specs/capacity-planning.md` — single-team FY-half page, product-agnostic, flag `FEATURE_CAPACITY_PLANNING`, calc in `shared/src/domain/capacity/`, store `server/data/capacity/<teamId>/<fyHalf>.json`, API 8 routes, 5 UI tabs, config `teamBoardConfig.capacity` via Admin. Releases: Admin holds gate *labels* only; gate *dates* per release in-page (Releases tab, RM+EM, 6 releases/6mo, dropdown elsewhere) — amended 2026-12-21.

Increments (one session each, commit per step, ≤3 items then /handoff, no push/deploy unless told):
- [x] Inc 1 — Domain calc lib: `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6, no I/O — done @f6308f6
- [x] Inc 2 — Store + API (manual only): `capacityStore, capacityService, routes` (no /sync), flag-gated 404 when off, atomic tmp+rename, round-trip + env test — done @b0d47e8
- [x] Inc 3 — Admin UI config: `teamBoardConfig.capacity` in TeamForm + loader defaults/[] for missing, hardcoding clean — done @44b7107 (fixtures team-a)
- [x] Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, tabs vs API, empty-state, tile component tests — done @2a63ab9 (KpiTiles 4 tests, hardcoding/no-localhost pass, server canary pass)
- [ ] Inc 5 — Backlog + Jira sync: `POST /sync` via shared Jira v2 + demandJql/fields, override merge (manual wins), drag priority, idempotent
- [ ] Inc 6 — Timeline + FY split + QA spill: Gantt bars vs gates, half boundary shade, split column, QA after CC spill indicator
- [ ] Inc 7 — Actuals + KTLO hint + export: doneRules 5.8, remaining effort, suggested reserve% via ktloJql (read-only), CSV export

Next: Inc 5 — Backlog + Jira sync: POST /sync via shared Jira v2 + demandJql/fields, override merge, drag priority.

Files that matter:
- docs/specs/capacity-planning.md (SoT, §6 table = TeamForm source) + _archive/docs/specs/capacity-planning-workbook.md (archived 42-line workbook)
- docs/handoffs/capacity-planning.md (this file, canonical) + docs/handoffs/hand-off-capacity.md (alias, typo kept from user input 2026-12-21)
- shared/src/domain/capacity/** (Inc1, 35 pass) + shared/tests/capacity.domain.test.mjs
- shared/src/types/product.ts (CapacityConfig) + shared/src/services/productService.ts (getCapacityConfig, DEFAULT_CAPACITY_CONFIG)
- apps/delivery-ops/server/{utils/teamConfig.js (DEFAULT_CAPACITY_CONFIG + getCapacityConfig loader), services/teamAdminService.js (normalizeCapacityConfig), services/capacityService.js (delegates to teamConfig), utils/capacityStore.js, services/capacityService.js, routes/capacity.js, __tests__/capacity.{test.js,inc2.cjs,config.inc3.cjs}}
- apps/delivery-ops/server/{index.js (mounted /api/capacity), .env.example (FEATURE_CAPACITY_PLANNING + CAPACITY_DATA_DIR), data/capacity/ (gitignored via server/data/*)}
- apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js (Capacity Planning collapsible: enabled/fyStart/reserve/roles/tshirt/gates/demandJql/fields/ktloJql/workstreams)

Guardrails: check:hardcoding PASS (242 allowlisted, fixtures team-a/Release A), domain 35 pass, Inc2 5 checks pass (round-trip 24d, atomic, 404, env dir, sanitization), Inc3 loader 3 cases pass (missing→defaults 8/3/7/4/20/[], partial→fill, full→keep, never throw, productService mirrored), no personal names, no new packages, server/data/capacity gitignored, check:compile deferred (tsc missing in worktree, domain excluded via tsconfig.json), UX honesty: Admin capacity form ready for Inc4 page — releases dropdown sources from per-release gates in-app (§9).

User orients next increment via this handoff. No push until told.
