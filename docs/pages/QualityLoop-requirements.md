# Quality Loop — Requirements

**Route**: `/release-quality` (canonical) + aliases `/quality-loop`, `/engineering-release-quality` → `App.js:97-98` redirect  
**Component**: `QualityLoopPage` (`apps/delivery-ops/client/src/components/QualityLoop/QualityLoopPage.js` + `QualityLoopPage.jsx` stub)  
**Permission**: `kpi_view` (same gate as KPIs / CFD-CFI / OnCalls — `checkKpiViewAuthorization` + `validateJiraTokenMiddleware`)  
**Audience**: `vp` (primary — SVP 10-second full circle), `director`, `tpm`, `rm`, `portfolio_mgr`  
**Mode**: **read-only** + manual Salesforce override + Confluence publish (publish is any authenticated user — no extra role gate)

**Config SoT:** `apps/delivery-ops/server/config/qualityLoopConfig.json` (lock: plan approval locks thresholds — `monitoringBandPct`, targets)  
**JQL SoT:** `shared/src/services/periodJql.ts` (mirrored as `apps/delivery-ops/server/utils/qualityLoopPeriod.js`)  
**Status SoT:** `shared/src/services/targetStatus.ts` (mirrored as `apps/delivery-ops/server/utils/qualityLoopTarget.js`)

---

## Purpose

The Quality Loop closes the circle from **shipped releases → field → OnCall → became CFD/CFI → critical → back in product**. A VP/SVP must answer in one skim (≤10 seconds):

> *Did what we shipped come back from customers, how much turned into real defects, and did we close the loop?*

Existing surfaces (Project Status, CFD/CFI, OnCalls, System-Test Scale, Deferred Insights) show slices. Quality Loop is the only page that **stitches them into one left-to-right timeline with a single period control and a narrative storyLine**. Product-agnostic per D1 — NDB is one tenant; tenant strings live in `kpiConfig` + `teamBoardConfig` + `qualityLoopConfig.products`.

```
Shipped · Field cases · OnCall+TH · Became CFD/CFI · Critical · Back in product   →   closes circle
  (GA+QI)  (Salesforce+linked)  (in/resolved/open)  (conversion%)  (Top share)  (fixVersion released + outstanding + median days)
                ↕ affectedVersion cohorts reconnect the end to the start
```

---

## Audiences

| Audience | Use |
|----------|-----|
| **VP / SVP** (primary) | 10-second skim: storyLine sentence + 6-stage dots + period trend / burndown + Confluence one-click publish. No JQL on page, no drill. |
| **Director / Portfolio Manager** | Period compare (month / quarter / year / Overall), release cohort cards (leaked vs fixed), scorecard status dots vs targets |
| **TPM / RM** | Release drill-down (3 ways in), cohort `affectedVersion` isolation, `fixVersion` split, `linkedIssuesOf` trace, Open-in-JIRA proof links |
| **Team Lead / IC / QA** | Exact counts, what counts as done, median days,Outstanding list |

---

## The 6 Loop Stages (clockwise)

Stages are ordered `stages[].order 1..6` from `qualityLoopConfig.json:stages`. Each stage renders as one hero card with **value + target vs status dot + subline breakdown**. Status dots use theme tokens + config colors (no custom hex per page).

| # | ID | Label (config) | What it shows | Source / reuse | Target example (August) | Subline |
|---|----|----------------|---------------|----------------|-------------------------|---------|
| 1 | `shipped` | **Shipped** | Releases whose **GA date** falls in the period (`releaseVersionsEmailConfig.json:releaseGateDates[*].ga*`). Count + each GA's Quality Index via `tcmsService` (TCMS `fetchMilestoneMetrics` → QI %); if TCMS missing, qi = null / UI shows `—`. | `loadReleases()` scans `releaseGateDates` for last solid `ga*` date else last GA; `released` flag filters Overall; period start/end inclusive compare on `gaDate` (`YYYY-MM-DD`) | no target → `track_trend` | `QI {qi}% · GA {gaDate}` · `GA NDB-2.11, NDB-2.11.1` |
| 2 | `field` | **Field cases** | Customers opening support cases. Two layers: **(a)** manual month-end Salesforce count (typed by TPM/RM, persisted in `qualityLoopStore` `YYYY-MM: {value,note,updatedBy,updatedAt}`) and **(b)** linked-case proxy = sum of `Number of Salesforce Cases` field on CFD/CFI **created** in period (`kpiConfig` CFD/CFI union). Salesforce iframe is **fallback display** when Salesforce URL/dashboard reachable; manual value is authoritative for status vs target. | `qualityLoopStore.getManual(monthKey)`; if null, falls back to `jqlForPeriodCreated(cfdCfiUnion, win)` count; `breakdown: {linkedCases, manualValue, salesforceUrl}` | `{value:85, operator:"<"}` — August 102 vs <85 = **Monitoring** (20% over, within 25% band) | `Linked to defects: {linkedCases}` |
| 3 | `oncall_th` | **OnCall + Tech Help** | **Field tickets that entered support triage.** Three numbers: **In** (created in period), **Resolved** in period, **Open at period end**. Uses **same scope as `oncallDashboardV2`** — `kpiConfig` `OnCalls` baseQuery (`resolveOncallConfig` → `baseJql(cfg)`) + `techHelpProjects` (`['TH','TechHelp']` from config stage) intersected with `team.baseFilter`. In release scope the base is further narrowed via `linkedIssuesOf(cohort)` (see JQL §). | `jqlForPeriodOpenAtEnd(base, win)` for open; `jqlForPeriodCreated` for In; `jqlForPeriodResolved` for Resolved; `breakdown: {open, created, resolved}`; status on `open` vs target | `{value:15, operator:"<"}` | `Created {created} · Resolved {resolved} · Open {open}` |
| 4 | `became_cfd_cfi` | **Became CFD/CFI** | **Which OnCalls escalated into real engineering defects/improvements.** Count of CFD/CFI (union of all 4 CFD/CFI KPIs) **created** in window that are linked from OnCalls in the same window. Reuses `oncallEscalationService` pattern: `linkedIntoJql(oncallCreated, cfdCfiUnion)` (`issueFunction in linkedIssuesOf("…")`). In release scope uses `jqlLeakedByRelease(cfdCfiUnion, release)` instead (affectedVersion cohort). Conversion rate = `escalated / OnCalls resolved` (`oncall_th.breakdown.resolved`) ×100. | `jqlForPeriodCreated(oncallBase, win)` → `linkedIntoJql(…, cfdCfiUnion)`; count; `breakdown: {value, conversionRate, oncallResolved}` | no target → `track_trend` | `{value} escalated · {conversionRate}% of resolved` |
| 5 | `critical` | **Critical** | **How many escalations are Top-priority.** Open **Top-CFD + Top-CFI** at period end (`Top-CFD` union `Top-CFI` via `kpiConfig` — see §Which queries reuse kpiConfig). Share narrative = Top share of all CFD/CFI (displayed as count with optional split). Subline splits Top CFD vs Top CFI. | `jqlForPeriodOpenAtEnd(topUnion, win)` + separate counts for `Top-CFD` and `Top-CFI`; `breakdown: {topCfd, topCfi, value}` | `{value:20, operator:"<"}` | `Top CFD {topCfd} · Top CFI {topCfi}` |
| 6 | `back_in_product` | **Back in product** | **Closing the circle:** CFD/CFI from the period that are now **resolved with `fixVersion in releasedVersions(projectKey)`** (what counts as done — see below). Also **Outstanding** (resolutiondate EMPTY at PE) + **median create→ship days** for cohort. By-fix-release split `fixedIn[]` in release scope. | `jqlFixShipped(cfdCfiUnion, PE, projectKey)` (`resolutiondate <= PE AND fixVersion in releasedVersions(ERA)`) vs `jqlOpenAtEnd(cfdCfiUnion, PE)` (`created <= PE AND (resolutiondate EMPTY OR >PE)`); in release scope `jqlLeakedByRelease` + `fixVersion in releasedVersions` + `resolutiondate is not EMPTY` + per-fix `jqlCohortFixedIn`; `breakdown: {fixedShipped, outstanding, medianDays}` | no target → `track_trend` | `{fixedShipped} shipped · {outstanding} outstanding · median {medianDays}d` |

Closing the loop: stages 1 and 6 are joined by **`affectedVersion` cohorts** — stage 1 releases become `affectedVersion` values on CFD/CFI created in/after that GA; stage 6 `leakedByRelease` groups (`affectedVersion = "NDB-2.10"`) re-project defects back onto the release they escaped from; cohort burn-down then shows leak→fix over months.

---

## Release Drill-Down — 3 Ways In, 1 Scope Parameter

The page has a **release drill-down** that isolates a single NDB release cohort.

| Way in | Control | Where |
|--------|---------|-------|
| **Cohort card** | Click a release card (bottom strip — last 12–20 GA releases from `loadReleases()`) | `releases[]` rendered as fixed-height cards: `{release, gaDate, qi, leaked, fixedShipped, fixedIn[]}` |
| **Picker** | Release dropdown (sibling to period filter) | Filters releases loaded from `releaseVersionsEmailConfig.json` / `loadReleases()` |
| **GA marker** | Click a **GA marker** diamond on the trend sparkline (month → year trend shows GA dots per `gaMarkers[]`) | `gaMarkers: [{release, month}]` — month string `YYYY-MM` maps to trend x-axis; markers are rendered above the line |

All three set the same query param: **`?release=NDB-2.10`** (canonical — must match a key in `releaseGateDates`). Selecting a release **re-scopes**:

| Area | Before (no `release=`) | After (`release=NDB-2.10`) |
|------|------------------------|-----------------------------|
| **storyLine** | Period narrative (`"Aug 2026: 2 releases shipped at 95% QI. Customers opened 102 cases …"`) | Release narrative (`"NDB-2.10 shipped at 95% QI on 2026-05-14. 18 issues leaked … are fixed and shipped in NDB-2.10.2, NDB-2.11; 3 still open, 1 critical."`) — uses `stages[].breakdown` + `releases[]` + `back_in_product.fixedIn[]` |
| **6-stage loop** | Period window JQL (`created >= PS AND created <= PE`, `openAtEnd(PE)`) | **Cohort JQL** (`affectedVersion = "NDB-2.10"` + period fence where applicable). Field linkedCases uses `jqlLeakedByRelease`; OnCall/TH uses `jqlLinkedToCohort(oncallBase, cfdCfiUnion, release)`; Became uses `jqlLeakedByRelease`; Critical uses `jqlLeakedByRelease(topUnion, release)`; Back-in-product uses `jqlLeakedByRelease + fixVersion in releasedVersions + resolutiondate is not EMPTY` |
| **Trend → Burndown** | `trend[]` — month buckets `[{month, cameIn, fixedShipped, outstanding}]` — line/bar chart: Came in vs Fixed vs Outstanding; `gaMarkers[]` overlay | `burndown[]` — **from GA month to PE**: `[{month, leaked, fixedShipped, open}]` where `open` is **running** `prevOpen + leaked - fixedShipped` (clamped ≥0), using `jqlCohortCreatedInMonth` / `jqlCohortResolvedInMonth` per month slice |
| **`fixedIn` split** | Not shown (period has no single cohort) | `fixedIn: [{fixRelease, gaDate, count, jql, jiraUrl}]` — per fix release that shipped **after** the GA date; rendered as fixed-bar under Back-in-product |
| **Scorecard** | **Stays month-level** — shows `PE` month card (`scorecard[]` — 9 rows) regardless of release scope. Title is month label. Design intent: scorecard is always the **month-end snapshot**; drill-down is loop+burndown only. | Same — scorecard still shows the `window.end` month (e.g. Aug 2026) even when loop is `release=NDB-2.10`. No per-release scorecard. |

Clearing the release (× on picker, or clicking outside, or removing `release=` from URL) restores period scope.

---

## Period Filter

| Param | `period=` | `value=` | Window (`resolvePeriodWindow`) | UI control |
|-------|-----------|----------|-------------------------------|------------|
| **Overall** (default) | `overall` | omitted (must be null; sending value is 400) | `{start:null, end: today ISO (PE), label:"Overall"}` — JQL uses **only `PE`** (`created <= PE`, `resolutiondate <= PE`) — no PS | Segmented control leftmost, highlighted by default on first load |
| **Month** | `month` | `YYYY-MM` e.g. `2026-08` | `{start:"YYYY-MM-01", end: last day of month, label:"Aug 2026"}` | Month picker (calendar month dropdown) |
| **Quarter** | `quarter` | `FY{yy}-Q{n}` e.g. `FY27-Q2` | FY label → **FY ending year → starting year** (`fyEnding-1`) → `nutanixQuarters.getQuarterRange(startingYear, Qn)` → `{startDate, endDate}` + label `"FY27 Q2"` (see data-layer Period mapping) | Quarter picker (FY + Q dropdown) |
| **Year** | `year` | `FY{yy}` e.g. `FY27` | Same FY map → `Q1(start) .. Q4(end)` → `{start: Aug 01 of startingYear, end: Jul 31 of startingYear+1, label:"FY27"}` | Year picker |

Period filter lives next to the release picker, above the hero. Changing period re-fetches `GET /api/quality-loop?period=&value=&release=`. `Overall` is the initial state when no query is present.

---

## What Counts as Done

> **Done = `resolutiondate` is set AND `fixVersion in releasedVersions(projectKey)`**

This is the **back-in-product** predicate and the **scorecard** predicate for shipped fixes. It mirrors existing pages (Deferred Insights, Release Outstanding) where "fixed elsewhere" also means `fixVersion` in a released version. Details:

- `releasedVersions(ERA)` is a JIRA JQL function scoped by `projectKey` from `teamBoardConfig[productId].projectKey` (fallback `ERA`). Only versions with `released=true` in that project's `versions` API count.
- `fixVersion in releasedVersions(...)` is an **OR within the fixVersion set** — a ticket fixed in `NDB-2.10.2, NDB-2.11` satisfies any released fixVersion.
- `resolutiondate is not EMPTY` (or `resolutiondate <= PE` fence) prevents counting tickets with a future-target fixVersion that are not yet resolved.
- **Not done** = `resolutiondate is EMPTY` OR `fixVersion` is empty OR `fixVersion` only in unreleased versions (Outstanding at PE = `resolutiondate is EMPTY` with `created <= PE` for that cohort).

This rule is reused in:
- Stage 6 `jqlFixShipped: "(base) AND resolutiondate <= PE AND fixVersion in releasedVersions(ERA)"`
- Release cohort `jqlLeakedByRelease + " AND fixVersion in releasedVersions(ERA) AND resolutiondate is not EMPTY"`
- `jqlCohortFixedIn: "(base) AND affectedVersion = R AND fixVersion = FR AND resolutiondate is not EMPTY"`

---

## Which Queries Reuse kpiConfig

No new JQL base queries are introduced. Every CFD/CFI/OnCall base is **derived from `kpiConfig` via `teamConfig.getKpisForTeam` + `loadKpiConfigSync`**, then optionally intersected with `teamBoardConfig.baseFilter` (`getTeamBaseFilter(teamId)`). This is D1 product-agnostic — NDB-specific project/issueType strings live only in KPI rows.

| Metric | kpiConfig KPI name(s) (`kpi.name`) | How used |
|--------|--------------------------------------|----------|
| **Top share / Critical / Field linked / Outstanding / FixedShipped** | `Top-CFD`, `Non-Top-CFD`, `Top-CFI`, `Non-Top-CFI` (union = CFD/CFI all) | `buildCfdCfiUnionBase(teamId)` = `(Top-CFD) OR (Non-Top-CFD) OR (Top-CFI) OR (Non-Top-CFI)` — each scoped `→ (teamFilter) AND (kpi.baseQuery)` when teamFilter exists |
| **Critical split** | `Top-CFD` + `Top-CFI` (union for Top total; each counted separately for subline) | `buildTopUnionBase(teamId)` = `(Top-CFD) OR (Top-CFI)` → `jqlForPeriodOpenAtEnd(topUnion, win)`; `topCfd` / `topCfi` separate counts for subline |
| **OnCall + TH in/resolved/open** | `OnCalls` | `getOncallBase(teamId)` = `oncallConfigResolve.resolveRuntimeConfig(teamId) → baseJql(cfg)` (+ `baseFilter` already applied inside that resolver); fallback to `getTeamScopedKpiBase(teamId, "OnCalls")` then `project = ONCALL` |
| **TH project scope** | TH projects from `qualityLoopConfig.stages[oncall_th].techHelpProjects` (`["TH","TechHelp"]`) | `getTechHelpBase(teamId)` = `project in (TH, TechHelp) AND (baseFilter)` |

Every base is wrapped via `wrapBase(base)` before composing JQL date/field clauses so existing `kpiConfig` parens are preserved. JQL builders **never edit `kpiConfig.baseQuery`** — they only append `AND created >= …` / `resolutiondate <= …` / `affectedVersion = …` per `periodJql.ts`.

---

## Salesforce — Iframe Fallback + Manual Month-End Value

- **Iframe:** `qualityLoopConfig.salesforceDashboardUrl = "https://nutanix.lightning.force.com/lightning/r/Dashboard/01Z7V000001SOGxUAO/view"`. The page renders an `<iframe src="{salesforceUrl}">` panel (lazy-loaded, sandboxed) for teams that have Salesforce dashboard access. If the iframe fails to load (CSP / auth), the fallback is a **link** `Open Salesforce dashboard ↗` + the manual count.
- **Manual:** `PUT /api/quality-loop/manual/:month` with body `{value:number, highlight?:string, note?:string}` persists to `apps/delivery-ops/server/data/quality-loop.json` (`{manuals:{YYYY-MM:{value,note,updatedBy,updatedAt}}, highlights:{YYYY-MM:string}}`) via `qualityLoopStore`. The month **Field cases** hero and **Scorecard Support Cases** row use `getManual(monthKey)` to **override** the linked-case proxy count when present; if no manual, the JQL-linked count is shown. Manual is month-scoped — `scorecardMonthKey = window.end.slice(0,7)` — so Overall/quarter/year scorecards still show the `PE` month's manual.

---

## Reuse Existing Services

Quality Loop is **orchestration only** — no new JQL language, no new status engine.

| Reused | Where / How |
|--------|-------------|
| `tcmsService` | Stage 1 QI: `fetchMilestoneMetrics` / `enrichItemWithQuality` shape for release milestone QI; best-effort, never blocks page load |
| `oncallDashboardV2` scope (`oncallConfigResolve.resolveRuntimeConfig` + `baseJql(cfg)`) + `oncallGapService` | Stage 3 OnCall+TH open/created/resolved scope; TECH: `oncallConfig.techHelpProjects` → TH union |
| `oncallEscalationService` (`linkedIntoJql`) | Stage 4 Became conversion: `oncallCreated AND issueFunction in linkedIssuesOf("cfdCfiUnion")` → linked count → rate |
| `nutanixQuarters` (`getQuarterRange`) | Period quarter/year → date window (see Period Filter) — same Nutanix FY definition used by Sprint Report and KPI Pulse |
| `jiraClient.getJira(token)` + `jira.searchCount` / `searchPages` | All counts and future median-days enrichment (median `resolutiondate - created` per stage-6 batch) |
| `releaseVersionsEmailConfig.json` (releaseGateDates GA map) | Stage 1 GA enumeration + release cohort enumeration + GA markers mapping (`gaDate.slice(0,7) → month`) |
| `teamBoardConfig.json` (projectKey, baseFilter) | `projectKey` for `releasedVersions(projectKey)`; `baseFilter` for team scoping on every kpiConfig base |

No connector is bypassed — all JIRA goes through `jiraClient` with the caller's PAT (`Authorization: Bearer …` per D40).

---

## Confluence Publish

| Field | Value |
|-------|-------|
| Base URL | `qualityLoopConfig.confluence.baseUrl = "https://confluence.eng.nutanix.com:8443"` (env `CONFLUENCE_BASE_URL` overrides `loadEnv().confluenceBaseUrl`) |
| Space | `NE` |
| Parent page | **ID `586783938`**, title `"NDB - Support Metrics"` (`parentPageId`, `parentTitle` in config) |
| Publishable periods | `["month","quarter"]` only — `GET /api/quality-loop/preview` and `POST /api/quality-loop/publish` return 400 for `overall`/`year` and for `release=` scope |
| Title pattern — month | **`Monthly Update - {Month YYYY}`** e.g. `Monthly Update - August 2026` — `new Date(PS).toLocaleString("en-US",{month:"long"}) + " " + YYYY` via `titleForPeriod()` |
| Title pattern — quarter | **`Quarterly Update - {FY Qn}`** e.g. `Quarterly Update - FY27 Q2` — `value.replace("FY","FY ")` → `FY 27-Q2` normalised via `titlePatterns.quarter` |
| Credentials | `CONFLUENCE_PAT` env or caller PAT (`process.env.CONFLUENCE_PAT || token`); `loadEnv({requirePat:false})` + `ConfluenceConnector(env)` |
| Behaviour | **Create-or-update**: `confluence.findChildByTitle(parentPageId, title)` → if exists `confluence.getPage(id)` → `confluence.updatePage({pageId, title, bodyStorage, expectedVersion: cur.version})` else `confluence.createPage({spaceKey, parentId, title, bodyStorage})`; storage XHTML built by `buildConfluenceStorage(data)` (stages table + scorecard table + status color chips from `confluence.colors`, window dates, optional `data.highlights`). Returns `{pageId, title, url: baseUrl + "/pages/viewpage.action?pageId=…", updated}` |

Publish is triggered from the page footer button: **Preview** (`GET /api/quality-loop/preview` → shows title + storage HTML) then **Publish** (`POST /api/quality-loop/publish`); requires authenticated session (`validateJiraTokenMiddleware` — same as read). No separate publishing permission — any `allowedUsers` member can publish.

---

## UX Rules

| Rule | Spec |
|------|------|
| **Container width** | **`1400px` max** (`maxWidth: 1400, margin: 0 auto, padding: 24`) — matches Delivery-Ops pages (CfdCfi / Oncalls) |
| **Hero** | **280 px tall** narrative + metric band: storyLine card (padded prose, background `var(--bg-subtle)`/`#f4f5f7` in MVP) sits **above** the 6-stage grid; the hero is not the stages — it's the single-sentence answer the SVP reads before scanning the loop |
| **Theme tokens** | No hardcoded colors except status dots. Use CSS tokens: `--bg`, `--bg-subtle`, `--border`, `--text`, `--text-muted`, `--radius`, `--shadow`. Status dots/chips use `qualityLoopConfig.statusColors / confluence.colors`: `healthy #79f2c0`, `monitoring #ffe380`, `off_track #ff8b8b`/`#ff5630`, `track_trend #dfe1e6`. Labels via `statusLabels` |
| **Status dots** | Every stage card + scorecard row shows a **dot** (or pill) = `getTargetStatus(value, target, monitoringBandPct)` output: `healthy` (green) · `monitoring` (amber) · `off_track` (red) · `track_trend` (grey). The dot is the only RAG on the hero row (no background washes) |
| **No JQL on page** | **Never render raw JQL strings** on the page. Each stage/scorecard row exposes **count → Open in JIRA** (`jiraUrl = jiraBaseUrl + "/issues/?jql=" + encodeURIComponent(jql)`). The API still returns `jql` + `jiraUrl` for the proof link; the client must render only the link, not the string. This matches the SVP audience (VP never debugs JQL, TPM clicks the link). |
| **Metric-click dual-action** | (If drill is added later) count → in-app drawer; Open in JIRA → exact JQL — same as every portfolio page. In current read-only MVP, only the JIRA link is required. |

Additional UI: Period segment + release picker sticky below header; trend/burndown chart (trend = Came in vs Fixed vs Outstanding by month; burndown = Leaked / FixedShipped / open running from GA) with GA diamonds; release cohort cards horizontal scroll; scorecard table (9 rows, month-level); Salesforce iframe panel; footer highlight + Confluence preview/publish.

---

## User Stories

| ID | Story |
|----|-------|
| QL-01 | As an SVP, I open `/quality-loop` (default `Overall`) and read a **single sentence storyLine** + 6 stage cards with status dots and instantly know whether the loop is closing. I never see raw JQL. |
| QL-02 | As a VP, I change the **period filter** (Overall / Month / Quarter / Year) and the storyLine, 6 stages, trend/sparkline, cohort cards, and scorecard all re-scope via one API call; Overall uses `PE=today` only (no PS). |
| QL-03 | As a TPM, I drill into a release **3 ways** — card click, release picker, or GA marker on the trend — and the URL gains `release=NDB-2.10`; the loop becomes a cohort view, the trend becomes a burndown from GA, and the fixedIn bar splits by fix release; **scorecard stays month-level**. Clearing `release=` restores period scope. |
| QL-04 | As a TPM, I see the **Shipped** stage: which GA releases shipped in the period and their QI from TCMS (or `—` if TCMS missing) — so I can connect quality of release to field volume. |
| QL-05 | As a TPM, I see **Field cases**: the Salesforce month-end manual count (if set) vs linked-case proxy (`Number of Salesforce Cases` on CFD/CFI created in period) with iframe fallback link. |
| QL-06 | As an RM, I see **OnCall+TH** in / resolved / open (same scope as `oncallDashboardV2`) and can verify the 3 numbers reconcile against period window. |
| QL-07 | As a portfolio manager, I see **Became CFD/CFI** escalated count + conversion rate (`escalated / OnCalls resolved`) so I know leakage into engineering. |
| QL-08 | As a portfolio manager, I see **Critical** Top-CFD + Top-CFI open at PE with split (Top CFD vs Top CFI) and status vs target <20 (<10 etc) — so I know senior-attention load. |
| QL-09 | As a director, I see **Back in product** — fixedShipped vs outstanding vs median days, plus `fixedIn` bar per fix release in cohort scope — so I know closure velocity. |
| QL-10 | As a TPM, every stage and scorecard row has an **Open in JIRA** link whose JQL returns the same count (±1 for timing); no raw JQL is displayed on page. |
| QL-11 | As a TPM, after month-end I **`PUT /api/quality-loop/manual/2026-08 {value:102}`** and the Field stage + Support Cases row flip to that manual count with updated status (e.g. 102 vs <85 → Monitoring) — and a highlight note can be attached. Future months require `allowPartial=1`. |
| QL-12 | As any authenticated user I **Preview** (`GET /api/quality-loop/preview?period=month&value=2026-08`) then **Publish** (`POST /api/quality-loop/publish?period=month&value=2026-08`) a Confluence page `Monthly Update - August 2026` under `NE` parent `586783938` (or `Quarterly Update - FY27 Q2` for quarters); publishing is blocked in release scope and for `Overall`/`Year`. |
| QL-13 | As a user, I cannot change thresholds in config without plan approval — status band + targets are locked. |

---

## UI Behaviour (target)

```
Header (title Quality Loop · window label · period segment Overall|Month|Quarter|Year · release picker · as-of · Pull)
Hero (280px: storyLine paragraph on --bg-subtle · 6-stage loop grid left→right with status dots · no JQL text)
Trend/Burndown (trend= period line Came-in/Fixed/Outstanding + GA diamonds → click = drill; release= burndown from GA month)
Releases (cohort cards horizontal: {release, gaDate, qi, leaked, fixedShipped, fixedIn} · click → ?release=)
Scorecard (month-level table 9 rows: Support Cases · Tech Help · OnCall · Total Unresolved CFDs · Top CFDs · Total CFIs · Top CFIs · Last Release QI · Field Escalations — each: metric | status dot | value→JIRA | target | breakdown)
Salesforce panel (iframe salesforceDashboardUrl + manual fallback link · month-end manual editor)
Confluence footer (Highlights textarea · Preview → storage HTML · Publish → NE page create-or-update, link shown)
```

- **Status dots** `healthy`/`monitoring`/`off_track`/`track_trend` only — no RAG background washes on hero cards.
- **No JQL on page** — the API `jql` field is never rendered, only `jiraUrl` links (the shell debug line `API: …` may stay for now but the hero/scorecard never show JQL).
- **Metric-click dual-action** (future drawer) — all counts → in-app drawer; Open in JIRA → exact JQL (same as CfdCfi/Oncalls). MVP MVP still needs `jiraUrl` correctness.
- **Empty / error:** no GA in window → `Shipped 0 · No GA in window · track_trend`; no manual + no linked → `Field 0`; OnCall/TH with no base → 0 with jql null but rest of page loads (all counts via `safeCount` — soft-fail per stage).

---

## Permissions

- **View / refresh / manual write**: `validateJiraTokenMiddleware` only (JIRA token required) — same as other KPI-team pages; `teamId` derived from `period`+`productId` → `getTeamById(teamId).projectKey` else `ERA`. No extra `requireAuth` on read/manual.
- **Preview / Publish**: same `validateJiraTokenMiddleware` (auth read tuple) — any authenticated `allowedUsers` member may preview/publish; no separate Confluence permission check (token is reused as `CONFLUENCE_PAT` when env var absent). Publish blocked in `release=` scope and for `overall`/`year`.

---

## Edge Cases

| Case | Expected |
|------|----------|
| No GA in window | Shipped 0, subline "No GA in window", `track_trend` grey dot, storyLine says "No GA in window" |
| No manual + no linked proxy | Field 0, `track_trend` unless target triggers, breakdown shows `linkedCases:0` |
| Salesforce iframe blocked | Show `Open Salesforce dashboard ↗` link card instead; counts still valid |
| OnCall base missing (team not in `oncallConfig`/`kpiConfig`) | Stage 3 counts 0, jql null, rest loads — `safeCount` catches |
| Release param unknown | `400 Unknown release "…"` — no partial data |
| Period month/quarter/year without `value=` | `400 period month requires value` |
| Overall with `value=` | `400 Overall does not take value` |
| Invalid period / value format | `400 Invalid month value "…" — expected YYYY-MM` (same for quarter `FYyy-Qn`, year `FYyy`, 12 → invalid) |
| Future month without `allowPartial` | `400 Month YYYY-MM is in the future — use allowPartial=1` (from `isFutureMonth` vs today) |
| Future month with `allowPartial=1` | Allowed — PE is month end even if >today; trend/burndown may be short |
| `releasedVersions(ERA)` empty (no released versions for projectKey) | Back-in-product counts 0 — `safeCount` returns 0, no throw |
| `affectedVersion` with `"` in it | Escaped via `escapeJqlString(release)` (`"` → `\"`) in every cohort builder |
| Very large cohort (thousands) | `safeCount` per stage + trend/burndown loops count sequentially with soft-fail; no payload ticket fetch (counts only) |
| Publish in `release=` scope or `overall`/`year` | `400 Publish is not available in release scope` / `Publishing is available for a month or a quarter.` |

---

## Hardcore Fix — 2026-12-05 (weave-release-quality-hardcore-fix)

| Area | Requirement delta |
|------|-------------------|
| **Canonical route** | `/release-quality` is canonical; `/quality-loop` + `/engineering-release-quality` redirect via `App.js:97-98`; `sidebarNavConfig.js:163` lists Release Quality under Quality / KPIs. Docs + `aiAudit.config.json` still accept alias. |
| **SvpPulse** | New 5-card stats-first beneath old 6-stage view on same page: `Shipped / Field Cases / Became CFD/CFI / Critical Open / Back in Product` via `deriveSvpCards(stages)` pure projection (no new JQL); one expand panel at a time, Esc closes; `ServiceabilityImage` paste `~/Downloads/Serviceability-NDB.png` → `client/public/assets/serviceability-ndb.png` under stats with fallback `Open in Salesforce ↗` + manual `PUT /api/quality-loop/manual/:month`. Old view delete deferred to post-approval `TODO(#post-approval)` — acceptance: both views co-exist, no JQL drift. |
| **Shipped SoT** | Shipped GA via JIRA `GET /rest/api/2/project/{projectKey}/versions` filtered by `products[teamId].releasePrefix` (D1); QI via `tcmsService.fetchReleaseQI(release, teamTcmsCfg)` reused via `sharedQiByRelease` across shipped + releases strip + `last_release_qi`; future GA `gaDate > today` hidden. |
| **CY/FY** | Year picker supports `CY YYYY` (Jan–Dec) and `FYyy` (Aug–Jul); quarter/month cascade maps `FYyy-Qn` → months via `fyEndingToStartingYear`; `getPeriodPills()` drives nav + picker Go; debounce 300ms; `TeamContext productId` respected. |
| **Invariants** | Every count exposes `jql`+`jiraUrl`; product-agnostic via `qualityLoopConfig` + `kpiConfig` + `teamBoardConfig`; audit gated `QUALITY_LOOP_AUDIT_LOG=1` for `oncall_th` 0. |
| **Perf** | `/release-quality` outside `ReleaseDataProvider` (avoids 30s release-dataset fetch); `qualityLoopCache` 300s; `toMonthList` capped at today. |

---

## Acceptance Criteria

- [ ] Route `/release-quality` (canonical, aliases `/quality-loop`, `/engineering-release-quality`) mounts `QualityLoopPage` for any authenticated token; default query is `period=overall` (no value) and returns `Overall` label with `start:null` and `end:today`
- [ ] 6 stages render left→right in order: Shipped (GA+QI), Field (Salesforce+linked), OnCall+TH (in/resolved/open same scope as oncallDashboardV2), Became (conversion%), Critical (Top share split), Back in product (fixVersion released + outstanding + median days) — each with value, target, status dot, breakdown subline, Open in JIRA link; no raw JQL string on page
- [ ] Status dots obey `targetStatus.ts` with `monitoringBandPct 25`: August examples: 102 vs <85 → Monitoring, 87 vs <70 → Monitoring, 120 vs <85 → Off Track, 3 vs <10 → Healthy, null target → Track Trend; verified via `apps/delivery-ops/server/__tests__/qualityLoop.unit.test.js:1`
- [ ] Release drill-down 3 ways in: cohort card click, release picker, GA marker on trend — all set `?release=`; loop becomes cohort (`affectedVersion=…`) + trend becomes burndown from GA-month running open; `fixedIn` split bar appears; clearing release restores period scope
- [ ] Scorecard stays month-level: 9 rows (Support Cases, Tech Help, OnCall, Total Unresolved CFDs, Top CFDs, Total CFIs, Top CFIs, Last Release QI, Field Escalations) at `PE` month; it does **not** re-scope to release
- [ ] Period filter: Overall (no value, no PS), month `YYYY-MM`, quarter `FYyy-Qn`, year `FYyy` via `nutanixQuarters` FY ending→starting year mapping (FY27 → starting 2026 → Q2 = Nov 01 2026–Jan 31 2027; year = Aug 01 2026–Jul 31 2027); labels `Aug 2026`, `FY27 Q2`, `FY27` correct
- [ ] What counts as done: Back-in-product uses `resolutiondate is not EMPTY AND fixVersion in releasedVersions(projectKey)` only; predicate matches spec and JQL strings in `qualityLoopPeriod.js:104` / `periodJql.ts`
- [ ] kpiConfig reuse: only `Top-CFD`/`Non-Top-CFD`/`Top-CFI`/`Non-Top-CFI`/`OnCalls` bases (unioned per metric) + `team.baseFilter`; no invented JIRA `project = ERA AND issuetype = Bug` without config
- [ ] Salesforce iframe fallback+manual: iframe renders when `salesforceDashboardUrl` present; `PUT /api/quality-loop/manual/:month` persists; Field + Support Cases flip to manual when present
- [ ] Reused services: Shipped QI via `tcmsService` (soft-fail), OnCall scope via `oncallDashboardV2` resolver, Became via `oncallEscalationService.linkedIntoJql`, quarters via `nutanixQuarters`
- [ ] Confluence publish: `GET /api/quality-loop/preview` and `POST /api/quality-loop/publish` for month+quarter only; titles `Monthly Update - {Month YYYY}` / `Quarterly Update - {FY Qn}`; space `NE` parent `586783938`; create-or-update via `confluenceConnector.createPage`/`findChildByTitle`
- [ ] UX: container max 1400px, hero 280px storyLine band, theme tokens only, status dots (not washes), no JQL on page
- [ ] Validation: future month without `allowPartial=1` → 400; unknown release → 400; invalid period/value → 400; `Overall` + value → 400
- [ ] Docs and UI language match `qualityLoopConfig.json` lock notice — thresholds only change with user approval
