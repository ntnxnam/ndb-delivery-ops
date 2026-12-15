# Component Report — Data Layer & Middleware Contract

**Route**: `/component-report`  
**Server routes used**: `apps/delivery-ops/server/routes/component.js` (62 lines, validate→service→respond)  
**Contexts consumed**: none (live component APIs, no bundle fallback)  
**Derived logic**: `shared/src/domain/componentReportDerive.ts` + `.cjs` SoT (browser-safe, reused by Express + React)

---

## API Calls (client → server)

### 1. Fetch component list

```
GET /api/component/list?productId=ndb&team=ndb
Headers: x-jira-token, x-username
```

**Server flow**: `server/routes/component.js:11-24` → `server/services/componentReportService.js:49` `fetchComponentsFromERA(jiraToken, projectKey, teamId)`  
**JIRA endpoint**: `GET /rest/api/2/project/{projectKey}/components` (via `getJira().get(JIRA_API_V2.PROJECT(key)+"/components")` at `componentReportService.js:55`)  
**Product-agnostic**: `projectKey` from `teamBoardConfig.json:14` `teams[teamId].projectKey` via `getProjectKeyForTeam` (`componentReportService.js:15-21`), default `ERA` for NDB.  
**Enrichment**: maps `raw[].lead` (`displayName`/`name`/`key`/`active`) + `assigneeType` + `description` at `componentReportService.js:64-67` — never discards `lead` (required for ownership chain). Filters `archived !== true && deleted !== true`, sorts by name, caches 1h in `req.session.componentListByProject[projectKey]` (`component.js:18-21`).  
**Auth**: `auth = [apiLimiter, validateJiraTokenMiddleware, requireAuth('releaseVersions')]` (`component.js:9`).

Response shape `GET /api/component/list`:
```json
{
  "components": [{ "id": "123", "name": "Storage", "description": "", "lead": { "displayName": "Akshay Chandak", "name": "akshay.chandak" }, "assigneeType": "COMPONENT_LEAD", "project": "ERA" }],
  "count": 42,
  "projectKey": "ERA",
  "fetchedAt": "2026-12-15T10:00:00.000Z"
}
```

### 2. Fetch component payload (8 JQLs, live)

```
GET /api/component/data?component=Storage&team=ndb
GET /api/component/health?component=Storage&team=ndb
Headers: x-jira-token, x-username
```

**Server flow**: `component.js:37-48` (`/data`) and `26-35` (`/health`) → `componentReportService.js:94` `fetchComponentPayload(component, jiraToken, teamId)` → `30-40` derive helpers → JSON.  
**Service**: `server/services/componentReportService.js:72-109` `buildComponentPayloadJQL` + `fetchComponentPayload`.

**Canonical component clause** (all 8 queries, `componentReportService.js:76`):
```
(component = "Storage" OR "Primary Component" = "Storage")
```
`esc = componentName.replace(/"/g,'\\"')` for outer JQL, `escInner` double-escaped for `portfolioChildrenOf("...")` inner string (`componentReportService.js:75-77`). Product-agnostic — no hardcoded `ERA`/`NDB` literal outside `teamBoardConfig.json:15` `projectKey`.

**8 JQLs** (`componentReportService.js:78-87`):

| Query | JQL (via `buildComponentPayloadJQL`) |
|---|---|
| `topLevelProjects` | `issuetype in (Feature, Initiative) AND (component = "X" OR "Primary Component" = "X") AND status not in (Closed, Cancelled, Done, Resolved)` |
| `portfolioChildren` | `project = ERA AND issuefunction in portfolioChildrenOf("issuetype in (Feature, Initiative) AND (component = \\"X\\" OR \\"Primary Component\\" = \\"X\\") AND ...")` |
| `epicChildren` | `project = ERA AND issuetype not in (Feature, Initiative, Epic, X-FEAT, Capability) AND (component = "X" OR "Primary Component" = "X") AND "Epic link" is not EMPTY AND statusCategory != Done` |
| `standaloneEpics` | `project = ERA AND issuetype = Epic AND (component = "X" OR "Primary Component" = "X") AND "Parent Link" is EMPTY AND status not in (Closed, Cancelled, Done, Resolved)` |
| `standaloneEpicChildren` | `project = ERA AND issueFunction in issuesInEpics("... Epic AND (component = \\"X\\" ...) ...") AND issuetype not in (...) AND statusCategory != Done` |
| `directTickets` | `project = ERA AND issuetype not in (Feature, Initiative, Epic, X-FEAT, Capability) AND (component = "X" OR "Primary Component" = "X") AND "Epic link" is EMPTY AND statusCategory != Done` |
| `staleTopLevel` | `issuetype in (Feature, Initiative) AND (component = "X" OR "Primary Component" = "X") AND statusCategory = Done` |
| `staleEpics` | `project = ERA AND issuetype = Epic AND (component = "X" OR "Primary Component" = "X") AND "Parent Link" is EMPTY AND statusCategory = Done` |

Executed in parallel via `safeJqlSearch` (`componentReportService.js:90-92` → `runSearchByJql` with per-query `catch → {issues:[]}` so partial failure does not 500).  
**Response** `GET /api/component/data`:
```json
{
  "outstanding": [{ "key": "ERA-56789", "summary": "Storage write path OOM", "priority": "Blocker - P0", "statusCategory": "To Do", "fixVersions": "NDB-2.12,master", "issuetype": "Bug", "assignee": "Anil Kumar", "age": 34 }],
  "projectBreakdown": { "byRelease": { "NDB-2.12": { "features": [...], "epics": [...], "directTickets": [...] } }, "releaseOrder": ["NDB-2.12","master"] },
  "staleProjects": [ /* statusCategory=Done but has outstanding descendants */ ],
  "availableReleases": ["NDB-3.0","NDB-2.12","master"]
}
```
`outstanding` via `derive.buildOutstandingList` (`componentReportService.js:111-113` → `componentReportDerive.cjs:buildOutstandingList`), `projectBreakdown` via `buildProjectBreakdown` with `releasePrefix`/`activeVersionNames` from `getProductMeta(teamId)` (`componentReportService.js:115-122`), `availableReleases` via `deriveAvailableReleases` (`componentReportService.js:124-127`).

**Health** `GET /api/component/health` → `componentReportService.js:129-132` `getHealthForPayload` → `derive.deriveComponentHealth({componentName, tickets: allIssues})` (`componentReportDerive.ts:396-415`) = `{ status:"green"|"yellow"|"red", verdict, p0Count, p1Count, outstandingCount, deferralPercent, avgAge }` + `actions[]`.

### 3. KPI breakdown per component (live JQL per KPI)

```
GET /api/component/kpi-breakdown?component=Storage&team=ndb&fixVersion=NDB-2.12
Headers: x-jira-token, x-username
```

**Server flow**: `component.js:50-59` → `componentReportService.js:172-198` `getComponentKpiBreakdown({component, teamId, jiraToken, fixVersionScope})`.  
`fixVersionScope` = `fixVersion = "NDB-2.12"` when `?fixVersion=` present (`component.js:55`), else `null`.

**Per-KPI JQL builder** (`shared/src/domain/componentReportDerive.ts:191-217` `buildComponentKpiJql`):

```
(component = "X" OR "Primary Component" = "X") AND (teamBaseFilter) AND (kpiBaseQuery) AND (fixVersionScope)
```

- `componentClause`: `(component = "X" OR "Primary Component" = "X")` with `escapeJqlString` (`componentReportDerive.ts:196-197`).
- `teamBaseFilter`: `teamBoardConfig.json:15` `teams[teamId].baseFilter` e.g. NDB `(project in (ERA, NDBECO) OR (project in (ENG, FEAT, ...) AND ...))` via `getProductMeta(teamId).baseFilter` (`componentReportService.js:174,186`). Product-agnostic via `productService.getBaseFilter` (see `shared/src/services/kpiJqlService.ts:197-213` `buildKpiCombinedJql`).
- `kpiBaseQuery`: each `kpiConfig.json` entry `baseQuery` (e.g. `issuetype = Bug AND priority = "Blocker - P0"`, or `filter = NDB-Top-CFD`, or `deferred` label). Normalized `type → issuetype` at `componentReportDerive.ts:179`. Resolved via `resolveKpiJql` when `filter=` form (`kpiJqlService.ts:139-191`).
- `fixVersionScope`: `fixVersion = "NDB-2.12"` from `component.js:55` when user selects release; `null` when no release filter or for deferred chips.

**`*-deferred` handling via `labelPrefix`** (`componentReportService.js:182-188`, `componentReportDerive.ts:201-207`, `kpiJqlService.ts:331-335`):

- Detection: `isDeferred = kpi.name.toLowerCase().includes("deferr") || baseQuery.toLowerCase().includes("deferred")` (`componentReportService.js:183`).
- When deferred: `kpiBaseQuery` is replaced with `labels = "{prefix}-deferred"` where `prefix = labelPrefix.replace(/-+$/,'')` (`componentReportService.js:185`, `componentReportDerive.ts:204`). `labelPrefix` from `teamBoardConfig.json:17` e.g. NDB `ndb-` → `ndb-deferred`, Prism-Infra `prisminfra-` → `prisminfra-deferred`. Product-agnostic — never hardcode `ndb-deferred`.
- For deferred chips: `teamBaseFilter = null` and `fixVersionScope = null` (release-agnostic, per `componentReportService.js:186-187` `isDeferred ? null : meta.baseFilter`). Deferred JQL is **not** scoped to fixVersion — a ticket with `labels = ndb-deferred` is deferred regardless of current release.
- Example deferred JQL: `(component = "Storage" OR "Primary Component" = "Storage") AND (labels = "ndb-deferred")` (no teamBaseFilter, no fixVersion).

**Live counts**: each KPI JQL executed via `jira.searchCount(jql)` (`componentReportService.js:193`), returned with `cited: { jql }` per KPI for dual-action (count→drill, Open in JIRA→jql) (`componentReportService.js:195`). Errors captured as `error` field, not thrown.

Response shape `GET /api/component/kpi-breakdown`:
```json
{
  "component": "Storage",
  "teamId": "ndb",
  "labelPrefix": "ndb-",
  "releasePrefix": "NDB-",
  "kpis": [
    { "id": "top-cfd", "name": "Top CFDs", "baseQuery": "filter = NDB-Top-CFD", "jql": "(component = \"Storage\" OR \"Primary Component\" = \"Storage\") AND ((project in (ERA, NDBECO) OR ...)) AND (filter = NDB-Top-CFD) AND (fixVersion = \"NDB-2.12\")", "count": 7, "cited": { "jql": "(component = \"Storage\" OR \"Primary Component\" = \"Storage\") AND ..." }, "deferred": false },
    { "id": "deferred-bugs", "name": "Deferred Bugs", "baseQuery": "labels = \"ndb-deferred\"", "jql": "(component = \"Storage\" OR \"Primary Component\" = \"Storage\") AND (labels = \"ndb-deferred\")", "count": 3, "deferred": true }
  ],
  "fetchedAt": "2026-12-15T10:00:00.000Z"
}
```

---

## Ownership resolution (header)

Owner → Director → Exec chain is **not** hardcoded; see `ComponentReport-requirements.md` § Ownership. Resolved via `shared/src/domain/componentReportDerive.ts:135-171` `resolveComponentOwner` (browser-safe SoT) called from `componentReportService.js:134-137` `resolveOwner` with `teamBoardConfig.json:164-210` `leadership` + `211-216` `componentOwnership`:

1. `componentOwnership[Storage]` override → `Akshay Chandak` (cites `teamBoardConfig.json:211` `componentOwnership[Storage]` + `ndbLeaderOrgConfig.json:49` `leaders[naveen].managers[Akshay Chandak]`).
2. Else JIRA `lead` from `GET /rest/api/2/project/ERA/components` (`componentReportService.js:64` `lead`).
3. Director via `findDirectorForOwner` (`componentReportDerive.ts:63-86`) — Storage `Akshay` → `Naveen Kumar` (`leaders[naveen].displayName`, `role dev_senior_director`).
4. Exec `Ramesh Velureunni` (`leadership.root.displayName` `teamBoardConfig.json:166`).
5. If `lead == null` and no override → `owner: {displayName:"Unassigned", source:"unassigned", cite:"fetchComponentsFromERA lead=null"}` (`componentReportDerive.ts:164-170`). Enforced by `agent-pack/loom/rules/evidence-first.mdc`.

---

## Client-side derivation (post-fetch)

After payload fetched once per component, UI derives per-fixVersion groups via `primaryFixVersion` / `sortFixVersions` (`componentReportDerive.ts:331-359`) using `releasePrefix` (`NDB-`) + `activeVersionNames` (`["master","Era Future"]`) from `teamBoardConfig.json:18-22`. No re-fetch on release filter change for project breakdown (payload already contains all fixVersions); KPI breakdown **does** re-fetch when `fixVersion` changes because JQL includes `fixVersionScope`.

**Available releases** from `deriveAvailableReleases` (`componentReportDerive.ts:374-381`) — only versions matching `releasePrefix` (`NDB-\d+`) or `activeVersionNames` (`master`) appear as chips; ancient `Era 1.0`/`Triage` excluded.

---

## Data shapes

### Component issue (normalised via `normaliseIssue` `componentReportDerive.ts:278-298`)
```json
{
  "key": "ERA-56789",
  "summary": "Storage write path OOM",
  "status": "In Progress",
  "statusCategory": "To Do",
  "priority": "Blocker - P0",
  "priorityOrder": 0,
  "assignee": "Anil Kumar",
  "fixVersions": "NDB-2.12,master",
  "issuetype": "Bug",
  "age": 34,
  "created": "2026-04-10T09:00:00Z",
  "parentKey": "FEAT-123"
}
```
`age` = `ageInDays(created)` (`componentReportDerive.ts:234-236`) `Math.floor((now - created)/86400000)`.

### Component health (`deriveComponentHealth` `componentReportDerive.ts:396-415`)
```json
{
  "componentName": "Storage",
  "status": "yellow",
  "verdict": "AT RISK",
  "p0Count": 2,
  "p1Count": 5,
  "outstandingCount": 34,
  "deferralPercent": 12,
  "avgAge": 27
}
```
RAG: `p0>3 || p1>8 → red/CRITICAL`; `p0>0 || p1>5 → yellow/AT RISK`; else `green/ON TRACK`.

### KPI chip (from `GET /api/component/kpi-breakdown`)
```json
{ "id": "top-cfd", "name": "Top CFDs", "jql": "(component = \"Storage\" OR \"Primary Component\" = \"Storage\") AND (...)", "count": 7, "cited": { "jql": "(component = \"Storage\" OR \"Primary Component\" = \"Storage\") AND (...)" }, "deferred": false }
```
Every KPI chip renders dual-action: count click → drill panel, `Open in JIRA` → `cited.jql` URL. Deferred chips show `*-deferred` chip with release-agnostic JQL `labels = "ndb-deferred"`.

---

## Caching

| Data | Cache | TTL |
|------|-------|-----|
| Component list | `req.session.componentListByProject[projectKey]` (`component.js:18-21`) + `GET /rest/api/2/project/{key}/components` live | 1 h; `?refresh=true` bypass |
| Component payload (8 JQLs) | Per-component `useState` in `useComponentReport.js` | Session; no re-fetch until remount or manual refresh |
| KPI breakdown | No session cache; per-request `searchCount` live | Per `fixVersion` selection (deferred chips cached implicitly as `fixVersionScope=null`) |
| Component health | Derived from payload via `deriveComponentHealth` | Same as payload |

---

## Error handling

| Scenario | HTTP | Client |
|----------|------|--------|
| Component list fetch fails | 500 | Toast + retry `Fetch Components` |
| JIRA token expired | 401 | `component.js:13,30` returns `401 {error:"JIRA token required"}` → redirect to login |
| Unknown team | 400 | `component.js:16` `Unknown team '...'` |
| Component not in JIRA `GET .../components` | 200 with empty `components[]` | Show empty state + `Unassigned` if header requested |
| JQL parse error (bad kpiBaseQuery) | `kpis[].error` populated, `count:null`, `cited.jql` still returned for debugging | Chip shows `—` with error tooltip, not spinner |
| Partial JQL failure (1 of 8 payload queries) | 200 | `safeJqlSearch` returns `{issues:[]}` for failed bucket; other buckets render |
| `lead == null` | 200 | Header owner `Unassigned` with cite `fetchComponentsFromERA lead=null` per `evidence-first.mdc` |
| Bundle health stale | — | Falls back to live `deriveComponentHealth` from payload |

