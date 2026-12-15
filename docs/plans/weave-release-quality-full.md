# Goal Contract — weave-release-quality-full
Status: verified → awaiting merge approval (DO NOT MERGE — report only)
Branch: weave/release-quality-full (from main @ cb71cfb)
Worktree: /tmp/weave-release-quality-full
Base: main @ cb71cfb — fix(release-quality): remove impossible !data guard
Run: /weave release-quality-full resume — worktree at /tmp/weave-release-quality-full continues from Stage 1 Dev

---

## GOAL
Single `/release-quality` page demonstrating the full vision: Past Releases inventory (ERA released:true, effectiveReleaseDate, porExclude, hideEmpty, GateStrip, filter) + Quality Loop 6-stage hero (Shipped GA+QI TCMS, Field manual vs linked, OnCall+TH, Became conversion, Critical, Back in product) + storyLine + trend/burndown + cohorts max12 + scorecard 9 + Salesforce + Confluence publish, with unified FY|CY toggle first → Overall→Year→Quarter→Month pills + cascading Year→Quarter→Month Go picker, all via qualityLoopPeriod.resolvePeriodWindow, product-agnostic, citation-first, no raw JQL, 1400px/280px/tokens.

## SCOPE
Base: `main @ cb71cfb` → Worktree: `/tmp/weave-release-quality-full` → Branch: `weave/release-quality-full`

Files (existing — re-verify, fix gaps, do not duplicate):
- `apps/delivery-ops/client/src/components/QualityLoop/*` — QualityLoopPage.jsx/.js, LoopHero.jsx, PastReleasesSection.jsx, StageDrill.jsx, TrendPanel.jsx, CohortStrip.jsx, Scorecard.jsx, SalesforceSection.jsx, PublishPreview.jsx, SvpPulse/, ShippedLedger.jsx, etc.
- `apps/delivery-ops/client/src/hooks/useQualityLoop.js` — getPeriodPills(FY|CY), getYearOptions, getQuarterOptionsForYear, getMonthsForQuarter, getMonthsForYear, cascading state
- `apps/delivery-ops/client/src/hooks/usePastReleases.js` — ERA past-releases hook
- `apps/delivery-ops/server/services/qualityLoopService.js` — 6-stage hero + trend + cohorts + scorecard + salesforce orchestration
- `apps/delivery-ops/server/services/qualityLoopDrill.js`, `qualityLoopScorecard.js`, `qualityLoopShared.js`, `qualityLoopConfluence.js`
- `apps/delivery-ops/server/utils/qualityLoopPeriod.js` — CJS shim mirroring shared (resolvePeriodWindow, FY Aug-Jul, CY Jan-Dec)
- `shared/src/services/periodJql.ts` — PeriodWindow, resolvePeriodWindow, FY/CY parsers, JQL builders (PS/PE)
- `apps/delivery-ops/client/src/App.js` — route `/release-quality` + redirects
- `agent-pack/lighthouse/skills/confluence-publish/*` + `tpm-confluence-tools` confluence publish wiring

## NON-GOALS
- No second cache layer (single in-memory qualityLoopService cache only)
- No Python Streamlit client — React-only
- No auto JIRA mutate — all writes via D26 draft HITL queue
- No polling / websocket push — fetch on period change only

## GUARDRAILS
- D1 product-agnostic: no hardcoded product strings; config via teamBoardConfig/productService; NDB is one tenant
- D3 5 connectors only: jiraConnector (Bearer PAT D40), confluenceConnector, githubConnector, slackConnector, emailConnector — no parallel impls
- D10 citation-first: every count has JIRA link; count→in-app drill, separate Open in JIRA→exact JQL; no raw JQL in UI
- D26 draft queue: mutate never executes directly; draft/publish via HITL
- D40 Bearer PAT only (Authorization: Bearer <PAT>)
- compile-gate, api-data-gate, persona-aware, minimal-architecture, no-localhost, no-defensive-statements, concise-comms

## DONE WHEN (each → KPI + evidence)

- [ ] Unified period drives both Past Releases + Quality Loop via qualityLoopPeriod.resolvePeriodWindow, FY|CY toggle first (FY leftmost) → Overall→Year→Quarter→Month pills + cascading Year→Quarter→Month Go → KPI: `dev.unified-period` / evidence: `QualityLoopPage.jsx: getPeriodPills(yearMode) + resolvePeriodWindow` + HAR shows `GET /api/quality-loop?period=…&value=…&yearMode=FY|CY 200` for Overall+FY27/CY pick
- [ ] Past Releases inventory correct: ERA `released:true` via effectiveReleaseDate, porExclude filter, hideEmpty, GateStrip, filter param, porExclude gate strip correct → KPI: `dev.past-releases` / evidence: `PastReleasesSection.jsx` renders ERA releases with effectiveReleaseDate + gate strip; `qualityLoopService.js` ERA query
- [ ] 6-stage hero with 25% band + storyLine: Shipped (GA+QI TCMS), Field (manual vs linked), OnCall+TH, Became (conversion), Critical, Back-in-product + storyLine + 25% band per stage → KPI: `dev.quality-loop-hero` / evidence: `LoopHero.jsx` 6 stages + band + storyLine; `qualityLoopService.js` 6 pipeline stages
- [ ] FY|CY toggle first + cascading picker: `[FY|CY]` leftmost defines FY Aug-Jul vs CY Jan-Dec for all pills after; `getPeriodPills(yearMode)` + `getYearOptions`/`getQuarterOptionsForYear`/`getMonthsForQuarter`; Year→Quarter→Month Go picks most specific + manual fallback → KPI: `ux.cascade` / evidence: `useQualityLoop.js:getYearOptions/getQuarterOptionsForYear/getMonthsForQuarter` + QualityLoopPage cascading state + HAR pill count ≥4
- [ ] Release drill 3 ways + fixedIn: row click / pill filter / fixedInVersion drill; fixedIn JQL `fixVersion in (…)` with D40 Bearer → KPI: `ux.drill` / evidence: `StageDrill.jsx` + `qualityLoopDrill.js` + `metric-click-dual-action` (count→panel, Open in JIRA→JQL)
- [ ] Data never null, hero outside guard: `data` always has 6 stages (soft-fail per stage →0/null, never null for valid period); `renderHeader`+`PastReleasesSection` always outside `if(!data)`; Quality Loop h1 with own loading/error/!data states inside; hero only when `data` (qualityLoopFallback||hero) → KPI: `qa.never-null` / evidence: `QualityLoopPage.jsx` no `if(!data) return No Quality Loop data`; server `safeCount→0/TCMS→null`; grep `!data` not guarding header
- [ ] 27+ jest + compile PASS: bouquet `__tests__/bouquet-release-quality-full.test.ts` with 27+ cases (period windows FY/CY/Overall, cascading picker, 6-stage soft-fail, storyLine, GateStrip) + `npm run check:compile` PASS → KPI: `qa.tests` / evidence: `npm test -- bouquet-release-quality-full` 27+ PASS + `check:compile PASS`
- [ ] No hardcoding / product-agnostic: `check:product-agnostic` PASS; no NDB literals in service code; product via productService/teamBoardConfig → KPI: `review.product-agnostic` / evidence: `npm run check:product-agnostic` PASS + Review MISS=0 for hardcoding
- [ ] PM goal fit + Exec 10s skim: PM verifies vision completeness (Past Releases+6 stages+storyLine+trend+cohorts+scorecard+Salesforce+Confluence) and scope discipline; Exec verifies 10s skim (plain-English story, not IC-density) + counts verifiable → KPI: `pm.goal-fit` + `exec.10s-skim` / evidence: PM/Exec KPI VERDICT MET

## VERIFICATION
- pre-check-in: `npm test -- bouquet-release-quality-full` (27+ PASS) + `npm run check:compile` PASS + `npm run check:product-agnostic` PASS + HAR pill count ≥4 + `GET /api/quality-loop 200` Overall + FY27/CY pick + `lsof :8001/:8899` clean + `ps aux | grep jest` 0
- pre-production: `npm run check:compile` + `npm run check:api-data` (every touched API 200 non-empty) + `bash scripts/lighthouse/docs/docs-verify.sh` (no broken links)
- missingTestTarget: false — bouquet exists at `apps/delivery-ops/client/src/__tests__/bouquet-release-quality-full.test.ts` (or co-located)
- runner: runVerificationPlan(plan, { stage }) → ok must be true

## AGENT KPIs
- Developer: `dev.unified-period` + `dev.past-releases` + `dev.quality-loop-hero` — evidence: QualityLoopPage.jsx + useQualityLoop.js + qualityLoopService.js + PastReleasesSection.jsx
- Impact Scout: `impact.covered` — evidence: grep consumer map for periodJql/qualityLoopPeriod imports, customfield_*, productService keys
- Compile Gate: `compile-gate` — evidence: `check:compile PASS` (zero TS/syntax errors, no waivers)
- Code Review: `review.product-agnostic` + `review.no-hardcoding` + `review.architecture` — evidence: adversarial diff + parallel comments-check
- QA: `qa.never-null` + `qa.tests` + `qa.pill-blocker` + `qa.no-dangle` — evidence: bouquet 27+ PASS + HAR pill count ≥4 + GET /api/quality-loop 200×2 + lsof/jest 0
- UX: `ux.cascade` + `ux.drill` + `ux.hero-outside-guard` + `ux.1280-768-density` — evidence: 1280/768 density not crushed + FY|CY leftmost + pill blocker + hero outside guard
- PM: `pm.goal-fit` — evidence: vision completeness + scope discipline + persona value
- Exec: `exec.10s-skim` — evidence: plain-English story + verifiable counts, not IC-density
- JIRA Query Check: `jira.jql-verified` — evidence: exact JQL + linked drill tickets + count vs Open-in-JIRA separation
- Doc: `doc.journal` — evidence: `ai-audit-docs/QualityLoop/YYYY-MM-DD__...md` + LEARNINGS.md cross-page extraction
- API Data Gate: `api-data-gate` — evidence: `check:api-data PASS` (every touched API 200 non-empty)
- Merge: blocked — DO NOT MERGE/PUSH; prepare branch + report KPI scorecard only

## HELPER PROMPTS

### Dev (frontend-dev + backend-dev + connector-dev)
- Task: Re-verify full vision in worktree — unified period wiring, Past Releases ERA inventory, 6-stage hero + band + storyLine, FY|CY toggle first + cascading picker, 3-way drill, hero outside guard, never-null. Fix any MISS vs DONE WHEN. Do not duplicate existing services/connectors. Use qualityLoopPeriod.resolvePeriodWindow + periodJql.ts as SoT.
- Do: product-agnostic, citation-first, minimal-architecture, 1400px/280px/tokens, D26 draft queue
- Don't: hardcode product strings, add second cache, bypass 5-connector rule, add raw JQL to UI, auto-mutate JIRA
- Evidence: QualityLoopPage.jsx diff + useQualityLoop.js + qualityLoopService.js + check:compile PASS

### Impact Scout (backend-dev)
- Task: Grep every changed import, custom field, label, config key, and consumer for periodJql/qualityLoopPeriod/productService/ERA. Produce Impact Map: holistic vs isolated. Unpatched consumers = Blocking.
- Do: read DECISIONS.md D1/D3, shared/src/services, teamBoardConfig.json, jiraFieldsConfig
- Don't: skip consumer grep, miss CF ids
- Evidence: Impact Map with Blocking/High list

### Compile Gate (backend-dev)
- Task: Run `npm run check:compile` (and `check:compile:shared`, `check:compile:mcp` if touched). Zero errors. No waivers. Re-run after any Fix touching TS/JS.
- Evidence: `check:compile PASS`

### Review (review-lead — adversarial, never fixes)
- Task: Adversarial diff + parallel comments-check. Check D1 product-agnostic, D3 one-connector, D10 citation-first, minimal-architecture, no-localhost, file-size limits, secrets/unsafe HTML. Multi-model review for high-risk/cross-cutting. Emit KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST (Blocking/High/Medium/Nit). Never edit source — delegate to Fix.
- Evidence: KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST

### QA (test-lead — killer bouquet, never fixes source)
- Task: Verify bouquet 27+ PASS + compile + pill blocker (HAR pill count ≥4 + GET /api/quality-loop 200 Overall + FY27/CY) + hero not gated behind if(!data) + no dangling shells (lsof :8001/:8899 clean + ps aux jest 0). Write bouquet at `__tests__/bouquet-release-quality-full.test.ts` if missing. Never edit shared/src/services/*.ts or server/routes/*.js — delegate via Fix.
- QA gate checklist: pill filter is period-acceptance blocker — HAR pill count ≥4 (Overall+year+quarter+month) + both GET /api/quality-loop 200 before PASS; hero not gated — renderHeader + PastReleasesSection always outside guard, Quality Loop h1 with own loading/error/!data inside, hero only when data; no dangling — lsof + jest 0 (kill shells with timeout)
- Evidence: KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST + test output + HAR snippet

### UX (ux-lead — verifier, never builds)
- Task: Verify density at 1280/768 (crushed=Blocking), story-loop Why→Where→Drill, entity drill-down (count→panel then Open in JIRA, one param ?release=), embed fallback, 1400px/280px/tokens. Also FY|CY toggle [FY|CY] leftmost first, pill blocker visible, hero outside guard, no-dangle.
- UX gate checklist: CY/FY toggle [FY|CY] leftmost first defines FY Aug-Jul vs CY Jan-Dec for all pills after + drives getPeriodPills(yearMode) + cascading Year→Quarter→Month via getYearOptions/getQuarterOptionsForYear/getMonthsForQuarter; pill blocker HAR ≥4 + Overall + FY27/CY2026 clickable; hero outside guard — header (Release Quality) + PastReleasesSection always visible, Quality Loop h1 + subtitle visible in loading/error/!data with own states, main hero only when data; no-dangle lsof+jest 0.
- Evidence: KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST + viewport notes

### PM (pm-lead)
- Task: Product acceptance — goal fit (full vision: Past Releases+6 stages+storyLine+trend+cohorts+scorecard+Salesforce+Confluence), testable AC, scope discipline, persona value, docs.
- Evidence: KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST

### Exec (exec-perspective)
- Task: Exec surface check per skills/exec/SKILL.md — high-level first then drill-down. Fail unverifiable counts, missing plain-English story, IC-density noise. 10s skim test.
- Evidence: KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST

### JIRA Query Check (jira-specialist)
- Task: When metrics/JQL/links changed — verify exact JQL, linked downstream tickets, separate count vs Open-in-JIRA actions. Propose JQL changes; never silently apply.
- Evidence: KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST + JQL + total + timestamp

### Fix (frontend-dev/backend-dev/connector-dev)
- Task: Resolve Blocking/High findings + KPI MISSes from Review/QA/UX/PM/Exec/JIRA. Re-run only failing stages + Compile Gate for TS/JS + API Data Gate for API/AI/config.
- Evidence: Fix diff + re-run stage VERDICTs

### Doc (doc-lead — ephemeral journal)
- Task: Scaffold ephemeral QualityLoop journal via `scripts/loom/ai-audit/new-entry.sh --page QualityLoop --slug release-quality-full --weave weave-release-quality-full`, fill with vision + fixes, extract cross-page lessons to `docs/ai-audit/LEARNINGS.md` if applicable, then delete journal entry and rebuild indexes via `scripts/loom/ai-audit/rebuild-indexes.js`. Also ensure USER_GUIDE/ADMIN_GUIDE/TECH_GUIDE + page-docs-required + api-docs-required.
- Evidence: LEARNINGS.md patch + docs-build/docs-verify PASS

### Final Acceptance (test-lead light re-run)
- Task: Re-run Compile Gate + bouquet manifest + rendered-output/prompt-sync/harness smoke + link integrity + light UX sweep. UI changes require checkpoint URL + screenshot + question. Record synthetic-only evidence under UNVERIFIED.
- Evidence: KPI VERDICT/SCORE/FEEDBACK_TO/PUNCH_LIST + UNVERIFIED list

### API Data Gate (backend-dev)
- Task: Run `bash scripts/loom/checks/check-api-data.sh` / `npm run check:api-data`. Every touched API returns 200 + non-empty. No waivers.
- Evidence: `check:api-data PASS`

### Retro (weave retro)
- Task: Record what slowed us + at least one concrete improvement, or `none — <reason>`. `none` cannot waive a MISS. New cross-page lessons → LEARNINGS.md.
- Evidence: Retro section written

## HANDOFF
Plain-English outcome + evidence + remaining risk + resume line. DO NOT MERGE/PUSH — prepare branch + report full KPI scorecard with evidence. Ensure no dangling shells (kill jest/lsof after).

---

*Created: 2026-12-15 — Loom orchestrator weave-release-quality-full*
*Base: main @ cb71cfb — just fixed data.window crash (pushed)*
