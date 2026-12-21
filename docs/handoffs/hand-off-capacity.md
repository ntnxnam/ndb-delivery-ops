# Handoff — capacity-planning / feature/capacity-planning — 2026-12-21 Inc 2 done (no push)

State now: Inc 2 store+API done @f6308f6+ — `capacityStore` atomic tmp+rename, `capacityService` derived calc via domain (§5), `capacity` routes flag-gated (404 when off, CAPACITY_DATA_DIR env), 8 routes (no /sync), round-trip PUT→GET 24d M+20% /10d S, copy-from, export.csv, 404 + env dir tests pass. Inc 1 35 domain tests still pass. Branch `feature/capacity-planning` ahead of main @9168a04 (no push).

Spec: `docs/specs/capacity-planning.md` — single-team FY-half page, product-agnostic, flag `FEATURE_CAPACITY_PLANNING`, calc in `shared/src/domain/capacity/`, store `server/data/capacity/<teamId>/<fyHalf>.json`, API 8 routes, 5 UI tabs, config `teamBoardConfig.capacity` via Admin.

Increments (one session each, commit per step, ≤3 items then /handoff, no push/deploy unless told):
- [x] Inc 1 — Domain calc lib: `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6, no I/O — done
- [x] Inc 2 — Store + API (manual only): `capacityStore, capacityService, routes` (no /sync), flag-gated, 404 when off, atomic tmp+rename, round-trip + env test — done
- [ ] Inc 3 — Admin UI config: `teamBoardConfig.capacity` in TeamForm + loader defaults/[] for missing, hardcoding clean
- [ ] Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, tabs vs API, empty-state, tile component tests
- [ ] Inc 5 — Backlog + Jira sync: `POST /sync` via shared Jira v2 + demandJql/fields, override merge (manual wins), drag priority, idempotent
- [ ] Inc 6 — Timeline + FY split + QA spill: Gantt bars vs gates, half boundary shade, split column, QA after CC spill indicator
- [ ] Inc 7 — Actuals + KTLO hint + export: doneRules 5.8, remaining effort, suggested reserve% via ktloJql (read-only), CSV export

Next: Inc 3 — Admin UI config: teamBoardConfig.capacity in TeamForm + loader defaults/[] for missing, hardcoding clean (UX: form fields for enabled/fyStart/roles/tshirt/gates/reserve)

Files that matter:
- docs/specs/capacity-planning.md (SoT) + _archive/docs/specs/capacity-planning-workbook.md
- docs/handoffs/hand-off-capacity.md (this) + docs/handoffs/capacity-planning.md (old)
- shared/src/domain/capacity/** (Inc1, 35 pass) + shared/tests/capacity.domain.test.mjs
- apps/delivery-ops/server/{utils/capacityStore.js,services/capacityService.js,routes/capacity.js,__tests__/capacity.{test.js,inc2.cjs}} — Inc2 done + mounted in server/index.js
- apps/delivery-ops/server/.env.example (FEATURE_CAPACITY_PLANNING + CAPACITY_DATA_DIR) + .gitignore via server/data/*

Guardrails: check:hardcoding PASS (team-a/Release A), domain 35 pass, Inc2 store 5 checks pass (round-trip 24d, atomic, 404, env dir, sanitization), no personal names, no new packages, server/data/capacity gitignored, UX honesty: manual API ready for Roster/Releases/Overview tabs in Inc4.

User orients next increment via this handoff.
