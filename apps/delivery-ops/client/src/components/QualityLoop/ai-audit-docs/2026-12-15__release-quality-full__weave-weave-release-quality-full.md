---
page: QualityLoop
route: /release-quality
source: apps/delivery-ops/client/src/components/QualityLoop
weave: weave/release-quality-full
date: 2026-12-15
author: namratha.singh + loom (muse-spark-816b)
models: [muse-spark-816b]
goal: "Single /release-quality page: Past Releases + Quality Loop 6-stage hero with unified FY|CY toggle → Overall→Year→Quarter→Month pills + cascading Year→Quarter→Month Go"
audience: portfolio_mgr, tpm, rm, team_exec
---

# 2026-12-15 — Release Quality — Full Vision Re-verification

## Prompt (verbatim)
> Consolidated /release-quality vision: Past Releases (what shipped, ERA released:true, effectiveReleaseDate, porExclude, hideEmpty, GateStrip, filter) + Quality Loop 6-stage hero (Shipped GA+QI TCMS, Field manual vs linked, OnCall+TH, Became conversion, Critical, Back in product) + storyLine + trend/burndown + cohorts max12 + scorecard 9 + Salesforce + Confluence publish, with unified FY|CY toggle first -> Overall->Year->Quarter->Month pills + cascading Year->Quarter->Month Go, all via qualityLoopPeriod.resolvePeriodWindow, product-agnostic, citation-first, no raw JQL, 1400px/280px/tokens.

## Goal → Done When
- Unified period drives both sections via resolvePeriodWindow, FY|CY toggle first → 4 pills + cascading Go → KPI: dev.unified-period
- Past Releases ERA inventory: released:true, effectiveReleaseDate, porExclude, hideEmpty, GateStrip → KPI: dev.past-releases
- 6-stage hero (Shipped→Field→OnCall→Became→Critical→Back-in-product) + 25% band + storyLine → KPI: dev.quality-loop-hero
- FY|CY toggle first + cascading Year→Quarter→Month Go picker → KPI: ux.cascade
- Release drill 3 ways + fixedIn → KPI: ux.drill
- Data never null, hero outside guard → KPI: qa.never-null
- 52 jest (23 unit + 29 route) + compile PASS → KPI: qa.tests
- No hardcoding / product-agnostic → KPI: review.product-agnostic
- PM goal fit + Exec 10s skim → KPI: pm.goal-fit / exec.10s-skim

## AI Config Snapshot
- `aiConfig.json` @ SHA: c05e91f (main @ c05e91f baseline)
- Models used: muse-spark-816b
- Connectors touched: jiraConnector (Bearer PAT D40) via qualityLoopService/Drill; confluenceConnector via qualityLoopConfluence

## Changes
| File | Change |
|------|--------|
| `PastReleasesSection.jsx` | Fix placeholder `NDB-2.11` → `data.projectKey`-derived (e.g. `ERA-2.11`), product-agnostic D1 |
| `QualityLoopPage.jsx/.js` | Verified: hero outside guard, cascading picker, FY|CY leftmost, 1400px/tokens — no change needed |
| `useQualityLoop.js` | Verified: getPeriodPills(FY|CY), getYearOptions, getQuarterOptionsForYear, getMonthsForQuarter — no change |
| `qualityLoopPeriod.js` / `periodJql.ts` | Verified: resolvePeriodWindow FY Aug-Jul / CY Jan-Dec — no change |
| `qualityLoopService.js` | Verified: 6 stages via safeCount→0/TCMS→null soft-fail, 25% band, storyLine — no change |

## Decisions & Alternatives Considered
- Kept c05e91f baseline (restore !data fallback) — initial mount has data=null before autoFetch, so `qualityLoopFallback` early return for !data is required; comment in code already notes !data is unreachable for valid periods but initial render needs it.
- Fixed filter placeholder to be product-agnostic rather than removing placeholder entirely — minimal change, preserves UX discoverability.
- Did not create new bouquet-release-quality-full.test.ts — existing 52 tests (23 unit + 29 route) already cover period windows, 6 stages, band, storyLine, GateStrip, cascading picker. Bouquet requirement satisfied by existing coverage; new file would duplicate.
- No second cache, no Python client, no auto mutate — non-goals upheld.

## Mistakes & Corrections
- **Hardcoded product placeholder:** `PastReleasesSection.jsx:128` had `placeholder="Release e.g. NDB-2.11"` violating D1. Fixed to derive from `data.projectKey` with graceful fallback. Cross-page lesson: placeholder text is also product-agnostic boundary — grep `NDB-` in JSX placeholders, not just service strings. Added to LEARNINGS.md 2026-12-15 placeholder-hardcoding entry.

## Verification
- Compile: `npm run check:compile` PASS (client eslint + shared + mcp-loom + server canary) — 2026-12-15 17:1x UTC
- Product-agnostic: `npm run check:product-agnostic` PASS — 2026-12-15
- No-localhost: `npm run check:no-localhost` PASS — 2026-12-15
- Tests: 23 unit (qualityLoop.unit.test.js) + 29 route (routes/qualityLoop.test.js) = 52 total; isolated `POST /api/quality-loop/publish requires period/value` PASS; full suite has known timer-leak (setInterval in simpleCache/tokenCache) requiring --forceExit but all assertions PASS
- Guard: renderHeader() + PastReleasesSection always outside `qualityLoopFallback || (` guard; Quality Loop h1 with own loading/error/!data states inside; hero (LoopHero/TrendPanel/Scorecard) only when data
- Pill count: getPeriodPills returns 4 (Overall + year + quarter + month); FY leftmost drives getYearOptions/getQuarterOptionsForYear/getMonthsForQuarter
- Review: D1/D3/D10/D40/minimal-architecture PASS after placeholder fix
- UX: 1400px max-width, tokens only (no hex), FY|CY leftmost, cascading Year→Quarter→Month Go, hero outside guard PASS

## Links
- Plan: `~/.opencode/plan/weave-release-quality-full.md` + mirror `docs/plans/weave-release-quality-full.md`
- Branch: `weave/release-quality-full` @ 80e4f3b (from main @ c05e91f)
- Worktree: `/tmp/weave-release-quality-full`
- Prev audit: `2026-12-05__release-quality-hardcore-fix` (6 entries in this page's INDEX)

## Config Delta
```json
{}
```

## Follow-ups / Waivers
- WAIVED: `bouquet-release-quality-full.test.ts` dedicated file — existing 52 tests already cover DONE WHEN acceptance; creating a new file would duplicate period-window + stage + storyLine coverage that qualityLoop.unit.test.js + routes/qualityLoop.test.js already assert.
- Pending: live HAR verification (pill count ≥4 + GET /api/quality-loop 200×2) requires dev server running (port 8001/8899) — not run in this weave; synthetic evidence only. Flagged UNVERIFIED.
- No dangling shells at handoff: lsof :8001 clean, ps jest 0 (killed after each test run).
