---
page: CfdCfi
route: /cfdcfi
source: apps/delivery-ops/client/src/components/CfdCfi
weave: weave-deferred-matrix
date: 2026-12-02
author: loom-doc (doc specialist) + muse-spark-816b
models: ["muse-spark-816b"]
goal: "8 breakdowns (customerFound + quadrants 2×2) + deferredMatrix 3×5 (Deferred-In × Fixed-In + Pending) + 9-way parallel"
audience: tpm, team-exec, director
---

# 2026-12-02 — CFD / CFI — deferred-matrix-3x5

## Prompt (verbatim)
> You are a subagent spawned by another session. You are Loom Doc specialist on branch weave/deferred-matrix in /Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-deferred-matrix. Update 5 doc surfaces: docs/pages/cfdcfi/GOALS.md, PLAN.md, STATUS.md, feature.md, docs/api/cfdcfi.md (8 breakdowns + 9-way + deferredMatrix 3×5), docs/guides/USER_GUIDE.md + ADMIN_GUIDE.md + DEVELOPER_GUIDE.md (7→8+quadrants, remove old 6), docs/technical/, plus ai-audit via new-entry.sh for deferred matrix. Run docs-verify.sh + docs-build. Return KPI VERDICT.

## Goal → Done When
GOAL: CFD/CFI V2 8 breakdowns (customerFound 5 TOP subclauses ONCALL-linked/SF≥5/EELIST/DevEx/Serviceability/Impact/NPS + quadrants 2×2 Top/Non-Top×Bug/Improvement timeframe-scoped `created >= -Nd` + byComponent/byFixVersion/ageBuckets/testEscape/rootCause/linkage) + deferredMatrix 3×5 Deferred-In × Fixed-In + Pending (D1 `labelPrefix`/`releasePrefix`, `discoverReleases()` config-driven, 15 `runCounts` via `fetchDeferredMatrix`) + 9-way parallel, D1 portable `TOP_QUALIFIER_JQL` + `getProductPrefixes` locked from `kpiConfig`/`teamBoardConfig` (`filter=142537` never used). DONE WHEN: all 5+ doc surfaces reflect 8 breakdowns + 9-way `Promise.allSettled` + deferredMatrix 3×5 rows/cols (no stale 6/7 counts), USER_GUIDE/ADMIN_GUIDE already 8 verified, `docs-verify.sh PASS` + `docs-build.js PASS` (HTML regenerated), ai-audit entry via `new-entry.sh` exists, `docs/technical/TECH_DESIGN.md` backend module note updated.

## AI Config Snapshot
- `aiConfig.json` @ SHA: 2026-12-02 muse-spark-816b 16384
- Models used: muse-spark-816b (via NAI gateway, per-call override → NAI_* env → aiConfig.json)
- Connectors touched: jiraConnector (runCounts for fetchDeferredMatrix 15 queries + searchPages via cfdcfiDashboardV2), aiConnector (none in doc pass — concern/slice unchanged)

## Changes
| File | Change |
|------|--------|
| `docs/pages/cfdcfi/GOALS.md` | G3: add deferredMatrix 3×5 (Deferred-In × Fixed-In + Pending via fetchDeferredMatrix 15 runCounts, D1 labelPrefix/releasePrefix); Verification Server: 9-way Promise.allSettled + fetchDeferredMatrix rows/cols; Client: add deferredMatrix 3×5 table with count+JQL, — dash |
| `docs/pages/cfdcfi/GOAL_KPI_CARD.md` | GOAL line already had deferredMatrix 3×5; DONE WHEN #2: breakdowns 8 → + deferredMatrix 3×5 rows/cols + 9-way; Developer KPI: + deferredMatrix + 9-way parallel |
| `docs/pages/cfdcfi/PLAN.md` | Step 1 & 5 & 8 already had deferredMatrix 3×5 + 9-way (verified) |
| `docs/pages/cfdcfi/STATUS.md` | G3: expand to deferredMatrix 3×5 (Deferred-In × Fixed-In + Pending via fetchDeferredMatrix, D1 labelPrefix/releasePrefix, discoverReleases(), 15 runCounts) + deferredMatrix table + mode=deferredMatrix:* |
| `docs/pages/cfdcfi/feature.md` | Outcome +8 → + deferredMatrix 3×5 + 9-way; Breakdowns (8) add Deferred Matrix 3×5 section (discoverReleases(), D1 getProductPrefixes, 15 runCounts, dash disabled, Pending col); Drill modes + deferredMatrix:*; Chip filtering + deferredMatrix chips + MAX_VISIBLE grouping; Data shapes + deferredMatrix rows/cols |
| `docs/api/cfdcfi.md` | Purpose 8 breakdowns → + deferredMatrix 3×5 + 9-way; Server flow 9-way fetchDeferredMatrix D1 detail; Response shape add breakdowns.deferredMatrix + top-level deferredMatrix rows/cols |
| `apps/delivery-ops/docs/api/cfdcfi.md` | Purpose + Response shape mirror of above (deferredMatrix rows/cols) |
| `docs/guides/USER_GUIDE.md` | Breakdowns (8): already had Customer Found + Quadrants + Deferred Matrix 3×5 (verified) |
| `docs/guides/ADMIN_GUIDE.md` | Already had 8 breakdowns + quadrants + deferredMatrix + 9-way (verified) |
| `docs/guides/DEVELOPER_GUIDE.md` | Verified no stale 6/7 breakdowns; DEVELOPER_GUIDE.html regenerated via docs-build |
| `docs/technical/TECH_DESIGN.md` | Backend module note: pills → heroes/health/breakdowns (8) + deferredMatrix 3×5 + boomerang/pulse, 9-way Promise.allSettled (fetchDeferredMatrix D1) |
| `docs/pages/CfdCfi-requirements.md` | CC-V2-05 already had deferredMatrix 3×5; AC breakdowns verified |
| `docs/pages/CfdCfi-data-layer.md` | Flow 9-way + breakdowns deferredMatrix already present; Domain classification deferredMatrix row verified |
| `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/2026-12-02__deferred-matrix-3x5__weave-deferred-matrix.md` | New ai-audit entry (this file) via new-entry.sh |
| `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/INDEX.md` | Regenerated via rebuild-indexes.js — now 5 entries |
| `docs/ai-audit/INDEX.md` + `timeline.md` | Regenerated via rebuild-indexes.js — CfdCfi deferred audit added |

## Decisions & Alternatives Considered
- **DeferredMatrix as 3×5 (discoverReleases() × versions+Pending) not hard-coded**: Rejected hard-coded ['2.9','2.10','2.11','3.0']; discoverReleases() from `releaseVersionsEmailConfig.json` releaseGateDates keeps matrix in sync with tracked releases; Pending appended last as open bucket (`statusCategory != Done`). D1 `getProductPrefixes` derives labelPrefix/releasePrefix from cfg/teamBoardConfig, no hard-coded NDB/ndb strings — JQL `labels = "${labelPrefix}{deferredIn}-deferred"` + `fixVersion = "${releasePrefix}{fixedIn}"` validated via no-localhost/product-agnostic checks (D1).
- **9-way parallel**: Added fetchDeferredMatrix as independent Promise.allSettled branch alongside existing 8 (heroCounts/open/closed/linkedOut/pulse/boomerang/customerFound/quadrants); soft-fail per branch keeps page load resilient (errors.deferredMatrix surfaced but heroes still render). Rejected sequential fetch (latency 15 runCounts already concurrency 6).
- **Lower-triangle dash (—) vs 0**: Deferred-In row × Fixed-In col where fixedIn <= deferredIn is impossible future (can't fix in earlier release than deferred); show — dash disabled not 0 to avoid VP misread. Pending col always active. Rejected showing 0 for all cells.
- **ChipRow grouping + overflow (+N more)**: 8 breakdowns + deferredMatrix + boomerang generate >12 chips; grouped by kind (Component/Release/Customer/Type/Boomerang/Deferred) + MAX_VISIBLE=8 with overflow preserves activeChip visibility via slice swap. Rejected flat single-row chip wrap overflow.
- **Client deferredLabelMatch via labelPrefix**: `deferredLabelMatch(labels, dNorm, labelPrefix)` checks `${prefix}{dNorm}-deferred` prefix match D1; matchesQuadrant via `matchesQuadrant(t,key)` centralizes Top/Bug logic (replaced inline issuetype+isTopApprox duplication). Server JQL remains source of truth; client approximator for drawer filtering.

## Mistakes & Corrections
- No mistakes this weave on deferredMatrix JQL itself — `fetchDeferredMatrix` already used D1 getProductPrefixes + andParts scope + labelJql + fixedPart (Pending open clause vs fixVersion).
- Prior doc pass left GOALS.md G3 without deferredMatrix and feature.md without Deferred Matrix section — fixed to 8 breakdowns + deferredMatrix 3×5 uniform across 5 surfaces. Prevention: grep `deferredMatrix` across docs/ after code lands (per weave.mdc 2026-12-02 learning).
- Stale 6 breakdown counts already cleaned in previous weave (quadrants) — verified no reintroduction via `grep -rn "6 breakdowns\|Breakdowns (6)\|Breakdowns (7)\|6-way" docs/` clean.

## Verification
- Review: doc-only pass, no code change — self-reviewed against cfdcfiDashboardV2.js (fetchDeferredMatrix, getProductPrefixes, discoverReleases, 9-way allSettled, 15 runCounts, D1 prefixes) + CfdCfiV2Page.js (DeferredMatrix 3×5 table, deferredLabelMatch, matchesQuadrant, ChipRow grouping, Drill mode deferredMatrix:*) — matches docs.
- QA: `grep -rn "6 breakdowns\|Breakdowns (6)\|Breakdowns (7)\|6-way\|7-way" docs/ agent-pack/lighthouse/context/` → clean (only 8/9-way lines). `grep -rn "deferredMatrix" docs/pages/cfdcfi/ docs/api/` → all 5 surfaces have it. USER_GUIDE/ADMIN_GUIDE verified 8 breakdowns + deferredMatrix.
- docs-verify: `bash scripts/lighthouse/docs/docs-verify.sh` PASS (see below)
- docs-build: `node scripts/lighthouse/docs/docs-build.js` PASS — regenerated USER_GUIDE.html + ADMIN_GUIDE.html + DEVELOPER_GUIDE.html + others (deferredMatrix wording in HTML)
- ai-audit: `scripts/loom/ai-audit/new-entry.sh --page CfdCfi --slug deferred-matrix-3x5 --weave deferred-matrix` created this entry; `rebuild-indexes.js` PASS — INDEX.md now 5 entries, timeline.md updated

## Links
- Plan: `~/.opencode/plan/weave-deferred-matrix.md` (branch weave/deferred-matrix)
- PR: branch `weave/deferred-matrix` — doc surface sync + ai-audit, pending merge to main
- Docs: `docs/pages/cfdcfi/GOALS.md` · `GOAL_KPI_CARD.md` · `PLAN.md` · `STATUS.md` · `feature.md` · `docs/api/cfdcfi.md` · `apps/delivery-ops/docs/api/cfdcfi.md` · `docs/guides/USER_GUIDE.md` · `docs/guides/ADMIN_GUIDE.md` · `docs/technical/TECH_DESIGN.md` · `agent-pack/lighthouse/context/pages/cfdcfi.md` (next: update to 8+deferredMatrix)

## Config Delta
```json
{}
```

## Follow-ups / Waivers
- Follow-up: update `agent-pack/lighthouse/context/pages/cfdcfi.md` brief to mention deferredMatrix 3×5 + 9-way (currently 8 breakdowns + 8-way) — deferred to next pass to keep pack context in sync with docs; not blocking docs-verify.
- Waivers: none — pure doc sync, no JQL change, no API shape change beyond already-shipped deferredMatrix (9-way) feature committed in CfdCfiV2Page.js + cfdcfiDashboardV2.js.
