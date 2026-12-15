# Goal Contract — weave-past-releases-perf
Status: locked — TTL = never refetch until user pushes button or initial load
Branch: weave/past-releases-perf (from main @ c05e91f)
Worktree: ../ndb-delivery-ops-past-releases-perf
Answer: TTL = Time To Live — cache keeps data 5 min before refresh; user clarified: never refetch until user pushes button or initial load — so cache is indefinite, manual invalidation only.

## GOAL
Cut `GET /api/past-releases?period=overall&teamId=ndb` from 4.6s → <500ms on revisit and eliminate the cancel/retry waterfall (canceled fetch at usePastReleases.js:49) so Release Quality page loads Past Releases without blocking — cache lives until user hits Refresh, not auto-expiry.

## SCOPE
Base: `main` @ `c05e91f` → Worktree: `../ndb-delivery-ops-past-releases-perf` → Branch: `weave/past-releases-perf`
Files:
- `apps/delivery-ops/server/services/pastReleasesService.js` — add in-memory cache for period=overall (key: teamId:period) with NO TTL — lives until server restart; add explicit invalidate hook for manual Refresh; keep batch concurrency 3, single-flight guard to prevent parallel JIRA storms
- `apps/delivery-ops/client/src/hooks/usePastReleases.js` — fix cancel/retry: fetch once on mount / period change, deps [period, teamId] only (no loading), cache result in hook state; expose refresh() that busts cache and refetches; never auto-refetch on re-render or focus
- `apps/delivery-ops/client/src/components/QualityLoop/QualityLoopPage.js` — ensure PastReleasesSection has Refresh button that calls refresh(), and renders outside !data early return
- `apps/delivery-ops/server/routes/pastReleases.js` (or releaseQuality route) — add ?refresh=true query to bypass cache when user pushes button

## NON-GOALS
- No change to SoS weekly skill or team-setup flow
- No new JIRA connector — reuse JiraConnector.getProjectVersions + searchAll
- No UI redesign — performance only, add Refresh affordance

## GUARDRAILS
- D1 product-agnostic: cache key includes teamId, not hardcoded ndb
- D3 5 connectors only: reuse jiraConnector
- Minimal-architecture: cache in service layer, not route
- User controls freshness — no background polling

## DONE WHEN (→ KPI / evidence)
- [ ] First `period=overall&teamId=ndb` 4.6s → second visit (same session, no Refresh) <100ms from cache — evidence: Network single 200, second nav no network call → KPI: `cache-manual-only`
- [ ] No canceled fetch on mount — 1 request, not 2 (canceled + retry) — evidence: Network tab single past-releases 200, no (canceled) → KPI: `no-cancel`
- [ ] Refresh button busts cache and refetches live — evidence: click Refresh → Network new 200 with ?refresh=true → KPI: `manual-refresh`
- [ ] `check:compile` + `check:api-data` (past-releases live non-empty) PASS → KPI: `compile-gate` + `api-data-gate`
- [ ] `pastReleasesService.test.js` 4 tests still PASS + new cache-manual test → KPI: `focused-test`

## HELPER PROMPTS
- Dev (backend-dev): service cache (no TTL, manual invalidate) + hook deps fix + Refresh button
- Review-lead: adversarial D1 + cache invalidation + no forked connector
- Test-lead: bouquet for cache hit, cancel guard, manual refresh, teamId scoping

## HANDOFF
Plain-English outcome + evidence + remaining risk + resume line.
