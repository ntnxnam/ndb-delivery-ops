# Handoff — 2026-12-18 token-diet-step3 session 5

**State now:** branch token-diet-step3 @ 3bf64a5 (main@f30fe57), 10/28 done: A1 skipped (57f77b7), A2 done (a1979ec), A3 done (8f26bf8), A4 done (5317289), A5 done (e03e96f), A6 done (9cc3284), A7 done (1f23f97), A8 done (f2a078b), A-GUARD done (0b9722c), A9 done (78ed62b), baseline 7 stable suites, check:compile PASS, tests at baseline (7 failed/49).
**Next step:** Continue queue A10-A13 (hardcoding), then B1-B3, then C/D — next is A10 isNdbHomeIssue / HOME_PROJECTS / dependencyView home check (ERA/FEAT/NDB*) → per-product home-project config.
**Files that matter:**
- `docs/refactor-queue.md` (11 marked inc baseline, 17 todo) + `docs/handoff.md`
- `~/Desktop/NutanixDeliveryOps/step3-report.txt` (10 lines)
- `client/src/config/releaseProjectsConfig.js` + `server/config/releaseProjectsConfig.json` + `server/utils/releaseProjectsConfig.js` (DEFAULT_RELEASE_PROJECT/COMPANION/RELEASE_PROJECTS)
- `client/src/utils/jqlTemplates.js` + `server/utils/jqlTemplates.js` (now config-driven)
- `scripts/check-hardcoding.js` + `scripts/hardcoding-allowlist.json` (242 allowlisted, wired into check:compile)
