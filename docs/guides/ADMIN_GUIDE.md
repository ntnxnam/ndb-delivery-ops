---
product: NDB Delivery Ops
lastUpdated: 2026-12-05
coversVersion: "3.1"
env: prod
source: doc-admin-guide @ 2026-12-05
---

# Admin Guide

> For architects / admins. Maintained by `doc-specialist` via `doc-admin-guide`.

## Prerequisites

- Node 20+, PM2, Nginx
- JIRA PAT (Bearer per D40) — `JIRA_PAT` env

## Installation

```bash
./scripts/start.sh   # backend 8001, frontend 8899
./scripts/stop.sh
```

## Configuration

| Setting | File | Notes |
|---|---|---|
| `JIRA_PAT` | env | Bearer only, no Basic |
| Team boards | `server/config/teamBoardConfig.json` | customfield_10360 for sprints |
| Quality column | `server/config/releaseVersionsColumnsConfig.json` (`columns.quality`) | Description documents 2 rows (Functional/System) × 2 cols (Manual/Automation); TCMS service `server/services/tcmsService.js` (time-filtered metrics via `/api/v1/all_test_cases/aggregate/metrics`, `time_filter=all|four_weeks`, `target={milestone}-qcow2`) |
| Risk trail | `client/src/utils/riskHistoryDisplay.js` (SoT `RAG_COLORS`) + `server/services/releaseHistoryService.js` (`includeRiskIndicator:true`) | `POST /api/jira/release-items-history` → `checkpointHistory[key].riskIndicator`; out-of-scope: FeatureDashboard/EmailSender (see data-layer dispositions) |
| RBAC | `server/config/allowedUsers.json` + `server/routes/auth.js::LEGACY_PERMISSION_MAPPING` | Keep client mirror in sync |
| SMTP | `mailrelay.dyn.nutanix.com:25` | No auth; see `server/services/emailService.js` (sacred) |
| OnCalls V2 | `server/config/oncallConfig.json` + `server/services/oncallDashboardV2.js` + `oncallGapService.js` | Timeframe pills `7d`/`15d`/`1M`/`1Q`/`2Q`/`1Y`/`18M`/`Overall` (`Overall` = no date clause); workflow buckets `needInfoDays` (10) / `waitingForCustomerDays` (21) / `agedOpenDays` (14); gap taxonomy duds/NDB gaps/other-team + NDB sub-drill (`gapProjectPrefixes` tenant override, default `NDB`); health MTTR/throughput; component hotspot. See [Oncalls requirements](../pages/Oncalls-requirements.md) + [Oncalls data-layer](../pages/Oncalls-data-layer.md) + [API — OnCalls V2](../api/jira.md#oncalls) |
| CFD/CFI V2 | `server/config/cfdcfiConfig.json` + `server/services/cfdcfiDashboardV2.js` + `cfdcfiConfigResolve.js` + `cfdcfiStacksService.js` | Timeframe pills `7d`/`15d`/`1M`/`1Q`/`2Q`/`1Y`/`18M`/`Overall` (`Overall` = no `resolved >=` clause); heroes Open/Aged/P0/P1/Closed-window + health MTTR/throughput/aged-share; 6 breakdowns byComponent/byFixVersion/ageBuckets/testEscape/rootCause/linkage; boomerang `ndb-*-deferred ∩ baseScope` rate + byComponent/byFixVersion (`releaseVersionsEmailConfig.json` drives label enumeration); customFields Test Escape `12672`/Root Cause `12670`/Corrective `12674`/RCA `40067`; `SimpleCache(5m)` per `team:timeframe`. See [CFD/CFI feature](../pages/cfdcfi/feature.md) + [CfdCfi data-layer](../pages/CfdCfi-data-layer.md) + [API — CFD/CFI V2](../api/cfdcfi.md) |
| Quality Loop (hardcore fix) | `server/config/qualityLoopConfig.json` + `server/services/qualityLoopService.js` + `server/services/tcmsService.js:fetchReleaseQI` + `server/utils/qualityLoopPeriod.js`/`qualityLoopTarget.js`/`qualityLoopStore.js` + `client/src/components/QualityLoop/*` | **Shipped SoT:** `loadReleasesFromJira(teamId,jira)` → `GET /rest/api/2/project/{projectKey}/versions` filtered by `products[teamId].releasePrefix` (D1 fallback `NDB-`) — future `gaDate>today` hidden. **TCMS QI:** `fetchReleaseQI(release, teamTcmsCfg)` where `teamTcmsCfg=getTeamById(teamId)?.tcms\|\|cfg.tcms`, reused via `sharedQiByRelease` across shipped + releases strip + scorecard `last_release_qi`. **Team scoping:** `getTeamScopedKpiBase` `lifecyclePhase=postrelease` → base only else `teamFilter AND base`; `withTeamFilter` belt-and-braces on `jqlFixShipped`/`jqlOutstanding`. **Cache:** `qualityLoopCache` 300s + `cfgCache` mtime. **SvpPulse:** `SvpPulseSection` 5 cards `deriveSvpCards(stages)` + `SvpExpandPanel` + Esc + `ServiceabilityImage` `/assets/serviceability-ndb.png` 852K. **Period:** `getPeriodPills()` pills + Month/Quarter/Year picker + CY `Jan-Dec`/FY `Aug-Jul` + debounce 300ms. **Audit:** `QUALITY_LOOP_AUDIT_LOG=1` gates oncall_th 0 log. See [QualityLoop data-layer](../pages/QualityLoop-data-layer.md#hardcore-fix-2026-12-05) + [API — Quality Loop](../api/quality-loop.md) |
| `jiraFieldsConfig.json` | `server/config` + `client/src/config` | Single SoT for fields+labels JQL taxonomy (fields: 8 cats checkpoint/people/content/links/indicators/classification/relationships/agile; labels: porExclude, lifecycle{deferred,mustfix,wishlist,longTermFunded,extension}, dependency.trainAsk, testType.systemTest) — consumers via `server/utils/jiraFieldsConfig.js` getFieldId/getLabelJql and `client/src/utils/jiraFields` + fieldConfig ensureLoaded() via `GET /api/config/jira-fields` |
| Teams Config (filter/sprint/people) | `server/config/teamBoardConfig.json` + `shared/src/services/teamBaseJqlService.ts` + `server/utils/sprintCalendar.js` | **Filter:** `is_shared_project` + `custom_project_key` (e.g. `ERA,NDBECO` private) + `components` (≥1, validated across ENG + 10 horizontals `ENG,FEAT,ONCALL,TH,SDL,TECHPUBS,SR,LEG,ACP,LBDR`) → `buildTeamBaseJql` → `(project in (ERA,NDBECO) OR (project in (shared 10) AND (component in (…) OR "primary component" in (…) OR assignee in (…) OR issuetype …)))`. **People:** `leader_outlook_dls[3]` (PM/Dev/QA) auto → `assignee in (membersOf(PM) OR membersOf(Dev) OR membersOf(QA))` inner OR with 8 contact rows (`team`/`serv_team`/`doc_team`/`security_team`/`legal`/`documentation`/`trade_compliance`/`others` each `{entries,isDL}`) via `buildInnerOr`; client `TeamForm.js:buildPreview` parity. **Sprint:** `boardId` + `sprintCalendar:{s1StartIso,sprintDays}` (default 21d, `snapSprintDays` 7/14/21) inferred from recent 10 sprints median (`inferSprintCalendarFromSprints` capped 4 pages), manual override allowed. Preview indented `formatJql`, saved as `base_jql`+`baseFilter`. See `docs/pages/Admin-*` + `docs/api/admin.md#post-apiteams`. |

## Teams Config — filter/project + people/roles + sprint/board

> Canonical: `docs/pages/Admin-requirements.md` + `Admin-data-layer.md` · API: `docs/api/admin.md#post-apiteams` · Code: `shared/src/services/teamBaseJqlService.ts` (SoT `SHARED_PROJECTS_ALL`=10), `apps/delivery-ops/server/services/teamAdminService.js` (`buildBaseJqlFromTeam`), `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js` (`buildPreview`/`formatJql`), `server/utils/sprintCalendar.js` (`inferSprintCalendarFromSprints` recent-10, `snapSprintDays`).

### Filter / project shape

| Mode | JQL generated |
|------|---------------|
| **Shared Project** (`is_shared_project: true`, `custom_project_key: null`) | `project in (ENG, FEAT, ONCALL, TH, SDL, TECHPUBS, SR, LEG, ACP, LBDR) AND (component in (…) OR "primary component" in (…) OR assignee in (…) OR issuetype in ("Era Oncall","ERA Oncall"))` |
| **Not Shared / Custom** (`is_shared_project: false`, `custom_project_key: "ERA,NDBECO"`) | `(project in (ERA, NDBECO) OR (project in (ENG, FEAT, ONCALL, TH, SDL, TECHPUBS, SR, LEG, ACP, LBDR) AND (component in (…) OR "primary component" in (…) OR assignee in (…) OR issuetype in ("Era Oncall","ERA Oncall"))))` |

- 10 shared = `ENG` + 9 horizontals `FEAT,ONCALL,TH,SDL,TECHPUBS,SR,LEG,ACP,LBDR` (`shared/src/services/teamBaseJqlService.ts:SHARED_PROJECTS_ALL`, `LEGACY=[]`). NDB private is `ERA,NDBECO` per 2026-11-24 sample; other teams comma-separate their private keys.
- Components are required (≥1) — validated against `GET /rest/api/2/project/{key}/components` for ENG + each horizontal; suggestions in `TeamForm.js:KNOWN_COMPONENTS` (Atlas).
- `base_jql` + `baseFilter` both persisted for compat; `sprintScope` derived via `sprintScopeFromBaseFilter` (strip `ORDER BY` + trailing `statusCategory != Done`) is never stored.

### People / assignee inner OR

```
assignee in (
  membersOf("PM-DL") OR membersOf("Dev-DL") OR membersOf("QA-DL")  ← leader_outlook_dls[3]
  OR membersOf("contact DLs")                                      ← 8 rows where isDL=true
  OR handle1, handle2                                               ← 8 rows where isDL=false
)
```

- **Leadership DLs — PM / Dev / QA (3):** dedicated inputs `pmDL`/`devDL`/`qaDL` → `leader_outlook_dls: string[0..3]` (trimmed, deduped) → auto `membersOf` inner OR; also stored for email distribution. No re-typing in Contacts needed.
- **Role / Function Contacts — 8 rows:** `team`/`serv_team`/`doc_team`/`security_team`/`legal`/`documentation`/`trade_compliance`/`others` each `{entries: string[], isDL: boolean}` → `ChipInput` (Enter/`,`/paste/`blur` add, 24px × remove, `DL` checkbox `→ membersOf` vs `→ handle` label). All rows combined via `dedupeTrim` into single `assignee in (…)` clause inner-ORed with `component` / `"primary component"` / `issuetype` — see `shared/src/services/teamBaseJqlService.ts:buildInnerOr` SoT.
- UX guard: typing a chip without pressing Enter still commits on blur — Save never ignores visible input. Preview updates live; `baseFilterTouched` preserves manual override on edit.

### Sprint / board + calendar (S1 + 21d, recent-10)

| Field | Type | Notes |
|-------|------|-------|
| `boardId` | `number \| null` | Board number from Jira Agility board URL (`/rest/agile/1.0/board/{id}`) — one per team, not per component. InputMode numeric, strip non-digits. |
| `sprintCalendar.s1StartIso` | `YYYY-MM-DD` | S1 start date — prefers sprint named `S1`/`Sprint 1` else earliest dated sprint; manual date input allowed. |
| `sprintCalendar.sprintDays` | `1–90` int, default **21** | Sprint length snapped via `snapSprintDays`: 6–9→7, 13–16→14, 19–22→21 else rounded. Inferred from **recent 10** sprints median (`dated.slice(-10)` when >10) so 15×14d old + 8×21d recent correctly yields 21d. Fallback 21d when no durations. Manual number input 1–90. |

- Collection: `server/utils/sprintCalendar.js:collectSprintCalendarFromBoard` paginates `GET /rest/agile/1.0/board/{id}/sprint` (50/page, max 4 pages) → `inferSprintCalendarFromSprints`. Board load errors return `calendarError` without failing Detect; form shows manual fallback.
- UI: `Sprint Board — for full team` row has **Board #** + **Sprint duration** + **Base date S1** → **Load Calendar** (`POST /api/admin/board-calendar`) → **Auto-detect from project** (`POST /api/admin/project-scope` → best board by `projectKeyOrId`). Success shows `S1 2022-12-06 · 21 days`; missing calendar shows `Could not detect — fill manually`.
- `parseSprintCalendar` validates `ISO_DATE` + 1–90 int; `sprintCalendar` is now optional on Save (auto-detect on first board fetch) but shown as required in form when present.

## AI / NAI Configuration

All AI surfaces (chat, exec summary, release briefing, bin-packing converter) use the NAI (Nutanix Enterprise AI) gateway. Secrets are never stored in config files.

### Environment variables (canonical `NAI_*`)

Five `NAI_*` variables are canonical. No `AI_*` fallback is read — only `NAI_*` env vars (or `aiConfig.json` defaults for non-secrets) are considered.

| Var | Secret? | Required | Default / fallback | Notes |
|---|---|---|---|---|
| `NAI_API_KEY` | yes | Required for any AI call | *(none)* — must be set in `server/.env` | NuToken from `tokens.corp.nutanix.com`. No fallback file. Server error: `NAI_API_KEY is not set. Retrieve the key from tokens.corp.nutanix.com and set it in server/.env.` |
| `NAI_API_BASE_URL` | no | Yes, if overriding | `aiConfig.json:baseUrl` (`https://tokens.corp.nutanix.com/enterpriseai/gateway/v1`) | Env overrides `aiConfig.json` (no `AI_*` fallback). Server error: `NAI_API_BASE_URL is not set…` |
| `NAI_DEFAULT_MODEL` | no | Yes, if overriding | `aiConfig.json:defaultModel` (`beam-1-501b`) | Also accepts legacy `NAI_MODEL`. Server error: `NAI_DEFAULT_MODEL is not set…` |
| `NAI_MAX_TOKENS` | no | Yes, if overriding | `aiConfig.json:maxTokens` (8192) | Env parsed as int (no `AI_*` fallback). Server error: `NAI_MAX_TOKENS is not set…` |
| `NAI_REQUEST_TIMEOUT` | no | Yes, if overriding | `aiConfig.json:requestTimeoutMs` (120000 ms) | Env parsed as int ms (no `AI_*` fallback). Server error: `NAI_REQUEST_TIMEOUT is not set…` |

Full table + rationale in [AI_API_CONFIGURATION.md](./AI_API_CONFIGURATION.md) and [NAI_API_SETUP.md](./NAI_API_SETUP.md).

### Precedence diagram

```
per-call override (aiConnector options)
        │
        ▼
  NAI_* env var (no AI_* fallback)
        │
        ▼
  aiConfig.json  (server/config/aiConfig.json)
  { baseUrl, defaultModel, maxTokens, requestTimeoutMs }
        │
        ▼
  missing → throw actionable error naming the NAI_* var
```

- **Secrets** (`NAI_API_KEY`): env only — never in `aiConfig.json`.
- **Non-secrets** (`NAI_API_BASE_URL`, `NAI_DEFAULT_MODEL`, `NAI_MAX_TOKENS`, `NAI_REQUEST_TIMEOUT`): `NAI_*` env → `aiConfig.json` → throw `NAI_* is not set` (no `AI_*` fallback).
- Implementation: `shared/src/connectors/aiConnector.ts` and `apps/delivery-ops/server/.env.example`.

### Bin-Packing Converter — server / auth

| Concern | Detail |
|---|---|
| Route | `POST /api/bin-packing/convert` → `apps/delivery-ops/server/routes/binPackingConvert.js` (mounted at `/api/bin-packing` in `server/index.js`) |
| Auth | `apiLimiter` + `validateJiraTokenMiddleware` — same guard as `POST /api/ai/chat` and `/api/jira-digging`. Unauthenticated requests receive 401 before any file processing. |
| Input | Accepts both `multipart/form-data` (primary) and `JSON { filename, contentBase64, mimeType, productId }` (alternate). Max file 10 MB (multipart) / ~13 MB b64 (JSON). |
| Body parser | `bodyParser.json({ limit: '15mb' })` in `server/index.js` — raised from 1 MB to accommodate 10 MB binary (≈13.3 MB b64) via the JSON path. `bodyParser.urlencoded` also `15mb`. |
| Temp files | Per-request `mkdtemp` via `shared/src/services/csvConverterService.ts`; never executes from the upload dir (downloaded files are untrusted — see project `AGENTS.md` environment note). |

## OnCalls V2 — extra config

| Concern | Detail |
|---------|--------|
| Route | `GET /api/jira/oncalls?timeframe=&v2=` + `GET /api/jira/oncalls/v2` + `POST /api/jira/oncalls/refresh` + `POST /api/ai/oncall-concern` / `oncall-slice` — see [API — OnCalls](../api/jira.md#oncalls) |
| Auth | `validateJiraTokenMiddleware` + `apiLimiter` (same as `POST /api/ai/chat`); permission `kpi_view` |
| MCP | `mcp/shared/tools/buildOncallPrompt.ts` (Loom, read-only, builds concern prompt) → `mcp/lighthouse` `generateOncallBrief` (calls NAI) |
| NDB override | `oncallConfig.json:gapProjectPrefixes` — set your tenant prefix (e.g. `["ENG","PRISM"]`) to replace `NDB` default; component-contains-NDB fallback stays |
| Overall | `Overall` pill sends no `resolved >= -Nd` clause — payload uses `seed AND statusCategory=Done` only; QA spot-check: pick one pill and verify hero JQL matches count |

## RBAC

See `RBAC_GUIDE.md` and `docs/api/` per `api-docs-required.mdc`.

## Deployment

- PM2: `pm2 start ecosystem.config.js`
- Nginx: proxy 8899 → delivery-ops

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Missing sidebar tab | Permission not mapped | Sync `LEGACY_PERMISSION_MAPPING` both sides, re-test permissions |
| 401 from JIRA | PAT expired | Rotate `JIRA_PAT`, Bearer header |
| `NAI_API_KEY is not set` on AI call | `NAI_API_KEY` missing from `server/.env` | Set `NAI_API_KEY` (NuToken from `tokens.corp.nutanix.com`); see [NAI_API_SETUP.md](./NAI_API_SETUP.md) |
| `NAI_API_BASE_URL is not set` | No `NAI_API_BASE_URL` env and `aiConfig.json` missing/misconfigured | Set `NAI_API_BASE_URL` in env or ensure `server/config/aiConfig.json` has `baseUrl` |
| 401 on `POST /api/bin-packing/convert` | Missing/invalid JIRA Bearer token | Same fix as `POST /api/ai/chat` — supply `Authorization: Bearer <JIRA_PAT>` |
| 401 on `POST /api/ai/oncall-concern` / `oncall-slice` | Missing JIRA token / `kpi_view` | Supply `Authorization: Bearer <PAT>`; check `allowedUsers.json` maps `kpi_view` |
| 413 / 422 on bin-packing upload | File > 10 MB or unsupported type | Reduce file or convert to CSV/XLSX; see [CSV_CONVERTER_GUIDE.md](../product/CSV_CONVERTER_GUIDE.md) |
| TCMS Quality shows "Not Set" | TCMS timeout / no runs in window | Check TCMS reachability; Last 4 weeks shows Not Set when no runs in window (no fallback to Overall). Time-filtered calls use `/api/v1/all_test_cases/aggregate/metrics` (`time_filter=four_weeks`, `target={milestone}-qcow2`). |
| TCMS Functional/System identical | Clone caveat (pending `test_category` filter) | Expected until TCMS ships filter; see `docs/tcms-rows-followup.md` |

## Appendix

Full env var table in `TECH_DESIGN.md`.
