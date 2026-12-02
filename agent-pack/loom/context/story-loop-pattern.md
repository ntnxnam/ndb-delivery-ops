# Story-Loop Pattern — Reusable Layout for Flow Pages

> **Use when:** building a flow/quality page that shows how issues move through stages over time (Quality Loop, Release Health, future OnCall Health).
> **See also:** `architecture.md` (5-layer model), `entity-drilldown-contract.md` (drill-down + re-scope), `weave-continuous-improvement.mdc` §1 (mock-first gate).

## Pattern

Every flow page follows this vertical order — one section per row, full-width, in this exact sequence:

```
1. Header pills          — period / scope selector (sticky, global)
2. Story line            — one-sentence narrative for this window (AI or template)
3. Loop / flow hero      — stages as connected cards or horizontal flow (the core visual)
4. Inline drill          — detail for the selected stage/entity, below the hero (not a modal)
5. Trend + cohorts       — time-series chart + cohort/cards (e.g. releases, sprints)
6. Scorecard             — month-level table with status pills (stays put, labelled scope)
```

### 1. Header pills — global, sticky

- **What:** Period selector (`Overall | 1M | 1Q | 1Y | FY…`) + optional entity picker (release, team).
- **Behavior:** Sticky under the app header. Changing a pill re-fetches the page data. Active pill drives `window.start/end/label` for all sections below — drawers/filters inherit, never reset.
- **Source of truth:** Single `TIMEFRAMES` / period config (see `shared/src/domain/` or `qualityLoopConfig.json`). `Overall=null` means no date clause.

### 2. Story line — one sentence

- **What:** One plain-English sentence that summarises this window: "Aug 2026: 2 releases shipped at 95% QI. Customers opened 43 support cases, 5 escalated, 3 fixed."
- **Source:** `qualityLoopService.buildStoryLine()` or equivalent — derived from hero counts, not hand-written.
- **Placement:** Directly under pills, above the hero. Small, muted, not a banner.

### 3. Loop / flow hero — the core visual

- **What:** Stages left-to-right as connected cards/chips (e.g. Shipped → Field → OnCall+TH → Became CFD/CFI → Critical → Back in product). Each card shows: label, count, status pill, target, subline.
- **Interaction:** Click a card → inline drill ( §4 ) opens below. Active card is highlighted.
- **Status:** `healthy` / `monitoring` / `off_track` / `track_trend` via `targetStatus.ts` + `monitoringBandPct`.

### 4. Inline drill — below the hero

- **What:** Detail panel for the selected stage/entity. Appears **inline** below the hero (not a drawer/modal), so the flow stays visible above.
- **Content:** Breakdown table, JQL links, "Open in JIRA ↗" per row, manual-entry affordance if applicable.
- **URL:** Drill state is reflected in the URL param (see `entity-drilldown-contract.md`) — card, picker, and chart marker all write the same param.

### 5. Trend + cohorts — time series + cohort cards

- **What:** Two complementary views:
  - **Trend chart** — line/bar over months (came in / fixed / outstanding) with GA markers or release annotations.
  - **Cohort cards** — per-release or per-sprint cards showing leaked vs fixed vs outstanding for that cohort.
- **Interaction:** Chart markers and cohort cards both drill via the same URL param ( § entity drill-down contract).

### 6. Scorecard — month-level, stays put

- **What:** Table of KPIs for the **current month** (not the pill window) — Support Cases, OnCall, CFDs, CFIs, QI, etc. Each row: label, status, value, target, breakdown.
- **Rule:** Scorecard is **always month-level** (`monthEnd` / `PE`), labelled as such (e.g. "As of 31 Aug 2026"), even when pills are on quarter/year/Overall. It does **not** re-scope with the hero/trend. See `entity-drilldown-contract.md` § Re-scope rule.
- **Target:** Same `targetStatus` logic as hero stages. Rows with no target → `Track Trend`.

## Applying to new pages

| New page | Header | Story | Hero | Drill | Trend | Scorecard |
|---|---|---|---|---|---|---|
| **Release Health** (future) | Release picker + period | Release story | Stage flow (Build → Test → GA → Field) | Stage detail | Burn-down + defects | Month scorecard |
| **OnCall Health** (future) | OnCall timeframe pills | OnCall story | Triage → Waiting → Closed flow | Queue drill | Weekly pulse + stacks | Month scorecard |

All three share the same component primitives (pills, hero cards, inline drill, chart, scorecard table) — extract to `client/src/components/shared/` when the second page lands.

## Mock-first gate

For a new flow page, the **mock** (stage 0.5) must show all six sections with fixture data — even before the API exists. User approves the mock before Dev starts. See `weave-continuous-improvement.mdc` §1.

## References

- Current implementation: `apps/delivery-ops/server/services/qualityLoopService.js` (API), `qualityLoopConfig.json` (config), `apps/delivery-ops/client/src/components/QualityLoop/` (UI — when built)
- Period windows: `shared/src/services/periodJql.ts` + `qualityLoopPeriod.js`
- Target status: `shared/src/services/targetStatus.ts` + `qualityLoopTarget.js`
