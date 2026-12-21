# Spec: Team Capacity Planning Page

Status: DRAFT v1 · Owner: Delivery Ops · Location: docs/specs/capacity-planning.md
Scope: ONE team per page view. Product-agnostic. Behind feature flag.

---

## 1. Problem & Goal
Teams plan capacity in a spreadsheet, per release. Releases straddle fiscal-year (FY) halves, KTLO load is guessed, and commit/no-commit decisions are manual.
**Goal:** a Lighthouse page where an engineering manager can answer, for one team and one FY half:
1. How much capacity do we have (dev and QA)?
2. How much is reserved for KTLO, and how much is left for build work?
3. Which ranked work items fit before each release gate (Commit / No Commit, with a reason)?
4. When will each item finish, and which FY half does its effort fall in?

**Non-goals (v1):** cross-team rollup, per-person task scheduling, hiring plans, cost/budget in currency, editing Jira from the page.

## 2. Users
- **Primary:** Engineering Manager / Tech Lead of a team (edits plan).
- **Secondary:** Program / Release manager (reads plan, exports).
- **Admin:** configures team capacity settings via Admin UI.

## 3. Glossary (product-agnostic)
| Term | Meaning |
|---|---|
| FY half | Planning period. FY start month is configurable (e.g., Aug → H1 Aug–Jan, H2 Feb–Jul). |
| Release | A delivery vehicle (Jira fixVersion). Has gates. May span two FY halves. |
| Gates | Ordered dates per release. Default set: `allocationStart` (EC), `commitGate` (CG), `codeComplete` (CC), `ship` (PG). Labels configurable. |
| Dev bandwidth | Dev capacity from `allocationStart` to `codeComplete`. |
| Total bandwidth | Capacity from `allocationStart` to `ship`. |
| QA capacity | QA-role capacity, from `codeComplete` to `ship` (QA work starts after CC). |
| KTLO | Keep-the-lights-on work: CVEs, bugfix, on-call, hotfix, tech debt. |
| Reserve % | Share of capacity held back for KTLO. |
| Build capacity | Capacity − KTLO reserve. |
| T-shirt size | Effort bucket mapped to weeks (configurable table). |

## 4. Domain Model
```
TeamCapacityPlan { teamId, fyHalf, schemaVersion, updatedAt,
  roster: Member[], calendar: Calendar, releases: Release[], items: WorkItem[] }

Member   { id, displayName?, role: RoleKey, allocationPct (0–100), startDate?, endDate?,
           timeOff: DateRange[] }
Calendar { holidays: Date[], teamEvents: DateRange[] }   // e.g., hackathon
Release  { id, name, jiraFixVersion?, gates: { [gateKey]: Date } }
WorkItem { id, source: 'jira'|'manual', jiraKey?, title, kind: 'build'|'ktlo'|'nonProject',
           workstream?, releaseId, priority (int, 1 = highest),
           estimate: { mode: 'tshirt', size } | { mode: 'detailed', buckets: Buckets },
           bufferPct, qaEffortDays?, overrides?: { field: value } }
Buckets  { investigation, design, codingUT, automation, releaseChecklist, bugfix }  // person-days
```
Derived (never stored): `capacity`, `effortDays`, `commitStatus`, `reason`, `projectedFinish`, `fySplit`.

## 5. Calculation Rules (pure functions — single source of truth)
All in `shared/src/domain/capacity/` (no I/O, fully unit-tested).

**5.1 Working days**
`workDays(start, end) = weekdays(start..end) − holidays − teamEvents` (inclusive).

**5.2 Member capacity (person-days)**
`memberCap(m, start, end) = (workDays(clamped to m.start/end) − m.timeOff days) × rolePct[m.role] × m.allocationPct/100`
`rolePct` from config (default SWE 0.80, TL 0.40, QA 0.80).

**5.3 Team bandwidth per release**
- `devBW = Σ memberCap(devRoles, allocationStart, codeComplete)`
- `totalBW = Σ memberCap(devRoles, allocationStart, ship)`
- `qaBW = Σ memberCap(qaRoles, codeComplete, ship)`

**5.4 FY-half capacity & reserve**
- `halfCap = Σ memberCap(all dev roles, halfStart, halfEnd)`
- `ktloReserve = halfCap × reservePct`
- Before a release's `allocationStart`, all capacity counts as KTLO/unallocated (no project staffing).
- `buildCap = halfCap − ktloReserve − Σ effort(kind = nonProject)`
- History hint (read-only): KTLO items closed in the previous FY ÷ 2 × avg effort → shown as "suggested reserve %". It is never applied automatically.

**5.5 Effort**
- T-shirt: `effortDays = tshirtWeeks[size].mid × 5 × (1 + bufferPct)`
- Detailed: `effortDays = Σ buckets × (1 + bufferPct)`
- `qaEffortDays` is separate and only counts against `qaBW`.

**5.6 Commit status (per release, items sorted by priority)**
Walk items in priority order with a cumulative sum `cum += effortDays`:
1. `kind = nonProject` → **Commit – Non-Project**
2. `projectedFinish > codeComplete` → **No Commit – Code Complete After**
3. `cum > devBW` → **No Commit – Exceeds Bandwidth**
4. Item's QA cumulative > qaBW → **No Commit – Exceeds QA Bandwidth**
5. else → **Commit**

A No-Commit item does not consume bandwidth (`cum` rolls back), so lower items can still fit.

**5.7 Projected finish & FY split**
- Daily team dev capacity `d(t)` = Σ member daily cap on date t.
- Committed items fill capacity in priority order from `allocationStart`. An item's finish date is the day its cumulative effort is covered.
- `fySplit` = the item's effort-days that fall in each FY half (by consumed days).
- QA effort is scheduled from `codeComplete` and may spill into the next half. Show the spill explicitly.

**5.8 Actuals (Jira done rules, configurable)**
- Dev-done: status in `doneRules.dev` (default: `Closed`; for types `Bug`, `Improvement`: `Resolved`).
- QA-done: status in `doneRules.qa` (default: `Closed` for `Bug`, `Improvement`, `Test`, `Test Plan`).
- Remaining effort = effortDays × (1 − done child ratio). If an item has no children, it is all-or-nothing by its own status.

## 6. Configuration (Admin UI only)
New optional section `teamBoardConfig.capacity`, edited in **TeamForm**, read via **productService / teamConfig loader**. Missing fields → defaults or `[]`, never throw, never fall back to any product's values.

| Field | Type | Default |
|---|---|---|
| `enabled` | bool | false |
| `fyStartMonth` | 1–12 | 8 |
| `roles` | `[{key, label, pct, kind:'dev'|'qa'|'lead'}]` | SWE .8 dev, TL .4 dev, QA .8 qa |
| `tshirt` | `[{size, minWeeks, maxWeeks}]` | XS 0–1, S 1–3, M 3–5, L 5–8, XL 8–13, XXL 13–26, XXXL 26–52 |
| `gates` | `[{key, label}]` ordered | allocationStart, commitGate, codeComplete, ship |
| `reservePct` | 0–100 | 20 |
| `demandJql` | string | `''` (manual only) |
| `fields` | `{size, priority, workstream, qaEffort}` Jira field ids | `{}` |
| `ktloJql` | string | `''` |
| `doneRules` | `{dev:[{types?, statuses}], qa:[…]}` | as 5.8 |
| `workstreams` | string[] | `[]` |

## 7. Storage (runtime, outside repo)
- Root: `process.env.CAPACITY_DATA_DIR` → default `server/data/capacity/` (gitignored, excluded from deploy).
- File: `<teamId>/<fyHalf>.json` (e.g. `team-a/FY27-H2.json`). Atomic write (tmp + rename). `schemaVersion` + migration function.
- Personal names exist **only** here. Nothing about people is stored in the repo, config, fixtures, or logs.
- Jira sync cache: `<teamId>/jira-cache.json` (TTL 15 min).

## 8. Server API (Express, `apps/delivery-ops/server`)
Base: `/api/capacity/:teamId` · all return 404 if flag off or `capacity.enabled` false.

| Method | Path | Purpose |
|---|---|---|
| GET | `/plans` | list FY halves with saved plans |
| GET | `/plans/:fyHalf` | plan + derived calc (capacity, items with status/finish/split) |
| PUT | `/plans/:fyHalf/roster` | replace roster |
| PUT | `/plans/:fyHalf/calendar` | holidays / events |
| PUT | `/plans/:fyHalf/releases` | releases + gates |
| PUT | `/plans/:fyHalf/items` | manual items, priorities, overrides |
| POST | `/plans/:fyHalf/sync` | pull Jira demand (demandJql) + actuals; merge with overrides |
| POST | `/plans/:fyHalf/copy-from/:otherHalf` | clone roster/releases into a new half |
| GET | `/plans/:fyHalf/export.csv` | flat export |

Service layer: `capacityService` (orchestration), `capacityStore` (file I/O), `capacityJiraSync` (uses shared Jira v2 connector). Validation via existing schema lib. No calc logic in routes.

## 9. UI (`client/src/pages/capacity-planning/`)
Header: team selector (from existing team context) · FY-half selector · Sync from Jira · Export.

| Tab | Content | Actions |
|---|---|---|
| **Overview** | KPI tiles: Half capacity, KTLO reserve (+ suggested %), Build capacity, Committed effort, Headroom. Stacked bar: capacity vs committed vs no-commit per release. Gate timeline across the half. | — |
| **Roster** | Table: member, role, alloc %, start/end, time-off days, capacity per release window. | add/edit/remove, bulk time-off |
| **Releases** | Releases with gate dates; devBW / totalBW / qaBW per release. | add/edit gates |
| **Backlog** | Ranked items: priority, key, title, kind, workstream, size or buckets, buffer, effort, QA effort, status badge + reason, projected finish, FY split. Filters by release/status/kind. | drag to reprioritize, edit estimate, override, add manual item |
| **Timeline** | Gantt-style: items as bars vs gate lines; QA bars after CC; half boundary shaded. | hover details |

States: empty (no roster → guided setup), loading, Jira error (show cached + banner), stale cache badge.
Every number shows its formula breakdown in a tooltip (traceable to section 5).

## 10. Feature Flag & Navigation
- Flag: `FEATURE_CAPACITY_PLANNING` (env, server) exposed via existing feature-flag endpoint. Sidebar entry hidden when off.
- Route: `/capacity-planning`. apps/bin-packing is untouched in v1. Its sizing/schedule logic is reviewed for reuse in increment 1 and retired later (separate decision).

## 11. Guardrails
- `npm run check:hardcoding` passes (no product/team literals; test fixtures use `team-a`, `Release A`).
- `npm run check:compile` passes; tests do not exceed baseline failures (7 suites / 49 tests).
- No new packages without approval. No writes inside the repo at runtime.
- No personal names in repo, fixtures, logs, or commit messages.

## 12. Build Increments (each = 1 OpenCode session, commit per step, ≤3 items then /handoff)

**Inc 1 — Domain calc library**
- `shared/src/domain/capacity/{workDays,capacity,effort,commit,schedule,fySplit}.js` + index.
- Golden tests: ≥3 cases transcribed (anonymized) from the reference workbook. Results match the sheet within ±0.5 person-days.
- AC: 100% branch coverage on commit rules 5.6; no I/O imports.

**Inc 2 — Store + API (manual data only)**
- `capacityStore`, `capacityService`, routes in section 8 except `/sync`. Flag-gated.
- AC: round-trip tests (PUT → GET returns derived calc); atomic write test; 404 when flag off; data dir from env.

**Inc 3 — Admin UI config**
- `teamBoardConfig.capacity` fields in TeamForm with defaults; loader returns defaults/[] for missing values.
- AC: loader unit tests for missing/partial config; check:hardcoding clean.

**Inc 4 — Page shell + Roster + Releases + Overview**
- React page, sidebar entry (flagged), tabs Roster/Releases/Overview against the API.
- AC: empty-state setup flow works; Overview tiles match API numbers; component tests for tiles.

**Inc 5 — Backlog + Jira sync**
- `/sync` via shared Jira connector using `demandJql` + `fields`; override merge (manual edits win); drag-reorder priority.
- AC: sync is idempotent; overrides survive re-sync; commit badges and reasons match the calc lib.

**Inc 6 — Timeline + FY split + QA spill**
- Timeline tab; FY split column; spill indicator.
- AC: item crossing the half boundary shows correct split; QA bars start at codeComplete.

**Inc 7 — Actuals + KTLO history hint + export**
- Done rules (5.8), remaining effort, suggested reserve % from `ktloJql`, CSV export.
- AC: Bug/Improvement counted dev-done at Resolved; suggested % shown but not applied automatically.

## 13. Assumptions (confirm or correct)
- A1. Commit status uses **cumulative** effort by priority (5.6), not each item vs the full bandwidth.
- A2. T-shirt effort uses the **mid-point** of the week range.
- A3. Dev bandwidth uses CC; QA uses CC→PG; "total bandwidth" is shown for information only.
- A4. Reserve % is per team (Admin UI), with a history-based suggestion.
- A5. Allocation is per member with alloc %, but names are optional (role-only rows allowed).
- A6. One plan file per team per FY half; a release spanning two halves is planned in the half where `allocationStart` falls, and its effort is split for reporting.

## 14. Open Questions
- Q1. Gate names: confirm what EC and PG stand for at your company (labels are config, so this only affects defaults/docs).
- Q2. Should No-Commit items still appear on the Timeline (greyed) or be hidden?
- Q3. Is a "scenario" (what-if copy of a plan) needed before v1 ships?
- Q4. Retire apps/bin-packing after Inc 6, or keep it?
