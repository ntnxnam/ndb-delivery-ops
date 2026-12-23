# Handoff — 2026-12-23 @c834b6b (pushed 184f844, consolidated — all open sessions, chronological)

> **Purpose:** No discussion lost. This file is SoT for all open sessions/worktrees/branches/stashes as of 2026-12-23 14:00 +0530. Solve one at a time in chronological order (oldest → newest). Each entry preserves original handoff verbatim + PARKED/NEXT.

## 0 — State now

- `origin/main` @`184f844` pushed 2026-12-23 14:00 (df788d3 → 184f844, 4 commits: fd40079 deferredInsights conflict fix + 3f03006 handoff + 43c99b0 client markers + 184f844 exclude workflows for push). Local `main` @`c834b6b` (1 ahead origin, restores `checks.yml` + `skill-evals.yml` locally; needs `workflow` scope to push workflows). Squash `ff79ada` covers 18 prior commits (152 files, +12640/-10403) over `origin 988e62a`.
- Merges landed 2026-12-23 00:14–00:18: `weave/team-admin-simplify`, `loom-team-config-popup`, `weave/note-text-distro`, `weave/past-releases-perf`, `weave/team-setup-sos-scrum`, `weave/fix-ai-canonical-keys`, `chore/copy-cleanup`, `weave/deferred-insights`, `cursor/swap-qa-dris-2-11-2-12`, `skill-anatomy-phase0..6` (full chain). Latest fixes: deferredInsights 20 conflict blocks resolved (HEAD matrix variant), `jiraBaseUrl→getJiraBaseUrl()`, `getTeamMeta` no ERA/NDB, `teamAdminService` errors generic, AGENTS archive.
- `npm run check:compile` = PASS (hardcoding 190 + 109 exempt + 210 pending), `check:no-localhost PASS`, `check:product-agnostic PASS`, `client build PASS` 925.6 kB. Shared 2/2 PASS, ndb 7/49 baseline unchanged. Ports fixed 8899/8001.
- Worktrees: 2 — `main` @`c834b6b`, `weave-jql-clubbed` detached @`81727c0`. Previous `weave/team-admin-simplify` worktree merged & removed.
- Git stash: 43 entries (0 = temp stash other splits 2026-12-21 22:10, oldest 2026-11-19). Tags: `team-admin-simplify-m1`, `backup/capacity-pre-*`, `v3.0.0`.

---

## 1 — BIG RUN + refactor-queue (base timeline: 2026-12-18 → 2026-12-21)

**Source:** `docs/refactor-queue.md` + `docs/big-run-report.md` + `docs/morning-checkpoints.md`

**Done (all PASS, no logic change, ≤300 lines, barrel shim preserved):**

| Group | Item | Original → Split | Max | Commit | Gate |
|---|---|---:|---:|---|---|
| B1 | nutanixQuarters shared | — → 1 canonical + CJS shim | — | `a01925c` | PASS |
| B2 | email renderers overlap report | 655+596+295, 7 primitives | — | — | report only |
| B3 | JQL + auth overlap report | 6 JQL + 8 auth, 7+3 primitives | — | — | report only |
| C1 | naiService 2052 → 13 files | | 289 | `132` barrel | PASS |
| C2 | dependencyViewService 1919 → 10 files | | 266 | 30 barrel | PASS |
| C3 | releaseOutstandingDeferral 1452 → 11 files | | 273 | `6a87c76` | PASS |
| C4 | outstandingWorkbench 1219 → 8 files | | 297 | `10bcad4` | PASS |
| C5 | releaseDataset 1463 → 9 files | | 272 | `0120524` | PASS |
| C6 | ReleaseVersionTableCell 1126 → 11 files | | 100 | `c6b76b8` | PASS |
| C7 | DependencyViewPage 1001+862 → 20 files | | 286 | `eb036c0` | PASS |
| C8 | ReleaseConfigPage 949 → 13 files | | 251 | `80d217a` | PASS |
| C9 | ReleaseOutstandingWorkPage 932 → 11 files | | 261 | `dfbc644` | PASS |
| C10 | KPIPage 843 → 7 files | | 246 | `1ec48cb` | PASS |
| SEC-1 | default-deny + allowlists + rate-limit + forged-header 403 | | — | `c80ca2f/bf37707/84cc6d9/2a40847` | PASS |
| T1-T19+T-GUARD | teamBoardConfig direct reads → via `teamConfig.loadTeamBoardConfig` | 22 sites | — | T-group commits | PASS |
| U1-U5 | Admin UI Advanced section (releaseProjects, suggested/dedicated, homeProjects, featureProjectKey/labelPrefix/releasePrefix, confluenceSpaceKey/componentOwnership) | | — | U-group | PASS |
| A10-A13+P1-P2+D4 | productService/homeProjects/gapPrefixes/companionDisciplines + deploy excludes 21 paths | | — | `79faeb7/09dc3fe/1718889/98568bc/b2a9628` | PASS |
| D1-D3 | opencode.json archive, stale docs refs, gitignore negation | | — | — | PASS |

**Invariants:** Barrel `export { default } from './Dir/index.js'` preserves imports. Hardcoding 181→190 MAX 190. Shared 45 pass, ndb 7/49 == baseline. `check:hardcoding` + `check:team-config` wired into `check:compile`.

**Still open (solve in order):**

- [ ] **S1** | `client/src/pages/TeamExecPage → client/src/pages/<page>/` (git mv + fix imports)
- [ ] **S2** | `client/src/pages/ReleaseQualityPage → one folder per page`
- [ ] **S3** | `client/src/pages/DependencyViewPage → shared bits → client/src/shared/`
- [ ] **S4** | `client/src/pages/AdminPage + remaining pages → one page per item until structure complete`
- [ ] **G1** | `docs/guides/SETUP.md` — install/run/env (update DEVELOPER_GUIDE.md instead of duplicating)
- [ ] **G2** | `docs/guides/USER_GUIDE.md` — product-agnostic usage, linked only from AGENTS.md "read when needed" table
- [ ] **BOW** | `/decide` entries for: per-product config, runtime config storage outside repo, hardcoding/team-config guards; refresh AGENTS.md (≤80 lines), `docs/decisions-active.md`, `docs/handoff.md`; write final summary ≤30 lines to `~/Desktop/NutanixDeliveryOps/final-summary.txt`
- [ ] **A14** | `ndbLeaderOrgConfig.json` per-product — flagged (do not change now; NDB-specific, needs productService abstraction later)
- [ ] **A15** | `releaseVersionsEmailConfig.json` mixed (29 hits) → per-team `teams[].releaseGateDates` via Admin UI date grid; `checkpointDates` stays global
- [ ] **A16** | `releaseVersionsColumnsConfig.json` mixed (40 hits) → per-team `teams[].releaseColumns:{releaseBaseFilters, defaultReleaseVersion}`
- [ ] **A17** | `dependencyViewConfig.json` product-specific (27 hits) → per-team `teams[].dependencyView:{ndbProjects, releases, alignedTrains, projectSpanHints}` via `productService.getHomeProjects()/getReleaseProjects()`
- [ ] **A18** | `releaseVersionsCCConfig.json` product-specific (15 hits) → per-team `teams[].releaseEmailCC:{defaultCC, mustFixLeadershipCC, versionDRIs}`
- [ ] **A19** | `oncallConfig.json` mixed (15 hits) → per-team `teams[].oncall:{onCallProject, reportDefaults}`; `customfield_*` + `jiraBaseUrl` global
- [ ] **A20** | `cfdcfiConfig.json` mixed (6 hits) → per-team `teams[].cfdcfi:{teams.*}`; thresholds/`customfield_*`/`jiraBaseUrl` global
- [ ] **A21** | `qualityLoopConfig.json` mixed (9 hits) → per-team `teams[].qualityLoop:{products.*.jiraProjectsForVersions/releasePrefix/labelPrefix}`
- [ ] **A22** | `systemTestScaleConfig.json` product-specific (19 hits) → per-team `teams[].systemTest:{releases, carryPairs, stPulse.labels, teamCode}`
- [ ] **A23** | `emailConfig.json` product-specific (5 hits) → per-team `teams[].email:{defaultCC, defaultTo, smtp.from}`; `smtp.host` global
- [ ] **A24** | `emailSenderCCConfig.json` mixed (14 hits) → per-team `teams[].emailSenderCC:{defaultCC}`; `projectTeamFields` global
- [ ] **A25** | `genericEmailerCCConfig.json` mixed (4 hits) → per-team `teams[].genericEmailerCC:{defaultCC, optionalCCRecipients}`
- [ ] **A26** | `ndbLeaderOrgConfig.json` product-specific (5 hits) → per-team `teams[].leaderOrg:{root, rootChain, leaders}` — *replaces A14 flag*
- [ ] **A27** | `tcmsQiFallback.json` product-specific (20 hits) → per-team `teams[].tcmsQiFallback:{NDB-x.y→QI}` or drop
- [ ] **A28** | `companionTicketsConfig.json` product-specific (2 hits) → per-team `teams[].companionTemplates[]` with `{{version}}` interpolation
- [ ] **A29** | `teamConfigurations.json` product-specific (2 hits) → archive or per-team `teams[].narrative:{teamName, productArea, qualityThresholds}`
- [ ] **R** | BLOCKED until "prod migrated": empty repo's `teamBoardConfig.json` to skeleton + example file, guard that fails if team data comes back

**PARKED (resume only on checklist FAIL or explicit go):**
- PARKED-1 | Deduplicate `GET /api/config/public` — 3 fetches on feature-dashboard (StrictMode double-mount + PublicConfigContext vs jiraConfig.js); collapse to single load-once
- PARKED-2 | Component Report logical issues — timeouts 30s acceptable; logical correctness pending triage — deferred per user "Do it later?"

**Checkpoint:** C-group batch at C10 verified 2026-12-21 — localhost:8899 loads no errors, AI still generates, `check:compile` PASS, barrel resolves — ready for S1. See `docs/big-run-report.md` + `docs/morning-checkpoints.md`.

---

## 2 — Capacity Planning — `feature/capacity-planning` @`2fc4470` (2026-12-21, PARKED)

**Source:** `docs/handoffs/capacity-planning.md` (canonical, Inc 7) + `docs/handoffs/hand-off-capacity.md` (alias Inc 4) + `docs/specs/capacity-planning.md` SoT

**State:** Branch `feature/capacity-planning` ahead of main (Inc 1-7 + defensive sweep @`2fc4470`). Worktree was `lighthouse-capacity` (servers: 8001 `FEATURE_CAPACITY_PLANNING=true CAPACITY_ALLOW_ANY_TEAM=true`, 8899 `REACT_APP_FEATURE_CAPACITY_PLANNING=true`). **PARKED for LOCALHOST TEST CHECKPOINT — verify at http://localhost:8899/capacity-planning — PAUSED per user (no new work unless checklist FAIL).**

**Increments (one session each, commit per step, ≤3 then /handoff, no push/deploy unless told):**
- [x] Inc 1 — Domain calc lib `workDays,capacity,effort,commit,schedule,fySplit` in `shared/src/domain/capacity/` + golden tests (±0.5d, 35 pass), 100% branch on 5.6 — `f6308f6`
- [x] Inc 2 — Store + API manual only `capacityStore, capacityService, routes` (no /sync), flag-gated 404 when off, atomic tmp+rename — `b0d47e8`
- [x] Inc 3 — Admin UI config `teamBoardConfig.capacity` in TeamForm + loader defaults/[] — `44b7107` (fixtures team-a)
- [x] Inc 4 — Page shell `/capacity-planning` sidebar flagged, tabs Roster/Releases/Overview, empty-state, KpiTiles 4 tests — `2a63ab9` (KpiTiles 4 tests)
- [x] Inc 4.1 — Fix-ups flag SoT hook, FY half → shared, guard fetch on flagEnabled — `9ac9b2d` (compile PASS, hardcoding PASS, domain 46 pass, page 7 pass)
- [x] Inc 5a — Jira sync server-only `POST /plans/:fyHalf/sync` via `capacityJiraSync.js` + `jiraClient.searchAll`, jira-cache 15m TTL, `mergeJiraItems+syncPlan` — `39be5e7`
- [x] Inc 5b — Backlog UI drag priority Backlog tab Jira vs manual table, removedFromJira badge, sync button cachedAt/warnings — `334ffeb` (11 client tests pass)
- [x] Inc 6 — Timeline FY split QA spill Gantt bars vs gates, half boundary shade, split column, QA after CC spill — `4a3a9d3` (computeSchedules 5 + TimelineTab 6 pass)
- [x] Inc 7 — Actuals KTLO hint export doneRules 5.8 `isDevDone/isQaDone` via doneRules (dev Closed + Bug/Improvement Resolved; qa Closed Bug/Improvement/Test/Test Plan) child `parent in (<keys>)` via `capacity.fields.parentLink`, devDoneRatio/qaDoneRatio/remainingDevDays/remainingQaDays, KTLO `ktloJql` count closed prev FY ÷2 per half + `capacity.ktloAvgEffortDays` suggestedReservePct, Overview KTLO tile, export.csv 25 columns — `2ea7d2f + 2fc4470` defensive sweep across 22 files
- [x] Sweep — no-defensive-statements across all pages @`2fc4470` (verify 22-file sweep, compile/hardcoding/no-localhost PASS)

**Next (PARKED):** Inc 7 checkpoint — 5 clicks at 8899/capacity-planning: Sidebar gated, Roster, Releases (6 releases/6mo RM+EM), Overview tiles, Backlog sync+export. Servers running (37285/37870), Page loaded via curl, Sidebar gated via `GET /api/capacity/flag → enabled:true`, team NDB fyStartMonth 8 fixed via tab nav always-visible @`4742b1d`. Defensive copy clean (no hard-coded/not a single/FEATURE_ in UI).

**Files that matter:** `docs/specs/capacity-planning.md` (§6 table = TeamForm source) + `shared/src/domain/capacity/**` (46 pass) + `shared/src/types/product.ts` (CapacityConfig) + `shared/src/services/productService.ts` (getCapacityConfig) + `server/{utils/teamConfig.js, services/teamAdminService.js, capacityService.js, capacityJiraSync.js, utils/capacityStore.js (+jira-cache.json 15m), routes/capacity.js, __tests__/capacity.*}` + `server/index.js` mounted `/api/capacity` + `client/{hooks/useCapacityFlag.js, services/capacityService.js, pages/capacity-planning/* (+ __tests__), components/AdminPanel/TeamForm.js Capacity collapsible, components/KpiPulse/KpiPulseBand.js, components/DateMover/*, design-system/primitives.css}` + non-defensive rule `agent-pack/shared/rules/no-defensive-statements.mdc`

**Open question for merge prep:** `teamBoardConfig.json` is git-tracked but Admin writes at runtime (saveTeamBoardConfig → TEAM_CONFIG_PATH). Decision needed: move to data dir / env override / DB before merge — otherwise JQL/product config risks commit.

**Baseline:** check:hardcoding PASS (181 allowlisted), domain 51 pass (35+11+5), full suite 7 failed/58 passed baseline unchanged (7 suites list preserved in capacity-planning.md). `server/data/capacity/` gitignored, backup tags `backup/capacity-pre-inc6/backup/capacity-pre-rebase@c76b725` retained.

---

## 3 — Team Admin Simplify — `weave/team-admin-simplify` merged @`4aef7e5` → `ff79ada` (2026-12-22 M1)

**Source:** `docs/plans/weave-team-admin-simplify-2026-12-22.md` + git log `5611bfc..422ff7a` + `docs/handoff.md` pre-consolidation

**State:** Branch `weave/team-admin-simplify` @`422ff7a` (tag `team-admin-simplify-m1`) merged to main via `4aef7e5` + squash `ff79ada`. Worktree `../ndb-delivery-ops-team-admin-simplify` existed at `5611bfc`, now retired. Stage 0 done → Stage 1 Dev M1:

- Baseline auth fix `admin.js/teamOrg.js` (validateJiraTokenMiddleware first) + Goal KPI Card + `team-simplify-agent.md`
- `42a0938`: 37→8 TeamForm + leadership once + deliveryDefaults global + subTeams SWE/TL/QA
- `5b79806`: holistic Leadership Validate fix (path-key, auto-blur, aggregated badge, a11y)
- `2fd6a06`: allow Add report at any depth (Depth 3 under Naveen)
- `2085902`: remove duplicate LeadershipTree + OrgView in Edit (single table fix)
- `486b8ab`: JIRA handle autocomplete for Leadership (search-users + dropdown)
- `c8c26c0`: clarify leadership orgGroup required error (path + hint + client hint)
- `422ff7a`: handoff PARKED autocomplete bug (no push to prod)

**Gate dates in this merge (authoritative):** NDB-3.0 6w slips (commitGate3 2027-02-18, promotionGate2 2027-04-06, GA7 2027-06-21 for ndb-2.12.1), NDB-2.12.1 EC 2026-12-16 / CC 2026-12-31 / CG 2027-01-28 / PG 2027-02-25 / GA 2027-03-15; deferral always derived GA-14d. Gantt: gate-sequence CC→Pre-EC→EC→CCM→CG→PG→Deferral→GA, staggered labels (anti-overlap), dotted lines half thickness. SEC-1 hardening + team-jql popup + productId 400 fix included.

**PARKED to finish (from this weave, must solve before closing):**
- **P1:** Fix autocomplete bug (search-users 401 / requireTeamAdmin gate / adminAuth token not sent)
- **P2:** Verify localhost 8899/team-management Edit NDB single Leadership tree + depth-3 add + hints

**Goal still ahead (Stage 1 Dev B/C):** `TeamForm.js` 37→~8 core + Advanced, `deliveryDefaults.json` SoT for gates/tshirt/roles/companions, `subTeams[] {id,name,lead, counts:{SWE,TL,QA}}` ↔ Capacity roster `capacityStore.js`, Leadership Validate (user exists via `GET /rest/api/2/user?username=handle` + `assignee in membersOf("group")`), JQL unchanged proof via fixture diff, `check:hardcoding` PASS, bouquet `bouquet-team-admin-simplify.test.ts` 5 tests.

---

## 4 — JQL Clubbed — `weave-jql-clubbed` detached @`81727c0` (2026-12-23, open)

**Source:** `docs/plans/weave-jql-clubbed.md` + worktree `/weave-jql-clubbed` status

**Goal Contract:** Club ORs 4→1 for cfdCfiUnion (1652→509 chars) + topUnion 2→1 + oncallTh 2→1, dates top-level inclusive, paginate safeSumField (CY 2026 200 not 500). Base `main @ f47d3d9`. Worktree `weave-jql-clubbed` exists.

**Scope:** `shared/src/services/periodJql.ts`, `server/utils/qualityLoopPeriod.js` (CJS shim), `server/services/qualityLoopShared.js` (buildCfdCfiUnionBase/buildTopUnionBase/getOncallBase + safeSumField pagination), `server/services/qualityLoopService.js` if needed, JQL skill `agent-pack/lighthouse/skills/jql-builder/SKILL.md`.

**DONE WHEN:** Clubbed JQL returns 386 for FY27-Q2 (vs old 215) with dates inclusive, CY 2026 returns 200 not 500, 27 jest PASS, `check:compile` PASS, JQL skill docs updated.

**Stages:** 0 Isolation done → 1 Dev (club ORs + paginate) → 1.5 Impact Scout → 1.7 Compile Gate → 2 Review (adversarial JQL) → 3 QA (27 tests + clubbed test 386 vs 215) → 5 PM → 7 JIRA Query Check → 8 Fix → 8.5 Doc → 8.6 Final → 8.7 API Data Gate → 10 Merge (no push).

**Current diff vs main:** staged includes `DECISIONS.md`, `agent-pack/lighthouse/context/*` (ComponentReport, portfolio), `agent-pack/loom/manifest.json`, `agent-pack/*evidence-first.moves→_archive`, `client/App.js`, `components/ComponentReport.js` (flattened from folder), `QualityLoop/*, RouteConfig, sidebarNavConfig`, `server/routes/component.js, jira/setup.js, services/componentReportService etc`, `shared` periodJql/bundleDerive, etc. Plan is 48 lines.

**Next:** Continue Dev step in worktree — do not merge until stages 1-10 pass.

---

## 5 — Skill Anatomy 0–6 — merged to main 2026-12-23 00:17:50–00:18:35

**Source:** `git log --oneline origin/skill-anatomy-phase*` + merges `1c8b0ee/d4e1f1e/86caba4/3737029/5cf1ec9/900cee1`

- Phase 0 `0ce0e71`: yaml frontmatter parser + read_skill_file
- Phase 1 `ecba418`: register jql-builder + sos-weekly-status, enrich tpm-schedule
- Phase 2 `2b4374e`: shared skill template keyed by degree of freedom
- Phase 3 `31a31d6+44aa980`: generate per-skill host skills/ dirs + pre-load skill metadata.context
- Phase 5 `32906a9+f200f84`: eval:skills runner (lint + model modes), lint gate, nightly model matrix
- Phase 6 `336289d`: skill anatomy lint (report mode) lint:skills
- Each merged with auto-resolve keep main (barrel wins where needed). No PARKED.

---

## 6 — Other open weaves/branches — chronological inventory (oldest → newest)

> Every `origin/weave/*`, `origin/fix/*`, `origin/feat/*`, `origin/cursor/*`, `origin/claude/*` that is **not yet merged to main** as of `ce9fc0f`. Ordered by committer date (see `git branch -r --sort=committerdate`). Grouped for readability.

### 6a — Legacy product fixes/features (2026-09-21 → 2026-11-19) — 9 branches
- `origin/feat/assignee-manager-filter` 2026-09-21 — Assignee Manager filter to Project Status/SoS
- `origin/fix/tcms-team-aware` 2026-11-19 — TCMS links team-aware (tcms.projectSegment/baseUrl)
- `origin/fix/oncalls-cerebro-dr-tpm` 2026-11-19 — OnCalls notConfigured vs 500 for teams without KPI
- `origin/feat/tpm-agent` 2026-11-19 — stage deletions + project-status rename (holistic cleanup)
- `origin/feat/tpm-report-sender` 2026-11-20 — disable auto-submit on load
- `origin/weave/note-text-distro` 2026-11-20 — restore note text, restrict distro to logged-in user (merged to main @`dc423e5` — verify no residual)
- `origin/fix/gantt-and-announcement` 2026-11-20 — gantt open-only + dynamic gates, announcement draft to actor
- `origin/fix/tpm-pulse-count-cap` 2026-11-20 — pulse uses release-kpi-results-batch not search-by-jql cap
- `origin/weave/release-companion-tickets` 2026-11-20 — blind-password live test for release companion tickets

### 6b — Bin-packing + config-manager wave (2026-11-20 → 2026-11-24)
- `origin/weave/binpacking-multi-release-ux` 2026-11-20 — UX responsive/a11y, product-agnostic, multi-release
- `origin/weave/binpacking-refresh-per-release` 2026-11-20 — exclude 200M+ caches/reports from zip (7.6M vs 29M)
- `origin/weave/oncalls-v2` 2026-11-24 — 5m hero cache + reduce closed fetch 200 + smaller pages
- `origin/weave/admin-config-manager` 2026-11-24 — security + UX blockers
- `origin/fix/oncall-har-404` 2026-11-24 — hide P0/P1 Resolved for OnCalls pulse + AI fallback
- `origin/weave/fix-config-manager-tests` 2026-11-24 — sync admin.test sprintScope expectations
- `origin/weave/fix-nai-env-no-fallback` 2026-11-24 — improve weave.mdc, fix duplicate header + Loom CF disc
- `origin/weave/oncall-quant-qual-labels` 2026-11-24 — Hotspot section Quantitative/Qualitative/Hotspot + chase

### 6c — Teams-config triptych + board/leadership (2026-11-24)
- `origin/fix/teams-config-frustration` — preserve legacy baseFilter on edit — prevent C1 data loss
- `origin/fix/teams-config-jql-gen` — Save always generates JQL — legacy NCN/prism/cerebro migrate
- `origin/fix/teams-config-filter-sprint` — align JQL to agreed sample — shared 10, NDBECO private, recent-10 sprint
- `origin/feat/board-sprint-base-date` — people→JQL obvious — chip blur add, sprint board+sprint duration+base date
- `origin/fix/leadership-dl-to-jql` — leadership DLs (PM/Dev/QA 3) auto-included in JQL assignee
- `origin/feat/three-leadership-dls` — three separate Leadership DLs PM/Dev/QA auto-included

### 6d — KPI/Oncall wave (2026-11-24 → 2026-11-25)
- `origin/weave/kpi-decoupling-standard` — decouple fixed KPIs to portable JQL + locked standard
- `origin/weave/kpi-blocked-out` — remove invalid primary component options breaking team-scoped JQL
- `origin/weave/oncall-report-email` — V2-only + report Download & Email HTML reusing Outstanding pattern
- `origin/weave/oncall-report-fix` — rebase prep — docs/tech-design + report payload guard + a11y + cache
- `origin/fix/closed-age-cycle` — closed sample Priority/Assignee/Age(cycle)
- `origin/fix/oncall-chase-call-to-action` — chase open tickets with assignee owner not closed gaps
- `origin/weave/oncalls-layout` — layout polish z-index/grids/a11y/table semantics
- `origin/fix/weave-api-gate` — API Data Gate (8.7) — block merge on empty AI/dead endpoints
- `origin/weave/oncall-pulse-flatline` — scope ONCALL via ownership + regression tests
- `origin/weave/oncall-pulse-window-2q` — pulse window 7d flat 2-dot → 2Q (26w) trend
- `origin/weave/cfdcfi-v2` — fix/cfdcfi-screenshot-v2-polish — Customer found higher

### 6e — Deferred insights matrix + QA wave (2026-11-25 → 2026-12-03)
- `origin/fix/deferred-hook-epslint` — check-compile catches react-hooks/exhaustive-deps
- `origin/fix/compile-errors` — exhaustive-deps useOncallReport/useJiraData/useReleaseData
- `origin/fix/deferred-empty` — fallback to releaseGateDates when JIRA versions empty
- `origin/fix/deferred-jql` — JQL handles ndb- and NDB- label variants
- `origin/fix/deferred-data-shape` 2026-12-01 — unwrap data shape — server spreads, client handles nested
- `origin/fix/restore-matrix` — restore 2D matrix Deferred in × Fixed in + 9-col issue table
- `origin/fix/matrix-two-chips` — two chips per cell closed vs pending
- `origin/feat/deferral-depth` — hero avg/max/repeated + by deferral depth chips
- `origin/feat/issuetype-filter` — Issuetype in popup + client-side filter
- `origin/fix/qa-blocking` — FilterBar issuetype, nested button, Total JQL filters, 24m anchor
- `origin/weave/test-accordion-chips` — hero drill + chip dev/qa/done breakdown
- `origin/weave/deferred-insights` 2026-12-02 — rebase onto main@2e805ab, no overwrite (merged @`7613fff` — verify)
- `origin/weave/deferred-matrix` 2026-12-03 — 3×5 Deferred In → Fixed In matrix higher up
- `origin/weave/cfdcfi` 2026-12-03 — JiraConnectivityBanner outside ReleaseDataProvider
- `origin/weave/release-quality-hardcore-fix` 2026-12-08 — lint duplicate className + unused var

### 6f — Speciality/cursor/claude weaves (various)
- `origin/cursor/swap-qa-dris-2-11-2-12` — gate config with main's NDB-2.12.1 (merged @`1c18df3`, barrel wins)
- `origin/cursor/team-board-manual-calendar` — manual calendar
- `origin/claude/awesome-diffie-c662da`, `charming-morse-b3e3f4`, `sad-dirac-6672bb` — claude weaves (no dates in batch — verify)
- `origin/release/3.0-lighthouse-loom` — release staging
- `origin/rule/agent-pack-simplification` — rule simplification
- `origin/feat/p5-customfield-holistic` 2026-11-20 — gate Release Config + TPM tabs to owner, badge WIP
- `origin/feat/issuetype-filter`, `feat/deferral-depth`, `feat/board-sprint-base-date`, etc. (listed above)
- `origin/weave/deferred-matrix`, `weave/cfdcfi`, `weave/release-quality-hardcore-fix` (listed)
- `origin/weave/test-accordion-chips` (listed)
- Plus plans not yet branched: `weave-chat-blind-routing` (8.9 Retro MET, ready for Merge gated on sponsor ok), `weave-lighthouse-rearchitect` (dev-complete, entering Review), `weave-past-releases-perf` (locked, TTL indefinite cache, merged), `weave-team-setup-sos-scrum` (locked, awaiting worktree), `weave-sos-weekly-status` (dev-complete), `weave-release-quality-full` (verified awaiting merge approval — DO NOT MERGE), etc. See `docs/plans/*.md`.

**Action for each:** Verify if already merged via squash — if `git log --all --grep=<branch>` shows commit in main history, mark done; else keep as candidate for next one-by-one merge (this merge was #1: team-admin-simplify).

---

## 7 — Stash + worktree inventory

- **Stash 0** `a11dc0b` 2026-12-21 22:10 — `On main: temp stash other splits` — contains C-group barrel splits (KPIPage, ReleaseConfigPage, ReleaseOutstandingWorkPage barrel dirs + hardcoding-allowlist delta). Keep until S-group verified, then drop.
- **Stash 1** 2026-12-15 — `weave/lighthouse-rearchitect WIP` — keep for rearchitect weave.
- **Stash 2** 2026-12-14 — `past-releases pre-weave dirty` — keep until past-releases perf confirmed.
- **Stash 3** 2026-12-02 — `weave/quality-loop wip` — keep.
- **Stash 4-43** — 40 older stashes (2026-11-19 → 2026-11-24) — mostly `feature-dashboard-shared-views` bin-packing/ai hygiene, `p5-customfield-holistic`, `claude/star-and-sync`, `loom-docs`, `main-dirty`, etc. Do not drop without audit — see `git stash list` full dump in §0.

---

## 8 — How we solve one at a time (chronological)

**Order enforced:** Oldest open session first → newest last. Current queue:

1. **P1+P2** — team-admin-simplify autocomplete 401 + localhost verify (PARKED from §3) — oldest PARKED blocking admin UX → fix next.
2. **S1-S4 + G1-G2 + BOW** — BIG RUN structure completion (C-group done, S-group is next physical folder move).
3. **Capacity Planning** §2 — localhost checkpoint (PARKED, no code until checklist FAIL — verify 5 clicks, then decide merge).
4. **JQL Clubbed** §4 — Dev stage in worktree (no merge until QA 27 tests + clubbed JQL 386/215).
5. **Remaining weaves** §6 — one-by-one oldest→newest merges (this merge was #1: team-admin-simplify; next is #2 oldest unmerged weave — pick via `git branch -r --sort=committerdate` first not in main).

**Rule:** Never `npm install` or deploy without ask. Never delete — move to `_archive/<original path>`. Never add product fallbacks/allowlist to make tests pass — fix fixtures. `check:compile` + `check:hardcoding` + `check:no-localhost` must PASS per item. LOCALHOST TEST CHECKPOINT after every lettered group: list 3–5 clicks at http://localhost:8899, wait for "checkpoint passed" (`PARKED` = resume after).

**Files that matter now:** `docs/refactor-queue.md`, `docs/handoff.md` (this file), `docs/big-run-report.md`, `docs/handoffs/capacity-planning.md`, `docs/plans/weave-jql-clubbed.md`, `docs/plans/weave-team-admin-simplify-2026-12-22.md`, `releaseVersionsEmailConfig.json`, `ganttService.js`, `ReleaseVersionGantt.js`, `AGENTS.md`, `docs/decisions-active.md`.

---

## 9 — Log (append-only)

- 2026-12-23 14:00 @184f844 pushed — latest merges pushed (df788d3→184f844: fd40079 deferredInsights 20 blocks + 3f03006 handoff + 43c99b0 client markers + 184f844 exclude workflows for push — workflow scope required for checks.yml/skill-evals.yml, restored locally @c834b6b). Client build ERROR fixed (was 8:1 <<<<<<< HEAD in DeferredInsightsPage.js). check:compile PASS, client build PASS 925.6 kB. Next: P1/S1.
- 2026-12-23 10:05 @fd40079 — fix latest merges: resolve deferredInsights <<<<<<< HEAD markers (keep HEAD matrix variant), jiraBaseUrl→getJiraBaseUrl(), getTeamMeta no hardcoded ERA/NDB, teamAdminService error examples generic (TEAM-All-SoS/example.com), archive AGENTS.md apps→_archive, AGENTS.md refresh. check:compile PASS (190 allowlisted), check:no-localhost PASS, check:product-agnostic PASS. Ready to push.
- 2026-12-23 09:36 @ce9fc0f — consolidated handoff from all open sessions chronological (main ff79ada squash + 18 merges + skill-anatomy 0-6 + capacity Inc7 + jql-clubbed + 50+ open weaves/fixes + 43 stashes). No discussion lost. Next: P1 autocomplete bug (oldest PARKED).
- 2026-12-23 00:14 @ff79ada — squash 18 commits + gate/Gantt/team-admin fixes into single release (prev `988e62a` → `ff79ada`, 152 files, +12640/-10403). Team-admin-simplify M1 merged as #1.
- 2026-12-23 00:18–09:36 — merges skill-anatomy 0-6 + deferred-insights + copy-cleanup + fix-ai-canonical-keys + team-setup-sos-scrum + past-releases-perf + note-text-distro + loom-team-config-popup + swap-qa-dris + wip/main-uncommitted → main, workflow files restored `ce9fc0f`.
- 2026-12-22 20:24 @422ff7a — team-admin-simplify M1 PARKED autocomplete bug (no push to prod) tag `team-admin-simplify-m1`.
- 2026-12-22 19:04 @c8c26c0 — team-admin-simplify clarify leadership orgGroup required error.
- 2026-12-21 22:46–22:36 — C10..C7 barrel splits, BIG RUN report, SEC-1 hardening, team-jql popup.
- 2026-12-21 21:59 @b85299b — fix C6 unused getFieldValue + docs queue/handoff C4/C6 done.
- 2026-12-21 19:32–21:19 — P1 21-path audit, P2 verify, D4 docs merge, A10-A13 productService, global-config classification 31 files.
- 2026-12-21 00:12–14:58 — capacity-planning Inc 7 done + sweep @2fc4470 PARKED for checkpoint.

