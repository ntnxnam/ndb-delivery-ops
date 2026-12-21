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
- [x] A-GUARD | create scripts/check-hardcoding: fail on NDB|Era|ERA|customfield_\d+|nutanix\.com|internal hostnames outside config dirs; allowlist file with a reason per entry; seed the allowlist with whatever remains after A13; wire it into check:compile; add one rule line to AGENTS.md: 'Product-specific values live only in config/. check:hardcoding must pass.' — done (scripts/check-hardcoding.js + hardcoding-allowlist.json 240→242, wired into check:compile, AGENTS.md rule; 0b9722c; will reseed after A13)

## Queue — FINISH LINE (2026-12-18) — replaces remaining queue; rules: behaviour unchanged unless stated, tests vs baseline 7 suites (shared 45 pass, ndb 7/49), no test edits to force passes, check:compile incl. hardcoding + team-config guards, commit per item, ≤3 items per session then /handoff, never deploy or push, never fall back to NDB; LOCALHOST TEST CHECKPOINT after every lettered group (A/U/B/C/S…) — stop, list 3–5 clicks at http://localhost:8899, wait for "checkpoint passed"; PARKED = "resume after localhost testing passes"
### P — prod-migration blockers (must ship before R)
- [x] P1 (BLOCKS prod) — runtime-written audit: 21 paths (10 configs tracked + 11 data/transient); added zip -x + rsync --exclude + backup for all 10 configs+data+userProfiles/audit in both deploy scripts, 6 env vars + wiring 11 readers via teamConfig, updated runbook+migrate script — done (21-path table in commit 1718889, check:compile PASS)
- [x] P2 — verify 3 configs still imported: client/releaseProjectsConfig.js NOT imported → archived to _archive; teamComponentsConfig.js STILL imported by TeamForm (DEFAULT_KNOWN_COMPONENTS) → kept; server/oncallConfig.json STILL imported by oncallConfigResolve (12 services) → kept — done (98568bc)
- [x] D4 (extend) — merge app docs 14 unique->docs/guides/architecture (dupes archived), 17 html deleted+gitignored, reports 42-> _archive, 26 ai-audit-docs -> docs/ai-audit/<Page> + rebuild, test-smtp/view-logs/JIRA-history-project-dates archived, gitignore logs/.pid/.cache/coverage/*.tsbuildinfo/.DS_Store + opencode fix, A14 flagged — done (b2a9628, check:compile PASS)
### U — Admin UI gaps (TeamForm "Advanced" section, validated, saved via existing admin API) — goal: new product can be fully onboarded from UI alone; one item per 2–3 fields
- [x] U1 | releaseProjects (primary + companions) + gapProjectPrefixes — Advanced section, validated PROJECT_KEY_PATTERN, saved via teamAdminService pickManagedFields → teamBoardConfig.json teams[].releaseProjects/gapProjectPrefixes — done (TeamForm Advanced validated, admin API; check:compile PASS, shared 45 pass, ndb 7/49 == baseline)
- [x] U2 | suggestedComponents + dedicatedComponents — Advanced section chip inputs, validated per-product, saved via teamAdminService → teams[].suggestedComponents/dedicatedComponents — done (TeamForm Advanced KNOWN/ERA suggestions, admin API; check:compile PASS, shared 45 pass, ndb 7/49 == baseline)
- [x] U3 | homeProjects + companionDisciplines + companionComponentProjects — Advanced section, validated project keys/labels, saved via teamAdminService → teams[].homeProjects/companionDisciplines/companionComponentProjects — done (TeamForm Advanced chip + discipline table, admin API; check:compile PASS, shared 45 pass, ndb 7/49 == baseline)
- [x] U4 | featureProjectKey + labelPrefix + releasePrefix — Advanced section, validated patterns (project key, lowercase prefix, uppercase prefix), saved via teamAdminService → teams[].featureProjectKey/labelPrefix/releasePrefix — done (TeamForm Advanced validated, admin API; check:compile PASS, shared 45 pass, ndb 7/49 == baseline)
- [x] U5 | confluenceSpaceKey + componentOwnership — Advanced section, validated space key + ownership map (component→owner), saved via teamAdminService → teams[].confluenceSpaceKey/componentOwnership — done (TeamForm Advanced validated, admin API; check:compile PASS, shared 45 pass, ndb 7/49 == baseline)
### A — per-team reads via productService (reading EXISTING per-team fields, no new team data written to files; if field missing from UI add it there instead)
- [x] A10 | isNdbHomeIssue / HOME_PROJECTS / dependencyView home check (ERA/FEAT/NDB*) client+server → per-product home-project config via productService.getHomeProjects(productId) (no fallback) — done (7 files, productService throw if missing, server cfg.homeProjects from teamBoardConfig teams[].homeProjects, client selectedTeam.homeProjects, no hardcoded fallback; check:compile PASS, shared 45 pass, ndb 7/49 == baseline)
- [x] A10 fix | getHomeProjects throw→[] + UI banner + renames + data auto-create — done (11 files, productService.getHomeProjects returns [] never throw, banner "Home projects not configured — set them in Admin" in DependencyViewPage+Swimlanes, isEraHomeProject→isHomeProject / isNdbHomeIssue→isHomeIssue, server/data/*.json auto-create defaults on load; audit: optional [] getters homeProjects/gapPrefixes/suggested/dedicated/activeVersionNames/companionDisciplines vs required throw getProduct/getSprintCalendar/getReleaseProjects; check:compile PASS, shared 45 pass, ndb 7/49 baseline; 79faeb7)
- [x] A11 | fallback team.projectKey || 'ERA' defaults (componentReport, outstandingWorkbench, deferredInsights, pastReleases, qualityLoopPeriod, myWork, systemTestScale, releaseOutstandingDeferral) → per-product default project via productService.getDefaultReleaseProject / getJiraProjects — done (TeamForm sprintCalendar+releasePrimary REQUIRED prefill, teamAdminService new-flow enforce, 8 services + releaseDataset sprintCalendar 400 {code:TEAM_CONFIG_MISSING}, client TeamConfigBanner; check:compile PASS, shared 45 pass, ndb 7/49 baseline; 09dc3fe)
- [x] A12 | jqlAutocompleteLogic.js FIELD_VALUES.project + routes/config.js ['FEAT','ERA'] → per-product project registry via productService.releaseProjectsForTeam / getFeatureProjectKey — done (FIELD_VALUES.project already [] + getProjectValues per-team helper; routes/config.js getProjectsForVersion via getReleaseProjects(pid) + explicitProductId param, no ['FEAT','ERA'] literal; check:compile/hardcoding/team-config PASS)
- [x] A13 | outstandingWorkbench DEFAULT_COMPANION_PROJECTS / BY_PROJECT_EXCLUDE → per-product companion config via productService.getCompanionDisciplines/getCompanionComponentProjects (same values) — done (releaseProjectsConfig.getCompanionDisciplineKeys/getFeatureProjectExcludeKeys/getCompanionComponentProjectKeys via teamBoardConfig; outstandingWorkbenchService companionProjectKeys + _byProjectExcludeKeysForTeam per-product, buildOutstandingJqls/fetchOpenByProject 4th param, teamBoardConfig ndb OSS added; shared 45 pass, ndb 7/49 baseline; check:compile PASS)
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

- [x] B1 | nutanixQuarters.js client + server → one shared copy — done (canonical shared/src/utils/nutanixQuarters.ts + .cjs shim, ESM+CJS, shims both sides, a01925c; shared 45 pass, ndb 7/49 baseline, check:compile PASS)
- [ ] B2 | three email HTML renderers → report the overlap only (no merge)
- [ ] B3 | JQL builders + auth role constants → report the overlap only
- [ ] D1 | archive agent-pack/harness/opencode.json if it's referenced only in comments or docs
- [ ] D2 | fix stale docs/ references to rule files archived in step 1
- [ ] D3 | remove .opencode/commands/ from .gitignore so command edits are tracked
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
- [ ] S1 | client/src/pages/TeamExecPage → client/src/pages/<page>/ (git mv + fix imports)
- [ ] S2 | client/src/pages/ReleaseQualityPage → one folder per page
- [ ] S3 | client/src/pages/DependencyViewPage → shared bits → client/src/shared/
- [ ] S4 | client/src/pages/AdminPage + remaining pages → one page per item until structure complete
- [ ] G1 | docs/guides/SETUP.md — install/run/env (update DEVELOPER_GUIDE.md instead of duplicating)
- [ ] G2 | docs/guides/USER_GUIDE.md — product-agnostic usage, linked only from AGENTS.md "read when needed" table
- [ ] BOW | /decide entries for: per-product config, runtime config storage outside repo, hardcoding/team-config guards; refresh AGENTS.md (≤80 lines), docs/decisions-active.md, docs/handoff.md; write final summary ≤30 lines to /Users/namratha.singh/Desktop/NutanixDeliveryOps/final-summary.txt
- [ ] A14 | ndbLeaderOrgConfig.json per-product treatment — flagged (do not change now; leadership/org tree is NDB-specific, needs productService abstraction later)
- [ ] A15 | releaseVersionsEmailConfig.json mixed (29 hits) → per-team `teams[].releaseGateDates` (each NDB-x.y with gates) via Admin UI date grid; `checkpointDates` (customfield IDs) stays global org-wide; read via productService missing→ banner no fallback
- [ ] A16 | releaseVersionsColumnsConfig.json mixed (40 hits) → per-team `teams[].releaseColumns:{releaseBaseFilters, defaultReleaseVersion}` via Admin UI; `customfield_*` columns stay global
- [ ] A17 | dependencyViewConfig.json product-specific (27 hits) → per-team `teams[].dependencyView:{ndbProjects, releases, alignedTrains, projectSpanHints}` via `productService.getHomeProjects()/getReleaseProjects()`, missing→ [] hide
- [ ] A18 | releaseVersionsCCConfig.json product-specific (15 hits) → per-team `teams[].releaseEmailCC:{defaultCC, mustFixLeadershipCC, versionDRIs}` via Admin UI email CC editor; read via productService
- [ ] A19 | oncallConfig.json mixed (15 hits) → per-team `teams[].oncall:{onCallProject, reportDefaults}` via Admin UI; `customfield_*` + `jiraBaseUrl` org-wide stays global
- [ ] A20 | cfdcfiConfig.json mixed (6 hits) → per-team `teams[].cfdcfi:{teams.*}` via Admin UI; thresholds/`customfield_*`/`jiraBaseUrl` org-wide stays global
- [ ] A21 | qualityLoopConfig.json mixed (9 hits) → per-team `teams[].qualityLoop:{products.*.jiraProjectsForVersions/releasePrefix/labelPrefix}` via productService; stages thresholds org-wide stays global
- [ ] A22 | systemTestScaleConfig.json product-specific (19 hits) → per-team `teams[].systemTest:{releases, carryPairs, stPulse.labels, teamCode}` via productService
- [ ] A23 | emailConfig.json product-specific (5 hits) → per-team `teams[].email:{defaultCC, defaultTo, smtp.from}` via Admin UI; `smtp.host` (`secure-mailrelay.corp.nutanix.com`) org-wide stays global
- [ ] A24 | emailSenderCCConfig.json mixed (14 hits) → per-team `teams[].emailSenderCC:{defaultCC}` via Admin UI; `projectTeamFields` (`customfield_*`) org-wide stays global
- [ ] A25 | genericEmailerCCConfig.json mixed (4 hits) → per-team `teams[].genericEmailerCC:{defaultCC, optionalCCRecipients}`; `projectTeamFields` org-wide stays global
- [ ] A26 | ndbLeaderOrgConfig.json product-specific (5 hits) → per-team `teams[].leaderOrg:{root, rootChain, leaders}` via Admin UI org tree editor; banner when missing — *replaces A14 flag*
- [ ] A27 | tcmsQiFallback.json product-specific (20 hits) → per-team `teams[].tcmsQiFallback:{NDB-x.y→QI}` or drop (dev-only offline fallback); hide when absent
- [ ] A28 | companionTicketsConfig.json product-specific (2 hits) → per-team `teams[].companionTemplates[]` with `{{version}}` interpolation via Admin UI template editor
- [ ] A29 | teamConfigurations.json product-specific (2 hits) → archive or per-team `teams[].narrative:{teamName, productArea, qualityThresholds}`; lowest impact
- [ ] R | BLOCKED until "prod migrated": empty repo's teamBoardConfig.json to skeleton + example file, add guard that fails if team data comes back (check-team-config or new guard)

## PARKED — resume only on checklist FAIL or explicit user go-ahead
- PARKED-1 | Deduplicate `GET /api/config/public` — 3 fetches on feature-dashboard (StrictMode double-mount + PublicConfigContext vs jiraConfig.js); collapse to single load-once via shared hook/cache, keep banner-on-fail contract — observed 2026-12-21 HAR, deferred per pause
- PARKED-2 | Component Report logical issues — investigate post-pause (timeouts 30s deemed acceptable; logical correctness pending separate triage) — deferred per user "Do it later?"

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
- 2026-12-18 FINISH-LINE queue: replace remaining queue with U1-U5 + A10-A13 + B1-B3 + D1-D3 + C1-C10 + S1-S4 + G1-G2 + BOW + R (behaviour unchanged, commit per item, ≤3 per session, never deploy/push, never fallback)
- 2026-12-18 U1: releaseProjects primary+companions + gapProjectPrefixes — TeamForm Advanced section (validated PROJECT_KEY_PATTERN) + teamAdminService pickManagedFields/normalize + update preservation; check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 U2: suggestedComponents + dedicatedComponents — TeamForm Advanced chip inputs (KNOWN/ERA suggestions) + teamAdminService dedupeTrim + update preservation; check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 U3: homeProjects + companionDisciplines + companionComponentProjects — TeamForm Advanced (chip + discipline table GA/PG) + teamAdminService normalizeHomeProjects/normalizeCompanionDisciplines/normalizeCompanionComponentProjects + preservation; check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 U4: featureProjectKey + labelPrefix + releasePrefix — TeamForm Advanced (validated project key/lowercase/uppercase) + teamAdminService normalizeFeatureProjectKey/normalizeLabelPrefix/normalizeReleasePrefix + preservation; check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 U5: confluenceSpaceKey + componentOwnership — TeamForm Advanced (space key + ownership table) + teamAdminService normalizeConfluenceSpaceKey/normalizeComponentOwnership + preservation; check:compile PASS, shared PASS, ndb 7/49 == baseline
- 2026-12-18 P1: 1718889 runtime-written 21 paths (10 configs+data) -> deploy excludes+backup both scripts, 6 env vars, 11 readers via teamConfig, runbook+migrate; check:compile PASS
- 2026-12-18 P2: 98568bc verify 3 configs: client/releaseProjectsConfig NOT imported -> archived, teamComponentsConfig STILL imported TeamForm, oncallConfig STILL imported oncallConfigResolve; check:compile PASS
- 2026-12-18 D4: b2a9628 app docs 14->docs/guides/architecture, 17 html removed+gitignored, reports 42-> _archive, 26 ai-audit-docs -> docs/ai-audit/<Page>, test-smtp/view-logs/JIRA-project-dates archived, gitignore logs/.pid/.cache etc + opencode fix, A14 flagged; check:compile PASS
- 2026-12-18 A14: ndbLeaderOrgConfig.json flagged per-product (no change; leadership tree NDB-specific, needs productService later)
- 2026-12-18 A10: homeProjects NDB [NDB,ERA,FEAT] → teamBoardConfig teams[].homeProjects (NDB 3, prism-infra 3, ncn 1, cerebro 1; 7 files, productService.getHomeProjects throw if missing, server cfg.homeProjects + client selectedTeam.homeProjects, no ERA/FEAT/NDB* fallback); check:compile PASS, shared 45 pass, ndb 7/49 == baseline
- 2026-12-21 A10 fix: getHomeProjects []+banner isHome* renames data auto-create — returns [] never throw, banner "Home projects not configured — set them in Admin", isEraHomeProject→isHomeProject isNdbHomeIssue→isHomeIssue, data/*.json auto-create {manuals,highlights}/[]; audit optional [] vs required throw; check:compile PASS, shared 45 pass, ndb 7/49 baseline (79faeb7)
- 2026-12-21 A11: fallback team.projectKey||'ERA' → getDefaultReleaseProject(productId) — 8 services (componentReport/outstandingWorkbench/deferredInsights/pastReleases/qualityLoopPeriod/myWork/systemTestScale/releaseOutstandingDeferral) + TeamForm REQUIRED prefill + TEAM_CONFIG_MISSING 4xx + banner; check:compile PASS, shared 45 pass, ndb 7/49 baseline (09dc3fe)
- 2026-12-21 A12-A13: jqlAutocompleteLogic FIELD_VALUES.project already per-team + config.js getReleaseProjects(pid) + outstandingWorkbench companionDisciplines/featureProjectKey via releaseProjectsConfig (ndb OSS added) — 4 files; shared 45 pass, ndb 7/49 baseline, check:compile PASS, hardcoding 240 allowlisted
- 2026-12-21 2f5efb3 A12-A13 centralize Jira baseUrl/customfield/TCMS/external URL via config: getJiraBaseUrl single source, 24 server files + client jiraConfig/pulseLink, tcmsConfig/externalUrls hide when missing; check:compile PASS, shared 45 pass, ndb 7/49 baseline
- 2026-12-21 839b633 global-config classification: 31 files org-wide vs product-specific/mixed/runtime, GLOBAL_EXEMPT_FILES 13 + GLOBAL_PENDING_FILES 15 (A15-A29) guard restores check:compile PASS (181 allowlisted + 109 exempt + 212 pending)
- 2026-12-21 bfb6447 process: LOCALHOST TEST CHECKPOINT rule added to AGENTS.md + docs/refactor-queue.md FINISH LINE
- 2026-12-21 3d8c217 Fix Jira base URL runtime + client compile + hardcoding gate: DEFAULT_JIRA_BASE_URL imports→explicit param (4 utils), inject JIRA_BASE_URL from server/config/*.json into process.env at startup, check-hardcoding exempt+pending guard, remove stray server/JIRA-fields-history-for-project-dates.json — check:compile PASS (181+109+212), 2026-12-21T11:49Z HAR http://localhost:8899/feature-dashboard verifies GET /api/config/public 200 + feature/dashboard 200 + release-versions 200; checkpoint passed 2026-12-21T11:5xZ — PAUSED per user (no new work unless checklist FAIL)
