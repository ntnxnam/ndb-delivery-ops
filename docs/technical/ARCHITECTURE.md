# Architecture — NDB-Delivery-Ops

> **Canonical source:** the repository root [`ARCHITECTURE.md`](../../ARCHITECTURE.md)
> is the maintained architecture map, including the intent control plane
> (D47–D49). This technical snapshot is retained for historical detail and may
> lag the current pack layout.

This document describes **how the platform is structured** to support the
features defined in `FEATURE_CATALOG.md`. The architecture is layered so that
each external system (JIRA, Confluence, GitHub, AI) has exactly one connector,
and every feature surface — web page, MCP tool, agent skill — sits on top of
shared services.

## Guiding principles

1. **One feature, one place.** Each capability has a single canonical
   implementation. Anything that needs it imports it.
2. **Product-agnostic by design** (D1). The platform supports any product —
   NDB is one tenant, DataLens / NCM / future products are equally valid.
   No NDB-specific strings in code; everything is config-driven.
3. **Connectors are sacred.** All access to JIRA / Confluence / GitHub /
   Slack / Email goes through one module per system. No ad-hoc
   `axios.get(JIRA_URL/…)` inside route handlers or React components.
4. **Services own business logic.** Routes are thin. Pages are thin.
   The heavy lifting lives in a service that's reusable from the web app,
   the MCP server, or a CLI.
5. **One runtime for users.** Users interact with **one React app** on
   `:8899` (React) + `:8001` (Express) — see `AGENTS.md` fixed ports. Streamlit gets retired (see Phase D/E in the rollout).
6. **Personas drive *presentation*, not access** (D6). The role lens
   re-renders the same data using audience-appropriate style. It does **not**
   hide pages.
7. **AI is a surface, not a separate product.** The MCP server, skills,
   agents, and rules are the AI surface of the same features the web app
   exposes — not a parallel implementation.
8. **Workflows for recurring artefacts, agents for ad-hoc questions** (D9 vs D8).
   Strict adherence to Anthropic's pattern selection.

Decision IDs (D1, D6, D8, D9, etc.) reference `DECISIONS.md`.

---

## The five layers

```
┌──────────────────────────────────────────────────────────────────────┐
│ Layer 5: UI & AI surfaces                                            │
│  ┌────────────────────────────┐    ┌─────────────────────────────┐   │
│  │ delivery-ops React app     │    │ Cursor agents & workflows   │   │
│  │ (single :8899 React / :8001 Express runtime,     │    │ (TPM, RM, Team Executive, FEAT Mgr,     │   │
│  │  persona-aware sidebar)    │    │  Team Mgr, IC assistants)   │   │
│  └────────────────────────────┘    └─────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────────┘
                       ▲                              ▲
                       │ HTTP                         │ MCP / stdio
                       │                              │
┌──────────────────────────────────────────────────────────────────────┐
│ Layer 4: API + MCP tools                                             │
│  ┌────────────────────────────┐    ┌─────────────────────────────┐   │
│  │ delivery-ops server/       │    │ mcp/*/tools/                │   │
│  │ (Express routes, thin)     │    │ (one tool per feature)      │   │
│  └────────────────────────────┘    └─────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────────┘
                       ▲                              ▲
                       │                              │
                       └──────────────┬───────────────┘
                                      │
┌──────────────────────────────────────────────────────────────────────┐
│ Layer 3: Services (business logic, shared across surfaces)           │
│   releaseService    statusService    capacityService                 │
│   timelineService   predictabilityService  kpiService                │
│   confluencePublishService   triageService   sprintService           │
└──────────────────────────────────────────────────────────────────────┘
                                      ▲
                                      │
┌──────────────────────────────────────────────────────────────────────┐
│ Layer 2: Domain models + shared types                                │
│   Release, Sprint, Ticket, Persona, RAG, RiskScore, …                │
│   (one TS definition, imported by services and surfaces)             │
└──────────────────────────────────────────────────────────────────────┘
                                      ▲
                                      │
┌──────────────────────────────────────────────────────────────────────┐
│ Layer 1: Connectors (one per external system)                        │
│   jiraConnector    confluenceConnector                               │
│   githubConnector  aiConnector (LLM)                                 │
└──────────────────────────────────────────────────────────────────────┘
```

### Layer 1 — Connectors

Lives in `shared/src/connectors/` (one module per external system, re-exported via `@portfolio-delivery-ops/shared`).
Each connector:
- Owns auth (PAT, OAuth, API key)
- Owns retries, timeouts, error wrapping
- Returns typed responses (from Layer 2 domain models)
- Has no business logic — it's a pure adapter

| Connector | Purpose | Replaces |
|---|---|---|
| `jiraConnector` | All JIRA Data Center REST + Agile API calls. Auth: PAT as `Authorization: Bearer` only (D40). | `shared/src/connectors/jiraConnector.ts`. MCP private copies deleted (D40, D44). |
| `confluenceConnector` | All Confluence REST calls | `shared/src/connectors/confluenceConnector.ts`. Express via `confluenceClient.js`. Python `tpm-confluence-tools` remains until Phase F. |
| `githubConnector` | GitHub commits / PRs / repos / CI signals | `shared/src/connectors/githubConnector.ts`. `leadership_commit_report` is a thin adapter. |
| `slackConnector` *(new)* | Read channels, post messages, DM agent (D3) | Deferred — no caller yet. Do not add an unused client. |
| `emailConnector` | Send digests; SMTP transport only | `shared/src/connectors/emailConnector.ts`. Express `emailService` keeps templates. |
| `aiConnector` | LLM transport only (`chatCompletion`) — no domain prompts | `naiService.chatCompletion` internals (now delegates here) |

### Layer 2 — Domain models

Lives in `shared/types/`. Pure TypeScript types + small helpers (no IO).

```ts
// shared/types/release.ts
export interface Release { name: string; ec: Date; cc: Date; pg: Date; status: RAG; … }
export type RAG = 'green' | 'amber' | 'red';
export interface Ticket { key: string; summary: string; issueType: IssueType; … }
```

Both server-side services and React components import from here.

### Layer 3 — Services

Lives in `shared/src/services/` (consumed by `apps/delivery-ops/server` and `mcp/*`). Each service owns
one domain's business logic. A service:
- Calls connectors (Layer 1)
- Uses domain models (Layer 2)
- Is stateless — every call is self-contained
- Is reusable from Express routes (Layer 4) and MCP tools (Layer 4)

Status legend: ● shipped (TS lives in `shared/services/`), ◐ partially
shipped, ○ planned. Service names that ended up different from the original
plan are noted in parens. See `CONSOLIDATION.md` for the per-capability port
status.

| Service | Status | Owns | Used by |
|---|---|---|---|
| `productService` (D1, D34) | ● | Resolve `productId` → `projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar`, audience overrides, Confluence space. Reads `teamBoardConfig.json`. The **only** source for these D1 inputs. | every service that touches external systems |
| `payloadJqlService` (#1a, D36) | ● | Build the **6-bucket** release JQL union (added `epics_of_projects` — Bucket 1B). Exposes `buildEngineeringPayloadJql` (project-scoped, legacy) and `buildReleasePayloadJql` (cross-project). Group 2 builder: `getMovedOutQuery` (single broad `fixVersion was X AND fixVersion not in X`). Group 3 builders: `getLongTermProjectsQuery`, `getLongTermEpicsQuery`, `getLongTermWorkQuery` (take `futureReleases[]`). Wishlist + deferred + extension sidecars. | release dataset, group 2/3 analytics, clickable JQL hyperlinks |
| `ticketFetchService` (#17) | ● | 8-clause cross-project FEAT-walk JQL. Optional `projectKey` scoping. Builds both JQL and JIRA URLs. | `/api/jira/issue-breakdown` (live), TaskBreakdownCell, future skills |
| `releaseDatasetService` (#1b Phases 1+2+3) | ◐ | "Trunk": fetch raw issues across **3 groups and 6 Group-1 buckets** in parallel, dedup within release (`fetchReleaseData`); add derived columns and assemble cross-release dataset (`processMaster`). **Now defaults to Release Payload** (no project scope — ERA + FEAT + TECHPUBS + all contributors). Group 2 (`moved_out`) and Group 3 (long-term funded, 3 buckets) included in every sync. `fetchBucket.projectKey` is optional (omit = Release Payload; set = Engineering Payload for legacy EM/IC views). Cache + sync + changelog enrichment landed in Phase 3. `ProcessedTicket` interface now 56 columns (added date, people, content, links, sprint fields). | analytics consumers, release dataset cache, SyncHub endpoint |
| `releaseClassificationService` | ● | Parse/classify/sort release names (`NDB-2.11`, `DataLens-X-EA`). Major/Minor / Maintenance / Patch / Pre-release / Unknown. D1 via `productPrefix`. | dataset assembly, release-readiness comparators |
| `issueGroupsService` | ● | 6-group + work-type mapping (Story/Task/Bug/etc → logical group). | dataset assembly, group filter JQL |
| `resolutionCategoriesService` | ● | 4-bucket resolution mapping (Done/Dupe/Won't-do/Other). | dataset assembly, completion logic |
| `sprintsService` | ● | Sprint enumeration over a fixed-cadence calendar. D1 via `SprintCalendar` config (NDB = 2024-10-23 + 21-day). | dataset assembly, future sprint dashboards |
| `releaseInsightsService` (#3, first slice) | ◐ | `computePayloadMetrics` (planned_total / completion_pct / group shares / pre-BC signals / tail-share-at-GA) + `computeLabelAnchoredMetrics` (deferred + carry-over). Operates on processed `ProcessedTicketWithDerived[]` from `releaseDatasetService`. Currently Engineering Payload (D36). Remaining slices: flow / triage debt / cohort / cycle-time / pace / `computeReleaseMatrix` / `computeTeamMatrix`. | future release dashboards, team-exec reports |
| `velocityService` (#2) | ● | 3-stream sprint velocity (Dev / QA-Verif ×0.33 / QA-Test) from cached tickets; live `searchCount` fallback. | `GET /api/release-dataset/velocity`, Release Brief |
| `landingForecastService` (#4) | ● | MVP landing date (`fallback_running`) from trunk outstanding + trailing velocity; live `searchCount` fallback. Shared `assembleLandingForecast`. | `GET /api/release-dataset/forecast`, Release Brief `LandingForecastPanel` |
| `qualityLoopService` (Quality Loop, SvpPulse) | ● | Orchestrate **Quality Loop** `GET /api/quality-loop` — 6-stage loop (shipped via JIRA versions SoT + TCMS QI reuse, field manual+linked, oncall_th in/resolved/open, became via `linkedIntoJql`, critical Top, back_in_product via `releasedVersions`) + trend/burndown + releases + scorecard 9 rows; `sharedQiByRelease` QI reuse, `loadReleasesFromJira` prefix-aware, `qualityLoopCache 300s`, `withTeamFilter` belt-and-braces, `toMonthList` today-cap, `QUALITY_LOOP_AUDIT_LOG`. SvpPulse 5-card stats-first is pure projection `deriveSvpCards(stages)` — no new JQL. | `GET /api/quality-loop`, `PUT /manual/:month`, `GET /preview`, `POST /publish`; `QualityLoopPage` + `SvpPulseSection` + `useQualityLoop` (300ms debounce, `getPeriodPills()`), `TrendPanel`, `CohortStrip`, `Scorecard`, `SalesforceSection` |
| `dateMoverService` (#10, D30/D31) | ● | Move gate date (JIRA FEAT + Confluence audit + rollback, or release-config slip + sprint extension) with **mandatory reason**. | `/api/date-mover/move-gate-date`, `release-gate-ops` skill (Route J/C) |
| `confluenceConnector.appendStructuredRow` (used as a service primitive) | ● | Insert `<tr>` after a named anchor in a Confluence page; version-conflict retries. | `dateMoverService`, future #12 template engine |
| `statusService`, `predictabilityService`, `chartService`, `dependencyService` | ○ | Original scaffolds — retired pending real ports (see CONSOLIDATION.md "Speculative stubs"). Throw on use. | none today |
| Future ports (CONSOLIDATION.md #5–#9, #11–#16, #18) | ○ | Chart catalog, NAI chatbot, team-exec report service, predictive analytics, capacity, outstanding-work, Confluence template engine, release timeline, bin packing (algo extraction), say-vs-do, story points, sprint Gantt. | various |
| `nlpQueryService` *(D4, not built)* | ○ | Natural language → dedicated query-plan object. **Wave 1 does not wait on this.** Web chat uses `agentRuntime` (perceive + tool loop). Keep this row for a future structured planner if intents outgrow tool-calling. | future planner, not the current chat path |
| `agentPack` (`loadAgentPack`, D38) | ● | Load portable identity / skills / workflows / constitutional rules from `agent-pack/`. Host-agnostic. | web chat, Cursor adapter, future hosts |
| `agentRuntime` (`runAgentTurn`, D39, D42) | ● | Perceive–plan–act loop + session/user/org memory, provenance, HITL pause for mutate. D26 open: approve does not execute writes. | `POST /api/ai/chat`, `GET/POST /api/ai/approvals` |
| `agentRuntime/controlPlane` (`prepareExecution`, D47) | ● | Harness-independent intake, Goal Contract, intent-based context routing, and verification planning. Clarification is one question per round; answers enrich the contract. | Web chat, Loom, all host adapters |
| `verificationPlanner` + `runVerificationPlan` (D49) | ● | Select focused tests and system/regression gates by changed files; execute them and fail closed on missing targets, unsafe paths, empty required stages, or failures. | Loom pipeline, CI, pre-merge gates |
| `riskIndicator` | ● | `classifyRiskIndicator`, `computeReleaseHealthVerdict`, `countSelfReportedRisk`, `bucketCounts`. One RAG/risk implementation for every host. | briefing, chat snapshot, MCP `get_release_status` / gantt |
| `releaseIntelligence` (D41) | ● | `classifyFeature`, `buildFeatureRecord`, `assembleReleaseIntelligence`. Buckets + health for a release briefing. | `releaseAiSummaryService` (fetch stays in app), chat snapshot |
| `sprintMetrics` (D41) | ● | `getSprintMetrics` — completion / pending-QA / carryover / scope-creep rates. | `sprintService`, Sprint Report |
| `execSummarySignals` (D41) | ● | `deriveSignals` + `PHASE_RELEVANCE`. CJS domain file; Express shim. | `POST /api/ai/exec-summary`, release briefing |
| `execSummaryAnalytics` (D41) | ● | Enhanced exec-summary analytics. Callers inject `gateDates` + `formatDate`. | `routes/jira/exec-summary.js` |
| `bundleDerive` (D41) | ● | Bundle-first page derives (retro, brief, component, past sprint). Browser-safe. CRA keeps an adapter copy. | Retrospective, Release Brief, Component Report, Sprint Report |

### Layer 4 — API + MCP tools

Two parallel surfaces over the services:

**Express routes** (`server/routes/`) — for the web app
- Thin: validate input, call service, return JSON
- One file per domain (`routes/status.js`, `routes/capacity.js`, etc.)
- Max 150 lines per file (per existing `minimal-architecture` rule)

**MCP tools** (`mcp/shared/tools/` + `mcp/lighthouse/src/tools/`) — one tool per feature (shared vs product tenancy per D44) — for the AI agent
- One tool per feature
- Each tool calls the same shared connector/service the Express route does (D40)
- JIRA auth is Data Center PAT `Authorization: Bearer` only
- Returns structured output for LLM consumption

### Layer 5 — UI & AI surfaces

**delivery-ops React app** — single web runtime on `:8899` (React) + `:8001` (Express)
- **All capabilities visible to all users** (D6). The Portfolio Manager sees
  everything; specialists see everything too — they just lean on different
  pages. No nav-level filtering.
- **Role lens dropdown** in the header (D6): "Show me this page as Team Executive / EM /
  IC". Re-renders the current data using the audience preset, never hides
  data.
- **Embedded chat panel** (D7, D39, D42): the Ops Assistant runs as
  `runAgentTurn` behind `POST /api/ai/chat` (perceive → memory → pack
  bootstrap → tool loop; mutate is HITL-queued). Not a mailbox LLM. Available
  to every user. Reduces reactive pings to the Portfolio Manager (D8).
- **Pages organised by domain, not by old-app** (see directory structure
  below).
- **Product picker** (D1, D5): top-level dropdown selects active product set
  (NDB / DataLens / NCM / …) for the user's view.

**Agent pack** (`agent-pack/`, D38) — portable cookbook
- Source of truth for identity, skills, workflows, constitutional rules,
  and memory schema. Loaded by `loadAgentPack()` in `shared/`.
- One orchestrator (`ops-assistant`) delegates to 6 specialists — D16.
- Cursor is an adapter: `.cursor/agents|skills|workflows` are symlinks
  into this pack. Web chat and any future host must load the same pack.
- Capability type + tool class live in `agent-pack/manifest.json`.
- "VP" terminology is dropped everywhere per D33 — use "team-exec".

**Static-mounted legacy apps (D37).** Mature standalone web apps that
already have a working UI (vanilla JS / no React) can ship as a static
asset folder under `apps/<name>/` served by the delivery-ops Express
server at `/<name>/*`. Today this is how `apps/bin-packing/` is brought
in. The sidebar entry opens the app in a new browser tab so the two UIs
don't have to share a viewport. The expectation is that a static-mounted
app eventually gets its algorithm core extracted to `shared/services/`
and its UI rewritten as a React component under
`apps/delivery-ops/client/src/domains/`, but only when there's a
functional reason — never for stylistic harmony.

---

## Payload concepts — Engineering vs Release (D36)

NDB (and other products like DataLens, NCM) is a **portfolio**, not a
single team. Multiple cross-functional teams contribute to a release,
each working in their own JIRA project:

- NDB engineering team → `ERA`
- Feature intake / PM → `FEAT` (X-FEAT, Capability)
- Tech pubs → `TECHPUBS`
- PM / programme management → `PM`
- …and more, depending on the product

All of them routinely set `fixVersion = NDB-2.11` on their own tickets
when contributing to that release. This forces two distinct payload
concepts to exist as first-class citizens:

| Concept | JQL shape | Audience | Status |
|---|---|---|---|
| **Engineering Payload** | `project = ERA AND (6-bucket union)` — scoped to the dev team's project | EM, IC, sprint reports, dev burndown | What the legacy chatbot computed. Numbers people trust. `buildEngineeringPayloadJql`. Available by passing `projectKey` to `fetchBucket`. |
| **Release Payload** | `(6-bucket union)` — **no project filter**; anything with the release fixVersion across every contributing project (ERA + FEAT + TECHPUBS + …) | TPM, RM, Team Exec, "are we shipping?" dashboards | **Default** for `fetchReleaseData` and `syncReleaseDataset` (2026-06-13). `buildReleasePayloadJql`. No pollution guard — trust fixVersion. |
| **Group 2 — Moved Out** | `fixVersion was {release} AND fixVersion not in ({release})` (single broad query) | TPM, RM, hygiene analysis | **NEW** — captures all tickets that left the release. Hygienic vs needs-cleanup is derived in-memory from parent-link fields. `getMovedOutQuery`. |
| **Group 3 — Long-term Funded** | `issuetype in (Feature, Initiative) AND fixVersion in ({futureReleases})` + epics + work | TPM, Team Exec, capacity planning | **NEW** — work being done now for future releases. `getLongTermProjectsQuery` / `getLongTermEpicsQuery` / `getLongTermWorkQuery`. `futureReleases` determined at sync time from JIRA versions API. |

`releaseDatasetService.fetchReleaseData` **now defaults to Release
Payload** (no project scope). Pass `projectKey` to `fetchBucket` if you
need the engineering-only view. `releaseInsightsService` still operates
on Engineering Payload until a cross-team consumer forces it to switch.

`productService.getJiraProjects(productId)` returns the **engineering
project** (e.g. `['ERA']` for NDB). It is used for the JIRA versions API
call (Group 3 future-release lookup) and the cache key — never as a
blanket project filter on the fetch.

---

## Directory structure (target)

```
~/NDB-Ops-Tools/ndb-delivery-ops/
├── ARCHITECTURE.md                      this file
├── FEATURE_CATALOG.md                   feature inventory
├── REARCHITECTURE_PLAN.md               phased plan (next doc)
├── DECOMMISSION.md                      already done
├── README.md
├── AGENTS.md                            project persona for Cursor
│
├── apps/
│   └── delivery-ops/                    THE single user runtime
│       ├── client/                      React (port 8899)
│       │   └── src/
│       │       ├── domains/             pages grouped by feature domain
│       │       │   ├── status/          ReleaseVersions, OutstandingWork, ReleaseBrief
│       │       │   ├── planning/        CapacityPlanner, BinPacking, DateMover, …
│       │       │   ├── timeline/        ReleaseGantt, SayVsDo, Predictive
│       │       │   ├── triage/          TicketTriage, JiraQuery
│       │       │   ├── confluence/      BulkPageCreator, TemplateEditor, StatusAutoPublish
│       │       │   ├── sprint/          SprintHealth, SprintInsights, TeamProfile, SyncHub
│       │       │   ├── kpi/             KpiDashboard, KpiEditor
│       │       │   └── admin/           UserMgmt, TeamMgmt
│       │       ├── layout/              Sidebar (persona-aware), Header
│       │       ├── auth/                JIRA PAT auth, role detection
│       │       └── shared/              common components, hooks
│       │
│       └── server/                      Express (port 8001)
│           ├── routes/                  thin route handlers per domain
│           ├── services/                business logic per domain
│           └── middleware/              auth, rate-limit, error, timeout
│
├── mcp/                                 AI tool surfaces (stdio)
│   ├── lighthouse/ (product MCP, 2 tools)
│   ├── loom/ (builder MCP, 8 shared)
│   └── shared/ (8 shared tools source)
│
├── shared/                              cross-runtime code (`@portfolio-delivery-ops/shared`)
│   ├── src/
│   │   ├── connectors/                  jiraConnector, confluenceConnector, githubConnector, aiConnector, emailConnector
│   │   ├── domain/                      CJS/browser derives (D41): signals, analytics, bundle
│   │   ├── agentPack/                   loadAgentPack (D38)
│   │   ├── agentRuntime/                runAgentTurn (D39) + memory/HITL (D42)
│   │   ├── services/                    productService, payloadJqlService, releaseDatasetService, …
│   │   ├── types/                       Release, Ticket, Persona, RAG, …
│   │   └── utils/                       date logic, JQL builders, ID maps
│   └── .cache/                          (gitignored) per-release bundles
│
├── crystalball-i/                       AI prediction engine (used by predictabilityService)
│
├── agent-pack/                          portable cookbook (D38) — SoT for every host
│   ├── identity/                        orchestrator + specialists
│   ├── skills/                          SKILL.md per capability
│   ├── workflows/                       multi-step playbooks
│   ├── rules/                           constitutional runtime rules
│   ├── memory/                          schema only (store is runtime)
│   ├── adapters/                        cursor / web / future-host notes
│   └── manifest.json                    types, tool classes, paths
│
├── .cursor/                             Cursor adapter only — not the cookbook home
│   ├── AGENTS.md                        Cursor-specific bootstrap
│   ├── agents/ → ../agent-pack/identity
│   ├── skills/ → ../agent-pack/skills
│   ├── workflows/ → ../agent-pack/workflows
│   ├── rules/                           builder rules + symlinks to pack rules
│   └── mcp.json                         host MCP registration
│
└── _archive/  ← actually at ~/NDB-Ops-Tools/_archive/   17 tarballs of decommissioned originals
```

Two things go away vs. today:
- `apps/tpm-confluence-tools/` (Streamlit) — its features move into
  `apps/delivery-ops/client/src/domains/confluence/`
- The duplicated JIRA / Confluence code in route files, components, and the
  Streamlit app — consolidated into `shared/src/connectors/`

---

## Persona-aware navigation

The same React app, three different views.

```
user.role ──► permissionService ──► visiblePages[]
                                          │
                                          ▼
                              Sidebar.filter(page => page in visiblePages)
```

`user.role` is one of: `team-exec | tpm | rm | feat | team | ic | admin` (D33).

A `PERSONA_PAGES` map (new constant) declares which paths each role sees by
default. Admin sees all. Any user can flip a "Switch role" dropdown in the
sidebar header to view as another role (the dropdown is gated on the
`admin` permission so non-Ops users can't impersonate).

Implementation hook: extend the existing `permissionService.js` and
`TAB_PERMISSIONS` map to include a `role` dimension, in addition to the
existing per-permission allowlist.

---

## Migration strategy summary

Status legend: ✅ done, 🟡 partial, ⏳ pending. Live tracker for the
per-capability ports is `CONSOLIDATION.md`.

| Phase | What | Status (as of Session 2026-05-20) |
|---|---|---|
| **A. AI layer rebuild** | Orchestrator agent + 6 specialists + 13 skills + 9 rules + 3 workflows + persona-aware sidebar foundations | ✅ done — commit `54bb48a` |
| **B1. Connectors consolidation (JIRA)** | Pull JIRA into `shared/src/connectors/jiraConnector.ts`; route handlers use it | ✅ done — MCP private copies deleted (D40, D44). Express reaches it via `server/utils/jiraClient.js`; `mcp/*` construct `JiraConnector` from `@portfolio-delivery-ops/shared`. Data Center Bearer PAT only |
| **B2. Connectors consolidation (Confluence)** | Pull Confluence into `shared/src/connectors/confluenceConnector.ts` with `appendStructuredRow` primitive | ✅ done — landed with D30 date-mover slice |
| **B3. Other connectors (GitHub, Slack, Email, AI)** | Same pattern | 🟡 GitHub + Email + AI landed. Slack deferred until a real caller exists. Python Confluence client stays until Phase E. |
| **C. Service extraction (Python → TS port)** | The 17 archived apps + 5 user-level skills → TS services in `shared/`. Tracked as CONSOLIDATION.md #1–#20. | 🟡 ~7 of 20 capabilities done: #1a payload JQL, #1b dataset trunk, **#2 velocity (trunk + cache-first route)**, #3 insights first slice, **#4 landing forecast (trunk + cache-first route)**, #10 date mover, #14 bin-packing (static-mounted), #17 ticket fetch (wired). Wave 3 (D41) also lifted exec-summary signals/analytics, release intelligence, sprint metrics, and bundle derives into `shared/`. |
| **D. Streamlit retirement (release-analytics)** | Rebuild Sync Hub / Insights / Sprint Analysis as React pages | 🟡 SyncHubPage simplified (one Sync Now button). Insights + Sprint Analysis still pending. |
| **E. Streamlit retirement (tpm-confluence-tools)** | Rebuild Bulk Page Creator + Template Editor as React pages | ⏳ pending |
| **F. MCP-backed UI pages** | React pages for Capacity Planner, Bin-Packing, Story Points, Date Mover, Say vs Do | 🟡 only bin-packing has a sidebar entry today (static-mounted, opens in new tab). Date Mover backend ships but no React form. |
| **G. New gaps** | Sprint Planner, Status Page Auto-Publisher, Cross-team dependency map, Triage UI | ⏳ pending |
| **H. D34 wiring sweep** | Replace remaining hardcoded `projectKey`/`labelPrefix`/`releasePrefix`/`sprintCalendar` with `productService` resolution at each call site | 🟡 productService exposes them all; only `/api/jira/issue-breakdown` exercises any of it today, and it intentionally omits `projectKey` to match legacy. Wire as each new consumer lands. |

**B2 Discovery 2026-12-09 (Programme B):** Authoritative app map produced via read-only inspection (not invented) in `docs/plans/lighthouse-b1-b2-b3-discovery-2026-12-09.md` §B2 — 28 routes + 3 redirects (App.js), 38 client components, 23 server route modules, 45+ server services, 8 shared connectors, 30+ shared services, 9 prod prompts, domain SoT `release-gates.md` EC→CC/CCM→CG→PG→GA with field IDs via `productService` (D34, `jiraFieldsConfig.json` cf11067/35863/35864, not hardcoded), workflows `jira-workflows-and-resolutions.md` TERMINAL_STATUSES, `dependency_rule.md` 3-axis matrix. Master clarification ses_da89342b2ffe4 applied: PG date example was illustrative — no PG-specific page/component built; gate-date handling is generalised via `productService` + `domain/release-gates.md`; ambiguity flagged as AMBIG-01 with A/B/C/D options (release-level versions API vs per-issue fields).

**Concrete recommended next slice** (per session-end review): #1b Phase 3
(cache + sync + changelog) — unblocks every downstream analytics
consumer. Alternative: #7 Team Exec report service + minimal React route,
which delivers user-visible value sooner but on top of an
Engineering-Payload-only dataset (D36).
