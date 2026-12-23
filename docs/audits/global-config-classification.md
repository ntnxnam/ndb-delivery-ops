# Global config classification — 2026-12-21

> Every `apps/delivery-ops/server/config/*.json` classified org-wide | product-specific | mixed | runtime.
> Org-wide = instance-wide infra (Jira/Confluence/AI gateway, corporate domain, customfield IDs).
> Product-specific = varies per product (release names, project keys, NDB group emails, org trees).
> Mixed = contains both — per-product parts must move to per-team config.
> Runtime = written at runtime via UI/API, lives in runtime store (`TEAM_BOARD_CONFIG_PATH`/env), not repo canonical.

## Summary counts

| class | files | hits | disposition |
|-------|-------|------|-------------|
| org-wide | 10 | 107 | file-level exempt in `check-hardcoding` (not counted in `MAX_ALLOWLIST`) |
| product-specific | 9 | 110 | pending A15+ queue — move per-product parts to `teamBoardConfig` + Admin UI |
| mixed | 6 | 102 | pending A15+ queue — split: keep org-wide in global, move product-specific per-team |
| runtime | 2 | 2 | stay in runtime store (env path), not pending |
| per-team registry | 1 | 0 | `teamBoardConfig.json` — canonical per-team SoT (scan excluded) |
| org ACL / KPI | 3 | 0 | `allowedUsers.json`, `kpiConfig.json`, `schedules.json` empty/ACL — scan excluded or zero hits |
| **total** | **31** | **321** | `321 = 107 exempt + 102 mixed + 110 product-specific + 2 runtime` |

> `check-hardcoding` currently reports `321 hits in 23 files` — the 23 are those with `>0` hits. The remaining 8 have zero hits and already PASS.

## Classification table — all 31 files

| file | class | hits | one-line reason | disposition |
|------|-------|------|-----------------|-------------|
| `aiAudit.config.json` | org-wide | 0 | Audit index maps repo pages → docs; no product literals | exempt (zero hits) |
| `aiConfig.json` | org-wide | 2 | Nutanix Enterprise AI gateway `tokens.corp.nutanix.com` is org-wide infra | **exempt** — `tokens.corp.nutanix.com` infra |
| `allowedUsers.json` | org-wide | 0 | Global ACL (usernames/roles), not product literals; `teamBoardConfig` is per-team | scan excluded |
| `cfdcfiConfig.json` | mixed | 6 | `jiraBaseUrl` + `customfield_*` org-wide, but `defaultTeamId:"ndb"` + teams block product-specific | **pending A15** — move `defaultTeamId`/`teams.*` per-team |
| `companionTicketsConfig.json` | product-specific | 0 | Was `"NDB product code sign-off"` NDB-specific — now empty fallback (6 templates moved to `teams[].companionTemplates`) | **done A28 — trimmed** to `{"templates":[]}` (2 hits → 0), per-team via Admin UI |
| `confluenceConfig.json` | org-wide | 2 | `confluence.eng.nutanix.com:8443` org-wide Confluence infra | **exempt** |
| `dependencyViewConfig.json` | product-specific | 27 | `ndbProjects:["ERA","FEAT"]` + `NDB-2.11..3.1` releases + `ndb-*-ask` labels NDB-only | **pending A17** |
| `emailConfig.json` | product-specific | 5 | `ndb-techleads@nutanix.com`, `ndb-projects-updates@nutanix.com`, `smtp.from:smtp.ndb.team@nutanix.com` NDB group emails | **pending A18** |
| `emailSenderCCConfig.json` | mixed | 14 | `customfield_*` org-wide, but `defaultCC` leaders + `_comment @nutanix.com` tied to current NDB leadership | **pending A19** |
| `genericEmailerCCConfig.json` | mixed | 4 | `customfield_*` org-wide, but `defaultCC`/`optionalCCRecipients` NDB leaders product-specific | **pending A20** |
| `jiraConfig.json` | org-wide | 1 | `jira.nutanix.com` single Jira instance for all products | **exempt** |
| `jiraFieldsConfig.json` | org-wide | 94 | Jira `customfield_*` IDs are instance-wide (same IDs for all products) — *example given in spec* | **exempt** |
| `kpiConfig.json` | org-wide | 0 | KPI baseQueries generic (`project = ONCALL` etc.), no `NDB`/`ERA` literals | scan excluded |
| `ndbLeaderOrgConfig.json` | product-specific | 5 | NDB engineering leader org tree (Anil/Naveen/Jovan/Ashish Kumar) NDB-only | **pending A21** |
| `oncallConfig.json` | mixed | 15 | `jiraBaseUrl` + `customfield_*` org-wide, but `defaultTeamId:"ndb"` + `teams.ndb` + `reportDefaults` NDB emails product-specific | **pending A22** |
| `organizationConfig.json` | org-wide | 2 | Corporate `emailDomain:"nutanix.com"` org-wide SoT | **exempt** |
| `qualityLoopConfig.json` | mixed | 9 | Stage thresholds generic but `products.ndb: {jiraProjectsForVersions:["ERA"], releasePrefix:"NDB-"}` product-specific | **pending A23** |
| `releaseOutstandingWorkConfig.json` | org-wide | 0 | Generic `mustFixOrgHints:["qa","quality"]` etc., no `NDB` literals | exempt (zero hits) |
| `releaseReadinessState.json` | runtime | 2 | Gate checklist `controls.met/trail` persisted via UI at runtime; key `NDB-2.12` product-specific but lives in runtime store | **runtime** — via `RELEASE_STATE_PATH` env, not pending (P1) |
| `releaseVersionsCCConfig.json` | product-specific | 15 | `ndb-exec-updates@nutanix.com` + `versionDRIs` keyed by `NDB-2.11..3.1` NDB-only | **pending A24** |
| `releaseVersionsColumnsConfig.json` | mixed | 40 | `customfield_*` org-wide but `releaseBaseFilters: {NDB- *}` + `defaultReleaseVersion:"NDB-3.0"` product-specific | **pending A25** |
| `releaseVersionsEmailConfig.json` | mixed | 29 | `customfield_*` + `sprintDates` generic but `releaseGateDates: {NDB- *}` product-specific gate timeline | **pending A26** |
| `schedules.json` | runtime | 0 | Scheduler state `[]` written at runtime via `emailScheduler` | runtime — via `SCHEDULES_PATH` env |
| `sosEmailConfig.json` | org-wide | 1 | Empty `defaultTo/CC` with `"_comment":"Only @nutanix.com"` — domain mention is org-wide, not product | **exempt** |
| `sprintPerformanceConfig.json` | mixed | 0 | Defaults generic thresholds, but `teams.ndb.cadenceLabelAnchor/scopeGroups` per-product overrides | exempt (zero hits now; mixed if hits appear) |
| `systemTestScaleConfig.json` | product-specific | 19 | `ERA` project + `ndb-system-*` labels + `NDB-2.x` releases + `teamCode:"NDB"` NDB-only | **pending A27** |
| `tcmsConfig.json` | org-wide | 5 | `baseUrl:tcms.eng.nutanix.com` + endpoints org-wide; `NDB-2.12` in `fieldMapping`/`sourcePattern` is illustrative example, not per-product | **exempt** |
| `tcmsQiFallback.json` | product-specific | 20 | All keys `NDB-2.9.0.6..NDB-3.1` with QI values — NDB historical data | **done A27 — archived** `_archive/.../tcmsQiFallback.json` (20 hits → 0), consumers `qualityLoopService.qiByRelease`→`getTcmsQiForRelease` fallback, hide when absent |
| `teamBoardConfig.json` | per-team | 0 | Canonical per-team registry (all teams), D43 | scan excluded |
| `teamJqlConfigs.json` | runtime | 0 | Per-team Text+JQL popup store `{teams:{[teamId]:[{id,label,jql}]}}` via `TEAM_JQL_CONFIG_PATH` env — separate config | scan excluded (runtime, like `teamBoardConfig`) |
| `teamConfigurations.json` | product-specific | 0 | Legacy narrative configs keyed by `NDB/AOS/Files/Objects` product names — archived `_archive/.../teamConfigurations.json` (A29 low impact, consumers generic fallback) | **done A29 — archived** |
| `teamOrgConfig.json` | org-wide | 0 | Empty `orgs:[]` placeholder, generic | exempt (zero hits) |

## Pending queue — A15+ ordered by user impact

> One pending file → one queue item. Move **per-product parts** into per-team config (`teamBoardConfig.json` + Admin UI fields where users edit them), read via `productService`, `missing → []` or banner (no fallback). Org-wide parts stay in global. Highest user impact first.

| queue | file | pending hits | moves per-product parts to |
|-------|------|--------------|----------------------------|
| A15 | `releaseVersionsEmailConfig.json` | 29 | `teamBoardConfig.teams[].releaseGateDates` + Admin UI date grid (already U5-adjacent); `checkpointDates` stays global (`customfield_*` org-wide) |
| A16 | `releaseVersionsColumnsConfig.json` | 40 | `teams[].releaseBaseFilters` + `defaultReleaseVersion`; Admin UI table columns hidden when missing → banner |
| A17 | `dependencyViewConfig.json` | 27 | `teams[].dependencyView:{homeProjects, releases, alignedTrains}`; read via `productService.getHomeProjects()/getReleaseProjects()` |
| A18 | `releaseVersionsCCConfig.json` | 15 | `teams[].releaseEmailCC:{defaultCC, mustFixLeadershipCC, versionDRIs}`; Admin UI email CC editor |
| A19 | `oncallConfig.json` | 15 | `teams[].oncall:{onCallProject, techHelpProjects, reportDefaults}`; org-wide `customfield_*` + `jiraBaseUrl` stay global |
| A20 | `cfdcfiConfig.json` | 6 | `teams[].cfdcfi:{defaultTeamId→teamId, teams.*}`; org-wide thresholds + `customfield_*` stay global |
| A21 | `qualityLoopConfig.json` | 9 | `teams[].qualityLoop:{products.*.jiraProjectsForVersions/releasePrefix/labelPrefix}`; stages/scorecard thresholds stay global |
| A22 | `systemTestScaleConfig.json` | 19 | `teams[].systemTest:{releases, carryPairs, stPulse.labels}`; generic `anyRegressionJql` stays global |
| A23 | `emailConfig.json` | 5 | `teams[].email:{defaultCC, defaultTo, smtp.from}`; `smtp.host` (`secure-mailrelay.corp.nutanix.com`) stays org-wide |
| A24 | `emailSenderCCConfig.json` | 14 | `teams[].emailSenderCC:{defaultCC}`; `projectTeamFields` (`customfield_*`) org-wide stays global |
| A25 | `genericEmailerCCConfig.json` | 4 | `teams[].genericEmailerCC:{defaultCC, optionalCCRecipients}`; `projectTeamFields` org-wide stays global |
| A26 | `ndbLeaderOrgConfig.json` | 5 | `teams[].leaderOrg:{root, rootChain, leaders}`; Admin UI org tree editor; banner when missing |
| A27 | `tcmsQiFallback.json` | 20 | **done** — archived to `_archive/.../tcmsQiFallback.json`, per-team `teams[].tcmsQiFallback:{NDB-x.y→QI}` via Admin UI, read via `productService.getTcmsQiFallback()`/`teamConfig.getTcmsQiForRelease()`, hide when absent |
| A28 | `companionTicketsConfig.json` | 0 | **done** — trimmed to empty, `teams[].companionTemplates[]` (6 templates) with `{{version}}` interpolation via Admin UI editor; `companionTicketService.getTemplates(teamId)` per-team |
| A29 | `teamConfigurations.json` | 0 | Archived to `_archive/.../teamConfigurations.json` (2 hits → 0); consumers `voodooService.getTeamConfiguration`→generic fallback, `GET /api/jira/team-configurations`→archived notice; alternative `teams[].narrative:{teamName,productArea,qualityThresholds}` not needed (lowest impact) |

> `releaseReadinessState.json` (2 hits) is **not pending** — runtime-written gate state, stays via `RELEASE_STATE_PATH` env (P1). Adding a team-scoped runtime file is a later R-item.

## Guard — `check-hardcoding`

`scripts/check-hardcoding.js` now enforces:

- **Exempt list** (`GLOBAL_EXEMPT_FILES`): file-level, reason per file, not counted in `MAX_ALLOWLIST` (still `181`).
- **Pending list** (`GLOBAL_PENDING_FILES`): file → `{queue, maxHits}` baseline (current hits above). `check` passes while `count ≤ maxHits`, fails if `count > maxHits` (pending may only shrink).
- **New file/hit guard**: any hit in `server/config/*.json` outside exempt+pending → FAIL (new product-specific value outside per-team config).
- `pending` reduction is allowed — when a queue item lands, remove it from `GLOBAL_PENDING_FILES` and its hits disappear.

See `scripts/check-hardcoding.js` header for live lists.

Generated 2026-12-21 — baseline `321 hits in 23 files` (107 exempt + 214 pending/2 runtime).
