# Component Report — Requirements

**Route**: `/component-report`  
**Component**: `ComponentReport`  
**Permission**: `RELEASE_VERSIONS_VIEW`  
**Audience**: director, RM — component-level bug health (Director+ primary, per Goal Card DONE WHEN 1)

---

## Purpose

The Component Report is a **component-as-its-own-company** business-state dashboard. For any selected component (e.g. Storage, Networking) it shows health + ownership + projects in 3 buckets × released/unreleased + team KPIs sliced to that component — enabling a director to answer “state of business in that component” in one sentence from the header + KPI chips without opening JIRA.

---

## Component header (first viewport, not below tables)

The header is the first DOM in viewport at `/component-report?component=Storage` (`data-testid="component-header"`). It contains:

| Field | Content | Source / cite |
|---|---|---|
| Component name | `Storage` | URL param `?component=Storage` validated against `GET /api/component/list` |
| Owner | `Akshay Chandak` (initials `AC`) | Ownership chain below — cite `teamBoardConfig.json:211 componentOwnership[Storage]` or `GET /rest/api/2/project/ERA/components lead.displayName` via `componentReportService.js:64` |
| Director | `Naveen Kumar` (`dev_senior_director`) | `teamBoardConfig.json:171-178 leadership.root.children[Naveen]` resolved via `componentReportDerive.ts:63 findDirectorForOwner` |
| Exec | `Ramesh Velureunni` (`ramesh.velureunni`) | `teamBoardConfig.json:166 leadership.root.displayName` (VP Engineering — NDB Dev Leadership) — present on every header |
| Health RAG + verdict | `yellow / AT RISK` + `p0Count`/`p1Count` | `GET /api/component/health` → `deriveComponentHealth` (`componentReportDerive.ts:396`) — RAG cited, not invented |

Example Storage chain (per `ndbLeaderOrgConfig.json:49` + `teamBoardConfig.json:211`):
```
Component Storage → owner Akshay Chandak (Dir, under Naveen) → director Naveen Kumar (Sr Dir) → exec Ramesh Velureunni
```
Cite per name: `teamBoardConfig.json:211` (`componentOwnership[Storage]`), `ndbLeaderOrgConfig.json:49` (`leaders[naveen].managers[Akshay Chandak]`), `teamBoardConfig.json:166` (`leadership.root`).

### Ownership chain (authoritative)

Priority (implemented in `shared/src/domain/componentReportDerive.ts:135-171` `resolveComponentOwner`):

1. **Team Management override** (`componentOwnership` map) — `teamBoardConfig.json:211-216` `teams[teamId].componentOwnership` per-team map persisted via `teamAdminService` + `teamConfig.js:257-287` `getComponentOwnership`/`getComponentOwnerForComponent`. Keys may be exact (`Storage`) or regex (`/Storage.*/`), case-insensitive. When `matchComponentOwnership` (`componentReportDerive.ts:97-133`) hits, owner is `{displayName: ownerDisplayName, source:"componentOwnership", cite:"teamBoardConfig.json componentOwnership[Storage]"}`.
2. **JIRA component lead** — `GET /rest/api/2/project/{projectKey}/components` `lead` (`displayName`/`name`/`key`/`active`) fetched by `componentReportService.js:49-68` `fetchComponentsFromERA`. Never discarded — mapped as `lead` at `componentReportService.js:66`. Cite `GET /rest/api/2/project/{key}/components lead.displayName` when used (`componentReportDerive.ts:158`).
3. **Unassigned fallback** — if `lead == null` and no override, header shows `Unassigned` with cite `fetchComponentsFromERA lead=null` (`componentReportDerive.ts:164-170` `source:"unassigned"`). No invented fallback name (enforced by `agent-pack/loom/rules/evidence-first.mdc`: “if lead null show Unassigned”).

Director and exec are resolved from the **leadership tree** (`teamBoardConfig.json:164-210` `leadership.root` → `children: [Naveen Kumar, Pranay Ega, Jovan Cukalovic, Ashish Kumar, Anil Madan]` under `Ramesh Velureunni`). `findDirectorForOwner(ownerName, leadership)` at `componentReportDerive.ts:63-86` walks `leadership.leaders[].managers[]` / `reports[]` to map owner → director. `findExec(leadership)` at `componentReportDerive.ts:88-95` returns `root.displayName` (`Ramesh Velureunni`). Inventory via `apps/delivery-ops/server/utils/leadershipTree.js`.

Product-agnostic: `getTeamLeadership(teamId)` / `getComponentOwnership(teamId)` in `teamConfig.js:257-287` scope per `productId`/`teamId`; NDB `defaultTeamId` `ndb`, but any team in `teamBoardConfig.json:teams[]` may define its own `leadership` + `componentOwnership`.

---

## User Stories

| ID | Story | Evidence |
|----|-------|----------|
| CR-01 | As a director, I can see a health status (green/amber/red) for each component at a glance — header is first viewport. | `GET /api/component/health` → `verdict`/`status` with `data-testid="component-header"` |
| CR-02 | As a director, I can filter by release to scope to current-release issues — released/unreleased evident per fixVersion. | `GET /api/component/kpi-breakdown?fixVersion=` + `availableReleases` |
| CR-03 | As an RM, I can see P0 blockers per component with age badges. | `outstanding` list `priorityOrder` + `age` |
| CR-04 | As an RM, I can see P1 criticals per component. | Same |
| CR-05 | As an RM, I can see other-priority issues bucketed by component. | Same |
| CR-06 | As an RM, I can see KPI metrics per component sliced from that team's `kpiConfig` (each chip `count + cited.jql`). | `GET /api/component/kpi-breakdown` `kpis[].cited.jql` |
| CR-07 | As an RM, I can see deferral trends — `*-deferred` chip release-agnostic via `labelPrefix`. | `labels = "ndb-deferred"` per `componentReportService.js:185` |
| CR-08 | As a user, every count links to JIRA — dual-action `count→drill` + `Open in JIRA→jql`. | `cited[].jql` |
| CR-09 | As a director, I can see component owner + director + exec in header with file:line cites — never invented. | `resolveComponentOwner` chain + `evidence-first.mdc` |
| CR-10 | As an RM, I can see three-bucket project matrix (Projects = Features/Initiatives, PSIs, Spare/Direct Tickets) × released/unreleased per fixVersion. | `projectBreakdown.byRelease` |

---

## UI Layout

The page is a single-component dashboard (selected via `?component=Storage` URL param + entity drilldown):

```
[Component picker (?component=Storage)] → [Component Header (owner/director/exec + RAG/verdict)] ← first viewport
  → [KPI chips (per-component sliced from kpiConfig — each count + Open in JIRA jql + *-deferred release-agnostic)]
  → [Three-bucket project matrix × released/unreleased tabs per fixVersion]
  → [Section A (Selected Releases) — P0/P1/Other per bucket]
  → [Section B/Binned availableReleases chips]
  → [Cleanup (staleProjects — closed but has outstanding descendants)]
```

Three-bucket matrix (`shared/src/domain/componentReportDerive.ts:418-484` `deriveComponentProjectBreakdown`):

| Bucket | Issuetypes | Released vs Unreleased |
|---|---|---|
| Projects | `Feature`, `Initiative`, `X-FEAT`, `Capability` (via `featureComponents` + `issuetype in (Feature, Initiative)` JQL) | `releasedVersions` set from `releasePrefix` + `activeVersionNames` — `fixVersion` in `NDB-*`/`master` vs not |
| PSIs | `PSI` (`issuetype = PSI`) | Same split |
| Spare / Direct Tickets | `Bug`, `Improvement`, `Task`, `Test`, `Other` with `Epic link is EMPTY` / `Parent Link is EMPTY` | Same split |

Per bucket cell: counts by work-type `Bug | TaskUnit | Improvement | Test | Other` (`WORK_TYPES` `componentReportDerive.ts:8`) with `P0/P1` sub-counts and `done` underneath (`✓N`), plus Bug top assignees inline.

---

## Permissions

- Requires `RELEASE_VERSIONS_VIEW`
- No write actions — read-only (mutate via Team Management `componentOwnership` is separate Admin page)

---

## Data Fetch Strategy

**Live JQL per component** — payload fetched via 8 JQLs (`buildComponentPayloadJQL` `componentReportService.js:72-88`) each scoped `(component = X OR "Primary Component" = X)`; KPI breakdown fetched per KPI via `buildComponentKpiJql` (`componentReportDerive.ts:191-217`) with `teamBaseFilter` + `fixVersionScope` + `labelPrefix` deferral. See `ComponentReport-data-layer.md` for full JQLs.

- Component list cached 1h (`req.session.componentListByProject`).
- Payload cached in `useState` per mount; KPI breakdown re-fetched when `fixVersion` changes (JQL includes fixVersion scope) — deferred chips are release-agnostic (`labels = "{prefix}-deferred"` via `labelPrefix`).
- Release filter: `availableReleases` from `deriveAvailableReleases` (only `NDB-*` + `master`); filtering groups by `primaryFixVersion` (`componentReportDerive.ts:331`).

---

## Edge Cases

| Case | Expected behaviour | Cite |
|------|--------------------|------|
| Component with 0 open issues | Green health `ON TRACK`; matrix all `0`; KPI chips `0` with valid `cited.jql` | `deriveComponentHealth` |
| Component lead is `null` in JIRA and no `componentOwnership` override | Header owner `Unassigned` with cite `fetchComponentsFromERA lead=null`, director `null`, exec `Ramesh Velureunni` | `componentReportDerive.ts:164-170` `evidence-first.mdc` |
| JIRA `lead` present, no override | Owner = `lead.displayName`, director via `findDirectorForOwner(lead.displayName, leadership)` | `componentReportDerive.ts:154-162` |
| `componentOwnership` override present | Owner = override `ownerDisplayName`, director via same tree, cite `teamBoardConfig.json componentOwnership[Storage]` | `componentReportDerive.ts:142-152` |
| Unknown `?component=` not in `GET .../components` | 200 with empty payload; header still shows requested name + `Unassigned` owner | `component.js:38-48` `fetchComponentPayload` with `safeJqlSearch` |
| Release filter shows no issues | Section empty state: “No issues for this fixVersion” | Client |
| KPI deferred (e.g. `*-deferred`) | JQL `labels = "ndb-deferred"` (via `labelPrefix` trimmed), no `teamBaseFilter`, no `fixVersionScope` | `componentReportService.js:182-188` |
| Age badge ≥ 60 days | Red badge | `ageInDays` `componentReportDerive.ts:234` |
| Age badge 30–59 days | Orange badge | Same |
| Age badge < 30 days | Green badge | Same |
| KPI `baseQuery` is `filter = NDB-Top-CFD` | Resolved via `resolveKpiJql` (`kpiJqlService.ts:139`) to real JQL before combining with component clause | `kpiJqlService.ts:139-191` |

---

## Acceptance Criteria

- [ ] Component list loads from `GET /api/component/list` within 2s; each entry has `lead` (or `null`) from JIRA `GET /rest/api/2/project/ERA/components`
- [ ] Header at `/component-report?component=Storage` shows `Storage` + owner `Akshay Chandak` + director `Naveen Kumar` + exec `Ramesh Velureunni` + RAG/verdict — header DOM has `data-testid="component-header"` and each name cites `file:line` (ownership chain) — invented names `Priya Nair`/`Rajesh Kumar` absent (`grep 0`)
- [ ] If JIRA `lead == null` and no `componentOwnership[Storage]`, header shows `Unassigned` (not invented)
- [ ] KPI chips per component sliced from `kpiConfig.json` `teams[teamId]` active KPIs — each chip JQL = `(component = X OR "Primary Component" = X) AND kpiJQL AND fixVersion scope` via `buildComponentKpiJql` — count via `searchCount` with `cited[].jql`; dual-action `count→drill` + `Open in JIRA→jql`
- [ ] Deferred KPI (`*-deferred`) uses `labels = "{labelPrefix}-deferred"` (e.g. `ndb-deferred`) via `labelPrefix` `ndb-` trimmed, release-agnostic (no `fixVersion` clause, no `teamBaseFilter`)
- [ ] Three-bucket matrix renders Projects / PSIs / Spare × released/unreleased with per-cell counts by work-type + P0/P1 sub-counts
- [ ] `docs/pages/ComponentReport-data-layer.md` documents real JQLs (8 payload JQLs + `buildComponentKpiJql` + deferred handling) and mirrors to `apps/delivery-ops/docs/pages/` — `docs-build` + `docs-verify` PASS, no broken links
- [ ] `agent-pack/loom/rules/evidence-first.mdc` exists with prevention clause
- [ ] Every count in every widget links to JIRA via `cited.jql`

