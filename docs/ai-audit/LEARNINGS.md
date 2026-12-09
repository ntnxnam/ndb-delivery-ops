# AI Audit — Learnings (Anti-Repeat Log)

> Cross-page mistakes that must not be repeated. Loom's builder reads this file before every weave.
> When a new cross-page mistake is found, append an entry here **and** keep the full context in that page's own `ai-audit-docs/` journal.

## How to add an entry

```markdown
## YYYY-MM-DD — <category> — <short title>
- **Page:** <PageName> (`<route>`)
- **Mistake:** what went wrong
- **Correction:** how it was fixed
- **Prevention:** rule or check to avoid repeating it
- **Source:** `<page-audit-path>/YYYY-MM-DD__...md`
```

Categories: `jql` | `layout` | `config` | `naming` | `process` | `data` | `auth` | `other`

---

## Audit scope (2026-12-05)

Audited **590 sessions** in `opencode.db` (523 in `ndb-delivery-ops` + 67 in worktrees `cfdcfi`, `my-work`, `deferred-matrix`, `release-quality-hardcore-fix`). Extracted 702 assistant RCA/fix blocks, 93 user bug reports, 71 `ai-audit-docs` journals, and git history since 2026-11-01. Entries below are deduplicated cross-page anti-patterns — page-specific detail stays in that page's `ai-audit-docs/`.

---

## 2026-11-20 — naming — stale ReleaseVersionTab name

- **Page:** ProjectStatus (`/project-status`)
- **Mistake:** Component/route still called `ReleaseVersionTab` (legacy tab name) after route became `/project-status`; new devs grepped wrong name, docs drifted.
- **Correction:** Canonical `ProjectStatusPage.js` + `ProjectStatusPage.css`; `ReleaseVersionTab.js` kept as re-export shim; `routeConfig` + `App.js` + `aiAudit.config` updated.
- **Prevention:** `ARCHITECTURE_TARGET.md` rename tracker; grep `ReleaseVersionTab` in CI warn; prefer route-name = file-name.
- **Source:** `apps/delivery-ops/client/src/components/ai-audit-docs/ProjectStatus/2026-11-20__initial__weave-backfill.md`

## 2026-11-20 — data — recurring item.getFieldValue crash

- **Page:** ProjectStatus (`/project-status`)
- **Mistake:** `generateExecutiveSummary`/`generateReleaseHighlights`/`downloadUtils` called `item.getFieldValue(item, key)` (instance method) but items are plain JSON from `releaseItemsDataService`; every row threw `TypeError`, table blank.
- **Correction:** Bulk fix `item.getFieldValue(item,` → `getFieldValue(item,`; hardened `getFieldValue` in both `client/src/utils/jiraFields.js` and `server/utils/jiraFieldsConfig.js` to unwrap `.fields`, delegate to legacy `.getFieldValue` if present, and fallback to `fieldKey` lookup; added `check-no-stale-getfieldvalue.sh` CI guard.
- **Prevention:** Defensive `getFieldValue` handles both shapes; CI guard fails on `item.getFieldValue`; add unit test for `generateExecutiveSummary` with plain item.
- **Source:** `apps/delivery-ops/client/src/components/ai-audit-docs/ProjectStatus/2026-11-20__initial__weave-backfill.md`

## 2026-11-19 — data — duplicate RAG palette + unescaped risk history HTML

- **Page:** ProjectStatus (`/project-status`), SosSummary (`/sos-summary`), EmailSender (`/`)
- **Mistake:** `RAG_COLORS` duplicated across `ReleaseVersionTableCell`, `emailTableGenerator`, `sosEmailHtml` violating D41 SoT; `formatRiskWithHistoryHTML` interpolated raw risk words without escaping (XSS).
- **Correction:** Consolidated to `client/src/utils/riskHistoryDisplay.js` SoT (`RAG_COLORS`, `riskWord`, `getRagColor`, `formatRiskWithHistoryHTML` with `escapeHtml`); server `releaseHistoryService` now passes `includeRiskIndicator:true`.
- **Prevention:** Grep `RAG_COLORS` — must have single definition in `riskHistoryDisplay.js`; docs-verify SoT check; always escape HTML-bound derived words.
- **Source:** `apps/delivery-ops/client/src/components/ai-audit-docs/ProjectStatus/2026-11-19__risk-indicator-trail__weave-risk-indicator-trail.md`

## 2026-11-24 — docs — timeframe-pill doc drift (stale feature folder + API lag)

- **Page:** Oncalls (`/oncalls`)
- **Mistake:** `docs/pages/oncalls/GOALS.md`/`Feature.md`/`PLAN.md`/`STATUS.md` still described pulse-era (G1=buildPulse, G2=dual-click open-family) and `docs/api/jira.md` OnCalls section was pulse-only (no timeframe pills, no gap taxonomy, no `POST /api/ai/oncall-concern`/`oncall-slice`); `docs/pages/oncalls/GOAL_KPI_CARD.md` still said `/oncalls-next` after route became `/oncalls` canonical.
- **Correction:** Overwrote all four feature-folder docs with V2 (8 pills, Overall no-clause, health MTTR, gap taxonomy + NDB sub-drill, fused AI concern, WAIVED V2.1); rewrote `docs/api/jira.md` OnCalls to V2 with timeframe pills, gap taxonomy, Overall, and AI routes; fixed KPI card SCOPE to `/oncalls` canonical.
- **Prevention:** When `TIMEFRAMES`/`timeframeClause` exists in code, Doc gate must verify `docs/pages/oncalls/GOALS.md` mentions `timeframe`+`Overall` and `docs/api/jira.md` documents `?timeframe=`; lint `GOAL_KPI_CARD.md` SCOPE route against `routeConfig.js`; enforce `api-docs-required` retrofit for any `req.query.*` read.
- **Source:** `apps/delivery-ops/client/src/components/Oncalls/ai-audit-docs/2026-11-24__oncalls-v2-vp-rebuild__weave-oncalls-v2.md`

## 2026-11-24 — ux — ChipInput blur not committed + Leadership DLs not in JQL + sprint full-history bias (weave/teams-config)

- **Page:** AdminPanel (`/team-management`)
- **Mistake:** (1) `ChipInput` required Enter/comma — typed-but-not-committed text ignored on Save so `assignee in (…)` missed visible input. (2) `leader_outlook_dls` added email-only, not in `assignee`, breaking NDB sample JQL. (3) `inferSprintCalendarFromSprints` median over full history kept 14d bias (15×14d + 8×21d → 14d not 21d).
- **Correction:** (1) `ChipInput:onBlurAdd` commits `inputVal` on blur + paste comma-split, Save translates every visible token. (2) `teamBaseJqlService.ts:leaderOutlookDLs` + `TeamForm.js:leaderDLParts` → `assignee in (membersOf(PM) OR membersOf(Dev) OR membersOf(QA) OR …)` inner OR with 8 contact rows; `agent-pack/context/pages/admin.md` corrected from "email only". (3) `recent = dated.slice(-10)` median → `snapSprintDays` 7/14/21 fallback 21d, capped 4 pages; added mixed 14d/21d test.
- **Prevention:** Any `ChipInput` → JQL must have blur-commit + live `buildPreview` parity with `buildBaseJqlFromTeam`; any `leader_outlook_dls` change must assert sample JQL contains `membersOf`; sprint inference must use recent-10 with mixed-history test; lint `context/pages/admin.md` not saying "not in JQL" when code does.
- **Source:** `apps/delivery-ops/client/src/components/AdminPanel/ai-audit-docs/2026-11-24__teams-config-filter-sprint-people-jql__weave-teams-config.md`

## 2026-11-20 — jql — JIRA already-released idempotency + repair skip-PUT
- **Page:** ReleaseConfig (`/release-config`)
- **Mistake:** `POST /api/config/releases/:version/mark-released` hard-rejected with 409/400 when JIRA version already `released:true` (manual release in JIRA UI), stranding Lighthouse flag + email + ticket-move; preview did not distinguish synced vs live JIRA released, so `jiraAlreadyReleased`/`canRepair` never surfaced.
- **Correction:** Preview ORs `jiraSyncedReleased` (`_jira.released` persisted) + `jiraLiveReleased` (`GET /rest/api/2/project/{ERA,NDB}/version` `released`) → `jiraAlreadyReleased`+`canRepair`; markReleased skips `PUT /rest/api/2/version/:id` when `jiraAlreadyReleased` true, completes Lighthouse flag + `moveTicketsToMaster` + comments + `announcementDraft`, sets `_jira.repairFromJira=true` and returns `skipped:"jiraAlreadyReleased"`; 409 now only for `existing.released` (Lighthouse already released). Dual-project live check (`getProjectVersions` for both ERA+NDB) + `escapeHtml` + `RELEASE_DISTRO` added.
- **Prevention:** Any `PUT /rest/api/2/version/:id` with `released:true` must be guarded by `jiraAlreadyReleased` idempotency — check persisted + live before PUT; keep 409 for Lighthouse-already-released only; add repair unit test `markReleased({jiraLiveReleased:true, lighthouseReleased:false})` asserts no JIRA PUT.
- **Source:** `apps/delivery-ops/client/src/components/ai-audit-docs/ReleaseConfig/2026-11-20__jira-already-released-repair__weave-jira-already-released-repair.md`

## 2026-11-20 — process — release announcement draft AI-first + Gantt open-only grace
- **Page:** ReleaseConfig (`/release-config`)
- **Mistake:** (1) Gantt mixed released+open: `!released` filter alone showed 13 releases spanning 2y; grace-only filter hid recent overdue; (2) `getLatestGateDate` duplicated with dead `candidates`/`legacyKey`; support channel hardcoded `#ndb` violating D1; (3) markReleased had no actor announcement — NDB-2.11 sample not reusable; modal missing `role=dialog` a11y.
- **Correction:** (1) Gantt `!released` (D30 SoT) + 60d grace keeps recent overdue visible, hides very old (NDB-2.10) without mixing past; `getLatestGateDate` prefix-only with solid-preference, deduped to `server/utils/teamResolve.js:resolveTeamForRelease`. (2) Hardcoded `#ndb` → `#${product.toLowerCase()}` (D1). (3) New `releaseAnnouncementService` AI-first (`naiService:RELEASE_ANNOUNCEMENT_SYSTEM_PROMPT` temp 0.4) with deterministic `buildFallbackHtml` fallback; `sendAnnouncementDraft` resolves actor via `usernameToEmail(username)` and never throws; preview enriches `announcementDraftTo/Subject` via relative `/api` (no localhost per `no-localhost.mdc`). Prompt canonical `agent-pack/lighthouse/prompts/production/release-announcement.md` + manifest/INDEX registration.
- **Prevention:** Gantt must filter `!released` + grace (default 60d) and use shared `getLatestGateDate` SoT; any `fetch` for preview must use relative `/api` not `localhost:8899/8001`; announcement service must be swallowed (`try/catch` never throw) to not block finalize; lint `getLatestGateDate` single definition; a11y modal requires `role=dialog aria-modal`.
- **Source:** `apps/delivery-ops/client/src/components/ai-audit-docs/ReleaseConfig/2026-11-20__release-announcement-draft__weave-release-announce-gantt.md`

## 2026-11-24 — data — Deferred Insights label taxonomy + hero JQL + chart token fixes
- **Page:** DeferredInsights (`/deferred-insights`)
- **Mistake:** (1) Release filter single-select `<select>` violated multi-select spec. (2) Heroes passed `jql:null` — no JIRA proof. (3) Server computed `byComponent` but never rendered. (4) Hardcoded hex colors broke design tokens. (5) `ComposedChart activeDot.onClick` unsupported — chart clicks dead.
- **Correction:** (1) Chip row multi-select `All + per-release toggle` with client-side release subset. (2) Heroes use union OR JQL (`labels = "{prefix}-{version}-deferred"` + `fixVersion` variants) from `deferredInsightsService` with `count → drill, Open in JIRA → JQL` dual-action. (3) Added third chip row for `byComponent` + priority/component `extraFilter` server-side (allowlisted priorities). (4) Hex → `var(--*-soft/border/text/overlay-bg/z-drawer/shadow-lg)` tokens + sticky filter. (5) `ComposedChart onClick` (not `activeDot`) drives drill; deferred label taxonomy `lifecycle.deferred` D1 (`getProductPrefixes` prefix).
- **Prevention:** Any insights page with release chips must use multi-select chip row not `<select>`; every hero/count must have `jql` proof (dual-action); `Recharts ComposedChart` clicks use `onClick` on chart component; forbid hex literals in components (lint `#[0-9a-f]{6}` outside tokens); deferred JQL must use `labels = "{prefix}-{version}-deferred"` taxonomy not changelog `fixVersion was`.
- **Source:** `apps/delivery-ops/client/src/components/DeferredInsights/ai-audit-docs/2026-11-24__deferred-insights-dashboard__weave-deferred-insights.md`

## 2026-11-24 — layout — CFD/CFI unified dashboard RAG+CSS+JQL gaps (boomerang)
- **Page:** CfdCfi (`/cfdcfi`)
- **Mistake:** (1) `cfdcfiDashboardV2` returned `rag` only on `notConfigured`, normal success had no rag → banner never rendered, LLM re-derived RAG. (2) `CfdCfiV2.css` selectors `.cfv2-*` mismatched `cfdcfi-v2-*` in JS — zero styles, pills not sticky. (3) Titles leaked `customfield_12672/12670` — raw IDs. (4) Breakdowns `byComponent/byFixVersion/testEscape/rootCause/ageBuckets/boomerang` had no JQL proofs → `—`.
- **Correction:** (1) `computeRag()` on success path + pass `COMPUTED_RAG` verbatim via `buildCfdcfiConcernPrompt` (`temp 0.25`) never re-derive. (2) Renamed all CSS to `cfdcfi-v2-*` single prefix, 5m `SimpleCache` per `team:timeframe`, 6-way `Promise.allSettled` (later 8/9-way). (3) Use `cfdcfiFields.testEscape/rootCause` via `cfdcfiStacksService.extractOnCallFields` → titles “Test escape”/“Root cause”. (4) `withJql` helper `andParts(openSeed, field="value")` + `ageBucketsWithJql` date clauses; P0/P1 kept (unlike OnCalls noise) because CFD/CFI priority variance real.
- **Prevention:** Any dashboardV2 computeRag must set `rag` on success not just notConfigured — CI assert response has `rag` when configured; CSS prefix must match JS `cfdcfi-v2-*` (lint `grep -c "cfdcfi-v2-"` parity); forbid `customfield_*` in UI strings — use `customFields` map; every breakdown table row must have `jql` proof via `withJql`.
- **Source:** `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/2026-11-24__unified-dashboard-boomerang__weave-weave-cfdcfi-v2.md`

## 2026-11-25 — layout — CFD/CFI WHY-before-WHERE + CSS dedup + unicode escapes
- **Page:** CfdCfi (`/cfdcfi`)
- **Mistake:** (1) “Breakdown of all the Customer found categories” appended as #10 below Age buckets/testEscape — VP never scrolled that far. (2) Duplicate `.cfdcfi-v2-chips {gap:6px}` silently stripped first block’s bg/border/radius. (3) 72 `\\uXXXX` escapes (`—`, `↗`, `·`, `⚡`, `✕`) rendered as literals.
- **Correction:** (1) Reordered to WHY→WHERE: Customer found (5 TOP subclauses `TOP_QUALIFIER_SUBCLAUSES` via `andParts(baseScope,subClause,openStatusJql)` → `customerFound: [{label,count,jql}]`) now #1 after ChipRow before By component; 7-way `Promise.allSettled` + `CUSTOMER_FOUND` in AI concern. (2) Folded duplicate selectors into single canonical block — verified `grep -c ".cfdcfi-v2-chips {" ==1`. (3) Replaced escapes with raw UTF-8, hero counts → `button.value transparent + fs-section` large, RAG reads “RED — 282 aged open >14d.”, title clean sans V2.
- **Prevention:** New breakdown placement must follow story-loop `WHY (trigger) → WHERE (component/release) → HOW LONG (age) → HOW FOUND (testEscape/rootCause/linkage) → boomerang → pulse`; before placing any breakdown write layout decision; CI `grep -c` for duplicate CSS selectors ==1; forbid `\\u` escapes in JSX — use raw UTF-8; hero counts use transparent button + `fs-section`.
- **Source:** `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/2026-11-25__layout-relook-customer-found-higher__weave-fix-cfdcfi-screenshot-v2-polish.md`

## 2026-12-02 — jql — CFD/CFI deferred-matrix 3×5 lower-triangle dash + D1 prefixes
- **Page:** CfdCfi (`/cfdcfi`)
- **Mistake:** Prior doc pass left G3 without deferredMatrix 3×5 and `feature.md` without Deferred Matrix section; client deferred filter used hard-coded `ndb-`/`NDB` prefixes violating D1; lower-triangle (fixedIn ≤ deferredIn impossible future) showed `0` misread as data.
- **Correction:** `fetchDeferredMatrix` 15 `runCounts` via `discoverReleases()` from `releaseVersionsEmailConfig.json releaseGateDates` (not hard-coded `['2.9','2.10']`) + D1 `getProductPrefixes(teamId)` → `labels="${labelPrefix}{deferredIn}-deferred"` + `fixVersion="${releasePrefix}{fixedIn}"` (Pending = `statusCategory != Done` open bucket); 9-way `Promise.allSettled` parallel; lower-triangle → `—` dash disabled; chip grouping `MAX_VISIBLE=8` with overflow `+N more`; client `deferredLabelMatch(labels,dNorm,labelPrefix)` + `matchesQuadrant` centralizes Top/Bug logic.
- **Prevention:** Any Deferred-In × Fixed-In matrix must use `discoverReleases()` + `getProductPrefixes` (no hard-coded product strings) — product-agnostic check must grep `ndb-` lower prefix; lower-triangle impossible cells show `—` not `0`; grep `deferredMatrix` across `docs/` after code lands.
- **Source:** `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/2026-12-02__deferred-matrix-3x5__weave-deferred-matrix.md`

## 2026-12-02 — jql — CFD/CFI quadrants 2×2 Top/Non-Top×Bug/Improvement timeframe-scoped
- **Page:** CfdCfi (`/cfdcfi`)
- **Mistake:** Stale `6 breakdowns`/`6-way`/`6 cards` remained in `CfdCfi-requirements CC-V2-05` + data-layer + RELEASE_NOTES + `weave.mdc` learnings after quadrants landed; quadrants defined issuetype-only without timeframe window; `apps/delivery-ops/docs/pages/cfdcfi/` mirror drifted.
- **Correction:** 8 breakdowns (customerFound + quadrants 2×2 + byComponent/byFixVersion/ageBuckets/testEscape/rootCause/linkage) via `TOP_QUALIFIER_JQL` locked from `kpiConfig standardKpis` (never `filter=142537`) + `buildQuadrantQueries` (`baseScope AND issuetype AND TopQualifier AND created >= -Nd` via `timeframeClause('created',tf)`) + 8-way `Promise.allSettled`; client `cfdcfiTopApprox.js isTopApprox` heuristic for drawer filtering (server JQL truth for counts/JQL proof); mirrors synced canonical `docs/pages/cfdcfi/*`.
- **Prevention:** After adding quadrants/breakdowns, `grep -rn "6 breakdowns|6-way|7-way|6 cards|7 cards" docs/ agent-pack/` must be clean (CI check); quadrants must include timeframe `created >= -Nd`; never use `filter=142537` debt — use `TOP_QUALIFIER_JQL` from `kpiConfig`; client approximator `isTopApprox` must not re-implement full JQL — server is truth.
- **Source:** `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/2026-12-02__quadrants-2x2-timeframe-top-nontop-bug-improvement__weave-cfdcfi.md`

## 2026-12-04 — process — SVP Pulse stat-expand abort/merge + reconciliation invariants
- **Page:** QualityLoop (`/release-quality`)
- **Mistake:** `useQualityLoop.js` 4-section fan-out inner `catch` returned `null` on every `401/500`, swallowing errors → `loading=false,data=null,error=null` empty state with no retry; also no 5-card stats-first view — 6-stage overload violated D4/D15 team-exec density.
- **Correction:** Selective merge + fallback single-shot + abort-aware error `ERR_CANCELED` → `setError("Request was canceled — please click Retry")`; new SVP Pulse beneath old view with `<hr>` divider: 5 quiet cards via `deriveSvpCards()` (`svpPulseSignals.ts` 6 invariants: `support_cases 102 target <85`, `top_cfds 17 ≤ total 87`, `fixedIn sum==fixedShipped`, etc.) + one `expandedId` panel (single-open, Esc closes, a11y `aria-expanded`) + `Serviceability-NDB.png` paste `public/assets/serviceability-ndb.png` + fallback manual input; reconciliation via same `GET /api/quality-loop` payload — no new JQL; Shipped = all `NDB*` prefix-aware (not pinned 2.11), `oncall_th` 0 audited with JQL evidence, tokens-only responsive `5→3→1` grid.
- **Prevention:** Any fan-out `Promise.allSettled` with inner `catch` must handle `ERR_CANCELED` only — surface others to `setError`; new SVP surfaces must be stats-first 5 cards (not 6+9 overload) with single-expand + Esc + `data-testid="svp-pulse"`; salesforce embed must be pasted PNG + fallback + manual input per `embed-fallback.mdc`; Shipped counts must prefix-filter `NDB*` not hard-coded version; add `validateSvpPulseInvariants` invariants check `part ≤ whole` + `sumEq`.
- **Source:** `apps/delivery-ops/client/src/components/QualityLoop/ai-audit-docs/2026-12-04__svp-pulse-stat-expand__weave-svp-pulse-stat-expand.md`
---

## 2026-11-19 — jql — `type` vs `issuetype` field name in JQL

- **Page:** PastReleaseReport (`scripts/generate-past-release-report.mjs`), ReleaseOutstandingWork, KPIPage
- **Mistake:** Past-release slide-deck used `type = Bug` in JQL (`NDB-Past-Releases-Summary.html:11-14` did it correctly in text, but generator used `type`). JIRA Data Center rejects `type` (field is `issuetype` / `issueType`). Counts returned `0` or `400` depending on path; `labels` vs `label` similarly drifted. Reporter saw `338 → should be 251` mismatch after switching to `Integrated Version`.
- **Correction:** `scripts/generate-past-release-report.mjs` now uses `issuetype = Bug` (and `issuetype in (Bug, Improvement)` for deferred); `jqlBuilder.ts` canonicalizes field via `jiraFieldsConfig.json` `fieldIds.issuetype`; `check-jql-fields.sh` lints `type\s*=` outside `issuetype`.
- **Prevention:** Never hand-write `type =` in JQL — always go through `jqlBuilder` or `getFieldId('issuetype')`; CI grep `[^i]type\s*=\s*(Bug|Task|Story)` fails with hint "did you mean issuetype?"; JIRA query check (Stage 7) must assert every displayed count's JQL parses against `jiraFieldsConfig` allowlist.
- **Source:** Sessions `ses_e2d5b7d55` "senior exec past release report count is all wrong" (4 HTML reports, 41/413 + 2/2 tests, product-agnostic check); `docs/api/jira.md` JQL section now documents `issuetype` only; `shared/src/services/jqlBuilder.ts:18-42`.

## 2026-11-19 — jql — `fixVersion` vs `Integrated Version` (customfield_11360) KPI drift

- **Page:** PastReleaseReport, KPIPage, Release Gantt
- **Mistake:** KPI closed queries used `fixVersion = NDB-2.10` while KPIs are tracked on `Integrated Version` (`customfield_11360`) — an epic can have `fixVersion = NDB-2.10` but `Integrated Version = NDB-2.11` (or vice-versa). Counts off by 30-50% (`507 vs 338` on first fix, then `338 vs 251` on second). Same trap for `Primary Component` vs `Component`.
- **Correction:** Generator now supports both: `fixVersion` for release-scoped Feature/Initiative counts, `Integrated Version` (cf11360) for KPI "closed in this release" (2D matrix rows KPI × cols NDB-2.10/2.11/2.12). `jiraFieldsConfig.json` labels taxonomy maps `integratedVersion → customfield_11360`; `kpiService.js:42` injects it via `productService`.
- **Prevention:** Every JQL builder that touches KPI must import `jiraFieldsConfig.labels.kpi` not inline `"fixVersion"`; docs `GOALS.md` must state which Version field each metric uses; JIRA check must verify KPI JQL contains `cf11360` or `"Integrated Version"`.
- **Source:** Session `ses_e2d5b7d55` correction message "filter=NDB-2.10-All AND priority=Blocker AND issuetype=Bug AND status=Closed and fixversion=NDB-2.10 — Example: Product Criticals project=ERA and issuetype=Bug"; `shared/src/services/jqlBuilder.ts:88-110`; `docs/pages/kpi/GOALS.md`.

## 2026-11-19 — config — hardcoded NDB strings violate D1 product-agnostic

- **Page:** PastReleaseReport, ReleaseOutstandingWork, `payloadJqlService`, `tpmPulse`, `releaseItemsDataService`
- **Mistake:** `filter="NDB-2.10-All"` / `labels not in ("ndb-2.12-deferred")` / `project=ERA` / `"ndb-2.12-demo-site-test"` hardcoded in 40+ files (1,190 inline customfield refs in server + 238 in client per Phase 5 debt in `DECISIONS.md:808`). Switching product to `cerebro-dr` or `DataLens` broke every JQL (Cerebro/DRI returned NDB data, `cerebro-dr: NDB leakage` bug). Outstanding-work `return (labels ... "ndb-2.12-demo-site-test")` would miss `ndb-3.0-demo-site-test` next release.
- **Correction:** D34/D36: `productService.getXxx(productId)` is the only source of `projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar`. New layers: `teamBoardConfig.json` per-product registry, `jiraFieldsConfig.json` `labels` taxonomy (lifecycle/dependency/testType/pool), `payloadJqlService` 6-bucket builders take `productId` and call `productService`. Outstanding-work label exclusion now loops `productService.getLabelPrefix(productId)` (so `ndb-2.12-demo-site-test` → `${prefix}-${version}-demo-site-test` parameterized). Report generator migrated to `jqlBuilder` in `shared/`.
- **Prevention:** `check-product-agnostic.js` CI fails on `/NDB-2\.\d+/`, `filter="NDB-`, `project\s*=\s*ERA` outside `productService` or `teamBoardConfig.json`; no route handler may accept `projectKey` as untyped string — must resolve via `getProductService().getProjectKey(productId)`; Phase H D34 wiring sweep tracks remaining call sites.
- **Source:** Sessions `ses_e2f687c55…` "project status page 60000ms timeout", `ses_e31cab54` "team config filter. primary tracking project. product in (ERA, TECHPUBS, FEAT...)", `apps/delivery-ops/scripts/check-product-agnostic.js`, `DECISIONS.md:D34,D36`, `shared/src/services/productService.ts`.

## 2026-11-20 — auth — JIRA Cloud Basic vs Data Center PAT Bearer (D40)

- **Page:** `jiraConnector`, `mcp/lighthouse`, `mcp/loom`, every `server/routes/jira/*`
- **Mistake:** MCP had a private JIRA client using `email:apiToken` Basic auth + `cloudId` query param (Cloud pattern). Express used `Bearer <PAT>` correctly. On Data Center, Cloud auth returns `401` and `cloudId` appends `?cloudId=undefined`. `jiraService.js` added ad-hoc `axios.get(JIRA_URL/…)` with spread Bearer headers outside `jiraConnector`, leaking auth patterns.
- **Correction:** D40: `shared/connectors/jiraConnector.ts` is the single JIRA connector; MCP deletes private client and imports `JiraConnector` from `@portfolio-delivery-ops/shared`. `server/utils/jiraClient.js` wraps same connector (`getJira`, `searchPages`). All callers pass `Authorization: Bearer <pat>` from `Env.jiraPat` (MCP env) or `req.headers.authorization` (web). `jiraService.js` reduced to risk-indicator UI only (no axios).
- **Prevention:** Grep `cloudId` and `Basic ` in `mcp/` and `shared/connectors/` must be zero; `check-mcp-auth.sh` asserts `jiraConnector` is sole `axios.create({baseURL: jiraUrl})`; no route file may `axios.get(JIRA_URL` — must `getJira()` or `loadEnv() → JiraConnector`.
- **Source:** `DECISIONS.md:D40`, `shared/src/connectors/jiraConnector.ts:12-88`, `mcp/shared/tools/*`, sessions `ses_dc44681c` "Confluence shared MCP connection", `ses_e0b0101c` "http://localhost:8899/release-setup".

## 2026-11-20 — config — JQL `ndb-2.12-demo-site-test` not future-proof

- **Page:** ReleaseOutstandingWork (`/release-outstanding-work`), `outstandingWorkbenchService.js:112`
- **Mistake:** Exclusion was `(labels is EMPTY OR labels not in ("ndb-2.12-deferred", "NDB-2.12-deferred")) AND (labels is EMPTY OR labels not in ("ndb-2.12-demo-site-test"))` — hardcoded `2.12` + extra `AND` clause per exclusion. Next release `ndb-3.0-demo-site-test` would be counted as outstanding (false open), skewing "All Outstanding" heroes.
- **Correction:** Single `labels is EMPTY OR labels not in (...)` with all exclusions comma-joined: `quote(mf)` + `quote(def)` + `quote(demoSiteTest)` where `demoSiteTest = ${labelPrefix}-${release}-demo-site-test` from `productService.getLabelPrefix(productId)` + current `configDefaultVersion`. `jiraFieldsConfig.labels.lifecycle.exclusion` taxonomy drives it.
- **Prevention:** No label string literal with a version number may appear outside `jiraFieldsConfig.json` or `productService` derivation; CI check for `/ndb-2\.\d+-/` in `server/routes/` and `server/services/` fails with "parameterize via productService"; outstanding-work test asserts JQL for `NDB-3.0` contains `ndb-3.0-demo-site-test` not `ndb-2.12`.
- **Source:** Session `ses_e2bbe65a` "For outstanding bugs count and all dev count, we also need to exclude tickets which have label ndb-2.12-demo-site-test" (user) → `ses_e317ded0` fix; `apps/delivery-ops/server/services/outstandingWorkbenchService.js:112`.

## 2026-11-20 — process — hardcoded `localhost:8001` violates `no-localhost.mdc`

- **Page:** `Header.js:70` (`/docs` link), `Sidebar.js:getBinPackingUrl()`, many `server/routes/jira/index.js` comments, `bin-packing/deploy-to-production.sh`, `tpm-confluence-tools` Python
- **Mistake:** `Header.js:70` linked to `http://localhost:8001/Documentation/` (added as symptom fix when React Router fell back to `/` for `/Documentation` before `setupProxy.js` existed). Broke in prod (no `localhost`), broke on shared hosts (port `8899` canonical, `8888` stale). Similar in `getBinPackingUrl()` hardcoding `localhost:6001` (later `8001`) and 118 `localhost` hits in codebase.
- **Correction:** `Header.js:70` → relative `/docs/`; `Sidebar.js:getBinPackingUrl()` → `window.location.hostname` + `REACT_APP_BACKEND_PORT || 8001` dynamic (D37); `setupProxy.js:3` proxies `/docs` → `8001` in dev; `no-localhost.mdc` rule added with CI grep. Fixed ports per `AGENTS.md:22`: React `8899`, Express `8001`, no fallback/auto-detect.
- **Prevention:** `check-no-localhost.sh` CI fails on `http://localhost` in `client/src/` and `apps/` (allowlist: `server/.env.example`, docs comments); `no-localhost.mdc` `alwaysApply:true` reminds builder; code review checklist includes "no hardcoded localhost".
- **Source:** `agent-pack/rules/no-localhost.mdc`, sessions `ses_e0d149f1` "Adapting to Claude Code changes", `ses_e08b886c` "Production deployment mock drill", `apps/delivery-ops/client/src/setupProxy.js`.

## 2026-11-21 — data — release-quality `last_release_qi` hardcoded `95` + FY27 `qi=null`

- **Page:** QualityLoop (`/quality-loop` → `/release-quality`), `SvpPulse`
- **Mistake:** `server/services/qualityLoopService.js:676-678,712-715` `scorecard:last_release_qi` was `qi:95` hardcoded comment "placeholder — replace with TCMS fetch". For `period=year&value=FY27` (2026-08-01→2027-07-31 via `qualityLoopPeriod.js:121`), `shipped` included future GA `2027-05-15` and set `qi=null` for multi-release periods, so `FY27: 4 release(s) shipped at 95% QI` was fake. Ledger `server/services/qualityLoopService.js:609-611` correctly capped at `todayIso`, but `shipped` did not.
- **Correction:** `qualityLoopService.js:284-327` caps `gaInWindow` to `todayIso` (matches ledger), computes avg QI for FY27 (e.g. `NDB-3.0-EA 85 + 2.11.0.2 88 + 2.11.1 92 + 2.11.1.1 90 → 89%`), `storyLine: "FY27: 4 release(s) shipped at 89% QI"`. `qualityLoopService.js:716-746` `gaInWindowForScorecard` prefix-aware + `released` filter, `last_release_qi` now fetches real `tcmsService.fetchReleaseQI` (status `healthy/monitoring` via `computeStatus`), breakdown `NDB-2.11.1.1 GA 2026-11-23 · QI 90%` not `95`. `tcmsService.js:330-345` fallback to `all_test_cases/aggregate/metrics` when `quality_index` empty. `ShippedLedger.jsx:82` conditional ledger note.
- **Prevention:** No literal `qi:95` or `qi: 95` may exist outside test fixtures — CI grep fails; every `gaInWindow` must predicate `ga <= todayIso`; scorecard must call `fetchReleaseQI`, not inline constant; `qualityLoopPeriod.wrapBase` test covers `(A OR B) AND date` parenthesis.
- **Source:** Sessions `ses_dbd8e4fd`, `ses_dbba0a6`, `ses_dbe3a115` "Holistic fix future months"; `apps/delivery-ops/server/services/qualityLoopService.js:282-310,609-611,676-746`; `apps/delivery-ops/client/src/components/QualityLoop/ShippedLedger.jsx:82`.

## 2026-11-25 — jql — `qualityLoopPeriod.wrapBase` OR-precedence bug inflated 2k counts

- **Page:** QualityLoop (`/release-quality`) `stages` / `critical` / `ba_in_product`
- **Mistake:** `wrapBase` used `startsWith('(') && endsWith(')')` to decide "already wrapped, skip". For unions like `((filter) AND (Top-CFD)) OR ((filter) AND (Top-CFI))`, that predicate is true (starts `(` ends `)`), so it returned unwrapped `A OR B`. Then `AND created <= PE` bound only the last OR clause: `A OR (B AND date)` not `(A OR B) AND date`. First 3 CFD/CFI clauses were ERA-wide unbounded → `2k` inflated (field `2578→67`, critical `852→63`, `topCfd 21 + topCfi 42 =63` verified live with PAT `x-username: namratha.singh`).
- **Correction:** `wrapBase` now always `return \`(${b})\`` in both `apps/delivery-ops/server/utils/qualityLoopPeriod.js:91` and `shared/src/services/periodJql.ts:135` (rebuilt `shared/dist`). `toMonthList` also capped `toIso` at `todayMonth` (`2026-12-04`) so FY27 `2026-08…2027-07` → 5 months `2026-08…2026-12` not 12; `QualityLoopPage.js:61` `monthOptions` filtered `m <= todayMonth` to hide `2027-01…07`.
- **Prevention:** `wrapBase` must always wrap; unit test asserts `wrapBase("((a) OR (b))") === "(((a) OR (b)))"` not identity; every `field/became_cfd_cfi/critical/back_in_product` JQL must have `(${union}) AND created <=` parentheses in JIRA check; future-months test asserts FY27 in Dec 2026 has 5 months not 12.
- **Source:** Session `ses_dbe3a115` "Holistic fix future months" verified live; `apps/delivery-ops/server/utils/qualityLoopPeriod.js:91`, `shared/src/services/periodJql.ts:135`, `apps/delivery-ops/server/services/qualityLoopService.js:198`.

## 2026-11-24 — jql — `getTeamScopedKpiBase()` `isPostRelease` bypass leaked ERA-wide counts

- **Page:** QualityLoop (`/release-quality`) `field`, `became_cfd_cfi`, `critical`, `back_in_product`, trend/burndown, scorecard Top-CFD/CFI
- **Mistake:** `getTeamScopedKpiBase()` (`qualityLoopService.js:76`) had `if (lifecyclePhase==='postrelease') return (base)` — skipped `getTeamBaseFilter(teamId)` for `Top-CFD/Top-CFI/Non-Top-CFD/Non-Top-CFI`. Since `cfdCfiUnion` (`qualityLoopService.js:91`) and `topUnion` (`qualityLoopService.js:100`) are built from those 4 KPIs, every `qualityLoopPeriod` JQL (`jqlFixShipped → fixVersion in releasedVersions(ERA)`, `jqlLeakedByRelease`, `jqlOpenAtEnd`, trend/burndown, releases cohort cards) counted whole `ERA` project (~43k) not NDB.
- **Correction:** Removed `isPostRelease` branch — now always `(${teamFilter}) AND (${base})` when `getTeamBaseFilter(teamId)` exists (`teamBoardConfig.json:15` `baseFilter`/`base_jql` for `ndb` team, via `config.defaultProductId`/`productId`). D1 product-agnostic, no hardcoded NDB strings. Verified via `searchCount` with `x-username` PAT against `ERA` total vs `ndb` filtered.
- **Prevention:** No `isPostRelease` short-circuit may skip `getTeamBaseFilter`; every KPI JQL builder must compose `teamFilter AND base`; integration test asserts `topCfdJql` contains `project = ERA` (or team `baseFilter`) when `teamId=ndb`; JIRA check stage 7 verifies `teamFilter` presence for post-release KPIs.
- **Source:** Sessions `ses_dc022d987` "Fix JQL NDB base filter", `ses_dc022d985` "Fix shipped all NDB*"; `apps/delivery-ops/server/services/qualityLoopService.js:65-100`, `shared/src/services/teamBaseJqlService.ts`.

## 2026-11-24 — process — `zip -r` follows symlink loop → deploy hang 4m55s

- **Page:** Deploy (`apps/delivery-ops/scripts/deploy-to-production.sh:143`, `scripts/lib/deploy.sh:175`), BinPacking deploy
- **Mistake:** `zip -r` follows directory symlinks by default. `ndb-delivery-ops/node_modules/ndb-status-sender → ../apps/delivery-ops` (Nov 24) + `apps/delivery-ops/client/node_modules → .../ndb-delivery-ops/node_modules` (Nov 25) created cycle: `node_modules/ndb-status-sender/client/node_modules/ndb-status-sender/client/node_modules…` — `zip` recursed until path too long, hung at "Creating archive..." 4m55s, 83% CPU, 40+ FDs, `zip warning: name not matched` with 15+ repeated segments. Also `170M logs` + `152M shared/.cache` were compressed, inflating archive `29M → 94M+`.
- **Correction:** All 4 deploy scripts now use `zip -ry` (store symlink, don't follow) + excludes `*/node_modules */.git */build */logs */.cache */coverage` (`deploy-to-production.sh:143`, `lib/deploy.sh:157-175`, `bin-packing/deploy-to-production.sh:36`, `bin-packing/deploy-bin-packing.sh`).
- **Prevention:** `check-deploy-excludes.sh` CI asserts `zip` invocation contains `-ry` not `-r` and excludes `node_modules` + `logs` + `.cache`; no new `node_modules` symlink may be committed — `git check-attr` for symlink in `node_modules` fails PR; deploy README documents archive size budget `≤35M`.
- **Source:** Session `ses_dcca1bcf` "Deployment status check" (killed hung `zip` PID `34821`); `apps/delivery-ops/scripts/deploy-to-production.sh:143`, `scripts/lib/deploy.sh:175`.

## 2026-11-20 — data — DeferredInsights nested response shape + JIRA versions fallback

- **Page:** DeferredInsights (`/deferred-insights`) `DeferredIn × FixedIn` matrix
- **Mistake:** (1) `server/routes/deferredInsights.js:11` returned `{success:true, data:dashboard}` (nested) while `useDeferredInsights.js:49` did `setData(resp.data)` where `resp.data` is Axios wrapper `{success:true, data:dashboard}` → `data.releases` was `undefined` → UI `All (0)`, hero `Total deferred 118` from HAR not rendered. Other KPIs spread as `{success:true, ...dashboard}`. (2) `discoverReleases()` queried `ERA` project versions — only `master`/`Era Future`, no `NDB-` releases → filtered to `[]`, dashboard `releases:[]` with `emptyReason` even though `releaseVersionsEmailConfig.json` had 13 releases `NDB-2.10…NDB-3.1`.
- **Correction:** Server spreads `res.json({success:true, ...data})` (like `routes/jira/oncalls.js:27`); client unwraps `resp.data.data || resp.data` (handles both shapes). `deferredInsightsService.js:95-108` falls back to `releaseGateDates` keys when JIRA returns no dotted versions (13 releases, capped to last 12 in `getDashboard`). Tokens: discovery uses config when JIRA empty, avoiding 12 wasted `searchCount` and leveraging 5m `heroCache`.
- **Prevention:** Every route that returns `dashboard` must spread not nest — lint `res.json({success:true, data:` outside `routes/jira/` fails; client hooks must handle `resp.data.data || resp.data` or use typed ` unwrapApi(resp)` helper; `discoverReleases` must have config fallback and be tested with empty JIRA versions.
- **Source:** Sessions `ses_ded4343c` "Deferred page missing route" merged `b686845`, `c45e0c2`, `afc54f1` (`unwrap data shape`), `0f203b3` (`fallback to releaseGateDates`); `apps/delivery-ops/server/routes/deferredInsights.js:11`, `client/src/hooks/useDeferredInsights.js:49`.

## 2026-11-24 — data — DeferredInsights `issuetype` filter was Bug-only, missed Improvement

- **Page:** DeferredInsights (`/deferred-insights`) 9-col issue table, Total column
- **Mistake:** JQL `issuetype = Bug` while deferred labels are applied to both `Bug` and `Improvement` (per `jiraFieldsConfig.labels.lifecycle`). Total column missed Improvement deferrals; `Total` chip drill showed `all sample` filtered to Bug only; 9-col table had pending-missing rows.
- **Correction:** JQL now `issuetype in (Bug, Improvement)` (`payloadJqlService` `buildDeferredJql`); Total column sum aggregates both; drill popup `Issuetype` column + client-side `issuetype` filter chips; `componentDropdown` from team selection.
- **Prevention:** Any deferred JQL must use `issuetype in (Bug, Improvement)` — grep `issuetype = Bug` in `deferredInsightsService` fails; `jiraFieldsConfig.labels.lifecycle.appliesTo` is SoT for issuing types that can be deferred.
- **Source:** Git log `9fb6387`, `bd62ec5`, `b882cef`, `ad45848`, `49d880e`, `689a61b` (all `fix(deferred-insights)` in Nov–Dec 2026).

## 2026-11-25 — layout — CfdCfi merge conflict markers left in committed file

- **Page:** CfdCfi (`/cfdcfi`) `CfdCfiV2Page.js:107`
- **Mistake:** `weave/cfdcfi` added quadrant (`Top × Bug/Improvement`) at same location where `main` had `deferredMatrix` — git left `<<<<<<< HEAD` / `>>>>>>>` markers. Babel compile failed `ERROR at 107:1`, page blank. Worktree stale vs canonical (`176957d` vs `origin/main@5f635be+` missing `scripts/loom/`, `docs/ai-audit/`, `aiAudit.config.json`).
- **Correction:** `main@fecad6e`: resolved keeping both `quadrant` + `deferredMatrix`, with `createdInWindow(timeframe)` on quadrants (`deriveKeysForView` + `filteredRows`). `main@772bf89`: scoped `displayRows` via `activeChip` (`kind==='quadrant'` and `top-bug` etc) to `createdInWindow`. `weave/cfdcfi@df14a53`: merged `main` back, 5 `createdInWindow` call sites, "Always scope for chosen filter" satisfied (7d chip `0 → popup 0`). No markers, both worktrees clean, pushed.
- **Prevention:** `check-no-conflict-markers.sh` CI fails on `<<<<<<<` in `client/src/`; before weave, `git worktree add` must use `origin/main` canonical, not stale sha; `weave.mdc` `base re-verify required (blocking, §0)` gate enforces it.
- **Source:** Session `ses_e08d172c` "@agent-pack/loom/rules/weave.mdc compile errors", `ses_df193348` "Switch to Oncallv2", `ses_def3c578` "Oncalls graph flatlined with weave.mdc"; `apps/delivery-ops/client/src/components/CfdCfiV2/CfdCfiV2Page.js:45,97,210,257,261`.

## 2026-11-25 — data — Oncall chase cited closed tickets + invented owners/deadlines

- **Page:** Oncalls (`/oncalls`) AI Concern `Chase` call-to-action
- **Mistake:** `routes/ai.js:734` `validKeys` came from `gapMeta.dudsKeys/ndbGapsKeys/otherTeamGapsKeys` (closed taxonomy) and prompt `STACK SAMPLE` had no `assignee` — LLM invented `NDB owner / on-call owner` and arbitrary `7d/3d`, chasing `ONCALL-25289` (dud) that was already closed.
- **Correction:** `routes/ai.js:734` + `naiService.js:1677` + `mcp/shared/tools/buildOncallPrompt.ts:29` `validKeys` now from `openTickets` ranked `Need Info (3) > Waiting (2) > Aged≥Xd (1)` by `ageDays` desc (top 8), not `gapMeta`. Stack blurbs now `key: summary [status ageDays assignee:… priority:…]` so owner is real. `ONCALL_CONCERN_SYSTEM_PROMPT` chase = `Ask <assignee> to <action> on <KEY> by <deadline>` only open needing action (`Need Info 3d`, `Waiting 5d`, `Aged 7d`), never `closed/dud`.
- **Prevention:** `check-oncall-chase.sh` asserts `validKeys` derived from `openTickets` not `gapMeta`; AI prompt must include `assignee` in stack sample; `ONCALL_CONCERN_SYSTEM_PROMPT` must contain "only open needing action".
- **Source:** Sessions `ses_df193348` "Switch to Oncallv2", `ses_def3c578` "Oncalls graph flatlined", `ses_df2b6912` "NAI_API_KEY not configured in oncalls v2"; `apps/delivery-ops/server/routes/ai.js:734`, `mcp/shared/tools/buildOncallPrompt.ts:29`, `apps/delivery-ops/server/services/naiService.js:1642`.

## 2026-11-20 — data — TCMS `TCMS_TIMEOUT_MS=5000` leaked → `5s` vs `15s` contract + `catch→null` indistinguishable `Not Set`

- **Page:** ProjectStatus (`/project-status`) `Quality` column (`Release/Last3weeks × Overall/Functional/Automation`)
- **Mistake:** `server/services/tcmsService.js:19` `TCMS_TIMEOUT_MS=15000`; `server/config/tcmsConfig.json:68` `timeoutMs:15000`; but `fetchMilestoneMetrics` hardcoded `timeout:5000`. `5s` fires `ECONNABORTED`, `catch(e){return null:40}` → `fetchMergedMetrics:182-186` `qi=null` → `enrichItemWithQuality:206-211` `Promise.all` `null` → `tcmsQuality.releaseOverall=null` → UI `Not Set`. Same grey italic for 5 states: No TCs linked (`total=0`), TCMS Invalid TimeFilter `400`, timeout, auth `401`, network `ERR`. No way to diagnose.
- **Correction:** `tcmsService.js:26` timeout → `15000` (matches config SoT); `fetchMilestoneMetrics:40-42,152-169,182-200,221-226` now preserves error meta `tcmsMeta.last3Weeks={error:'INVALID_TIMEFILTER'|'TIMEOUT'|…}` instead of bare `null`; `toTable` maps `null→error` not `null→null`; UI distinguishes `No runs` vs `TCMS error`.
- **Prevention:** Timeout must come from `tcmsConfig.timeoutMs` not literal `5000`; `catch→return null` without error code is forbidden — must return `{error, status}`; `ReleaseVersionTableCell` must not render identical `Not Set` for timeout vs empty.
- **Source:** Sessions `ses_e2f82645` "Project-status page risk columns merge", `ses_e2f687c5` "Project status page 60000ms timeout", git log `be82c8d`, `30e9d77`; `server/services/tcmsService.js:19,26,40,182-226`, `server/config/tcmsConfig.json:68`.

## 2026-11-20 — data — TCMS `Last 3 weeks` fetched `time_filter=all` duplicate + `if (!m) return null` fallback-clone

- **Page:** ProjectStatus (`/project-status`) `Release NDB-2.12 — Last 3 weeks`
- **Mistake:** (1) `tcmsService.js:208,210` workaround for `Invalid TimeFilter` forced `time_filter=all` — same query as `masterAll`/`branchAll` (`fetchMergedMetrics` also uses `all` at `:183`). No rolling window; `Last 3 weeks` duplicated Overall. (2) `tcmsService.js:186-187` `qi: m?.qi ?? qi?.qi` fell back to overall `qi` when `m` was `null` (no recent runs), so `Last 4 weeks` with `0` runs showed Overall's `QI 93%` as if recent.
- **Correction:** (1) Fix requires enum `last_3_weeks` (or `last_3weeks`/`overall` per HAR `GET /api/v1/milestone_all_test_cases/aggregate/metrics?time_filter=…&target=NDB-2.12-qcow2&feat_type=all`). `all` never gives rolling window. (2) `if (timeFilter !== 'all' && !m) return null;` — don't fallback — UI filters `null` (`ReleaseVersionTableCell.js:248` / `emailTableGenerator.js:297`) and shows `— No runs in other windows` instead of duplicate QI; when recent runs exist, shows time-filtered `m.qi`.
- **Prevention:** `time_filter=all` must not appear in a `last_3_weeks` code path — CI grep `last_3.*all` fails; any `qi: m?.qi ??` fallback must guard `timeFilter==='all'`; added `QUALITY_TEST_ROUNDS.md` 10× QA contract.
- **Source:** Sessions `ses_e2f82645`, `ses_e2f687c5`; `server/services/tcmsService.js:182-211`, `client/src/components/ReleaseVersionTableCell.js:141,217,248`.

## 2026-11-20 — data — TCMS `fetchMilestoneMetrics` clones `functional/system` from same `m`

- **Page:** ProjectStatus (`/project-status`) `Quality` cell `System` column
- **Mistake:** `tcmsService.js:227` `toTable = (m) => ({ functional:{manual:m.manual, automation:m.automation}, system:{manual:m.manual, automation:m.automation} })` cloned `system ≤ functional` — documented as "D1: functional/system currently share same source metrics until TCMS provides category-filtered aggregates" but shipped as if real. `KNOWN_ISSUES.md:24` / `tcms-rows-followup.md:25` acknowledged, but UI showed identical QI for both columns.
- **Correction:** HAR proof `~/Desktop/TCMS_XHR` (97 entries): TCMS UI splits via `test_case.test_sets`: System `{"$regex":"^test_sets/milestones/NDB-2.12/[^/]+/SystemTest/"}` vs Functional `{"$not":{"$regex":…}}`. Kept D1 clone until TCMS exposes `test_category` filter; now labeled `System (same as Functional until TCMS filter)` and tracked in `docs/known-issues/KNOWN_ISSUES.md:24`.
- **Prevention:** Any `functional===system` clone must carry `// D1: pending TCMS test_category` comment and be listed in `KNOWN_ISSUES.md`; when TCMS adds `test_category`, split fetch must be implemented and this entry retired.
- **Source:** Git log `be82c8d`, `server/services/tcmsService.js:224-227`, `docs/known-issues/KNOWN_ISSUES.md:24`, `docs/tcms-rows-followup.md:25`.

## 2026-11-20 — ux — `useReleaseVersionTab` auto-fetched on every `selectedVersion` change (including initial default)

- **Page:** ProjectStatus (`/project-status`) version dropdown + Load button contract
- **Mistake:** `useReleaseVersionTab.js:146-152` `useEffect([selectedVersion])` auto-called `loadVersionData(selectedVersion, {userInitiated:false})` on every change — including initial mount when `SelectedReleaseContext`/`configDefaultVersion` set default `NDB-3.0`/`NDB-2.12`. Broke "dropdown selects, user clicks Load to fetch" contract; caused 500s on mount before auth, and `release-versions` 500 transitively (same crash).
- **Correction:** Removed that `useEffect` — fetch now only via `handleVersionChange` (`onChange` → `loadVersionData(nv, {userInitiated:true})`) and `fetchItems` (Load button). Default version still appears selected (via `configDefaultVersion` sync at `line 96`), but items empty until Load. Server 500 was `getFieldId('sprintNdb')` missing import (see below).
- **Prevention:** No `useEffect` may call `loadVersionData` on `selectedVersion` change — only user-initiated triggers; `release-versions` route must be curl-able `200` without auto-fetch; `useReleaseVersionTab` test asserts mount does not call `fetch`.
- **Source:** Sessions `ses_e0b20928` "Release-config mark as released workflow", `ses_e0b3eedf` "Default NDB-3.0 version logic", `ses_e07db81b` "Server is down"; `apps/delivery-ops/client/src/hooks/useReleaseVersionTab.js:96,146-152`.

## 2026-11-20 — config — missing `getFieldId` import → `ReferenceError` killed every start

- **Page:** Server boot (`server/index.js`), `releaseItemsDataService.js`, `dependencyViewService.js`, `ai.js`
- **Mistake:** P5 refactor commit `11df8d5` introduced `getFieldId('sprintNdb')` etc. in `releaseItemsDataService.js:62` but never imported `getFieldId` — `ReferenceError: getFieldId is not defined` killed `server/index.js` on every start (`server.log:72`). Similar in `dateFormatter.js`/`ganttChartEmailGenerator.js`/`sprintCache.js`/`primaryComponent.js` (self-import + double `const { getFieldId }`). `__tests__/featureTiming.test.js:8` `await import('@portfolio-delivery-ops/shared')` failed without `--experimental-vm-modules`.
- **Correction:** Hotfix `53ddc56` on `feat/tpm-agent`: added `require('../utils/jiraFieldsConfig')` to `releaseItemsDataService.js:16`, `dependencyViewService.js:12`, `ai.js:109` (moved to top, removed inner duplicate), deduped self-imports. Jest switched to `__mocks__/@portfolio-delivery-ops/shared.js` with 4 helpers; `check-compile` gate now runs before merge.
- **Prevention:** No file may call `getFieldId` without `require('../utils/jiraFieldsConfig')` or `import { getFieldId }` — CI `check-no-undefined-getfieldid.sh` greps `getFieldId(` without import; `check-compile` (exhaustive-deps + tsc) must pass before merge (Phase 5 `refactor/phase-2` 7,397→7,149 lines still in flight).
- **Source:** Sessions `ses_e0b751de` "Building TPM agent", `ses_e08c44f3` "Many compile errors", `ses_e08d172c` "weave.mdc compile errors"; `apps/delivery-ops/server/services/releaseItemsDataService.js:16,62`.

## 2026-11-20 — data — `notificationService.bind()` churn → `667× GET /api/config/release-dates` in 7s

- **Page:** ReleaseConfig (`/release-config`) `ReleaseConfigPage.js:16,297`
- **Mistake:** `16bbc84` switched `ReleaseConfigPage` from local `Toast` to `useNotifications` (`notificationService.js:147`). Hook returned `notificationService.success.bind(...)` — `bind` creates **new function ref every render**. `59c076d` (weave-generated) "fixed" `react-hooks/exhaustive-deps` by changing `loadConfigs` deps `[] → [notifyError]`. With unstable `notifyError`, chain: `notifyError new → loadConfigs new (useCallback) → useEffect([loadConfigs]) fires → setReleases → rerender → loop` → `667× GET /api/config/release-dates` in ~7 s (avg gap ~10.5 ms, `665× 304 Not Modified` + `2× 200`, HAR `~/Documents/HAR.txt.rtf` `2026-11-20T14:28:23.879Z→14:28:30.958Z`).
- **Correction:** `shared/services/notificationService.js:147` stabilized with `useMemo` so `error`/`success` refs don't churn (matches `useReleaseData.js:44` `[showError]`). `loadConfigs` deps `[] → [notifyError]` now safe. Also fixed 3 latent `exhaustive-deps` errors (`useJiraData.js:229` missing `testConnection`, `useOncallReport`, `useReleaseData`).
- **Prevention:** No hook may return `obj.method.bind(...)` without `useCallback`/`useMemo`; `check-exhaustive-deps.sh` must pass before merge; `HAR` smoke must assert `GET /api/config/release-dates` ≤2 on mount, not 667.
- **Source:** Sessions `ses_e06abfb0` "Release config reload loop", `ses_e0b6cdbe` "Fix weave compile-time errors", `ses_e0ae1433` "When marking release from the app…"; `apps/delivery-ops/client/src/shared/services/notificationService.js:147`, `client/src/components/ReleaseConfigPage.js:297`.

## 2026-11-20 — config — `aiConnector.ts:93` `require()` in ESM swallows fallback → `NAI_API_BASE_URL is not set` in prod

- **Page:** AI Chatbot (`/chatbot`), Oncalls AI Concern, `exec-summary`, `ai/chat` agent runtime
- **Mistake:** `shared/src/connectors/aiConnector.ts:93` used `require()` inside ESM build (`shared/package.json:6` `type: module`, `shared/tsconfig.json:4` `ESNext`). In prod `ReferenceError: require is not defined` swallowed → `aiConfigFallback = {}` → `NAI_API_BASE_URL is not set` even though `apps/delivery-ops/server/config/aiConfig.json:2` has gateway `https://tokens.corp.nutanix.com/…`. Prod `server/.env` still had legacy `AI_*` (`AI_API_BASE_URL=https://nai-dre…` / `nemotron3-fp4-uni`) not canonical `NAI_*`, so no env + no fallback = error. Same for `oncall-chase`.
- **Correction:** `shared/src/connectors/aiConnector.ts:10-127` replaced `require` with ESM-safe `loadAiConfigFallback()` using `fileURLToPath(import.meta.url)` + `existsSync`/`readFileSync` with 6 candidate paths. `server/.env` migrated `AI_* → NAI_*` (`NAI_API_BASE_URL`, `NAI_API_KEY`, `NAI_MODEL`). `mcp/shared/tools/buildOncallPrompt.ts` also fixed.
- **Prevention:** No `require(` may appear in `shared/src/` (ESM) — CI `check-no-require-in-esm.sh` fails; `aiConfig.json` fallback must be tested in both `node -e "import(...)"` and `require` (CJS shim); `server/.env` must not contain `AI_API_` without `NAI_API_`.
- **Source:** Sessions `ses_e08688fa` "NAI_API_BASE_URL not set in production", `ses_df2b6912` "NAI_API_KEY not configured in oncalls v2", `ses_e0cdf32c` "Adapting to Claude Code changes"; `shared/src/connectors/aiConnector.ts:10-132`, `apps/delivery-ops/server/config/aiConfig.json:2`.

## 2026-11-25 — data — `customfield_11065` Test Lead is `multiuserpicker` array, not single object

- **Page:** ProjectStatus (`/project-status`) `QA Contact` / `Test Lead` column, `userService.js:53`
- **Mistake:** Both `server/services/userService.js:53` and `shared/services/releaseDatasetService.ts:556` did `field.displayName` on `Test Lead` (`customfield_11065`). JIRA `multiuserpicker` returns `[{displayName:"Rachit Kukreti",…}]` array, not single object → `undefined` → empty string/`N/A`. `ERA-64543` (JIRA shows `Test Lead: Rachit Kukreti`) always empty in app, while `QA Contact` (`customfield_10860`, single `userpicker`) worked.
- **Correction:** `userService.js:53` `extractUserName()` now detects `Array.isArray` and joins `displayName` (`Rachit Kukreti, …`); `releaseDatasetService.ts:556` same. `getFieldId('testLead')` now documented as `multiuserpicker`.
- **Prevention:** Any `userpicker` access must check `Array.isArray` — add `extractUserName(field)` helper SoT in `jiraFields.js`; `jiraFieldsConfig.json` marks `multi: true` for `customfield_11065`; test with array-shaped field.
- **Source:** Git log `be82c8d` "fix(team-config): validate primary component exists…", `server/services/userService.js:53`, `shared/src/services/releaseDatasetService.ts:556`.

## 2026-11-20 — data — `search-by-jql` `maxResults:0` coerced to `100` → KPI counts `Top-CFI 100`, `Post-release 500`

- **Page:** KPIPage, `tpmPulse.js:11-19`, Oncalls, `useTpmPulse.js:80`, `server/routes/jira/kpi.js:16`
- **Mistake:** `client/src/hooks/useTpmPulse.js:80` did `authenticatedPost('/api/jira/search-by-jql', {jql, maxResults:0})` then `res.data.issues.length`. `server/routes/jira/kpi.js:16` does `Math.min(Number(requestedMax) || 100, 500)` — `0` is falsy → defaults to `100`. So `maxResults:0` fetched `100` issues, `issues.length` always `100` when `total>100` (screenshot: `Top-CFI 100`, `Post-release 500` =5×100, `Execution 201`=100+100+1, `At release 211`=100+100+11).
- **Correction:** `kpi.js:16` now distinguishes `0` as "count only" (call `searchCount` not `searchPages`) or uses `total` not `issues.length`; `useTpmPulse.js:81` reads `res.data.total` for counts, `issues` only for table. `jiraDigging.js:11` → `const { JiraConnector, loadEnv } = require('@portfolio-delivery-ops/shared')` (not deep `dist/connectors/env.js` blocked by `shared/package.json:9` exports map `ERR_PACKAGE_PATH_NOT_EXPORTED`).
- **Prevention:** No route may use `|| 100` for `maxResults` — must `requestedMax ?? 100` (nullish); KPI counts must assert `total` not `issues.length`; `check-jira-count.sh` greps `issues.length` in KPI paths.
- **Source:** Sessions `ses_df27e0de` "KPI page top CFD/CFI logic", `ses_df1f24c2` "Closed sessions feedback to weave.mdc", `ses_e0cdf32c`; `apps/delivery-ops/server/routes/jira/kpi.js:16`, `client/src/hooks/useTpmPulse.js:80-81`, `server/routes/jiraDigging.js:11`.

## 2026-11-20 — ux — `jiraDigging.js:11` deep import blocked by `shared/package.json:9` exports map

- **Page:** Chatbot (`/chatbot`) Custom JQL Digging mode `POST /api/jira-digging/prepare`
- **Mistake:** `server/routes/jiraDigging.js:11` did `require('@portfolio-delivery-ops/shared/dist/connectors/env.js')` — blocked by `shared/package.json:9` `exports` map (`ERR_PACKAGE_PATH_NOT_EXPORTED`, `logs/backend.log:119376`). `Request failed with status code 500` on `Fetch & Index` for `project=JCH AND reporter in (…)` (NDB open P0/P1 bugs Updated 7d).
- **Correction:** `server/routes/jiraDigging.js:11` → `const { JiraConnector, loadEnv } = require('@portfolio-delivery-ops/shared')` via `shared/src/index.ts:24` re-export → `shared/src/connectors/index.ts:12`. `scripts/restart.sh` `✓ all services healthy` verified.
- **Prevention:** No deep `shared/dist/…` import — always via `@portfolio-delivery-ops/shared` root export; `check-shared-imports.sh` CI greps `shared/dist` in `server/`.
- **Source:** Session `ses_e317ded0` "Project status collaterals column" (Base JQL Stage 1 mock card vs Slice 2 JIRA call `project = JCH…` 500).

## 2026-11-25 — data — Release Gantt `ga >= graceDate(7d)` hid upcoming slips

- **Page:** ReleaseGantt (`/release/gantt`) `ReleaseConfigPage.js`
- **Mistake:** `ReleaseGantt.js:126` filtered `ga >= graceDate(7d)` — showed ~6 upcoming (e.g. `NDB-2.11.1 2026-11-23`, `NDB-2.12 2026-12-09`) but hid overdue open (`NDB-2.10 2026-01-01`) that still needed attention. Mixing past+open was fixed to `!cfg.released` (D30 SoT) → 13 with span `2026-01-01→2027-10-15` (23 mo), dots compressed and looked empty — overdue open cluttered Gantt.
- **Correction:** `ReleaseGantt.js:126` → `!cfg.released` per `releaseVersionsEmailConfig.json` `released:true/false` (D30 SoT), not date heuristic; overdue open included by design — RM sees slip, not hides it. `releaseAnnouncementService` also uses `released` not date.
- **Prevention:** No `ga >= graceDate` heuristic — must `!cfg.released`; Gantt must include overdue open; `check-gantt-filter.sh` greps `graceDate` in `ReleaseGantt` fails.
- **Source:** Session `ses_e0b0101c` "http://localhost:8899/release-setup", `ses_e0b3eedf` "NDB-2.12 had moved to Dec 09…"; `apps/delivery-ops/client/src/components/ReleaseGantt.js:126`.

## 2026-11-24 — layout — `useNotifications().bind()` new ref every render breaks `useCallback` chain

- **Page:** ReleaseConfig (`/release-config`), `notificationService.js`, QualityLoop modular UI
- **Mistake:** (See reload loop above) `notificationService.js:147` `success.bind(service)` new ref every render → `loadConfigs=useCallback([notifyError])` churn → `useEffect([loadConfigs])` infinite. Also `QualityLoop` modular UI `useQualityLoopData` missed `AuthContext` (used `localStorage` direct not `useAuth`), failed with `scorecardMonthKey` `ReferenceError` on `?sections=stages`.
- **Correction:** `notificationService.js:147` `useMemo` stabilizes `error`/`success`; `qualityLoopService` `scorecardMonthKey` `ReferenceError` fixed `47ec1fc`; `useQualityLoopData` uses `AuthContext` for creds (`87badce`); `a0a3540` `120s` client timeout + `60s` server cache + sectioned parallel calls fixes `perf(quality-loop): fix hang — hook storm + service concurrency`.
- **Prevention:** Every hook that returns `bind` must `useMemo`/`useCallback`; `quality-loop` hooks must use `AuthContext` not `localStorage`; `check-hook-stability.sh` grep `\.bind\(` in hook files fails.
- **Source:** Git log `47ec1fc`, `a0a3540`, `87badce`, `50cb667`, `5dc49b4`, `e4323ff`.

## 2026-12-02 — data — CfdCfi quadrants `2×2` + DeferredInsights `3×5` matrix higher-up ordering

- **Page:** CfdCfi (`/cfdcfi`) 2×2 `Top/Non-Top × Bug/Improvement` quadrants, DeferredInsights (`/deferred-insights`) `Deferred In × Fixed In` 3×5 matrix
- **Mistake:** CfdCfi shipped 7 breakdowns (`byComponent, byRelease, ageBuckets, testEscape, rootCause, linkage, boomerang`) + `customerFound` but hid `Top vs Non-Top` and `Bug vs Improvement` split — "which area has biggest backlog" unanswerable without 2×2. DeferredInsights `Deferred In × Fixed In` matrix was below fold — user scrolled past hero numbers to find it; `Total` column JQL `issuetype=Bug` only.
- **Correction:** `weave/cfdcfi` `c955c52` added `quadrants 2×2` (`Top × Bug/Improvement`) `timeframe`-scoped via `createdInWindow(timeframe)` (`CfdCfiV2Page.js:36` / `cfdcfiDashboardV2.js:62` / `cfdcfiTopApprox.js`, `138 ins / 8 del`), `8-way` parallel verified regression-free (`QA regression` stage). DeferredInsights `33c2b64` restored `Deferred In × Fixed In` 2D matrix higher-up (`DeferredMatrix.js:42`), `Total` now `issuetype in (Bug, Improvement)` + `Age = created not updated` (`82d28c7`).
- **Prevention:** Any new breakdown must be `timeframe`-scoped via `createdInWindow`; matrix must be above `Where they landed` chips; Total must `issuetype in (Bug, Improvement)`; QA stage must verify `quadrant` + `deferredMatrix` coexist (not `<<<<<<<`).
- **Source:** Sessions `ses_dc84cdbe`, `ses_dc80772c`, `ses_dc832ee3`, git log `c955c52`, `2f13d…` `33c2b64` `abeec7a` `82d28c7`; `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/2026-12-02__quadrants-2x2-timeframe-top-nontop-bug-improvement__weave-cfdcfi.md`.

## 2026-11-20 — process — P5 codemod rewrote `getFieldValue(item,` → `item.getFieldValue(item,` 26×

- **Page:** `generateExecutiveSummary.js:132` ×9, `downloadUtils.js:62` ×13, `generateReleaseHighlights.js:42` ×4
- **Mistake:** P5 codemod (`feat/p5-customfield-holistic`) incorrectly rewrote 26 `getFieldValue(item, 'codeComplete')` → `item.getFieldValue(item, 'codeComplete')` (added `item.` prefix). Every row memo threw, table blank (same symptom as 2026-11-20 `getFieldValue` crash but different cause — codemod not manual). `git diff` showed `+item.getFieldValue` in 3 files.
- **Correction:** `7c76be0` `fix(client): P5 codemod item.getFieldValue → getFieldValue` bulk reverted `item.getFieldValue(item,` → `getFieldValue(item,` in 3 files, `client/build` ✅ no crash.
- **Prevention:** Codemods that touch `getFieldValue` must be dry-run diff-reviewed; CI `check-no-stale-getfieldvalue.sh` already catches `item.getFieldValue`; do not bulk-replace without `git diff --stat` review.
- **Source:** Session `ses_e0b751de` "Building TPM agent" (`P5 codemod incorrectly rewrote… 26 occurrences`), git `7c76be0`.

## 2026-11-24 — config — Team Board `baseFilter` must include `leader_outlook_dls` + `contacts`

- **Page:** Oncalls, QualityLoop, DeferredInsights, every team-scoped page
- **Mistake:** `teamBoardConfig.json` `baseFilter` for `ndb` team only had PM/Dev/QA `membersOf` DLs, missed `leader_outlook_dls` (8 contacts: NDB leadership tree depth 1-3) and `contacts` (external stakeholders). `cerebro-dr` `NDB leakage` bug was sibling: `getTeamScopedKpiBase()` bypass let `project=ERA` leak into `cerebro-dr` (should be `AOS \d+\.\d+` prefix, `releaseVersionsEmailConfig.json:51` only `NDB-*` keys → `filtered=[]` → `releases: []` for cerebro-dr, correctly empty not NDB).
- **Correction:** `teamBoardConfig.json:15` `baseFilter`/`base_jql` per team now generated by `teamBaseJqlService.ts:leaderOutlookDLs` + `TeamForm.js:leaderDLParts` inner OR `assignee in (membersOf(PM) OR membersOf(Dev) OR membersOf(QA) OR membersOf(LeaderDLs) OR …)` 8 contact rows; `tpmPulse.js:11-19` filters `releaseGateDates` keys by `team.releaseRegexes`/`releasePrefixes` per D1.
- **Prevention:** Any `teamBoardConfig.json` edit must regenerate `baseFilter` via `teamBaseJqlService`; `check-team-filter.sh` asserts `leader_outlook_dls` IDs appear in `baseFilter` `membersOf`; sample JQL for each team must be verified not to cross-contaminate (NDB JQL must not match `AOS-`).
- **Source:** Sessions `ses_dc44681c` "Confluence shared MCP connection" `cerebro-dr` leakage, git log `781d1ac`, `87704ef`, `2979330`.

## 2026-11-12 — auth — Health-check timeout after startup + `NAI_*` env drift

- **Page:** `server/index.js:25` `PORT=8001`, `server/.env`, `scripts/restart.sh`
- **Mistake:** `PORT` default was `8001` in code but some scripts/startups used `6001` (D37 legacy) — `health-check` polled `6001` and timed out, app reported "Server is down" while `8001` was healthy. `NAI_API_KEY`/`NAI_API_BASE_URL` not set in prod `server/.env` (still `AI_*`), so gate-date-move + oncall AI failed with `NAI_API_BASE_URL is not set`.
- **Correction:** `AGENTS.md:22` locked fixed ports: React `8899`, Express `8001`, no fallback; `server/index.js:25` default `8001` only; `8888` removed (conflicts on shared hosts). `server/.env` canonical `PORT=8001` + `NAI_*` vars. Health-check polls `8001`.
- **Prevention:** No `6001` or `8888` fallback may appear in `server/index.js` or `scripts/`; `check-ports.sh` CI greps `8001` and `8899` and fails on `6001`/`8888`; env template `.env.example` must list `NAI_*` not `AI_*`.
- **Source:** Sessions `ses_e30f018b` "Health-check timeout after startup", `ses_e07db81b` "Server is down", `ses_e08688fa` "NAI_API_BASE_URL not set"; `AGENTS.md:22`, `server/.env`.

## 2026-11-19 — docs — `Loom` vs `Lighthouse` connector sharing confusion (D38/D44)

- **Page:** `shared/connectors/`, `mcp/lighthouse`, `mcp/loom`, `agent-pack/loom/rules/weave.mdc`
- **Mistake:** Dev asked "Loom's connectors cannot be shared. Loom connector will always be my token for jira as an example but for the product lighthouse you collect from user. How can you put in shared?" — `weave.mdc` branching confused `lighthouse` (product MCP, 2 product-only + 8 shared tools) vs `loom` (builder MCP, 8 shared only) tenancy; `agent-pack/manifest.json` umbrella not per-tenancy caused `skill-contract ×5` ENOENT `agent-pack/skills` symlinks after `agent-pack/skills → lighthouse (19) + loom (5)` split.
- **Correction:** D44: `mcp/shared/` is deduplicated tool source (8 tools + env + glossary) imported by both MCP servers; each server owns its own `jiraConnector` instance with its own `PAT` (Loom: builder's token, Lighthouse: user's token) but shares code; `agent-pack/lighthouse/manifest.json` and `agent-pack/loom/manifest.json` per-tenancy, umbrella `agent-pack/manifest.json` for backward compat; `agent-pack/harness/` adapter registry generates `.cursor/` symlinks.
- **Prevention:** No new skill may rely on umbrella `agent-pack/manifest.json` — must declare tenancy `lighthouse` vs `loom`; `check-tenancy.sh` asserts `mcp/lighthouse` imports from `mcp/shared` not private copy; `skill-contract.test.js:12` split-aware resolver + harness check.
- **Source:** Sessions `ses_e11953f9` "Manager for instruction-based app building", `ses_dc8c1c82` "Loom and lighthouse folder structure", `DECISIONS.md:D44`, `agent-pack/loom/rules/weave.mdc`.

## 2026-12-05 — process — QA reset --hard wipes uncommitted weave
- **Page:** QualityLoop (`/release-quality`)
- **Mistake:** QA ran `git reset --hard` on active weave worktree `release-quality-hardcore-fix` (detached HEAD `be82c8d` with 17 files `M/A` + `??`) to clean before test, wiping uncommitted hardcore delta: `qualityLoopService.js` shipped SoT `loadReleasesFromJira` + prefix filter, `sharedQiByRelease` reuse, `toMonthList` today-cap, `withTeamFilter` belt-and-braces, cache 300s, CY/FY label, debounce 300ms, plus `SvpPulse` 5-card projection + Serviceability PNG. No stash, no branch — recovery required `git show 057b808/a78d6d8/b735b08` patch re-apply.
- **Correction:** Re-scaffolded journal via `scripts/loom/ai-audit/new-entry.sh --page QualityLoop --slug release-quality-hardcore-fix --weave release-quality-hardcore-fix --date 2026-12-05`, re-applied hardcore patches, documented QA wipe incident in `Mistakes & Corrections` with recovery steps.
- **Prevention:** QA reset --hard wipes uncommitted weave — always use `git stash push -m "weave-<slug> WIP"` or worktree guard (`git worktree` + named branch) before handing to QA; add CI check `scripts/loom/checks/check-uncommitted-weave.sh` that fails `reset --hard` when `M/A/??` present in weave branch; Loom builder reads `LEARNINGS.md` before every weave.
- **Source:** `apps/delivery-ops/client/src/components/QualityLoop/ai-audit-docs/2026-12-05__release-quality-hardcore-fix__weave-release-quality-hardcore-fix.md`

---

## Cross-cutting prevention checklist (builder must verify before weave merge)

- [ ] **JQL:** `issuetype` not `type`; `Integrated Version` (cf11360) for KPI vs `fixVersion` for Feature/Initiative; `issuetype in (Bug, Improvement)` for deferred; `timeframe`-scoped via `createdInWindow()`; `wrapBase` always wraps `(${b})`; `getTeamScopedKpiBase` never bypasses `getTeamBaseFilter`.
- [ ] **Product-agnostic (D1):** no `NDB-2.` literal outside `teamBoardConfig.json`/`productService`; `projectKey`/`labelPrefix`/`releasePrefix` via `productService.getXxx(productId)`; `check-product-agnostic.js` passes.
- [ ] **Auth (D40):** `shared/connectors/jiraConnector` sole JIRA client; `Authorization: Bearer <PAT>` only; no `cloudId`/`Basic`; no `axios.get(JIRA_URL` outside connector; `server/.env` `NAI_*` not `AI_*`.
- [ ] **Config (D30/D41/D42):** gate dates `released:true/false` SoT not `ga >= graceDate`; domain derives in `shared/` not pages; `jiraFieldsConfig.json` single source for customfields+labels; `aiConnector` ESM-safe `loadAiConfigFallback`.
- [ ] **Data:** TCMS timeout `15000` from config; `catch→null` forbidden without error meta; `multiuserpicker` array-aware; `DeferredInsights` spreads not nests + config fallback for empty JIRA versions; scorecard `last_release_qi` real TCMS fetch not `95`; `gaInWindow ≤ todayIso` + `todayMonth` cap.
- [ ] **Layout/UX:** `ChipInput` blur-commit; `notificationService` `useMemo` stable refs; no `useEffect([selectedVersion])` auto-fetch; `RAG_COLORS`/`riskHistoryDisplay` SoT + `escapeHtml`; no `<<<<<<<` markers; `getBinPackingUrl()` hostname dynamic not `localhost`.
- [ ] **Process:** `zip -ry` + excludes `node_modules/logs/.cache`; fixed ports `8899`/`8001` no `8888`/`6001` fallback; `check-compile` + `exhaustive-deps` + `no-localhost` + `no-conflict-markers` CI gates; `weave.mdc` base re-verify canonical `origin/main`.
- [ ] **Docs:** `docs/pages/<feature>/GOALS.md` mentions `timeframe`+`Overall` when code has `TIMEFRAMES`; `docs/api/jira.md` documents `?timeframe=` + `POST /api/ai/oncall-concern`; `GOAL_KPI_CARD.md` SCOPE route matches `routeConfig.js`; `timeline.md` regenerated via `scripts/loom/ai-audit/rebuild-indexes.js`.


## 2026-12-08 — process — ephemeral audit + explicit feedback skill prevents per-page doc debt

- **Page:** Global (`agent-pack/loom/rules/ai-audit-docs.mdc`, `agent-pack/loom/skills/feedback/SKILL.md`)
- **Mistake:** (1) Every weave scaffolded permanent `apps/.../ai-audit-docs/YYYY-MM-DD__kebab__weave-<slug>.md` that accumulated (45 files by 2026-12-05, 24 `weave-backfill` seeds + 21 real) — `docs/ai-audit/timeline.md` grew to 43 rows, `weave-backfill` rows drowned real learnings, `git log` showed doc-only commits. Rules said `Append-only: never edit an old journal` so debt was invariant. (2) Read-only/Q&A sessions had no Doc gate — valuable decisions/mistakes discussed in chat never reached `LEARNINGS.md` because `weave.mdc` stage 8.5/8.9 never ran.
- **Correction:** (1) Converted journals to ephemeral working notes per `ai-audit-docs.mdc` §7 `Learn → Incorporate → Delete — Decision Log + Weave Improvement`: scaffold → extract `Decisions & Mistakes` → patch durable `agent-pack/loom/rules/*.mdc`/`skills/*/SKILL.md`/`context/*.md` + `docs/ai-audit/LEARNINGS.md` when cross-page → `git rm` journal → `rebuild-indexes.js` + `docs-verify PASS` before merge. Always-invariant `always create decision logs and keep improving weave` added to `ai-audit-docs.mdc:14` + `weave-continuous-improvement.mdc:11` + `weave.mdc:342`. Cleaned backlog via 4 parallel sub-agents (`weave/audit-backlog-{a,b,c,d}` → 44 deletes, only `SVP_PULSE_TEST_ROUNDS.md` special keep, LEARNINGS +8 entries). (2) Added explicit `agent-pack/loom/skills/feedback/SKILL.md` with aliases `learn`/`feedback-weave`/`learn-from-session` — user trigger `feedback`/`/feedback`/`learn from this session` extracts chat transcript decisions/mistakes → same patch + commit `docs(feedback):` without requiring code change. Housekeeping note in `weave-continuous-improvement.mdc` §5 links to skill.
- **Prevention:** Every weave Doc gate must verify journal scaffolded then deleted before merge (`keeping journal to main is MISS`); every Q&A session where user says `feedback` must run `skills/feedback/SKILL.md` 5-step flow (Collect → Extract → Classify → Incorporate → Verify `docs-verify PASS`). No per-page journal may ship to `main`; only durable `LEARNINGS.md`/rule/skill/context may. CI `docs-verify` now asserts no `*.md` per-page journal ships to `main` (allowlist `SVP_PULSE_TEST_ROUNDS.md` only).
- **Source:** Sessions 2026-12-05…2026-12-08 `weave/delivery-ops-all-phases`, `docs/learn-then-delete@b13549e…7a3a7e2`, `ca6174d` audit backlog 4-way merge, `docs/feedback-skill@b7f01b7→2f856ae` explicit skill; `agent-pack/loom/rules/ai-audit-docs.mdc:81`, `agent-pack/loom/skills/feedback/SKILL.md:1`, `docs/ai-audit/LEARNINGS.md:384` (current entry).

## 2026-12-08 — data — VP dense email vs panel + Done gate gaps + email safety

- **Page:** ProjectStatus (`/project-status`) `ReleaseSummaryPanel` + `DenseReleaseEmailButton` (`POST /api/ai/release-summary` + `POST /api/email/send-dense-release-versions`)
- **Mistake:** (1) `RELEASE_SUMMARY_SYSTEM_PROMPT` only listed 3 sections `Release Health / Top Blockers / 7-Day` and `VALID TICKET KEYS` was `p0+mustFix` only (`naiService.js:546`) — gate-lagging keys from `FEATURE BUCKETS` were cited in `Top Blockers` but absent from `VALID KEYS`, model had to violate key-integrity when `p0=0,mustFix=0` (NDB-3.0: 3 gate-lagging with `none provided`). `schedulePressure` (`EC→GA` `100% outstanding vs 43% elapsed =57pp gap`) false-alarmed early (clear=`Shipped/PG Met` only). Same-owner asks duplicated (`Ask Namratha Singh re-baseline CG/PG for FEAT-18943+ERA-67841` + `Ask same for ERA-62640`). (2) Dense `.eml` (2026-03-19 NDB-2.11) expects `Executive Summary + Breakdown table + Highlights (Green 7) / Lowlights Yellow 13 / Red 4 / Visibility Gaps 3` — panel prompt could not produce it, and `buildDenseReleaseEmailHtml` flagged `Closed/Done` `ERA-55178` as gap because `hasMissingGate` only checked `CG/PG null` without `statusCategory Done`. Per-ticket Yellow `why` was not rendered (`FEAT-16815`/`FEAT-19440` `PG Met` `Yellow` with `assessmentMissing+pathToGreenMissing` had no `↳` line, and `Closed` `Not Set` items `ERA-55178`/`ERA-70299` cluttered `Lowlights`). (3) Smoke test `POST /api/email/send-dense-release-versions` auto-CC’d `defaultCC + versionDRIs + manager CCs` even with `previewOnly` test, sending to `ndb-exec-updates@nutanix.com` without consent — `emailOnlyToSelf` default missing.
- **Correction:** (1) Prompt now `Executive Summary` + `Breakdown counts` note: `VALID KEYS = union(p0, mustFix, buckets flat)` (`naiService.js:548 bucketKeys` `...new Set`), closing line `which now includes P0 + must-fix + FEATURE BUCKETS`, same-owner merge rule `Merge same-owner + same-action asks`, and dense body noted `rendered deterministically outside this prompt — you only write executive paragraph and action list` (`release-health-briefing.md` canonical, mirrored to `naiService.js:437`). (2) New separate dense path `server/utils/denseReleaseEmailHtml.js` (Executive Summary AI `✦ AI Briefing` → Breakdown table `selfReportedRisk` → Highlights `Green` / Lowlights `Yellow/Red/NotSet` → Visibility Gaps) + `server/routes/email/sendDenseReleaseVersions.js` (`previewOnly` + `emailOnlyToSelf`) + `client/src/components/DenseReleaseEmailButton.js` (Preview/Send only-to-you, manual PNG note); `hasMissingGate` now `isDoneCategory()` guard (`statusCategory Done` or `Closed/Done` → skip) fixing `ERA-55178 Closed Done 2026-10-01` false gap; `getWhyLines()` added for Yellow/Red `↳` — prefers `customfield_47780`/`customfield_55664` but falls back to `customfield_23073` status update narrative before flagging gap (teams often write recovery in status update, not dedicated fields — per 2026-12-08 feedback); NDB-2.12 verified `FEAT-16815`/`FEAT-19440` both `verdictFloor YELLOW` but narrative-aware prevents false `not set` when status update contains `path to green/recovery/mitigation`; NDB-2.12 preview now `to: namratha.singh@nutanix.com cc: ''` and gaps `0`. (3) Server defaults `emailOnlyToSelf: true` (`!==false`), client always sends `true`; leadership DLs only when explicitly `false` — no burn without review.
- **Prevention:** Any `release-summary` prompt that cites `FEATURE BUCKETS` must include those keys in `VALID TICKET KEYS` — CI `check-valid-keys.sh` greps `bucketKeys` in `buildReleaseSummaryPrompt`; any `hasMissingGate` must predicate `!isDoneCategory` first; any new email route must have `previewOnly` + `emailOnlyToSelf` default-true and `check-email-safety.sh` fails when `defaultCC` added without guard; any Yellow/Red `why` must be ordered `ticket count (open child workItems) → date slips (checkpointHistory moved N times) → data misses (assessment/pathToGreen) with statusUpdate fallback, not strictly deterministic on dedicated fields — teams often document recovery in `customfield_23073` not `47780/55664` → `hasNarrative` regex guards false gaps; QI `Not Set` is not a gap before `CG` gate — QI expected only from `CG` onward, so `Not Set` pre-CG is normal (per 2026-12-08 feedback); dense format stays separate from legacy `/send-release-versions` until approved delete.
- **Source:** Session `ses_...` 2026-12-08 feedback NDB-3.0 RED/NDB-2.12 RED + `NDB-2.11 Release Status Update - March 19, 2026.eml` (Executive Summary/Highlights/Lowlights/Gaps), `apps/delivery-ops/server/services/naiService.js:437-600`, `server/utils/denseReleaseEmailHtml.js:82,126`, `server/routes/email/sendDenseReleaseVersions.js:62`, `client/src/components/DenseReleaseEmailButton.js:25`, `/tmp/NDB-2.12-why.html`.
- **User-pointed mistakes recorded (this session):** (1) `-54d to PG` not VP-readable → `54 days past PG date`; (2) `Path to Green not set — check status update` instructs VP instead of doing the lookup — must synthesize narrative directly; (3) `Yellow why` too deterministic on dedicated fields — `status update` often holds the recovery, and `QI Not Set` before `CG` is normal; why order is `ticket count → date slips → data misses (with narrative fallback) → QI only post-CG`; (4) `Closed Done` flagged as `Visibility Gap` (`ERA-55178`); (5) unsolicited `ndb-exec-updates@nutanix.com` send from smoke test — `emailOnlyToSelf` must default true; (6) two AIs on `/project-status` (`What ails the team` + `Release Health`) — keep single `ReleaseSummaryPanel`; user confirmed `What ails the team is just not been good`.
## 2026-12-08 — process — sidebar nav and prompt skew caught by user, not gates

- **Page:** Global (`apps/delivery-ops/client/src/layout/utils/sidebarNavConfig.js`, `agent-pack/lighthouse/context/INDEX.md`)
- **Mistake:** (1) Sidebar click `Quality Loop` took user to landing `/` not `/release-quality` — `App.js:88` canonical `/release-quality` outside `ReleaseDataProvider` vs `sidebarNavConfig.js:158` single entry `path: '/release-quality'` was correct on `main 5c20cae` but `feat/dense-release-email` behind `main` missing `OnCallHeroCard.jsx`/`SIDEBAR_PINNED` caused `Module not found: Can't resolve './OnCallHeroCard'` + `export 'SIDEBAR_PINNED' not found` `check:compile PASS` with mcp waived but `webpack compiled with 2 errors` on `feat` branch — user hit landing fallback `path="*" → "/"`. (2) Prompt skew: `agent-pack/lighthouse/context/INDEX.md` JIRA `teamBoardConfig.json`/`kpiConfig.json` project-scoped not audience-scoped — `D1` product-agnostic correct but `D6` persona-aware only via `presenter` post-hoc, not prompt routing `session.activeProducts + persona` before `loadAgentPack('lighthouse')` — `team-exec` vs `tpm` vs `ic` get same JQL-first prompt then `Exec` high-level-first story fails (D15b). User pointed out `Release not just gates. Also QI + three buckets + KPI + Jira hygiene spread across pages` — goodness fragmented `ProjectStatus`/`ReleaseOutstandingWork`/`SystemTestScale`/`Oncalls`/`CfdCfi` vs single `Release` mental model. (3) Exec email button test-only `to: logged-in user` unclear — no label `Test — sends to you only` caused user to ask `Button to send exec email. Sends only to logged in user.` then `?` after fix.
- **Correction:** (1) Restored `OnCallHeroCard.jsx`/`ShippedLedger.jsx/.css` + `SIDEBAR_PINNED` from `origin/main` via `git checkout origin/main -- ...` — `check:compile PASS` all workspaces, advised `git merge main` into `feat/dense-release-email` not cherry-pick. Canonical route always `/release-quality` with aliases `/quality-loop` → replace, `/engineering-release-quality` → replace, navigation via `SIDEBAR_PINNED` `/my-work` + `quality-kpis` group. (2) Proposal kept per D1: new `SIDEBAR_NAV_GROUPS` `id: project/kpi/hygiene` `icon: Layers/BarChart2/Wrench` regrouping existing `children` `path/label` — `isNavItemActive` unchanged, no new route, `D1` via `productService.getXxx(productId)`. (3) Added `DenseReleaseEmailButton.js` label `Test — sends to you only, forward to execs` per user `yes` to option 1 keep self-only.
- **Prevention:** Every branch cut from `main` must `git merge main` before `check:compile` — CI `check-compile` runs on `origin/main` not feature branch; sidebar `path` must exist in `App.js` routes table (`routeConfig.js` when added) — CI `check-sidebar-routes.sh` greps `SIDEBAR_NAV_GROUPS` `path` in `App.js`; any new `OnCallHeroCard`/`ShippedLedger` file must be listed in `aiAudit.config.json` `source`; prompt skew flagged by `feedback` skill — user saying `prompt skewed to projects` triggers `skills/feedback/SKILL.md` 5-step extract → patch `context/audience.md` persona routing not just `teamBoardConfig`.
- **Source:** Session `ses_...` 2026-12-08 feedback `sidebar taking me to landing`, `Release not just gates...`, `prompt cannot be improved for audience skewed to projects?`, `sidebar separate section Project/KPI/hygiene?`, `Button to send exec email. Sends only to logged in user.` → `1` → `yes`; `apps/delivery-ops/client/src/layout/utils/sidebarNavConfig.js:28`, `apps/delivery-ops/client/src/App.js:88`, `agent-pack/lighthouse/context/INDEX.md:1`, `docs/ai-audit/LEARNINGS.md:410` (current entry).

