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

<!-- No learnings yet — this file was created with the initial audit trail seed on 2026-11-20. -->
<!-- Append entries below as mistakes are discovered in future weaves. -->

_Seeded on 2026-11-20 with the initial audit trail. No cross-page mistakes have been logged yet._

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
- **Correction:** (1) `ChipInput:onBlurAdd` commits `inputVal` on blur + paste comma-split, Save translates every visible token. (2) `teamBaseJqlService.ts:leaderOutlookDLs` + `TeamForm.js:leaderDLParts` → `assignee in (membersOf(PM) OR membersOf(Dev) OR membersOf(QA) OR …)` inner OR with 8 contact rows; `agent-pack/context/pages/admin.md` corrected from “email only”. (3) `recent = dated.slice(-10)` median → `snapSprintDays` 7/14/21 fallback 21d, capped 4 pages; added mixed 14d/21d test.
- **Prevention:** Any `ChipInput` → JQL must have blur-commit + live `buildPreview` parity with `buildBaseJqlFromTeam`; any `leader_outlook_dls` change must assert sample JQL contains `membersOf`; sprint inference must use recent-10 with mixed-history test; lint `context/pages/admin.md` not saying “not in JQL” when code does.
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
