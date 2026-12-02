---
page: CfdCfi
route: /cfdcfi
source: apps/delivery-ops/client/src/components/CfdCfi
weave: weave-cfdcfi
date: 2026-12-02
author: loom-doc (doc specialist) + muse-spark-816b
models: ["muse-spark-816b"]
goal: "8 breakdowns: customerFound + quadrants 2×2 (Top/Non-Top × Bug/Improvement) timeframe-scoped + 8-way parallel"
audience: tpm, team-exec, director
---

# 2026-12-02 — CFD / CFI — quadrants-2x2-timeframe-top-nontop-bug-improvement

## Prompt (verbatim)
> You are a subagent spawned by another session. You are Loom Doc specialist on branch weave/cfdcfi in /Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-cfdcfi (2×2 chip: timeframe × Top/Non-Top × Bug/Improvement, now 8 breakdowns). Update doc surfaces: docs/pages/cfdcfi/GOALS.md, PLAN.md, STATUS.md, feature.md, docs/api/cfdcfi.md, agent-pack/lighthouse/context/pages/cfdcfi.md to reflect 8 breakdowns (7 + quadrants 2×2 Top/Non-Top×Bug/Improvement) + 8-way parallel. Ensure USER_GUIDE.md and ADMIN_GUIDE.md already say 8 breakdowns (just patched). Remove old info (6/7 breakdowns). Verify docs-verify PASS + docs-build PASS. Also create ai-audit entry for quadrants via new-entry.sh.

## Goal → Done When
GOAL: CFD/CFI V2 8 breakdowns (customerFound 5 TOP subclauses + quadrants 2×2 Top/Non-Top×Bug/Improvement timeframe-scoped `created >= -Nd` + byComponent/byFixVersion/ageBuckets/testEscape/rootCause/linkage) + 8-way parallel, D1 portable `TOP_QUALIFIER_JQL` locked from `kpiConfig` standardKpis (`filter=142537` never used). DONE WHEN: all 6 doc surfaces reflect 8 breakdowns + 8-way `Promise.allSettled` (no stale 6/7 counts), USER_GUIDE/ADMIN_GUIDE already patched verified, `docs-verify.sh PASS` + `docs-build.js PASS` (HTML regenerated), `apps/delivery-ops/docs/pages/cfdcfi/*` mirrors synced, ai-audit entry via `new-entry.sh` exists.

## AI Config Snapshot
- `aiConfig.json` @ SHA: 2026-11-25 muse-spark-816b 16384
- Models used: muse-spark-816b (via NAI gateway, per-call override → NAI_* env → aiConfig.json)
- Connectors touched: jiraConnector (runCounts, searchPages via cfdcfiDashboardV2), aiConnector (none in doc pass — concern/slice unchanged)

## Changes
| File | Change |
|------|--------|
| `docs/pages/cfdcfi/GOALS.md` | G3: 6-item list → 8 breakdowns: customerFound (5 TOP subclauses) + quadrants 2×2 Top/Non-Top×Bug/Improvement `created >= -Nd` + byComponent/byFixVersion/ageBuckets/testEscape/rootCause/linkage |
| `docs/pages/cfdcfi/GOAL_KPI_CARD.md` | DONE WHEN #2: `breakdowns 6` → `breakdowns 8 (customerFound + quadrants 2×2 + … + quadrants/quadrantCounts)` |
| `docs/pages/cfdcfi/PLAN.md` | Step 5: 6-way → 8-way parallel (+fetchCustomerFoundBreakdown + fetchQuadrantBreakdown/TOP_QUALIFIER_JQL, breakdowns{customerFound,quadrants,…}); Step 8: 6 breakdown cards → 8 with QuadrantChips + cfdcfiTopApprox.js |
| `docs/pages/cfdcfi/STATUS.md` | G3: expand to quadrants [{top-bug,top-improvement,nontop-bug,nontop-improvement} via buildQuadrantQueries/fetchQuadrantBreakdown, QuadrantChips + mode=quadrant:* isTopApprox] |
| `docs/pages/cfdcfi/feature.md` | Outcome 7→8 breakdowns, Breakdowns 7 cards→8 with Customer Found + Quadrants 2×2 section + JQL (`baseScope AND issuetype AND TopQualifier AND created >= -Nd`), Data shapes + Drill drawer mode quadrants |
| `docs/api/cfdcfi.md` | Purpose 7→8 breakdowns, Server flow 6-way→8-way (+fetchCustomerFound/fetchQuadrant, TOP_QUALIFIER_JQL), Response shape add customerFound + quadrants + quadrantCounts |
| `agent-pack/lighthouse/context/pages/cfdcfi.md` | IA 7→8 breakdowns + quadrants 2×2 chips before ChipRow, Services + Frontend added TOP_QUALIFIER_JQL/buildQuadrantQueries/fetchQuadrantBreakdown + cfdcfiTopApprox |
| `docs/guides/USER_GUIDE.md` | Breakdowns (8): add Quadrants 2×2 `created >= -Nd` chip JQL detail (verified already 8, enriched) |
| `docs/guides/ADMIN_GUIDE.md` | Verified 8 breakdowns row already patched (customerFound/quadrants 2×2 + rest, timeframe-scoped) |
| `docs/pages/CfdCfi-requirements.md` | Purpose + CC-V2-05 + UI Behaviour + Drill + AC: 6→8 with quadrants detail |
| `docs/pages/CfdCfi-data-layer.md` | Flow 6-way→8-way, breakdowns 6→8, Domain classification add customerFound/quadrants rows with buildQuadrantQueries/TOP_QUALIFIER_JQL |
| `docs/release-notes/RELEASE_NOTES.md` | Title + Heroes breakdowns 6→8 with quadrants detail |
| `apps/delivery-ops/docs/pages/cfdcfi/*` | Mirrors synced from docs/pages/cfdcfi/* (GOALS, GOAL_KPI_CARD, PLAN, STATUS, feature) |
| `agent-pack/loom/rules/weave.mdc` | Learnings Tabs→unified 6→8 breakdowns + quadrants TOP_QUALIFIER_JQL note |
| `apps/delivery-ops/client/src/components/CfdCfi/ai-audit-docs/2026-12-02__quadrants-2x2-timeframe-top-nontop-bug-improvement__weave-cfdcfi.md` | New ai-audit entry (this file) via new-entry.sh |

## Decisions & Alternatives Considered
- **Quadrants defined as baseScope AND issuetype AND TopQualifier AND timeframe window**: Rejected issuetype-only or non-timeframe-scoped quadrants; timeframe × Top/Non-Top × Bug/Improvement is the product win — VP can slice by recency (e.g., 7d Top Bugs vs Overall Non-Top Improvements). Uses `timeframeClause('created', tf)` (not resolved) because quadrants slice open scope by creation age. D1: TOP_QUALIFIER_JQL literal locked from kpiConfig standardKpis Top-CFD/CFI (not filter=142537 debt). Rejected NDB filter IDs per D1.
- **8-way parallel not 7/6**: Added fetchCustomerFoundBreakdown + fetchQuadrantBreakdown as independent Promise.allSettled branches alongside existing 6; soft-fail per branch keeps page load resilient (errors.quadrants etc. surfaced but heroes still render). Rejected sequential fetch (latency).
- **Client approximator isTopApprox vs server JQL truth**: `utils/cfdcfiTopApprox.js` approximates Top via priority/labels heuristics for drawer filtering; server JQL is source of truth for counts/JQL proof. Prevents client re-implementing complex JQL verbatim and keeps D1 parity.
- **Doc mirrors synced**: `apps/delivery-ops/docs/pages/cfdcfi/*` is legacy duplicate (canonical is `docs/pages/cfdcfi/*`); synced to avoid stale 6/7 counts failing future greps. Consider deprecating mirror or adding redirect stub per docs-verify staleness check.

## Mistakes & Corrections
- **Stale 6/7 breakdown counts in requirements/data-layer/release-notes/weave.mdc**: Grep found 6 breakdowns in CfdCfi-requirements CC-V2-05 + UI Behaviour 6 cards + AC, data-layer 6-way + 6 breakdowns table, RELEASE_NOTES 6, weave.mdc learnings 6. Fixed all to 8 with quadrants detail. Prevention: `grep -rn "breakdowns.*6\|6 breakdowns\|7 breakdowns\|6-way\|7-way\|6 cards\|7 cards" docs/ agent-pack/` before merge (per weave.mdc 2026-12-03 learning).
- No mistakes this weave on quadrant JQL itself — service already used locked TOP_QUALIFIER_JQL.

## Verification
- Review: doc-only pass, no code change — self-reviewed against cfdcfiDashboardV2.js (TOP_QUALIFIER_JQL, buildQuadrantQueries, fetchQuadrantBreakdown, 8-way allSettled) + CfdCfiV2Page.js (QuadrantChips, deriveKeysForView quadrant:*, cfdcfiTopApprox) — matches docs.
- QA: `grep -rn "breakdowns.*6\|6 breakdowns\|7 breakdowns\|Breakdowns (6)\|Breakdowns (7)\|6-way\|7-way\|7 cards\|6 cards" docs/ agent-pack/lighthouse/context/` → clean (only ADMIN_GUIDE 8-breakdown line with quadrants wording). USER_GUIDE + ADMIN_GUIDE verified 8 breakdowns.
- docs-verify: `bash scripts/lighthouse/docs/docs-verify.sh` PASS (see below)
- docs-build: `node scripts/lighthouse/docs/docs-build.js` PASS — regenerated USER_GUIDE.html + ADMIN_GUIDE.html (quadrants wording in HTML)
- ai-audit: rebuild-indexes.js PASS — INDEX.md now 4 entries, timeline.md updated

## Links
- Plan: `~/.opencode/plan/weave-cfdcfi.md` (not tracked; branch weave/cfdcfi)
- PR: branch `weave/cfdcfi` — doc surface sync + ai-audit, pending parent weave merge
- Docs: `docs/pages/cfdcfi/GOALS.md` · `PLAN.md` · `STATUS.md` · `feature.md` · `docs/api/cfdcfi.md` · `agent-pack/lighthouse/context/pages/cfdcfi.md` · `docs/guides/USER_GUIDE.md` · `docs/guides/ADMIN_GUIDE.md` · `docs/pages/CfdCfi-requirements.md` · `docs/pages/CfdCfi-data-layer.md`

## Config Delta
```json
{}
```

## Follow-ups / Waivers
- Follow-up: consider removing `apps/delivery-ops/docs/pages/cfdcfi/` mirror or converting to redirect stub — docs-verify currently warns on stale apps/delivery-ops/docs refs but not failing; keeping synced prevents drift.
- Waivers: none — pure doc sync, no JQL change, no API shape change beyond already-shipped quadrants.
