# Quality Loop — Data Layer

**Route**: `/release-quality` (canonical) + aliases `/quality-loop`, `/engineering-release-quality` (see `App.js:97-98` redirect)  
**Hook**: `useQualityLoop` (client — `GET /api/quality-loop?period=&value=&release=`; `PUT /api/quality-loop/manual/:month`, `GET /api/quality-loop/preview`, `POST /api/quality-loop/publish`)  
**API base**: `GET /api/quality-loop` + `PUT /api/quality-loop/manual/:month` + `GET /api/quality-loop/preview` + `POST /api/quality-loop/publish`  
**Service**: `apps/delivery-ops/server/services/qualityLoopService.js`  
**JQL SoT**: `shared/src/services/periodJql.ts` ↔ `apps/delivery-ops/server/utils/qualityLoopPeriod.js` (CJS shim)  
**Status SoT**: `shared/src/services/targetStatus.ts` ↔ `apps/delivery-ops/server/utils/qualityLoopTarget.js` (CJS shim)

---

## API endpoints called

| Method | Path | Query / Body | When |
|--------|------|--------------|------|
| GET | `/api/quality-loop` | `?period=overall\|month\|quarter\|year&value=YYYY-MM\|FYyy-Qn\|FYyy&release=&productId=&allowPartial=1` | Initial load / period or release change; also chart and scorecard |
| PUT | `/api/quality-loop/manual/:month` | `:month = YYYY-MM`, body `{value:number, highlight?:string, note?:string}` | Month-end manual Support Cases override + optional highlight note |
| GET | `/api/quality-loop/preview` | `?period=month\|quarter&value=&productId=` | Confluence preview (requires `period`+`value`, blocked in `release=` scope) |
| POST | `/api/quality-loop/publish` | `?period=month\|quarter&value=&productId=` (body empty) | Confluence create-or-update (any authenticated user; blocked in `release=` scope and for `overall`/`year`) |
| — | `GET/POST /api/jira/oncalls` (indirect) | — | NOT called — Quality Loop **reuses** `oncallConfigResolve.resolveRuntimeConfig(baseJql)` locally, not the oncalls route |
| — | `POST /api/ai/*` | — | NOT yet — no AI on Quality Loop in this weave (reserved for Loom prompt reuse) |

All reads require `validateJiraTokenMiddleware` (JIRA PAT in `Authorization: Bearer` or `x-jira-token`); publish also requires it (no extra Confluence role).

---

## Server flow — `GET /api/quality-loop`

```
GET /api/quality-loop?period=&value=&release=&allowPartial=&productId=
  → routes/qualityLoop.js:get('/')                         [readAuth: apiLimiter + validateJiraTokenMiddleware]
      validate period ∈ {overall,month,quarter,year}
      require value when period ∈ {month,quarter,year}; reject value when period=overall
      validateJiraTokenMiddleware → extractToken(req) || req.jiraToken else 401

    → qualityLoopService.getQualityLoop({ token, period, value, release, productId, allowPartial })
        loadConfig(): qualityLoopConfig.json (mtime-cached, _locked 2026-12-02)
        teamId = (productId || cfg.defaultProductId || 'ndb').toLowerCase()
        releasesAll = loadReleases(): releaseVersionsEmailConfig.json → {release, gaDate, released} sorted by gaDate (last solid ga* else last ga*)
        win = qualityLoopPeriod.resolvePeriodWindow(period, value, today)  → {period,value,start,end,label}
        future-month guard: win.period==='month' && isFutureMonth(win.value) && !allowPartial → 400 Future month — use allowPartial=1
        validate release if present: releasesAll.some(r=>r.release===release) else 400 Unknown release
        jira = getJira(token)
        band = cfg.monitoringBandPct ?? 25   config.monitoringBandPct drives getTargetStatus

        Bases (all from kpiConfig/teamConfig — no hardcoded base):
          cfdCfiUnion = buildCfdCfiUnionBase(teamId) = Top-CFD∪Non-Top-CFD∪Top-CFI∪Non-Top-CFI
            getTeamScopedKpiBase(teamId, kpiName) = "({teamBaseFilter}) AND ({kpi.baseQuery})" | "({kpi.baseQuery})"
          topUnion    = buildTopUnionBase(teamId)   = Top-CFD ∪ Top-CFI
          oncallBase  = resolveOncallConfig(teamId)→baseJql(cfg) fallback getTeamScopedKpiBase(OnCalls) fallback "project = ONCALL"
          thBase      = "project in (TH, TechHelp)" + baseFilter (from cfg.stages[oncall_th].techHelpProjects)
          oncallThUnion = oncallBase ∪ thBase
          projectKey  = getTeamById(teamId)?.projectKey || 'ERA'   for releasedVersions(projectKey)

        — Stages (computed sequentially with safeCount; soft-fail per query returns 0):

        1 Shipped (shipped): gaInWindow = Overall? releasesAll.filter(released) : releasesAll.filter(gaDate ∈ [PS,PE]); release= → single release only
           qi via tcmsService best-effort (null if missing); value=gaInWindow.length; breakdown={gaCount,value,releases:[{release,gaDate,qi}], qi}

        2 Field (field): manual = qualityLoopStore.getManual(monthKey) if month window; linkedCount = safeCount(jqlForPeriodCreated(cfdCfiUnion, win or release-scoped leakedByRelease+fence));
           value = manual?.value ?? linkedCount; target stageCfg.target ({value:85, operator:"<"}); status=computeStatus(value,target,band)
           jql = leakedByRelease+ fence when release= else jqlForPeriodCreated(cfdCfiUnion, win); breakdown={linkedCases:linkedCount, manualValue, salesforceUrl}

        3 OnCall+TH (oncall_th): baseForStage = oncallThUnion
           no release: jqlOpen = jqlForPeriodOpenAtEnd(base, win); jqlCreated=jqlForPeriodCreated(base,win); jqlResolved=jqlForPeriodResolved(base,win)
           release: oncallLinked=jqlLinkedToCohort(oncallBase,cfdCfiUnion,release); thLinked=jqlLinkedToCohort(thBase,cfdCfiUnion,release); linkedUnion=OR
                    jqlOpen = "(linkedUnion) AND (resolutiondate EMPTY OR >PE) AND created<=PE"; jqlCreated/jqlResolved add PS..PE fence
           open/created/resolved = counts; value=open; breakdown={open,created,resolved}; detail={jqlCreated,jqlResolved}

        4 Became CFD/CFI (became_cfd_cfi): no release: oncallCreated=jqlForPeriodCreated(oncallBase,win); jql = linkedIntoJql(oncallCreated, cfdCfiUnion) via oncallConfigResolve.linkedIntoJql || jqlForPeriodCreated(cfdCfiUnion,win)
           release: jql = jqlLeakedByRelease(cfdCfiUnion, release) + fence
           conversionRate = became / oncall_th.breakdown.resolved (rounded %)
           breakdown={value, conversionRate, oncallResolved}

        5 Critical (critical): topUnion via jqlForPeriodOpenAtEnd(topUnion,win) or leakedByRelease+fence when release=; value=openTop; split topCfd/topCfi counts separately; breakdown={topCfd,topCfi,value}

        6 Back in product (back_in_product): no release: jqlFixed=jqlFixShipped(cfdCfiUnion, PE, projectKey) ("AND resolutiondate <= PE AND fixVersion in releasedVersions(ERA)"); jqlOutstanding=jqlOpenAtEnd(cfdCfiUnion,PE)
           release: jqlFixed="(leakedByRelease) AND fixVersion in releasedVersions(projectKey) AND resolutiondate is not EMPTY" + PS/PE fence when PS exists; jqlOutstanding="(leakedByRelease) AND resolutiondate is EMPTY"
           fixedIn (release only): fixReleases=releasesAll.filter(gaDate>cohortGA && released); for each fr: jqlCohortFixedIn(cfdCfiUnion, release, fr.release) → count
           breakdown={fixedShipped,outstanding,medianDays:null}; fixedIn:[{fixRelease,gaDate,count,jql,jiraUrl}]

        — Trend vs Burndown
        release Param absent → trend[]: monthsWindow = win.start? toMonthList(PS..PE) : last 12 months ending PE
          per month: cameIn = jqlCreatedInWindow(cfdCfiUnion, PS,PE) or jqlCreatedOverall; fixedShipped = jqlResolvedInWindow(cfdCfiUnion, PS,PE); outstanding = jqlOpenAtEnd(cfdCfiUnion, PE)
          → {month, cameIn, fixedShipped, outstanding}
          gaMarkers = releasesAll where gaDate slice(0,7) ∈ monthsWindow → {release, month}

        release present → burndown[]: gaRelease = releasesAll.find(release); startMonth=gaDate.slice(0,7) → toMonthList(startMonth..PE end)
          per month: leaked=jqlCohortCreatedInMonth(cfdCfiUnion, release, m.start, m.end); fixedShipped=jqlCohortResolvedInMonth(cfdCfiUnion, release, m.start,m.end); open=prevOpen+leaked-fixedShipped (≥0)
          → {month, leaked, fixedShipped, open}

        — Releases (cards)
        releases[] = last 20 of releasesAll: per r: leaked=jqlLeakedByRelease(cfdCfiUnion,r.release); fixedShipped="(leaked) AND fixVersion in releasedVersions(ERA) AND resolutiondate is not EMPTY"; fixedIn per post-GA release (up to 5)

        — Scorecard (stays month-level — uses window.end month key even in release scope)
        scorecardCfg = cfg.scorecard (9 rows) → for each row:
          support_cases: manual=getManual(scorecardMonthKey); linked= count jqlForPeriodCreated(cfdCfiUnion, month window); value=manual??linked; breakdown replace {linkedCases}
          tech_help: base=TH → jqlForPeriodOpenAtEnd(base, win with scorecardEnd)
          oncall:    base=OnCall → same openAtEnd
          total_unresolved_cfds: Top-CFD ∪ Non-Top-CFD → openAtEnd
          top_cfds:  Top-CFD → openAtEnd
          total_cfis: Top-CFI ∪ Non-Top-CFI → openAtEnd
          top_cfis:  Top-CFI → openAtEnd
          last_release_qi: last GA in window → 95 placeholder, status vs {value:95, operator:">="}
          field_escalations: mirror became stage value/jql
          generic fallback: kpiRefs union → openAtEnd
          → {id,label,value,target,status,breakdown,jql,jiraUrl,prevValue:null, scope:"month"}

        storyLine = buildStoryLine({window, stages, releases, releaseParam}) — release param branch uses release cohort sentence; otherwise period sentence from stages breakdowns
        highlights = scorecardMonthKey? qualityLoopStore.getHighlight(scorecardMonthKey):null
        salesforce = {dashboardUrl: cfg.salesforceDashboardUrl, manual: scorecardMonthKey? getManual(scorecardMonthKey):null}
        → return {window, storyLine, stages, trend|burndown, releases, scorecard, gaMarkers, highlights, salesforce, config:{monitoringBandPct,salesforceDashboardUrl,jiraBaseUrl}, ...(release?{release, fixedIn}:{})}

POST /api/quality-loop/manual/:month  → qualityLoopStore.setManual / setHighlight
GET  /api/quality-loop/preview        → getQualityLoop → buildConfluenceStorage(data) → {title, spaceKey, parentPageId, parentTitle, storage, preview:data}
POST /api/quality-loop/publish        → getQualityLoop → buildConfluenceStorage → shared.loadEnv → ConfluenceConnector → findChildByTitle → getPage→updatePage OR createPage → {pageId,title,url,updated}

Module map: oncallDashboardV2.js (indirect — config resolver only) · oncallStacks — not called · kpiPulseService — not called · qualityLoopService.js:1 (orchestrator) · qualityLoopPeriod.js:1 · qualityLoopTarget.js:1 · qualityLoopStore.js:1 · routes/qualityLoop.js:1 · shared/src/services/periodJql.ts + targetStatus.ts (SoT) · ConfluenceConnector (via @portfolio-delivery-ops/shared)
```

Legacy: no V2 — Quality Loop is new (no legacy route).

---

## Response shape — `GET /api/quality-loop`

```json
{
  "success": true,
  "data": {
    "window": { "period": "month", "value": "2026-08", "start": "2026-08-01", "end": "2026-08-31", "label": "Aug 2026" },
    "storyLine": "Aug 2026: 1 release(s) shipped at 95% QI. Customers opened 102 support cases, above target <85. 18 OnCalls escalated … 5 critical items open. 12 fixes shipped.",
    "stages": [
      { "id": "shipped",          "label": "Shipped",              "value": 1,   "target": null,                       "status": "track_trend", "breakdown": { "gaCount": 1, "releases": [{"release":"NDB-2.11","gaDate":"2026-08-14","qi":95}], "qi": 95 }, "jql": null, "jiraUrl": null, "prevValue": null },
      { "id": "field",            "label": "Field cases",          "value": 102, "target": { "value": 85, "operator": "<" }, "status": "monitoring", "breakdown": { "linkedCases": 98, "manualValue": 102, "salesforceUrl": "https://…" }, "jql": "(… ) AND created >= \"2026-08-01\" …", "jiraUrl": "https://jira.nutanix.com/issues/?jql=…", "prevValue": null },
      { "id": "oncall_th",        "label": "OnCall + Tech Help",  "value": 14,  "target": { "value": 15, "operator": "<" }, "status": "healthy",    "breakdown": { "open": 14, "created": 42, "resolved": 38 }, "jql": "(… ) AND created <= \"2026-08-31\" AND (resolutiondate is EMPTY OR resolutiondate > \"2026-08-31\")", "jiraUrl": "https://…", "prevValue": null, "detail": { "jqlCreated": "…", "jqlResolved": "…" } },
      { "id": "became_cfd_cfi",   "label": "Became CFD/CFI",      "value": 18,  "target": null,                       "status": "track_trend", "breakdown": { "value": 18, "conversionRate": 47, "oncallResolved": 38 }, "jql": "…linkedIssuesOf…", "jiraUrl": "https://…", "prevValue": null },
      { "id": "critical",         "label": "Critical",            "value": 3,   "target": { "value": 20, "operator": "<" }, "status": "healthy",    "breakdown": { "topCfd": 2, "topCfi": 1, "value": 3 }, "jql": "…", "jiraUrl": "https://…", "prevValue": null },
      { "id": "back_in_product",  "label": "Back in product",     "value": 12,  "target": null,                       "status": "track_trend", "breakdown": { "fixedShipped": 12, "outstanding": 7, "medianDays": null }, "jql": "…AND fixVersion in releasedVersions(ERA)", "jiraUrl": "https://…", "prevValue": null, "fixedIn": [ { "fixRelease": "NDB-2.11.1", "gaDate": "2026-09-10", "count": 4, "jql": "…", "jiraUrl": "https://…" } ] }
    ],
    "trend":    [ { "month": "2026-08", "cameIn": 22, "fixedShipped": 15, "outstanding": 67 } ],
    "burndown": null,
    "releases": [ { "release": "NDB-2.11", "gaDate": "2026-08-14", "qi": 95, "leaked": 22, "fixedShipped": 12, "fixedIn": [ {"fixRelease":"NDB-2.11.1","gaDate":"2026-09-10","count":4,"jql":"…"} ] } ],
    "scorecard": [
      { "id": "support_cases",           "label": "Support Cases",           "value": 102, "target": { "value": 85, "operator": "<" }, "status": "monitoring", "breakdown": "Salesforce month-end (manual) · linked 98", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" },
      { "id": "tech_help",               "label": "Tech Help",               "value": 6,   "target": { "value": 10, "operator": "<" }, "status": "healthy",    "breakdown": "Resolved 38 · unresolved 6", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" },
      { "id": "oncall",                  "label": "OnCall",                  "value": 14,  "target": { "value": 15, "operator": "<" }, "status": "healthy",    "breakdown": "Resolved 38 · unresolved 14", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" },
      { "id": "total_unresolved_cfds",   "label": "Total Unresolved CFDs",   "value": 42,  "target": { "value": 70, "operator": "<" }, "status": "healthy",    "breakdown": "Open at month-end", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" },
      { "id": "top_cfds",                "label": "Top CFDs",                "value": 2,   "target": { "value": 20, "operator": "<" }, "status": "healthy",    "breakdown": "Critical product bugs", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" },
      { "id": "total_cfis",              "label": "Total CFIs",              "value": 31,  "target": null,                            "status": "track_trend","breakdown": "All improvements open", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" },
      { "id": "top_cfis",                "label": "Top CFIs",                "value": 1,   "target": null,                            "status": "track_trend","breakdown": "Critical improvements", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" },
      { "id": "last_release_qi",         "label": "Last Release QI",         "value": 95,  "target": { "value": 95, "operator": ">=" },"status": "healthy",    "breakdown": "NDB-2.11 GA 2026-08-14", "jql": null, "jiraUrl": null, "prevValue": null, "scope": "month" },
      { "id": "field_escalations",       "label": "Field Escalations",       "value": 18,  "target": null,                            "status": "track_trend","breakdown": "OnCalls → CFD/CFI in period", "jql": "…", "jiraUrl": "https://…", "prevValue": null, "scope": "month" }
    ],
    "gaMarkers": [ { "release": "NDB-2.11", "month": "2026-08" } ],
    "highlights": null,
    "salesforce": { "dashboardUrl": "https://nutanix.lightning.force.com/lightning/r/Dashboard/01Z7V000001SOGxUAO/view", "manual": { "value": 102, "note": "", "updatedAt": "2026-08-31T23:00:00.000Z", "updatedBy": "rm@…" } },
    "config": { "monitoringBandPct": 25, "salesforceDashboardUrl": "https://nutanix.lightning.force.com/lightning/r/Dashboard/01Z7V000001SOGxUAO/view", "jiraBaseUrl": "https://jira.nutanix.com" },
    "release": "NDB-2.10",
    "fixedIn": [ { "fixRelease": "NDB-2.10.2", "gaDate": "2026-07-10", "count": 3, "jql": "…", "jiraUrl": "https://…" } ]
  }
}
```

### Response notes

- `burndown` is **only when `release=` is present**; `trend` is only when it is absent (service sets the other key `undefined`; client treats missing as absent). Example above shows both for illustration — real response sets exactly one.
- Every `stages[]` row and `scorecard[]` row is of shape `{id, label, value, target, status, breakdown, jql, jiraUrl, prevValue}` — identical row SoT so status logic and JQL proof are shared. `breakdown` shape varies per row (see 6-stage table). `prevValue` is `null` (reserved for period-over-period delta).
- `salesforce.manual` is the raw `qualityLoopStore.getManual(scorecardMonthKey)` (or null); `highlights` is `getHighlight(scorecardMonthKey)`.
- `config` echoes `monitoringBandPct` and the two external URLs the client needs for iframe + JQL base.
- `window` is the resolved window: `Overall {start:null, end:today, label:"Overall"}`, `month {start:"2026-08-01", end:"2026-08-31", label:"Aug 2026"}`, `quarter {start:"2026-11-01", end:"2027-01-31", label:"FY27 Q2"}`, `year {start:"2026-08-01", end:"2027-07-31", label:"FY27"}`.

### Manual + Preview + Publish responses

```
PUT /api/quality-loop/manual/:month  → {success:true, data:{month:"2026-08", manual:{value,note,updatedAt,updatedBy}, highlight:string|null}}
  body {value?: number, highlight?:string, note?:string} — value persists to manuals[month], highlight to highlights[month]; updatedBy = req.username || req.userEmail || 'unknown'

GET /api/quality-loop/preview?period=month|quarter&value=  → {success:true, data:{title:"Monthly Update - August 2026", spaceKey:"NE", parentPageId:"586783938", parentTitle:"NDB - Support Metrics", storage:"<p>…</p><table>…", preview: data}}
  blocked: release= → 400 Publish is not available in release scope; !period||!value → 400 period and value required; period ∉ {month,quarter} → 400 Publishing is available for a month or a quarter.

POST /api/quality-loop/publish?period=month|quarter&value=  → {success:true, data:{pageId:string, title:"Monthly Update - August 2026", url:"https://confluence.eng.nutanix.com:8443/pages/viewpage.action?pageId=…", updated:boolean}}
  same validation as preview; uses shared ConfluenceConnector: findChildByTitle → getPage→updatePage OR createPage
```

---

## Domain detail — JQL patterns

All JQL is built by **one** source — `shared/src/services/periodJql.ts` (server mirrors in `apps/delivery-ops/server/utils/qualityLoopPeriod.js` because server routes are CJS and shared is ESM — keep in sync). No string concat elsewhere. `wrapBase(base)` ensures existing `kpiConfig.baseQuery` parens are preserved: `({baseQuery})` unless already wrapped. `escapeJqlString(s)` escapes `"` → `\"`; `escapeLinkedInner(jql)` escapes `"` inside `linkedIssuesOf("…")`.

| Builder | JQL | Use |
|---------|-----|-----|
| `jqlOpenAtEnd(base, pe)` | `(base) AND created <= "PE" AND (resolutiondate is EMPTY OR resolutiondate > "PE")` | Outstanding / unresolved at period end (critical Top open, total unresolved CFDs/CFIs, OnCall open at PE, stage 6 outstanding at PE) |
| `jqlCreatedInWindow(base, ps, pe)` | `(base) AND created >= "PS" AND created <= "PE"` | Came in during period (field linked proxy, OnCall created, became created, trend `cameIn`) |
| `jqlResolvedInWindow(base, ps, pe)` | `(base) AND resolutiondate >= "PS" AND resolutiondate <= "PE"` | Resolved during period (OnCall resolved, trend `fixedShipped` for period) |
| `jqlFixShipped(base, pe, projectKey)` | `(base) AND resolutiondate <= "PE" AND fixVersion in releasedVersions(ERA)` | Done predicate for period — back-in-product fixed count |
| `jqlLeakedByRelease(base, release)` | `(base) AND affectedVersion = "RELEASE"` | **Cohort base** — defects that escaped a specific GA (every release-scope stage pivots on this) |
| `jqlCohortFixedIn(base, release, fixRelease)` | `(base) AND affectedVersion = "R" AND fixVersion = "FR" AND resolutiondate is not EMPTY` | **Cohort fixed-in split** — defects escaped R and shipped in FR; per-bar counts in release drill-down |
| `jqlCohortCreatedInMonth(base, release, ps, pe)` | `(base) AND affectedVersion = "R" AND created >= "PS" AND created <= "PE"` | Burndown `leaked` per month slice |
| `jqlCohortResolvedInMonth(base, release, ps, pe)` | `(base) AND affectedVersion = "R" AND resolutiondate >= "PS" AND resolutiondate <= "PE"` | Burndown `fixedShipped` per month slice |
| `jqlLinkedToCohort(oncallBase, cfdBase, release)` | `(oncallBase) AND issueFunction in linkedIssuesOf("(cfdBase) AND affectedVersion = \"R\"")` | **OnCall+TH cohort**: OnCalls/TH linked to a fixable defect that leaked from release R (quotes inside `linkedIssuesOf` escaped via `escapeLinkedInner`) |
| `jqlCreatedOverall(base, pe)` | `(base) AND created <= "PE"` | Overall period — only PE, no PS (reuses same builder via `jqlForPeriodCreated(base, win)` dispatch) |
| `jqlResolvedOverall(base, pe)` | `(base) AND resolutiondate <= "PE"` | Overall resolved — only PE |
| Shims (dispatch on window) | `jqlForPeriodCreated(base, win)` → `createdOverall` when `win.start===null` else `createdInWindow`; `jqlForPeriodResolved` / `jqlForPeriodOpenAtEnd` likewise | Every stage picks the Overall vs windowed form through these shims |
| `jqlFixShipped` alternative for cohort | `(leakedByRelease) AND fixVersion in releasedVersions(ERA) AND resolutiondate is not EMPTY` + optional PS/PE fence | Release-scope back-in-product (stage 6) — cohort fixed count with GA-date filter on resolutiondate when window has PS |
| Timefence append on cohort | `(${leakedByRelease}) AND created >= "PS" AND created <= "PE"` etc | All cohort JQL may further be wrapped + fenced by PS/PE when window has start (quarter/year/month window even with release=) |

OnCall linked scope is the only `linkedIssuesOf` usage — it ties support-triage tickets to the engineering cohort. Escaped JQL inside that outer quotes is the invariant.

---

## Status logic — `targetStatus.ts` · `monitoringBandPct 25`

Each stage/scorecard row with a `target {value, operator}` is evaluated via `getTargetStatus(value, parseTarget(target), monitoringBandPct)` from `shared/src/services/targetStatus.ts` (server mirror `apps/delivery-ops/server/utils/qualityLoopTarget.js`). Rows with no target → `track_trend` (grey).

```
healthy     — value satisfies target operator (<, <=, >, >=, =)
monitoring  — outside target but within band: breachPct(value,target) ≤ monitoringBandPct
off_track   — outside target beyond band
track_trend — no target or non-numeric
```

- `monitoringBandPct` is **25** from `qualityLoopConfig.monitoringBandPct` (band meaning: 25% past target is still amber before red).
- `breachPct` for `<` targets: `(value - target)/|target|*100` when value>target else 0. For `>` targets: `(target - value)/|target|*100` when value<target. `target=0` → any value>0 is `Infinity` → off_track.
- `isHealthy` truth table: `<` → `value < t`; `<=` → `<=`; `>` → `>`, `>=` → `>=`, `=`/`==` → `===`.

August calibration examples (from `apps/delivery-ops/server/__tests__/qualityLoop.unit.test.js:1`):

| Value | Target | breach | status | Why |
|-------|--------|--------|--------|-----|
| 102 | `< 85` | (102-85)/85=20% | **monitoring** (≤25) | August Support Cases example |
| 87 | `< 70` | 24.3% | **monitoring** | August Top-items example |
| 106 | `< 85` | 24.7% | **monitoring** | Just under boundary |
| 107 | `< 85` | 25.9% | **off_track** (>25) | Just over boundary |
| 120 | `< 85` | 41% | **off_track** | Well over |
| 3 | `< 10` / `< 15` | 0% (healthy) | **healthy** | Under target |
| 5 | `< 20` | 0% | **healthy** | |
| 95 | `>= 95` | 0% | **healthy** | Last Release QI pass |
| 342 | null | — | **track_trend** | No target — shipped etc |

Status dots on page map: `healthy→#79f2c0`, `monitoring→#ffe380`, `off_track→#ff8b8b` (server `#ff8b8b` / confluence `#ff5630`), `track_trend→#dfe1e6` from `qualityLoopConfig.statusColors` + `confluence.colors`.

---

## Period mapping — FY ending year → starting year (Nutanix fiscal year)

Nutanix FY is Aug 1 → Jul 31. The user-facing label uses **ending year** (`FY27` = year ending Jul 31 2027). The quarter engine `apps/delivery-ops/server/utils/nutanixQuarters.js:getQuarterRange(fiscalYear, quarter)` takes the **starting year** (Aug 1 year). Conversion:

```
fyEndingToStartingYear(fyEnding) = fyEnding - 1   // e.g. FY27 → 2026
parseQuarterValue("FY27-Q2") → ending 2027 → starting 2026 → label "FY27 Q2" → getQuarterRange(2026,"Q2") → {startDate:"2026-11-01", endDate:"2027-01-31"}
parseYearValue("FY27")      → ending 2027 → starting 2026 → label "FY27"    → getQuarterRange(2026,"Q1").startDate → "2026-08-01" .. getQuarterRange(2026,"Q4").endDate → "2027-07-31"
parseMonthValue("2026-08")  → {start:"2026-08-01", end:"2026-08-31", label:"Aug 2026"} (no FY needed)
Overall                     → {start:null,          end:today,              label:"Overall"}
```

The resolver `resolvePeriodWindow(period, value, asOf=today)` lives in `shared/src/services/periodJql.ts:resolvePeriodWindow` (server mirrors in `qualityLoopPeriod.js:62`). Validation throws before any JIRA call — e.g. `Invalid month value "2026-13" — expected YYYY-MM`.

---

## Validation / guards

| Check | Where | Response |
|-------|-------|----------|
| `period ∉ {overall,month,quarter,year}` | `routes/qualityLoop.js:33` | `400 Invalid period "…"` |
| `period ∈ {month,quarter,year}` without `value` | `routes/qualityLoop.js:34` | `400 period month requires value` |
| `period=overall` with `value` | `routes/qualityLoop.js:35` | `400 Overall does not take value` |
| `resolvePeriodWindow` throw (malformed `value` e.g. `2026-13`, `FY27-Q5`, `FY27-Q` without FY) | `qualityLoopPeriod.js:68,74,82` | `400` with message (caught in `routes/qualityLoop.js:38`) |
| **Future month without `allowPartial`** | `qualityLoopService.js:180 isFutureMonth(win.value)` (month `start > today`) | `400 Month YYYY-MM is in the future — use allowPartial=1 for a partial month` |
| Future month **with** `allowPartial=1` / `true` | same guard bypassed | Allowed — window end may be future; counts are partial but valid |
| `release=` cohort not in `releaseGateDates` keys | `qualityLoopService.js:191` | `400 Unknown release "NDB-2.10"` |
| Preview/publish blocked in release scope | `routes/qualityLoop.js:67,84 release` | `400 Publish is not available in release scope` |
| Preview/publish missing `period`/`value` or `period ∉ {month,quarter}` | `routes/qualityLoop.js:68,86` | `400 period and value required` / `Publishing is available for a month or a quarter.` |
| JIRA token missing | `routes/qualityLoop.js:31 extractToken` | `401 JIRA token required` |
| Confluence base URL not configured (`!confluenceBaseUrl && !env.confluenceBaseUrl`) | `routes/qualityLoop.js:98` | `500 CONFLUENCE_BASE_URL not configured` |
| Per-count JQL failure | `qualityLoopService.js:109 safeCount → catch → 0` | Soft-fail — stage/scorecard shows 0 but rest of page loads; no `errors` map yet (future may add one like CfdCfi) |

---

## Client flow

```
QualityLoopPage
  → useQualityLoop(teamId, period='overall', value=null, release=null, allowPartial=false)  [new]
     GET /api/quality-loop?period=overall&value=&release=&productId=teamId
     on period/release change → re-fetch; team change → reload (TeamContext)
  → storyLine card (plain text, subtle bg — no JQL)
  → 6-stage grid (map stages[] → StageCard {label, value→jiraUrl, status dot, breakdown})
  → Trend chart (trend[]) OR Burndown chart (burndown[]) + GA diamonds (gaMarkers[])
  → Releases strip (releases[] cards)
  → Scorecard table (scorecard[] rows — month-level)
  → Salesforce panel (iframe dashboardUrl + manual editor → PUT /manual/:month)
  → Confluence footer (highlights textarea → PUT /manual/:month highlight → GET /preview → POST /publish)

Confluence preview/publish (footer buttons):
  Preview → authenticatedGet('/api/quality-loop/preview', {period, value})
            → {title, spaceKey, parentPageId, storage} → modal showing storage HTML
  Publish → authenticatedPost('/api/quality-loop/publish', {period, value})
            → {pageId, url, updated} → success banner with link
```

No `TeamRequiredGate` is required — `productId || cfg.defaultProductId || 'ndb'` fallback ensures Overall loads without a team selection; team scoping tightens once a team is chosen (baseFilter + kpiConfig).

---

## Config

`apps/delivery-ops/server/config/qualityLoopConfig.json` (per D1 — no hardcoded product strings):

| Field | Purpose |
|-------|---------|
| `defaultProductId` (`ndb`) | Fallback `productId` → `teamId` for baseFilter/kpi lookup |
| `monitoringBandPct` (`25`) | Amber band for `getTargetStatus` |
| `statusLabels` / `statusColors` | Healthy/Monitoring/Off Track/Track Trend display strings + hex for page dots |
| `salesforceDashboardUrl` | Salesforce Lightning dashboard iframe src |
| `jiraBaseUrl` (`https://jira.nutanix.com`) | Prefix for `jiraUrlForJql(jql)` = `…/issues/?jql=encodeURIComponent(jql)` on every row |
| `products.{ndb}` `{displayName, jiraProjectsForVersions, releasePrefix, labelPrefix}` | Product-agnostic tenant map (D1 — adding DataLens is a new key, not a code change) |
| `stages[]` (`shipped`,`field`,`oncall_th`,`became_cfd_cfi`,`critical`,`back_in_product`) | 6 loop stages: `id, order, label, shortLabel, description, source, kpiRefs, metric, target{value,operator}, subline, techHelpProjects` |
| `scorecard[]` (9 rows) | Month-level snapshot: `support_cases`,`tech_help`,`oncall`,`total_unresolved_cfds`,`top_cfds`,`total_cfis`,`top_cfis`,`last_release_qi`,`field_escalations` — each `id,label,kpiRefs,target,breakdown/manualKey/salesforceUrl` |
| `trend` `{overallMonths:12, caption, gaMarker:true}` | Trend window + GA overlay flag |
| `confluence` `{baseUrl, spaceKey:"NE", parentPageId:"586783938", parentTitle:"NDB - Support Metrics", titlePatterns:{month:"Monthly Update - {Month YYYY}", quarter:"Quarterly Update - {FY Qn}"}, publishablePeriods:["month","quarter"], colors}` | Publish target (create-or-update via ConfluenceConnector) |
| `releaseCohort` `{maxCards:12, fixedBar:true}` | Release cohort card list cap + fixedIn bar flag |
| `jiraBaseUrl` | JIRA base for `jiraUrlForJql` |

MCP: not yet — Quality Loop has no MCP tool (future: `loom-mcp` prompt builder + `lighthouse-mcp` brief, same pattern as CfdCfi/Oncalls).

---

## Hardcore Fix — 2026-12-05 (weave-release-quality-hardcore-fix)

| Area | Before | After (hardcore fix) | File |
|------|--------|----------------------|------|
| **Shipped SoT** | `loadReleases()` only from `releaseVersionsEmailConfig.json` | `loadReleasesFromJira(teamId, jira)` → `GET /rest/api/2/project/{projectKey}/versions` (JIRA SoT) filtered by `getReleasePrefix(teamId)` = `qualityLoopConfig.products[teamId].releasePrefix` fallback `NDB-`; fallback to `loadReleasesSync(teamId)` if JIRA unavailable. D1 product-agnostic — no hardcoded `NDB-`. | `server/services/qualityLoopService.js:loadReleasesFromJira`, `getReleasePrefix` |
| **Future cap** | Future GA (e.g. `NDB-2.12` Jul 2027) leaked into cohort/trend | `gaDate <= today` gate on shipped + cohort; `toMonthList(from,endCap)` where `endCap = min(win.end, todayMonth)`; `gaMarkers` only shipped; `todayCapBurn` on burndown | `qualityLoopService.js:today`, `toMonthList`, `loadReleases(teamId)` |
| **TCMS QI reuse** | Per-card fetch | `sharedQiByRelease: Record<string, number\|null>` + `teamTcmsCfg = getTeamById(teamId)?.tcms \|\| cfg.tcms`; `fetchReleaseQI(release, teamTcmsCfg)` called once per GA in `toFetch` filter (`sharedQiByRelease[r.release]===undefined`), shared across shipped stage + releases strip + scorecard `last_release_qi` | `qualityLoopService.js:sharedQiByRelease`, `server/services/tcmsService.js:fetchReleaseQI` |
| **Team scoping** | `cfdCfiUnion` leaked ERA-wide on `jqlFixShipped` | `withTeamFilter(jql, teamId)` belt-and-braces on `jqlFixShipped`/`jqlOutstanding`; `getTeamScopedKpiBase` returns base only when `kpi.lifecyclePhase===postrelease` (global SF-case scoped) else `(teamFilter) AND (base)` | `qualityLoopService.js:withTeamFilter`, `getTeamScopedKpiBase:isPostRelease` |
| **OnCall audit** | Silent 0 | `QUALITY_LOOP_AUDIT_LOG=1` env gates `console.log('[qualityLoop:oncall_th audit] teamId=%s oncallBase=%s thBase=%s jqlOpen=%s jqlCreated=%s')` when `open===0 && created===0` | `qualityLoopService.js:QUALITY_LOOP_AUDIT_LOG` |
| **Cache** | No durable cache | `qualityLoopCache` Map `key=period\|value\|release\|productId\|sections` TTL **300s** (was 60s) survives FY year 33s cold fetch; `cfgCache` mtime-cached | `qualityLoopService.js:qualityLoopCache` |
| **CY/FY** | FY only | `yearMode` `CY`/`FY` + `formatYearRange` (`Jan n–Dec n` vs `Aug n–Jul n`) + `formatQuarterRange` (CY Q1 Jan–Mar etc) + `getPeriodPills()` pills drive nav; `pickerType`/`pickerValue` + `handlePill`/`handlePickerGo` debounced 300ms; `TeamContext productId` respected | `QualityLoopPage.js:getPeriodPills`, `useQualityLoop.js:debounce` |
| **SvpPulse** | Old 6-stage only | New `SvpPulseSection` beneath old view on same page: 5 quiet cards (`shipped/field/became_cfd_cfi/critical/back_in_product`) via `deriveSvpCards(stages)` pure projection — no new JQL, same `GET /api/quality-loop` payload; one expand panel (`SvpExpandPanel`) + Esc handler; `ServiceabilityImage` paste `/assets/serviceability-ndb.png` (852K) with fallback `salesforce.dashboardUrl` + manual input; `SvpPulse.css` tokens-only 5→3→1 grid; `TODO(#post-approval)` delete old view | `components/QualityLoop/SvpPulse/*`, `QualityLoopPage.js:SvpPulseSection`, `public/assets/serviceability-ndb.png` |
| **Invariants** | — | 6 invariants documented in journal Verification: `jqlOpenAtEnd` vs `jqlFixShipped` vs `jqlLeakedByRelease` vs `jqlCohortFixedIn` vs `linkedIntoJql` vs manual override; `releasedVersions(projectKey)` respected; `escapeJqlString`/`escapeLinkedInner` on `affectedVersion` | See journal |

Client route canonical `App.js` perf move: `/release-quality` + `/my-work` moved **outside** `ReleaseDataProvider` to avoid 30s+ `release-dataset` fetches on those pages (`perf(release-quality): move outside ReleaseDataProvider`). `sidebarNavConfig.js` Quality / KPIs group now lists both `/quality-loop` (legacy) and `/release-quality` (Release Quality — Engineering Release Quality). `useQualityLoop` modular hook ignores `ERR_CANCELED` aborts (hard reload no longer `Failed to load: canceled`).

---

## Files

| File | Role |
|------|------|
| `shared/src/services/periodJql.ts` | Period window + JQL builder SoT (types `PeriodKind`, `PeriodWindow`, `fyEndingToStartingYear`, `resolvePeriodWindow`, `jql*` builders) |
| `shared/src/services/targetStatus.ts` | Status SoT (`getTargetStatus`, `breachPct`, `isHealthy`, `parseTarget`, `statusLabel`, types `TargetStatus`, `TargetSpec`) |
| `apps/delivery-ops/server/config/qualityLoopConfig.json` | Single source for stages, scorecard, targets, Salesforce + Confluence settings, product map (D1) |
| `apps/delivery-ops/server/utils/qualityLoopPeriod.js` | CJS shim mirroring `periodJql.ts` (server routes are CJS, shared is ESM) — `resolvePeriodWindow`, `parseMonthValue/QuarterValue/YearValue`, `getQuarterRange`, `jqlOpenAtEnd`, `jqlCreatedInWindow`, `jqlResolvedInWindow`, `jqlFixShipped`, `jqlLeakedByRelease`, `jqlCohortFixedIn`, `jqlCohortCreatedInMonth`, `jqlCohortResolvedInMonth`, `jqlLinkedToCohort`, `jqlForPeriodCreated/Resolved/OpenAtEnd`, `isFutureMonth` |
| `apps/delivery-ops/server/utils/qualityLoopTarget.js` | CJS shim mirroring `targetStatus.ts` — `getTargetStatus`, `breachPct`, `isHealthy`, `parseTarget` |
| `apps/delivery-ops/server/utils/qualityLoopStore.js` | File store `apps/delivery-ops/server/data/quality-loop.json` (`{manuals:{YYYY-MM:{value,note,updatedAt,updatedBy}}, highlights:{YYYY-MM:string}}`) — `getManual`, `setManual`, `getHighlight`, `setHighlight`, `load`, `save` |
| `apps/delivery-ops/server/services/qualityLoopService.js` | Orchestrator: bases (kpiConfig+teamFilter), stages (6), trend/burndown, releases, scorecard, storyLine, highlights+salesforce, `buildConfluenceStorage(data)` (XHTML stages+scorecard tables with color chips), `loadConfig`, `loadReleases`, `jiraUrlForJql` |
| `apps/delivery-ops/server/routes/qualityLoop.js` | Express router: `GET /`, `PUT /manual/:month`, `GET /preview`, `POST /publish` (titleForPeriod, validation, ConfluenceConnector wiring) |
| `apps/delivery-ops/server/utils/nutanixQuarters.js` | Nutanix fiscal calendar (`getQuarterRange`, `quarterContaining`, `lastNQuartersWindow`, `toIsoDate`) — consumed by `periodJql.ts` shim |
| `shared/src/connectors/confluenceConnector.ts` (via `@portfolio-delivery-ops/shared`) | `ConfluenceConnector` with `createPage({spaceKey,parentId,title,bodyStorage})`, `findChildByTitle(parentId,title)`, `getPage(id)`, `updatePage({pageId,title,bodyStorage,expectedVersion})` |
| `apps/delivery-ops/client/src/components/QualityLoop/QualityLoopPage.js` | Page (current stub — full rebuild will consume hook + chart + scorecard + Salesforce panel + Confluence footer) |
| `apps/delivery-ops/server/__tests__/qualityLoop.unit.test.js` | Target + period + JQL unit tests (August calibration, FY27-Q2/year mapping, future-month, JQL string contracts); also route integration coverage in `__tests__/routes/qualityLoop.test.js` |

---

## Caching

- `qualityLoopConfig.json` is **mtime-cached** (`cfgCache + cfgMtime` per process) — reloaded on file change only (`fs.statSync mtimeMs` compare in `loadConfig()`).
- Releases (`loadReleases`) are **not cached** beyond the single request (re-read `releaseVersionsEmailConfig.json` each call); low cost (config read).
- `quality-loop.json` store is **file-persisted** per write (`fs.writeFileSync` on `save()`); reads are per-request (no mem cache).
- Dashboard counts: **no durable cache** — every `GET /api/quality-loop` runs live `safeCount` calls (JIRA `searchCount` per hero/scorecard/trend bucket; concurrency 1 sequential in current impl; future may parallelize like CfdCfi/OnCalls).
- No `SimpleCache(5m)` like CfdCfi/DeferredInsights yet — live-on-load with soft-fail.

---

## Error handling

| Case | Status | Client |
|------|--------|--------|
| `401` missing token (`validateJiraTokenMiddleware`) | 401 | Show auth gate / redirect to login |
| `400` invalid period/value/format (missing value, Overall+value, bad YYYY-MM/Qn/year, future month w/o allowPartial, unknown release, publish in release scope or wrong period) | 400 | Show inline error with message; page not rendered |
| `500` `CONFLUENCE_BASE_URL not configured` (publish without env) | 500 | Confluence publish button shows error; read page unaffected |
| `500` `Shared package not available` (import `@portfolio-delivery-ops/shared` failed) | 500 | Preview/publish unavailable |
| `safeCount` JQL failure per row | 200 with `value:0` | Stage/row shows 0 with jql present but jiraUrl link still valid; rest of dashboard loads |
| `tcmsService` / `oncallConfigResolve` missing | 200 | Shipped qi null, OnCall fallback to kpiConfig / `project = ONCALL`, not a failure |
| `notConfigured` (no cfdCfiUnion / no baseScopeJql) | 200 with all counts 0 | Show config hint ("Add CFD/CFI KPIs in Admin → KPIs") — same pattern as OnCalls/CfdCfi |
| `releaseVersionsEmailConfig.json` missing | 200 with `releases:[]` | Shipped 0, no cohort cards, no GA markers |
| `quality-loop.json` load fails | 200 | `load()` returns `{manuals:{},highlights:{}}`; no throw |

**Live JQL verification (re-run before sign-off):** `curl -H "Authorization: Bearer $PAT" "$HOST/api/quality-loop?period=month&value=2026-08"` must return `stages[0].breakdown.releases` with GA releases whose `gaDate` lies in `[2026-08-01,2026-08-31]` and every `stages[].jql` returns the listed `value` ±1 when run as `GET /rest/api/2/search?jql=…&maxResults=1` count.

---

## Period mapping detail — FY ending → starting year

`qualityLoopPeriod.js:29 fyEndingToStartingYear(fyEnding)=fyEnding-1` translates the **user-facing FY label** (ending year) to the **quarter engine year** (starting year). All FY values in `resolvePeriodWindow` arrive as ending years and are converted before calling `getQuarterRange`:

- `FY27-Q2` (ending 2027) → `parseQuarterValue` → ending 2027 → `fyEndingToStartingYear(2027)=2026` → `getQuarterRange(2026,"Q2")` = Nov 01 2026–Jan 31 2027
- `FY27` → `parseYearValue` → ending 2027 → 2026 → Q1 start Aug 01 2026 + Q4 end Jul 31 2027
- 2-digit FY also works: `FY27` → `2000+27=2027` → starting 2026; `FY2027` → ending 2027 → starting 2026 (same)

This matches `nutanixQuarters.js` convention (Q1 Aug–Oct, Q2 Nov–Jan, Q3 Feb–Apr, Q4 May–Jul). See unit test `qualityLoop.unit.test.js: FY27-Q2 maps to FY starting 2026 Q2`.
