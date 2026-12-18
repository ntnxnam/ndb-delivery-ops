# Handoff — 2026-12-18 @d1cf3ce main merged token-diet-step3 locally (no push) — U1 done — app running 8001/8899
State now: main @d1cf3ce ahead origin/main by 98 (no push/deploy) — A9/A7/A8 per-product + T1-T19 teamConfig shim (all via loadTeamBoardConfig, TEAM_BOARD_CONFIG_PATH mtime cache) + env-aware KPI/allowedUsers paths + deploy exclude+backup for 3 configs + migrate script + runbook reordered (env atomically with deploy) + U1 releaseProjects/gapProjectPrefixes Advanced validated via teamAdminService; check:compile PASS, shared 45 pass, ndb 7/49 baseline; health 8001 OK.
Next: U2 — suggestedComponents + dedicatedComponents (TeamForm Advanced chip inputs, validated, saved via admin API) → U3-U5 → A10-A13 (via productService, no new file writes) → B1-B3 → D1-D3 → C1-C10 → S1-S4 → G1-G2 → BOW → R (BLOCKED until "prod migrated"). Prod runbook docs/runbooks/team-config-migration.md still pending for R.
Files that matter:
- apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js + server/services/teamAdminService.js (U1 releaseProjects/gapProjectPrefixes)
- apps/delivery-ops/server/utils/teamConfig.js + scripts/migrate-team-config.js + docs/runbooks/team-config-migration.md
- apps/delivery-ops/server/config/teamBoardConfig.json + kpiConfig.json + allowedUsers.json + server/.env.example (TEAM_BOARD_CONFIG_PATH/KPI_CONFIG_PATH/ALLOWED_USERS_PATH)
- docs/refactor-queue.md (FINISH LINE queue) + docs/step3-report.txt + client/src/App.js (routes)
