# Handoff — capacity-planning / feature/capacity-planning — 2026-12-21 Inc 1 done (no push)

State now: spec moved + Inc 1 domain lib done @e591fed+ — 6 pure files in `shared/src/domain/capacity/` (workDays,capacity,effort,commit,schedule,fySplit+index) + 35 tests pass (3 golden ±0.5d, 100% branch on §5.6, no I/O). Old workbook spec → `_archive/docs/specs/capacity-planning-workbook.md`. check:hardcoding PASS (242 allowlisted), check:compile deferred (tsc not in worktree, domain excluded via tsconfig). Branch `feature/capacity-planning` ahead of main @9168a04 (no push).

Spec: `docs/specs/capacity-planning.md` — single-team FY-half page, product-agnostic, flag `FEATURE_CAPACITY_PLANNING`, calc in `shared/src/domain/capacity/`, store `server/data/capacity/<teamId>/<fyHalf>.json`, API 8 routes, 5 UI tabs, config `teamBoardConfig.capacity` via Admin.

Increments (one session each, commit per step, ≤3 items then /handoff, no push/deploy unless told):
- [x] Inc 1 — Domain calc lib: `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6, no I/O — done
- [ ] Inc 2 — Store + API (manual only): `capacityStore, capacityService, routes` (no /sync), flag-gated, 404 when off, atomic tmp+rename, round-trip + env test
- [ ] Inc 3 — Admin UI config: `teamBoardConfig.capacity` in TeamForm + loader defaults/[] for missing, hardcoding clean
- [ ] Inc 4 — Page shell + Roster/Releases/Overview: React `/capacity-planning`, sidebar flagged, tabs vs API, empty-state, tile component tests
- [ ] Inc 5 — Backlog + Jira sync: `POST /sync` via shared Jira v2 + demandJql/fields, override merge (manual wins), drag priority, idempotent
- [ ] Inc 6 — Timeline + FY split + QA spill: Gantt bars vs gates, half boundary shade, split column, QA after CC spill indicator
- [ ] Inc 7 — Actuals + KTLO hint + export: doneRules 5.8, remaining effort, suggested reserve% via ktloJql (read-only), CSV export

Next: Inc 2 — Store + API (manual only): capacityStore file I/O + service + routes (§8 without /sync), flag-gated, 404 when off, data dir from env. Round-trip + atomic write tests.

Files that matter:
- docs/specs/capacity-planning.md (DRAFT v1, 14 sections, SoT)
- _archive/docs/specs/capacity-planning-workbook.md (archived 42-line workbook)
- docs/handoffs/hand-off-capacity.md (this file) + docs/handoffs/capacity-planning.md (old)
- shared/src/domain/capacity/{workDays,capacity,effort,commit,schedule,fySplit,index}.js (done, 35 tests) + shared/tests/capacity.domain.test.mjs + shared/package.json exports
- .gitignore (_inputs/ done, server/data/capacity/ via server/data/*) + shared/src/domain/README.md

Guardrails: check:hardcoding PASS (team-a/Release A fixtures, no personal names), domain 35 pass / 0 fail, shared baseline 45 pass deferred (tsc missing in worktree), no new packages, no I/O in domain, UX honesty: commit reasons + fySplit tooltips for Inc 4+ review.

User orients next increment via this handoff.
