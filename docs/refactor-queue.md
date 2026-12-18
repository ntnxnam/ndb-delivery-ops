# Refactor Queue — token-diet-step3

## Baseline (2026-12-18, branch token-diet-step3 from main@f30fe57)
- `npm run check:compile`: PASS — zero compile-time errors across all workspaces (shared, mcp/lighthouse, mcp/loom, client eslint, server canary)
- `npm --workspace @portfolio-delivery-ops/shared run test`: PASS — 2 test files, 45 assertions, all pass
- `npm --workspace ndb-status-sender run test`: FAIL — 7 failed suites, 56 passed, 63 total; 49 failed, 598 passed, 647 total (existing failures not to fix — stable: aiConnector, qualityLoop, teamOverallReport, releaseItemsLive, teamOverallReportService, skill-contract, teamScope; admin/teamConfig/jiraDigging are flaky timeouts)

## Queue
- [~] A1 | TeamForm.js:53,65 PRODUCT_TEAMS + ALLOWED_TEAM_NAMES → one config source — skipped: no PRODUCT_TEAMS/ALLOWED_TEAM_NAMES literals found (checked grep, file 676 lines, already config-driven; 57f77b7)
- [x] A2 | customfield IDs: jiraFieldsConfig.js:5, myWorkJqlService.js:35, routes/myWork.js:54, jqlFieldValidator.js:5 → read from jira fields config — done (config-driven with fallback, same values; a268454)
- [x] A3 | default jiraBaseUrl 'https://jira.nutanix.com' (emailTableGenerator.js:34, releaseVersionUtils.js:127, downloadUtils, componentReportJql) → one client config constant — done (central DEFAULT_JIRA_BASE_URL, same value; f102981)
- [x] A4 | tcmsUtils.js:2 TCMS URL + 'NDB' segment → config — done (central tcmsConfig DEFAULT_TCMS_BASE_URL/SEGMENT, same values; f844236)
- [x] A5 | sidebarNavConfig.js:18 internal VM URL → config — done (central externalUrlsConfig DEFAULT_PROJECT_PLAN_CREATOR_URL, same value; e094074)
- [x] A6 | authService.js:247 '@nutanix.com' → config constant — done (central organizationConfig DEFAULT_EMAIL_SUFFIX/@nutanix.com + getEmailSuffix(), same value; 9cc3284)
- [x] A7 | OncallsV2Page.js:45 ERA prefix logic → product config — done per-product redo (teamBoardConfig teams[].gapProjectPrefixes NDB 3, others [], 7 files, throw/[] no NDB fallback; 8f4ca45) was global 1f23f97 archived
- [x] A8 | TeamForm.js KNOWN_COMPONENTS + ERA_DEDICATED_COMPONENTS → per-product team config (same values for NDB) — done (client teamComponentsConfig DEFAULT_KNOWN/ERA_DEDICATED, same values; f2a078b)
- [x] A9 | jqlTemplates.js RELEASE_PROJECTS / COMPANION_RELEASE_PROJECTS (server+client) → per-product release config (same values, ERA-backed) — done per-product redo (teamBoardConfig teams[].releaseProjects NDB ERA+6, others ENG/NCN, 13 files, throw if missing; fbb3a1f) was global 78ed62b archived
- [ ] A10 | isNdbHomeIssue / HOME_PROJECTS / dependencyView home check (ERA/FEAT/NDB*) client+server → per-product home-project config
- [ ] A11 | fallback team.projectKey || 'ERA' defaults (componentReport, outstandingWorkbench, deferredInsights, pastReleases, qualityLoopPeriod, myWork, systemTestScale) → per-product default project config
- [ ] A12 | jqlAutocompleteLogic.js FIELD_VALUES.project + routes/config.js ['FEAT','ERA'] → per-product project registry
- [ ] A13 | outstandingWorkbench DEFAULT_COMPANION_PROJECTS / BY_PROJECT_EXCLUDE → per-product companion config (same values)
- [x] A-GUARD | create scripts/check-hardcoding: fail on NDB|Era|ERA|customfield_\d+|nutanix\.com|internal hostnames outside config dirs; allowlist file with a reason per entry; seed the allowlist with whatever remains after A13; wire it into check:compile; add one rule line to AGENTS.md: 'Product-specific values live only in config/. check:hardcoding must pass.' — done (scripts/check-hardcoding.js + hardcoding-allowlist.json 240→242, wired into check:compile, AGENTS.md rule; 0b9722c; will reseed after A13)
## T — team config readers (team-config-storage-report.txt §4 — ~22 direct sites; canonical shim is server/utils/teamConfig.js loadTeamBoardConfig/saveTeamBoardConfig which honours TEAM_BOARD_CONFIG_PATH and invalidates on save)
- Goal: every read goes through server/utils/teamConfig.js (loadTeamBoardConfig) or productService (getProductService). No `require('../config/teamBoardConfig.json')`, no own PRODUCT_CONFIG_PATH/loadJson of that file. Reads must honour TEAM_BOARD_CONFIG_PATH and see fresh data after UI save (no module-level caching; if cache needed invalidate in saveTeamBoardConfig).
- Scope: one item per direct reader from §4; server/routes/jira/*.js grouped into one item.
- [x] T1 | server/utils/jiraContext.js:28 require('../config/teamBoardConfig.json') → via teamConfig.loadTeamBoardConfig (remove module-level cache, honour env, fresh) — done (getter live, TEAM_BOARD_CONFIG_PATH, mtime cache; c3d352b)
- [x] T2 | server/utils/sprintCache.js:7 require('../config/teamBoardConfig.json') (completedStatusName/pendingQAStatusName) → via teamConfig.loadTeamBoardConfig per-call — done (per-call, no module cache; 399afac)
- [x] T3 | server/utils/chatSnapshotBuilder.js:15 PRODUCT_CONFIG_PATH path.resolve → via teamConfig.loadTeamBoardConfig (productConfigPath in sourceInfo) — done (TEAM_CONFIG_PATH export, env honour; 4d885f1)
- [x] T4 | server/utils/releaseProjectsConfig.js:15 PRODUCT_CONFIG_PATH (deprecated shim) → via teamConfig.loadTeamBoardConfig (remove fs.readFileSync(PRODUCT_CONFIG_PATH)) — done (loadTeamBoardConfig mtime cache; 5d2ef17)
- [x] T5 | server/services/ganttService.js:6 require + 14/29 teamBoardConfig.teams/defaultTeamId → via teamConfig.loadTeamBoardConfig — done (per-call, sprintFieldId; 5d2ef17)
- [x] T6 | server/services/weeklySkimService.js:17 PRODUCT_CONFIG_PATH → via teamConfig.loadTeamBoardConfig — done (TEAM_CONFIG_PATH; 6f18bba)
- [x] T7 | server/services/jiraFilterService.js:21 PRODUCT_CONFIG_PATH → via teamConfig.loadTeamBoardConfig — done (loadTeamBoardConfig; 6f18bba)
- [x] T8 | server/services/dependencyViewService.js:643 require('../config/teamBoardConfig.json') fallback labelPrefix → via teamConfig.loadTeamBoardConfig — done (resolveLabelPrefix; 07fcbf9)
- [x] T9 | server/services/releaseItemsDataService.js:170 require labelPrefix fallback → via teamConfig.loadTeamBoardConfig — done (TEAM_CONFIG_PATH/_resolvePrefix; 07fcbf9)
- [x] T10 | server/routes/tpmReports.js:6 require + 59/132 direct find → via teamConfig.loadTeamBoardConfig/getTeamById — done (loadTeamBoardConfig per-request; d63b4d2)
- [x] T11 | server/routes/tpmPulse.js:3 require + 7 defaultTeamId → via teamConfig.loadTeamBoardConfig — done (per-request; d63b4d2)
- [x] T12 | server/routes/jqlBuilder.js:14/23 loadJson('config/teamBoardConfig.json') → via teamConfig.loadTeamBoardConfig — done (loadTeamBoardConfig; d63b4d2)
- [x] T13 | server/routes/feature.js:11 PRODUCT_CONFIG_PATH → via teamConfig.loadTeamBoardConfig — done (TEAM_CONFIG_PATH; d63b4d2)
- [x] T14 | server/routes/releaseDataset.js:71 loadJson list baseFilters → via teamConfig.loadTeamBoardConfig — done (TEAM_CONFIG_PATH ×14; d63b4d2)
- [x] T15 | server/routes/jira/*.js grouped (component.js:44, exec-summary.js:31, versions.js:44, setup.js:44, changelog.js:45, diagnostic.js:45, shared.js:45, misc.js:45, sprints.js indirect) each require → via teamConfig.loadTeamBoardConfig — done (removed dead require, via jiraContext/teamConfig; this commit)
- [x] T16 | server/utils/jiraQueryUtils.js:30 require fallback labelPrefix → via teamConfig.loadTeamBoardConfig (resolveLabelPrefix) — done (loadTeamBoardConfig; this commit)
- [x] T17 | shared/src/services/labelDiscovery.cjs:19 direct path scan → via productService or teamConfig (no hard path) — done (delegate to teamConfig.loadTeamBoardConfig, env fallback; this commit)
- [x] T18 | server/jobs/syncScheduler.js:9 product label fallback → via teamConfig.loadTeamBoardConfig — done (TEAM_CONFIG_PATH; this commit)
- [x] T19 | server/routes/releaseSync.js:29 teamBoardConfig.json reference → via teamConfig.loadTeamBoardConfig — done (TEAM_CONFIG_PATH; this commit)
- [x] T-GUARD | extend check:hardcoding (or add check:team-config) to fail on any direct teamBoardConfig.json read outside teamConfig.js/productService (no require('../config/teamBoardConfig.json'), no PRODUCT_CONFIG_PATH/loadJson of that file). Wire into check:compile (scripts/loom/checks/check-compile.sh). — done (scripts/check-team-config.js wired into check:compile; this commit)

- [ ] B1 | nutanixQuarters.js client + server → one shared copy
- [ ] B2 | three email HTML renderers → report the overlap only (no merge)
- [ ] B3 | JQL builders + auth role constants → report the overlap only
- [ ] C1 | server/services/naiService.js (2052) → split ≤300 lines, barrel re-export
- [ ] C2 | server/services/dependencyViewService.js (1916) → split
- [ ] C3 | server/services/releaseOutstandingDeferralService.js (1443) → split
- [ ] C4 | server/services/outstandingWorkbenchService.js (1176) → split
- [ ] C5 | shared/src/services/releaseDatasetService.ts (1463) → split
- [ ] C6 | client ReleaseVersionTableCell.js (1126) → split
- [ ] C7 | client DependencyViewPage/index.js (993) + DependencySwimlanes.js (852) → split
- [ ] C8 | client ReleaseConfigPage.js (949) → split
- [ ] C9 | client ReleaseOutstandingWorkPage.js (932) → split
- [ ] C10 | client KPIPage.js (841) → split
- [ ] D1 | archive agent-pack/harness/opencode.json if it's referenced only in comments or docs
- [ ] D2 | fix stale docs/ references to rule files archived in step 1
- [ ] D3 | remove .opencode/commands/ from .gitignore so command edits are tracked

## Log
- 2026-12-18 A6: 9cc3284 authService email domain → organizationConfig (client DEFAULT_EMAIL_SUFFIX + server organizationConfig.json/utils, 6 files, 59+/5-), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 A7: 1f23f97 ERA gap prefix → oncallConfig gapProjectPrefixes (top [NDB,NDB-] + ndb team [NDB,NDB-,ERA], 4 files, 8+/5-), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 A8: f2a078b TeamForm known components → teamComponentsConfig (client config 2 arrays, 3 files + lint fix, 43+/23- + queue A9-A13), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 A-GUARD: 0b9722c check-hardcoding guard + 240 allowlist (scripts/check-hardcoding.js + hardcoding-allowlist.json, 6 files, wired into check:compile, AGENTS.md rule), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 A9: 78ed62b jqlTemplates release projects → releaseProjectsConfig (client/server config 3 files, 2 jqlTemplates, allowlist 240→242), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 A9-per-product: fbb3a1f releaseProjects ERA+6 → teamBoardConfig teams[].releaseProjects (NDB ERA+6, prism ENG, ncn NCN, cerebro ENG; 13 files, ProductService throw, archived releaseProjectsConfig.json), check:compile PASS, hardcoding 242, shared PASS, ndb 7/49 == baseline
- 2026-12-18 A7-per-product: 8f4ca45 gapProjectPrefixes NDB/NDB-/ERA → teamBoardConfig teams[].gapProjectPrefixes (NDB 3, others []; 7 files, ProductService [] not fallback, archived oncallConfig.json gap), check:compile PASS, hardcoding 242, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T-queue: 803e584 add T1-T19+T-GUARD (team-config-storage-report.txt §4, HOLD A10-A13, Do NOT deploy)
- 2026-12-18 T1: c3d352b jiraContext.js direct require → loadTeamBoardConfig getter (TEAM_BOARD_CONFIG_PATH, fresh), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T2: 399afac sprintCache.js direct require → loadTeamBoardConfig per-call in classifySprintIssue, check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T3: 4d885f1 chatSnapshotBuilder.js PRODUCT_CONFIG_PATH → TEAM_CONFIG_PATH via teamConfig (env honour), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T4+T5: 5d2ef17 releaseProjectsConfig + ganttService → loadTeamBoardConfig (honour TEAM_BOARD_CONFIG_PATH, fresh), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T6+T7: 6f18bba weeklySkimService + jiraFilterService → loadTeamBoardConfig/TEAM_CONFIG_PATH (honour TEAM_BOARD_CONFIG_PATH, fresh), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T8+T9: 07fcbf9 dependencyViewService + releaseItemsDataService → loadTeamBoardConfig (honour TEAM_BOARD_CONFIG_PATH, fresh), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T10-T14: d63b4d2 tpmReports/tpmPulse/jqlBuilder/feature/releaseDataset → loadTeamBoardConfig/TEAM_CONFIG_PATH (honour TEAM_BOARD_CONFIG_PATH, fresh), check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 T15-T19+T-GUARD: this commit — jira/*.js grouped (removed dead require) + jiraQueryUtils + labelDiscovery + syncScheduler + releaseSync → loadTeamBoardConfig/TEAM_CONFIG_PATH (honour TEAM_BOARD_CONFIG_PATH, fresh); check-team-config.js wired into check:compile; check:compile PASS, team-config PASS, hardcoding 242, shared PASS, ndb 7/49 == baseline
