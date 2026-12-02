# Entity Drill-Down Contract — Three Ways, One URL Param + Re-Scope Rule

> **Use when:** a flow/quality page lets the user focus on one entity (release, cohort, component) from multiple entry points.
> **See also:** `story-loop-pattern.md` (page layout), `weave-continuous-improvement.mdc` §2 (checkpoints).

## Contract

### One URL param, three entry points

The focused entity is represented by **one** URL query param — e.g. `?release=NDB-2.10`:

| Entry point | Example | Writes to URL |
|---|---|---|
| **Cohort card** | Click a release card in the cohort strip | `?release=NDB-2.10` |
| **Picker** | Select from a dropdown / search in the header | `?release=NDB-2.10` |
| **Chart marker** | Click a cohort point / GA marker on the trend chart | `?release=NDB-2.10` |

All three write **the same param** — they are not separate states. The page reads the param on mount and on change; the active entry point is highlighted. Clearing the focus removes the param (not `release=` empty).

**Why one param:** deep-linkable, back/forward works, no hidden state. UX must verify that all three entry points produce the same URL shape.

### URL shape

```
# Period-selected (no entity focus)
/quality-loop?period=month&value=2026-08
/quality-loop?period=quarter&value=FY27-Q2

# Entity-focused (release drill-down)
/quality-loop?period=overall&release=NDB-2.10
/quality-loop?period=month&value=2026-08&release=NDB-2.10
```

- `period` + `value` = time window (see `periodJql.ts` / `qualityLoopPeriod.js`)
- `release` = entity focus (cohort). When present, stage values are filtered to that cohort (`affectedVersion = "NDB-2.10"` etc.)
- Additional entity types (future: `component`, `team`) follow the same shape: one param per entity dimension

### Re-scope rule — what moves, what stays

When an entity focus is set (e.g. `release=NDB-2.10`), these **re-scope** to that entity; this **stays put**:

| Section | Re-scopes? | Detail |
|---|---|---|
| **Story line** | ✅ Yes | Rewritten for the focused entity: "NDB-2.10 shipped at 95% QI on 2026-08-15. 3 leaked, 2 fixed…" |
| **Loop / flow hero** | ✅ Yes | Stage counts filtered to the cohort (e.g. `affectedVersion = "NDB-2.10"` + period window). "Leaked" / "Fixed shipped" etc. reflect the cohort. |
| **Trend / burn-down** | ✅ Yes | Switches to cohort burn-down (months since GA, leaked vs fixed vs open) when `release` is set; otherwise period trend. |
| **Inline drill** | ✅ Yes | Drill shows detail for the focused entity's stage. |
| **Scorecard** | ❌ No — stays month-level, labelled | **Scorecard always shows the current month** (`monthEnd` / `PE`), not the focused entity's window. Label it explicitly: "As of 31 Aug 2026" or "Month scorecard — Aug 2026". This prevents confusion when the hero is on a release cohort but the scorecard is still month-level. |
| **Header pills** | ❌ Pills stay, entity picker reflects focus | Pills remain visible; the entity picker shows the active `release` value. |

**Label obligation:** Whenever scorecard stays month-level while hero/trend re-scope, the scorecard header **must** include the month label (e.g. `Scope: month — Aug 2026 · Numbers as of the last day of the month`). UX fails the page if the scorecard looks like it re-scoped but didn't — or vice versa.

### Server contract

- `GET /api/quality-loop?period=&value=&release=` — `release` is optional; when present, `period`/`value` still required (or `overall` with no `value`). See `qualityLoopService.getQualityLoop()` which handles both.
- `period=month|quarter|year|overall` → `resolvePeriodWindow()` → `PS/PE` window. `release` → `jqlLeakedByRelease()` / `jqlCohortFixedIn()` etc.
- `jqlCohortCreatedInMonth` / `jqlCohortResolvedInMonth` for burn-down months.
- Invalid `release` → `400 Unknown release`.

### UX stage checks

UX must verify:

1. **Three ways, one param:** Clicking a card, using the picker, and clicking a chart marker all result in the same `?release=<value>` URL. No separate state.
2. **Re-scope:** With `release` set, hero counts match `affectedVersion = "<release>"` JQL (QA can verify via `searchCount`). Story line mentions the release.
3. **Scorecard stays put:** Scorecard still shows month-level values, with an explicit month label. It does **not** show cohort totals.
4. **Clear:** Clearing the entity focus (× or Back) removes the param and restores the period view.

### Future: other entities

The same contract applies to future entities (component, team, label) — one param per dimension, same re-scope rule (hero/trend/story re-scope, scorecard stays month-level and labelled).

## References

- Server: `apps/delivery-ops/server/routes/qualityLoop.js` (`period`, `value`, `release`, `productId` query params)
- Service: `qualityLoopService.getQualityLoop()` — period + release branching
- JQL builders: `qualityLoopPeriod.jqlLeakedByRelease`, `jqlCohortFixedIn`, `jqlCohortCreatedInMonth`, `jqlCohortResolvedInMonth`, `jqlLinkedToCohort`
- Config: `qualityLoopConfig.json` — stages, scorecard, products
