# Handoff — 2026-12-21 @A12-A13 (no push)
State now: main @A13 outstandingWorkbench DEFAULT_COMPANION_PROJECTS/BY_PROJECT_EXCLUDE → per-product via releaseProjectsConfig.getCompanionDisciplineKeys/getFeatureProjectExcludeKeys (teamBoardConfig ndb OSS added), buildOutstandingJqls/fetchOpenByProject 4th param + resolveTeam byProjectExclude; A12 FIELD_VALUES.project verified []+getProjectValues per-team + routes/config.js getReleaseProjects(pid) no ['FEAT','ERA'] literal; plus 2f5efb3 baseUrl/customfield/TCMS/external URL centralization (getJiraBaseUrl). check:compile PASS, shared 45 pass, ndb 7/49 baseline (598 pass), hardcoding 240 allowlisted.
Files that matter:
- apps/delivery-ops/server/services/outstandingWorkbenchService.js + server/utils/releaseProjectsConfig.js + server/config/teamBoardConfig.json (ndb OSS)
- apps/delivery-ops/client/src/utils/jqlAutocompleteLogic.js + server/routes/config.js (A12 verified)
- apps/delivery-ops/server/utils/getJiraBaseUrl.js + 24 server files + client jiraConfig/pulseLink (2f5efb3)
- shared/src/services/productService.ts (getCompanion* already present), docs/refactor-queue.md A12/A13 ticked
Next: B1→B2→B3→D→C→S→G→BOW→R (R BLOCKED until prod migrated). No deploy/push.
