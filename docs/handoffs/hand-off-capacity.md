# Handoff — capacity-planning / feature/capacity-planning — 2026-12-21 Inc 3 done (no push)

State now: Inc 3 Admin config done @b0d47e8+ — `teamBoardConfig.capacity` in TeamForm (§6) + loader `getCapacityConfig` defaults/[] for missing/partial (never throw), `teamAdminService` normalize/persist, `productService` + `ProductConfig.capacity` types, Inc2 still green (domain 35 pass). Branch `feature/capacity-planning` ahead of main @9168a04 (no push).

Spec: `docs/specs/capacity-planning.md` — single-team FY-half page, product-agnostic, flag `FEATURE_CAPACITY_PLANNING`, calc in `shared/src/domain/capacity/`, store `server/data/capacity/<teamId>/<fyHalf>.json`, API 8 routes, 5 UI tabs, config `teamBoardConfig.capacity` via Admin.

Increments (one session each, commit per step, ≤3 items then /handoff, no push/deploy unless told):
- [x] Inc 1 — Domain calc lib: `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6, no I/O — done
- [x] Inc 2 — Store + API (manual only): `capacityStore, capacityService, routes` (no /sync), flag-gated, 404 when off, atomic tmp+rename, round-trip + env test — done
- [x] Inc 3 — Admin UI config: `teamBoardConfig.capacity` in TeamForm + loader defaults/[] for missing, hardcoding clean — done (fixtures team-a, Release A where needed)
- [ ] Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, tabs vs API, empty-state, tile component tests
- [ ] Inc 5 — Backlog + Jira sync: `POST /sync` via shared Jira v2 + demandJql/fields, override merge (manual wins), drag priority, idempotent
- [ ] Inc 6 — Timeline + FY split + QA spill: Gantt bars vs gates, half boundary shade, split column, QA after CC spill indicator
- [ ] Inc 7 — Actuals + KTLO hint + export: doneRules 5.8, remaining effort, suggested reserve% via ktloJql (read-only), CSV export

Next: Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, 3 tabs vs API, empty-state, tile tests. Note: RM gate-dates = per-release dates in Releases tab (in-app, 6 releases/6mo, dropdown elsewhere); Admin holds gate labels only. Spec §6/§9 amended per RM discussion 2026-12-21.

Files that matter:
- docs/specs/capacity-planning.md (SoT, §6 table = TeamForm source) + _archive/docs/specs/capacity-planning-workbook.md
- docs/handoffs/hand-off-capacity.md (this) + docs/handoffs/capacity-planning.md (old)
- shared/src/domain/capacity/** (Inc1, 35 pass) + shared/tests/capacity.domain.test.mjs
- shared/src/types/product.ts (CapacityConfig) + shared/src/services/productService.ts (getCapacityConfig, DEFAULT_CAPACITY_CONFIG)
- apps/delivery-ops/server/{utils/teamConfig.js (DEFAULT_CAPACITY_CONFIG + getCapacityConfig loader), services/teamAdminService.js (normalizeCapacityConfig), services/capacityService.js (delegates to teamConfig), __tests__/capacity.config.inc3.cjs (missing→defaults, partial→defaults, full keep)}
- apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js (Capacity Planning collapsible: enabled/fyStart/reserve/roles/tshirt/gates/demandJql/fields/ktloJql/workstreams)

Guardrails: check:hardcoding PASS (242 allowlisted, fixtures team-a), domain 35 pass, Inc2 5 checks pass, Inc3 loader 3 cases pass (missing→defaults 8/3/7/4/20/[], partial→fill, full→keep, never throw, productService mirrored), no personal names, no new packages, server/data/capacity gitignored, check:compile deferred (tsc missing in worktree, domain excluded), UX honesty: Admin capacity form ready for Inc4 page (Roster/Releases/Overview) — releases dropdown sources from per-release gates in-app (§9).

User orients next increment via this handoff.
