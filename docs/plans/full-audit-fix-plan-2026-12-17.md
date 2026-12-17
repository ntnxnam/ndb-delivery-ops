# Full Audit: Every Discussion, Decision & Fix Plan — 2026-12-17

> **Purpose:** Exhaustively log every locked decision (D0–D51), every LEARNINGS.md
> anti-pattern, every known-issue, and every piece of current dirty/branch state.
> Then produce a sequenced plan that fixes all open items without re-litigating
> locked decisions.

---

## Table of Contents

1. [Locked Decisions (D0–D51) — Inventory](#1-locked-decisions-d0d51--inventory)
2. [Learnings / Anti-Patterns (LEARNINGS.md) — Inventory](#2-learnings--anti-patterns-learningsmd--inventory)
3. [Known Issues (KNOWN_ISSUES.md)](#3-known-issues-known_issuesmd)
4. [PRD / Requirements Inventory](#4-prd--requirements-inventory)
5. [Architecture & Consolidation Port Tracker](#5-architecture--consolidation-port-tracker)
6. [Git / Branch / Working-Tree State — 2026-12-17](#6-git--branch--working-tree-state--20261217)
7. [Outstanding Bugs & Gaps (from Handover + Live State)](#7-outstanding-bugs--gaps-from-handover--live-state)
8. [What Is Broken or At Risk — Categorized](#8-what-is-broken-or-at-risk--categorized)
9. [Fix Plan — Sequenced Work](#9-fix-plan--sequenced-work)
10. [Decisions Required from Sponsor](#10-decisions-required-from-sponsor)

---

## 1. Locked Decisions (D0–D51) — Inventory

Every entry is **locked**: reversing one requires explicit re-litigation with the
Portfolio Manager (Namratha). Decision IDs are immutable.

### Round 0 — Consolidation Foundation (done)

| ID | Title | Status |
|----|-------|--------|
| D0.1 | Consolidate 17 legacy projects into one monorepo `~/NDB-Ops-Tools/ndb-delivery-ops/` | Done |
| D0.2 | Tier-B (7) become MCP tools, not standalone apps | Done |
| D0.3 | Tier-D (8) archived only, not migrated | Done |
| D0.4 | Old project folders deleted; tarballs in `~/NDB-Ops-Tools/_archive/` | Done |

### Round 1 — Product Strategy (D1–D9) (locked)

| ID | Title | Locked Implication |
|----|-------|--------------------|
| D1 | Platform is product-agnostic — NDB is one tenant, DataLens/NCM equally valid | Every NDB string is config-driven; `teamBoardConfig.json` is multi-team; MCP tools take `productId`; agents load product context at session start |
| D2 | Rename `ndb-delivery-ops` → `portfolio-delivery-ops` | Deferred to dedicated rename session — touches FS, package.json, GH remote |
| D3 | 5 first-class connectors: JIRA / Confluence / GitHub / Slack / Email | Each is one TS module in `shared/connectors/`; no parallel implementations |
| D4 | Team Executive is a primary agent user, not just report recipient | 3–5 chart exec dashboard; `chartService` + `nlpQueryService`; parallel service calls |
| D5 | Product-aware config, NOT full multi-tenancy | One auth realm; per-user `activeProducts`; service-layer filtering |
| D6 | Tab visibility (a) admin-only gate (b) per-role default landing (c) role lens preview-as-X | No role-based nav filtering for specialist roles; mutations gated separately (D26); visibility is UX convenience |
| D7 | Agent surface = embedded web chat panel in delivery-ops React | Streaming, message history, inline charts/tables |
| D8 | Reactive load (70%+ of PM week) is dominant design driver | Headline KPI = time saved/day for PM; quality of agent answers > dashboard polish |
| D9 | Team-exec Report is single most-hated artifact → deterministic workflow | `quarterly-team-exec-report` workflow, Markdown + email HTML + Confluence XML output |

### Round 2 — Team Executive Deep-Dive (D10–D15) (locked)

| ID | Title | Locked Implication |
|----|-------|--------------------|
| D10 | Dual trust: Draft mode vs Direct mode; citation-first + confidence | Every numerical/status claim cites JIRA key/query; confidence high/med/low; escalate-to-PM button |
| D11 | Pages fetch live (team `baseFilter`); Sync Hub is NOT a product surface | `/sync-hub` → `/project-status`; `baseFilter`-scoped live fetches; 5-min TTL; cache key `(productId, releaseName, audience)` |
| D12 | Team-exec landing = all active releases RAG roll-up | One card per active release + 3–5 charts aggregated |
| D13 | "Active release" = explicit `status: planning|active|shipped|archived` tag | PM marks active; `statusService.getActiveReleases(productId)` |
| D14 | Team-exec cadence is per-person opt-in (not platform cron) | Daily/weekly digest, RAG-change alert, predictability-drop alert — all default OFF |
| D15 | Team-exec answer protocol: compound question + risk-register + always-clarify | 6-step: scope clarify → parallel `predictLanding` + `topBlockers` → risk-register render → citations → drill-in. Same answer, 3 renderers (chat/email/Confluence) |

Sub-decisions D15a–D15d define compound question inseparability, risk-register shape,
mandatory clarification, and multi-renderer equivalence.

### Round 3 — TPM Persona + Agent Design (D16–D20) (locked)

| ID | Title | Locked Implication |
|----|-------|--------------------|
| D16 | Orchestrator-workers (1 orchestrator + 6 specialists; sub-agents not user-addressable) | `ops-assistant` → delegates to `team-exec/tpm/rm/triage/confluence-publisher/dependency-tracker` specialists |
| D17 | Weekly status email = 3-tier hybrid (release / team / FEAT callouts) | `weekly-status-email` skill; 3 parallel service calls; Monday cron opt-in |
| D18 | Cross-team deps canonical: JIRA `blocks`/`is blocked by` | Dependency Map page; `dependencyService` graph; `dependency-walk` skill |
| D19 | Triage = 4 flavours (bug / crisis / stale / pending-response chase) | 4 skills; `pendingResponseService`; detection locked in D24 |
| D20 | TPM Confluence pages + data-driven Release Gates Checklist | Check-in gates become UI with JIRA write-back; Phase F; RM+TPM cross-persona |

### Round 4 — Phase A Build Plan (2026-05-20, commit 54bb48a) (done)

AI layer rebuild: orchestrator + 6 specialists + 8 skills + 3 rules + audience.md.
Deferred: Sidebar persona-awareness (B), chat panel (C), connectors (D),
Streamlit rewrites (E/F), MCP pages (G), gap features (H).

### Round 5 — Default-Landing User Preference (D25)

| ID | Title | Status |
|----|-------|--------|
| D25 | Default-landing page is user preference (overridable), not hard-coded | `defaultLandingPage` in user prefs + `ROLE_DEFAULT_LANDING` fallback |

### Round 6 — Consolidation Porting (D30, D33, D34, D36–D43)

| ID | Title | Status |
|----|-------|--------|
| D33 | Drop "VP" terminology → `team-exec` (all code/skill/audience/report-prefix) | Locked & applied |
| D30 | Date mover: mandatory reason + Confluence audit row + rollback on failure (CC/CG/PG) | `dateMoverService` + `release-gate-ops` skill (Route J/C); RM+TPM authorized |
| D34 | `productService` is SOLE source of `projectKey`/`labelPrefix`/`releasePrefix`/`sprintCalendar` | `teamBoardConfig.json`-driven; sprint calendar has no default (throws) |
| D36 | Payload splits: Engineering Payload (`project=ERA AND 6 buckets`) vs Release Payload (no project filter) | 5→6 buckets (Bucket 1B `epics_of_projects`); Group 2 moved-out + Group 3 long-term-funded added; `fetchReleaseData` defaults to Release Payload (2026-06-13) |
| D37 | Bin-packing: static mount `apps/bin-packing/` at `/bin-packing/*`, new-tab, no React port yet | Migration path documented; MCP `bin_pack_projects` drift (simple FFD vs real algo) accepted |
| D38 | Agent pack portable: `agent-pack/` is SoT; Cursor/MCP/web are adapters | `loadAgentPack()`, no new skill only under `.cursor/` |
| D39 | Web chat is `runAgentTurn` agent runtime, not mailbox LLM | `read` today, `draft` + HITL `mutate` (Wave 4); `reply/scope/snapshotMeta/trace/runtime:agent` |
| D40 | One JIRA connector: `shared/connectors/jiraConnector`, Data Center PAT `Bearer` only | MCP private copy deleted; `server/utils/jiraClient.js` shim |
| D41 | Domain derives live in `shared/`, not pages/fat routes | CJS shims + browser-safe ESM copies |
| D42 | Memory / provenance / HITL (Wave 4): session/user/org file-store, append-only row, HITL inbox | `remember_correction=draft` autopersist; `blocked_d26` until role gate coded |
| D43 | Multi-team registry: NDB-only freeze lifted; Admin persists team to `teamBoardConfig.json` disk | ProductService mtime-reload; no silent NDB fallback |

Out-of-sequence (2026-10-05):

| ID | Title | Locked |
|----|-------|--------|
| D24 | Pending-response = unreplied JIRA comments only; 5d stale; chase is comment | Locked |
| D26 | Action-level authorization matrix (RM/PM for rename/gate-move; TPM/PM for triage; Admin/PM for config; Team-Exec/Director read+draft only) | Locked; `blocked_d26` until coded |

### Round 7 — Lighthouse / Loom Tenancy + Package Scope (2026-11-18, D44–D46)

| ID | Title | Status |
|----|-------|--------|
| D44 | Lighthouse (product: `mcp/lighthouse` `lighthouse-mcp`, 2+8 tools) vs Loom (builder: `mcp/loom` `loom-mcp` 8 tools) vs Shared (`shared/@portfolio-delivery-ops/shared`, `mcp/shared`) | Tenancy org-level, not micro-repo; `mcp/shared` is deduped source |
| D45 | npm scope `@portfolio-delivery-ops/*`; `ndb-status-sender` / `ndb-delivery-ops` deferred with D2 | New workspaces MUST use scoped name; `mcp:build` → shared then both MCP |
| D46 | `scripts/` split: `scripts/lighthouse/{checks,docs,jira,reports}` vs `scripts/loom/{checks,archive,jira}` vs `scripts/open-pr.sh` root | No new top-level `scripts/` for tenanted code |

### Round 8 — Control Plane + Verification (2026-12-14, D47–D49)

| ID | Title | Status |
|----|-------|--------|
| D47 | Harness-independent control plane: intake (1 Q/round) → contextRouter → catalog → verificationPlanner/Runner → goalCard; `prepareExecution`/`prepareExecutionFromPacks`/`runVerificationPlan` | Clarification is state, not dead end; `AGENT_PACK_ROOT` vs pack selection; deploy requires target+artifact |
| D48 | Rules/context split by intent; shared invariants canonical `agent-pack/shared/rules/` → symlinks; `program-management-pov` routed; `tpm-phase-fetch` replaces 4 phase SOPs | `alwaysApply` 60k→16k; `weave.md` 71k→12k; learnings archived |
| D49 | Verification executable, risk-tiered, fail-closed; `missingTestTarget` / empty stage / non-zero blocks | Test-first; `pre-check-in` vs `pre-production`; read-only intents exempt |

### Round 9 — Past Releases on /release-quality (2026-12-14, D50)

`getPastReleases({token,period,value,teamId})` → `listFixVersionsForTeam(projectKey)` one call → `effectiveReleaseDate` (JIRA `releaseDate` || gate GA from `releaseVersionsEmailConfig.json`) → window filter `resolvePeriodWindow` FY Aug–Jul → `released:true` gate → batch `buildPastReleasesJql(ver,team)` w/ `porExclude`. Feature→PM Asks / Initiative→Eng Initiatives; `/release-quality` canonical.

### Round 10 — Component Report Redo as Company Dashboard (2026-12-15, D51)

Ownership `JIRA lead → componentOwnership → leadership tree`; 3 buckets × released/unreleased; KPI per component `kpiConfig`; deferred is **page-dependent** (component-report = team-scoped `ndb*deferred` via `labelDiscovery`; release-tied = version `prefix-version-deferred` via `discoverReleases()`); reuse vs rebuild mandatory.

### Pending Decisions (open — not yet locked)

| ID | Title | Blocker | Status |
|----|-------|---------|--------|
| D31 | Exact Confluence target for date-change audit (per-release vs status-page section vs per-product) | Build-time when PM points at page (D30 deferred) | Open |
| D32 | Whether outside-app date moves (direct JIRA) also audited via webhook/diff | After #10 first cut | Open |
| D35 | Wire every remaining D1 consumer via `productService` (many `releaseGantt`/`execSummary`/ad-hoc JQL still hardcoded) | Call-site by call-site (Phase H) | Open |

(Former D27/D28/D29 retired 2026-11-19; D28 first-gap done via D37+D30.)

### Derived Principles (non-negotiables)

1. One feature, one place — 2. Product-agnostic — 3. Audience-aware — 4. Agent-first for reactive load — 5. Workflow for recurring artefacts, agent for ad-hoc — 6. Single connector per external system (Bearer PAT) — 7. Lens is presenter, not filter; action auth is boundary — 8. Pack portable — 9. Tenancy org-level — 10. Intent before context — 11. Clarification is state — 12. Verification is gate, not advice.

---

## 2. Learnings / Anti-Patterns (LEARNINGS.md) — Inventory

30 documented cross-page mistakes (2026-11-19 → 2026-12-15). Each has
**Page / Mistake / Correction / Prevention / Source**. Summary:

### JQL / Data (14)

| Date — Title | Root Cause | Prevention Guard |
|--------------|-----------|-----------------|
| 2026-11-19 — `type` vs `issuetype` | Past-release used `type=Bug`, JIRA DC rejects it | CI fails on `[^i]type\s*=` |
| 2026-11-19 — `fixVersion` vs `Integrated Version (cf11360)` | KPI JQL used fixVersion for KPI closed counts | KPI JQL must contain `cf11360` |
| 2026-11-19 — hardcoded NDB strings violate D1 (1,190 inline cf refs) | `filter="NDB-2.10-All"` etc in 40 files | `check-product-agnostic.js` fails on NDB literal |
| 2026-11-20 — `ndb-2.12-demo-site-test` not future-proof | Hardcoded `2.12` exclusion | Parameterize via `productService` |
| 2026-11-20 — DeferredInsights single `issuetype=Bug` misses Improvement | — | Must `issuetype in (Bug, Improvement)` |
| 2026-11-24 — DeferredInsights label taxonomy + hero JQL | Multi-select, jql:null, byComponent not rendered | Chip multi-select; dual-action heroes |
| 2026-11-24 — CFD/CFI RAG+CSS+JQL gaps (boomerang) | `computeRag` only on notConfigured; CSS prefix mismatch; raw cf IDs in titles | CI asserts `rag` on success; CSS prefix lint |
| 2026-11-25 — CFD/CFI WHY-before-WHERE | CustomerFound appendix not seen | WHY→WHERE→HOW LONG ordering rule |
| 2026-12-02 — Deferred-matrix 3×5 lower-triangle | Hardcoded prefixes; `0` for impossible | `discoverReleases()`+D1 prefixes; `—` dash |
| 2026-12-02 — Quadrants 2×2 timeframe-scoped | Issuetype-only without `created >= -Nd` | `createdInWindow(timeframe)` required |
| 2026-11-25 — `wrapBase` OR-precedence inflated 2k | `((a) OR (b))` not wrapped → `A OR (B AND date)` | `wrapBase` always `(${b})` |
| 2026-11-24 — `getTeamScopedKpiBase` bypass leaked ERA-wide | `isPostRelease` skipped teamFilter | Never bypass `getTeamBaseFilter` |
| 2026-12-15 — Deferred chip `NDB-deferred` vs `*-deferred` | Hardcoded prefix+fixVersion | Wildcard on not-release-tied pages |
| 2026-12-15 — Team-scoped `ndb*deferred` via labelDiscovery | Team vs release scope confusion | Page-dependent deferred strategy |
| 2026-11-19 — `search-by-jql` maxResults:0 → 100 | `\|\| 100` falsy | Use `?? 100`; assert `total` not `issues.length` |
| 2026-11-19 — PastReports `issuetype` fix (duplicate) | Same as 2026-11-19 first entry | Same |

### Config / Auth / Process (10)

| Date — Title | Root Cause | Prevention Guard |
|--------------|-----------|-----------------|
| 2026-11-19 — Loom vs Lighthouse sharing confusion | Doc assumed `agent-pack/skills` umbrella | Per-tenancy manifest + harness |
| 2026-11-20 — Cloud Basic vs DC PAT Bearer (D40) | MCP private client used Cloud creds | Grep `cloudId`/`Basic` in mcp/ =0 |
| 2026-11-20 — JQL `ndb--not-por` double-dash | `labelPrefix="ndb-"` not stripped | `stripTrailingDash` before `getLabelJql` |
| 2026-11-20 — `localhost:8001` violates no-localhost | Header hard-linked localhost | `check-no-localhost` CI |
| 2026-11-20 — `aiConnector require()` in ESM swallows fallback | `require()` in `type:module` | `check-no-require-in-esm` |
| 2026-11-20 — `multiuserpicker` array vs single | `displayName` on array | `extractUserName` array-aware |
| 2026-11-20 — TCMS TIMEOUT 5s vs 15s + catch→null Not Set | Bare `return null` conflates errors | Error meta preserved |
| 2026-11-20 — TCMS `all` for `last_3_weeks` duplicate | Used `time_filter=all` | Enum `last_3_weeks`/`four_weeks` |
| 2026-11-20 — TCMS functional/system clone | Same object for both columns | Tracked in KNOWN_ISSUES |

### Layout / UX / Process (12)

| Date — Title | Prevention Guard |
|--------------|-----------------|
| 2026-11-19 — duplicate RAG palette + unescaped HTML | `riskHistoryDisplay.js` SoT |
| 2026-11-24 — timeframe-pill doc drift | Doc gate verifies `timeframe`+`Overall` |
| 2026-11-24 — ChipInput blur not committed + sprint bias | Blur-commit; recent-10 median |
| 2026-11-20 — JIRA already-released idempotency | Repair skip-PUT when `jiraAlreadyReleased` |
| 2026-11-20 — announcement draft AI-first + Gantt grace | AI-first fallback; `!released` filter |
| 2026-11-20 — `item.getFieldValue` crash + P5 codemod 26× | CI guard `item.getFieldValue` |
| 2026-11-20 — `notificationService.bind()` 667× loop | `useMemo` stable refs |
| 2026-11-20 — `useReleaseVersionTab` auto-fetch on every change | `userInitiated` trigger only |
| 2026-11-20 — missing `getFieldId` import kills boot | `check-no-undefined-getfieldid` |
| 2026-11-20 — `jiraDigging` deep import blocked by exports map | Always `@portfolio-delivery-ops/shared` root |
| 2026-11-24 — `zip -r` symlink loop hang 5 min | `zip -ry` + excludes |
| 2026-11-24 — `notificationService` bind (duplicate) | Same as 11-20 bind |
| 2026-11-24 — DeferredInsights nested response + JIRA fallback | Spread not nest |
| 2026-11-25 — merge conflict markers ```<<< HEAD``` | `check-no-conflict-markers` |
| 2026-11-25 — Oncall chase cited closed tickets | `validKeys` from `openTickets` |
| 2026-11-25 — Release Gantt `graceDate` hides overdue | `!released` not `ga >= graceDate` |
| 2026-12-02 — quadrants+matrix higher-up | Timeframe scoping + header matrix |
| 2026-11-24 — `zip -r` (duplicate) | Same |
| 2026-12-05 — QA `reset --hard` wipes uncommitted weave | Stash before handing to QA |
| 2026-12-08 — ephemeral audit + feedback skill | Delete journals before merge |
| 2026-12-08 — VP dense email vs panel + Done gaps + email safety | `emailOnlyToSelf` default true; `isDoneCategory` guard |
| 2026-12-08 — sidebar nav + prompt skew | `check-sidebar-routes`; merge main before compile |
| 2026-12-09 — gate movement `0m` vs `—`, `[object Object]`, 504, JQL double-dash, parity | `gateMovement.ts` SoT; CHUNK 10; `commitJql.js` strip dash |
| 2026-12-10 — RAG-sectioned email, AI hallucination, IIFE block, log bloat | Sectioned tables; catch-up rule; `node --check` pre-commit |
| 2026-12-11 — intent-first agent operating model | Control plane + Goal KPI Card |
| 2026-12-14 — clarification slots raw+cumulative | Slot predicates use raw+answers |
| 2026-12-14 — Past Releases reuse ERA one-call | `effectiveReleaseDate` + `released` gate |
| 2026-12-14 — Past Releases follow-ups (8 issues) | Hide empty; bypass requestGate |
| 2026-12-15 — SoS filter case + full-coverage weekly | Case-sensitive filters; list all 25 |
| 2026-12-15 — Quality Loop vision — pills/CY/hero/dangle | `yearMode` FY/CY; hero outside guard |
| 2026-12-15 — Component Report mock invented names | Evidence-first; cite file:line |
| 2026-12-15 — stale Storage component generic | Verify against `teamBoardConfig.json:126` |
| 2026-12-15 — stale leadership tree Ashish.Mohindroo | Check `leadership.root.handle == ramesh.velureunni` |
| 2026-12-15 — NDB_CTX hardcoded owner chain | No hardcoded owner in client |
| 2026-12-15 — deferred chip literal vs wildcard | Deferred wildcard on not-release-tied |
| 2026-12-15 — 909→168 collapse via shared derive | file-size budgets `300`/`80` |
| 2026-12-15 — `check:api-data` STALE via loom env | Source PAT from `.env` not sponsor |

### Cross-cutting Prevention Checklist (from LEARNINGS.md)

Must verify before every weave merge: JQL product-agnostic, auth Bearer-only,
config gate SoT, TCMS timeout 15s, multiuserpicker array, DeferredInsights spread,
scorecard real fetch, layout guards, `zip -ry`, fixed ports, size budgets.

---

## 3. Known Issues (KNOWN_ISSUES.md)

| Area | Issue | Since |
|------|-------|-------|
| TCMS Quality table | Functional/System now distinct via test_sets regex + 4-weeks filter (Fixed 2026-11-24) | 2.12 |
| Bin-Packing Converter | 10 MB cap; CSV/XLSX full; TSV/PDF/DOCX/HTML text fallback | 3.1 |
| CFD/CFI boomerang | Needs `releaseVersionsEmailConfig.json` release list | 3.1 |
| Quality Loop — future GA hidden | Filtered by `gaDate > today` (by design) | 3.1 |
| Quality Loop — Serviceability PNG static | Pasted PNG not live Salesforce; manual `PUT …/manual/:month` | 3.1 |

---

## 4. PRD / Requirements Inventory

### PRD 2.0 (2026-08-04) — Functional Domains

| Domain | Requirements |
|--------|-------------|
| Authentication | `REQ-AUTH-001`–`009` (PAT, localStorage, 3 RBAC tiers, 20+ perms, rate limit) |
| Status Email Sender | `REQ-EMAIL-001`–`008` (Confluence extract → compose → SMTP) |
| Release Version Status (Project Status) | `REQ-RVS-001`–`013` + subcolumns: Key, Summary, Status, Assignee, QA Contact, Checkpoint Dates (5), Status Update, Risk Indicator, Executive Summary, Status Update Date, Gantt, Email Generation |
| Release Dataset (live) | `REQ-DS-001`/`007` (fetch live by `baseFilter`, 5-min TTL, Sync Hub removed) |
| Sprint Report | `REQ-SPRINT-001`–`006` (3 streams, 3-wk Wed anchor, numeric sort, clickable JQL) |
| Retrospective | `REQ-RETRO-001`–`004` (naughty list, violation drill-in, bootstrap mode) |
| AI Features | `REQ-AI-001`–`007` (chat panel, bundle context, per-feature summary, RAG rules, key integrity) |
| Release Setup/Config | `REQ-SETUP-001`–`005` (create/rename/cascade-rename, date move with reason+audit) |
| KPI Dashboard | `REQ-KPI-001`–`003` (team-scoped, JIRA click-through, batch) |
| Component Report | `REQ-COMP-001`–`003` (health, actionable metrics, click-through) |
| Admin Panel | `REQ-ADMIN-001`–`003` (users, teams, test connection) |
| NFR | Performance/Security/Reliability/Maintainability/Browser (Chrome/Firefox/Safari/Edge ≥ 120) |

### REQUIREMENTS.md — Granularity

- ~170 REQ-* (REQ-EMAIL-001–032, REQ-RELEASE-001–111, REQ-API-001–019, REQ-CONFIG-001–008, REQ-NFR-001–030)
- Defines exact column set (Key, Summary, Status, Assignee, QA Contact, Checkpoint Dates, Status Update, Risk Indicator, Executive Summary, Status Update Date, Gantt)
- Backend API contracts (JIRA endpoints, Email, Config, user-field extraction)
- Gantt: EC→GA, CC purple `#9370DB`, historical markers, 5 checkpoint fields, changelog pagination
- Email generation: frontend `generateTableHTMLForEmail` + backend wraps with header/notes/legend/Gantt SVG

### Legacy REQUIREMENTS.md — Known Drift from Reality

| Gap | Reality |
|-----|---------|
| `REACT_APP_ENABLE_RELEASE_VERSIONS` feature flag (Email-only vs Full) is stale | All deployments are full; project-status is default, not gated |
| Default version `NDB-2.11` | Config default rolls to `NDB-3.0` via `pickNextUpcomingGaVersion → persistDefaultReleaseVersion` |
| Route `/all-status` | Now `/project-status` (aliases redirect) |
| Release Gantt "EC to last GA" | Now `!released` (overdue open included), not `ga >= graceDate` |

---

## 5. Architecture & Consolidation Port Tracker

### Architecture — 5 Layers

L1 Connectors (5: JIRA/Confluence/GitHub/Slack(deferred)/Email + AI) →
L2 Domain Models (`shared/types/`) →
L3 Services (`server/services/` + `shared/services/`) →
L4 API+MCP (Express + `mcp/*/src/tools/`) →
L5 UI & AI (React + agent pack)

Principles: product-agnostic (D1), single connector (D40), derives in shared (D41),
pack portable (D38), tenancy org-level (D44), intent before context (D47/D48).

### CONSOLIDATION.md — Capability Port Status (20 capabilities)

| # | Capability | Target | Status |
|---|-----------|--------|--------|
| 1a | 6-bucket payload JQL (incl 1B, G2, G3) | `payloadJqlService.ts` | **Ported+extended** |
| 1b | Canonical releaseDataset (56-col, cache, sync) | `releaseDatasetService+Cache+Sync` | **P1+P2+P3 ported, not wired to route** |
| 2 | 3-stream velocity | `velocityService.ts` | **Wired** `/api/release-dataset/velocity` |
| 3 | Insights engine | `releaseInsightsService.ts` | **Payload slice ported** (41 tests), pending flow/triage/cohort/cycle/pace/matrix |
| 4 | Landing forecast | `landingForecastService.ts` | **Wired** `/api/release-dataset/forecast` |
| 5 | Chart catalog | `chartCatalogService.ts` | Pending |
| 6 | NAI chatbot | `chatbot/{tools,router,context,naiClient}` | Pending (agentRuntime is path) |
| 7 | Team-exec release report | `vpReportService.ts` | Pending |
| 8 | Predictive analytics | `predictiveAnalyticsService.ts` | Pending |
| 10 | Date mover (D30) | `dateMoverService.ts` | **Ported+route-wired, no React form** |
| 11 | Outstanding-work pulse | — | **Skip** (covered by velocity/sprint/team-config) |
| 13 | Release timeline visualizer | `ReleaseTimelineVisualizer/` | Pending |
| 14 | Bin-packing / Resource Gantt | `apps/bin-packing/` + `csvConverterService` | **Static+wired (D37); algo extraction deferred** |
| 21 | CSV converter | + `productColumnAliases.ts` | **Ported+wired** |
| 15 | Say-vs-do | `sayVsDoService.ts` | Pending |
| 16 | Story point calc | `storyPointService.ts` | Pending |
| 9 | Capacity planner | `capacityService.ts` | Pending |
| 12 | Confluence template engine | `apps/tpm-confluence-tools/` | **In repo (Python), needs port** |
| 17 | Ticket insights | `ticketFetchService.ts` | **Ported+wired** `/api/jira/issue-breakdown` |
| 18 | Sprint Gantt | `SprintGantt/` | Pending |
| 19 | Confluence width cleanup | retained skill | Retained |
| 20 | Status sender | `apps/delivery-ops/` | In repo |
| — | Confluence connector | `confluenceConnector.ts` | **Ported** |

**D1 Wiring gap (D34/D35):** Most new services expose D1 inputs, but production
callers in `releaseGantt`/`execSummary`/ad-hoc JQL still hardcode; fix
call-site by call-site as routes land.

### Migration Phases (ARCHITECTURE.md §Migration)

| Phase | Scope | Status |
|-------|-------|--------|
| A — AI layer rebuild | Orchestrator+6 specials+13 skills+9 rules | ✅ 54bb48a |
| B1 — JIRA connector consolidation | `jiraConnector.ts` | ✅ D40 |
| B2 — Confluence connector | `confluenceConnector.ts` | ✅ D30 |
| B3 — GitHub/Slack/Email/AI | | 🟡 GH+Email+AI landed, Slack deferred |
| C — Python→TS service extraction | #1–#20 | 🟡 ~7/20 done |
| D — release-analytics → React | Sync Hub removed | 🟡 partial |
| E — tpm-confluence-tools → React | | ⏳ pending |
| F — MCP-backed pages | Capacity, Bin-pack, StoryPts, DateMover, SayVsDo | 🟡 bin-pack static only |
| G — Gap features | Sprint Planner etc. | ⏳ |
| H — D34 wiring sweep | productService everywhere | 🟡 2 routes wired |

---

## 6. Git / Branch / Working-Tree State — 2026-12-17

### Branch Position

```
origin/main .......................... (26 commits behind HEAD)
HEAD (main, local) @ 2314175 "fix(component-report): shrink route 95→65 lines via service delegation"
  26 commits ahead of origin/main — not yet pushed.
  Includes merges: release-quality-full, release-companion-tickets, cfdcfi,
  matrix-a, skill-anatomy phase0, plus team-page-redesign salvage (ca40695)
  and route-shrink (2314175).
```

Remote branches (selected):

- `origin/cursor/swap-qa-dris-2-11-2-12`, `origin/cursor/team-board-manual-calendar`
- `origin/feat/{assignee-manager-filter, board-sprint-base-date, deferral-depth, issuetype-filter, p5-customfield-holistic, three-leadership-dls}`
- `origin/claude/{awesome-diffie, charming-morse, sad-dirac}`
- `skill-anatomy-phase{0,1,2,3,5,6}` local skill-anatomy work

### Main Is 26 Commits Ahead — Not Pushed (risk: rebase/push divergence)

Diff `origin/main → HEAD` = 152 files changed `+23588 -13852`. Highlights:

- Deleted `agent-pack/lighthouse/context/domain/*.md` (13 domain files) — likely moved/collapsed; must be intentional per D48
- Deleted `agent-pack/lighthouse/rules/*` loose files, replaced by canonical `agent-pack/shared/rules/` symlinks + new `release-setup-verification.mdc`, `release-gate-aware-reasoning.mdc` etc.
- Deleted `apps/delivery-ops/client/src/components/TeamOrg/*` (3 files) — removed vs relocated to `AdminPanel`/`TeamManagement`
- Deleted `apps/delivery-ops/server/__tests__/jqlBlacklist.*` + `__tests__/bouquet-*` fixtures
- New: `agent-pack/lighthouse/skills/tpm-daily-brief/`, `agent-pack/loom/skills/companion-dup-remediation/`, `apps/delivery-ops/client/src/components/TpmDailyBrief/`, `shared/src/services/orgResponsibilityService.{ts,cjs}`, `shared/tests/orgResponsibilityService.test.mjs`
- Many auth/permissions fixes (`AdminPanel`, `TeamForm`, `CreateRelease`), `useTeamAdmin`, `productService`, `kpiJqlService`, `agentRuntime controlPlane`

### Dirty Working Tree (uncommitted — on top of HEAD)

```
M agent-pack/lighthouse/manifest.json       (+ tpm-daily-brief skill entry)
M apps/delivery-ops/client/src/App.js       (likely new route for TpmDailyBrief)
M apps/delivery-ops/client/src/components/ReleaseSetup/CreateRelease.js
M apps/delivery-ops/server/services/companionTicketService.js  (+ release-companion label, combined OR JQL, dupe detection)
M apps/delivery-ops/server/services/releaseSetupService.js
M package-lock.json  (+368 lines)
M package.json       (+4 lines)
?? agent-pack/lighthouse/rules/release-setup-verification.md
?? agent-pack/lighthouse/skills/tpm-daily-brief/
?? agent-pack/loom/identity/specialists/companion-dup-specialist.md
?? agent-pack/loom/skills/companion-dup-remediation/
?? apps/delivery-ops/client/src/components/TpmDailyBrief/
?? mrcl-run/   out/   (build artifacts — should be gitignored)
```

**Specific dirty change in `companionTicketService.js`:** adds `releaseCompanionLabel` (`${version}-release-companion`), enriches `buildDesiredTickets` labels, switches `checkCompanionTickets` to combined `labels OR summary ~ OR fixVersion` JQL with bracket-guard and exact-summary dupe detection + keeper. This is a behavior change in companion-ticket dedup + JQL scope that must be covered by tests.

### Stash List (41 entries — debt)

41 stashes including: pre-component dirty, lighthouse-rearchitect WIP, p5-customfield-holistic temps, tpm-agent dirty, tpm-report-sender, quality-loop WIP, feature-dashboard wip family (10 entries), etc. No stash is itself the fix — each must be inspected before dropping.

### Worktrees (18 active — including this one)

```
main @ ndb-delivery-ops                              [main, 26 ahead]
weave/release-quality-full      @ /private/tmp/weave-release-quality-full   [9a09fff]
weave/note-text-distro          @ ~/.local/share/opencode/.../note-text
weave/past-releases-perf        @ 453077e
weave/release-companion-tickets @ 4844f09
weave/sos-weekly-status         @ c9e2e8f
weave-past-releases-quality     (detached c873c7d)
weave/cfdcfi                    @ c5fa98d
weave/deferred-insights         @ 892e926
fix/matrix-a                    @ 3e51a9f
fix/release-quality-vp          @ 78dbd92
skill-anatomy phase1/2/3/5/6    @ sa-phase*
weave-jql-clubbed               @ 81727c0 detached
weave-jql-clubbed disk path     @ ~/weave-jql-clubbed
```

**Handover-referenced branch:** `feat/dense-release-email-continue @ 81be81c`
mentioned in `SESSION_MASTER_HANDOVER.md` (NDB-2.12 `released:true` + dense email
`36→31` count parity work). That branch is **not** the current `main`; its work
must be reconciled with the 26 commits of `main`.

### Handover-Referenced Outstanding Bugs (2026-12-09 `feat/dense-release-email-continue`)

| Bug | Status at Handover | Current Implication |
|-----|--------------------|---------------------|
| E2E-DENSE-001: `POST /api/jira/release-items` `36` vs `31` (Not Set 41→4 then still 36→31) | JQL double-dash `ndb--not-por` + `shared/dist` not rebuilt/restarted | Must re-verify on current `main` with current `commitJql.js` normalization; may already be fixed on `main` via later commits |
| E2E-DENSE-002: 6-col HTML `<80KB`, 640px centered | Synthetic pass, live not inspected | Must live-verify; likely fixed via sectioned tables on current branch |
| AI per-ticket `POST /api/ai/project-assessments` 504 | Fixed via CHUNK 10 batches (synthetic ok, live pending) | Must live-verify on `main` |
| Product independence (DataLens) not tested | Open | Still open — D35 |
| Live E2E (spec §13J) blocked | Open | Still open |

---

## 7. Outstanding Bugs & Gaps (from Handover + Live State)

### From SESSION_MASTER_HANDOVER.md (feat/dense-release-email-continue, 2026-12-09)

- **Blocking (E2E-DENSE-001):** `TOTAL 31 = 8+11+10+2` parity: `POST /api/jira/release-items {fixVersions:["NDB-3.0"],teamId:"ndb"}` vs `POST /api/ai/release-summary` must both return 31. Last live: 36 vs 31.
- **Gating (E2E-DENSE-002):** Dense 6-col HTML `<80KB`, 640px, no JS, legend present.
- **AI per-ticket:** `POST /api/ai/project-assessments` 504 → CHUNK 10 fix needs live verify.
- **Product independence:** Not tested vs DataLens (spec §10: at least 2 products).
- **Live E2E:** §13J blocked without healthy 8001/8899 + PAT.
- **Dirty artifact:** `apps/delivery-ops/server/JIRA-fields-history-for-project-dates.json` (large sync artifact, not code).
- **Branch not pushed:** `feat/dense-release-email-continue` 2 ahead `origin/feat/dense-release-email`.
- **Narrow ask pending:** `get rid of html that's causing more harm than good` + `Always show assignee and TestLead + QA Contact only` (user).

### From Current Main's D35/D1 Wiring

- `releaseGantt` / `execSummary` / ad-hoc JQL still hardcode `projectKey`/`releasePrefix` rather than `productService`.
- `apps/delivery-ops/package-lock.json` + `package.json` dirty include new deps whose provenance must be reviewed.

### From Component Report Redo (merged, but follow-ups remain)

- Deferred handling is page-dependent (D51) — must not regress to wildcard/global.
- Past-release empty filter (`hideEmpty`) must stay; `prPeriod/prValue` isolation.
- SoS filter case (`NDB-All-SoS` not lowercase) enforced in `teamBoardConfig.json`.

---

## 8. What Is Broken or At Risk — Categorized

### 🔴 Blocking (must fix before any release of current main)

1. **Unpushed main (26 commits) + dirty working tree** — no one can review or deploy `main` as it stands; risk of losing `salvage/team-page-redesign` work or creating push conflict with `origin/main` collaborators.
2. **Dirty companion-ticket service** — behavior change (`release-companion` label + combined OR JQL) is on disk uncommitted and untested; if committed carelessly, JIRA `summary ~ "[Security] ..."` with brackets will 400 and dedup silently changes.
3. **Dense-email count parity unverified on current main** — the handover's `36→31` fix lived on `feat/dense-release-email-continue`; current `main` advanced 26 commits with JQL refactors (past-releases, deferred matrix, release-companion) that may have re-introduced the `ndb--not-por` double-dash or widened `Not Set` again. Must re-run E2E-DENSE-001 on current main.
4. **`agent-pack/lighthouse/context/domain/*.md` mass deletion** — 13 domain files deleted in `origin/main → HEAD` diff (`audience.md`, `customfields.md`, `glossary.md`, `jql-recipes.md`, `release-types.md`, `releases.md`, `sprint-calendar.md`, etc.). If intentional (D48 collapse), the moved content must exist in new locations; if accidental, product knowledge is lost.
5. **Port hygiene: `mrcl-run/` + `out/` build artifacts untracked on current worktree** — ship to prod would leak temp output.

### 🟠 High (next sprint)

6. **SoS + QualityLoop + ComponentReport + ReleaseQuality follow-up regressions** — each had 5–8 post-weave fixes in December; many were re-worktree work that is now spread across `main` + per-page worktrees + handover branch. A single-threaded regression sweep is needed.
7. **`check:api-data` never live-verified on current main's new endpoints** — `/component/*`, `/past-releases`, companion tickets, `tpm-daily-brief` are all STALE until a PAT-based run.
8. **D1 wiring (D35):** Every new service exposes `productService` inputs but call sites still hardcode — `cfdcfi`/`qualityLoop`/`releaseItemsDataService` must be audited one pass.
9. **D1 product-agnostic second product (DataLens/cerebro-dr) never live-proven** — label taxonomy for `ndb*deferred` vs `cerebro-dr` leaked in November; a single DataLens run would retire this.
10. **Pending D31/D32 decisions** — date-mover Confluence audit target + outside-app audit are blocking no code today, but they block the Date Mover React form (capability #10 UI).

### 🟡 Medium (plan and schedule; track explicitly)

11. Streamlit `apps/tpm-confluence-tools/` retirement (Phase E) + Release Gates Checklist (D20)
12. MCP-backed page gap (capacity planner, story points, say-vs-do — #9/#15/#16)
13. Sprint Planner / Status auto-publisher / Slack (Phase G/H)
14. PRD stale artifacts (`REACT_APP_ENABLE_RELEASE_VERSIONS` flag, default version `NDB-2.11`, route `/all-status`)
15. Known build artifact `JIRA-fields-history-for-project-dates.json` in server tree

---

## 9. Fix Plan — Sequenced Work

> **Principle:** Do not re-litigate locked D0–D51. Fix open bugs, reconcile branch
> drift, verify live, and close debt. Each phase has an exit gate.

### Phase 0 — Stabilize & Make Current Work Safe (this week, 1–2 sessions)

**Goal:** Main is pushable, dirty state is either committed or stashed, and no
build artifact ships.

DoD: `git status` clean except approved untracked; `npm run check:compile` green;
`check:no-localhost` + `check:product-agnostic` green.

| Step | Action | Owner | Evidence |
|------|--------|-------|----------|
| 0.1 | Snapshot current `main` dirty: `git stash push -m "main-dirty-2026-12-17 companion+manifest+appjs"` of the 7 modified files so `HEAD` is restorable | Loom | Stash sha |
| 0.2 | Decide fate of `agent-pack/lighthouse/context/domain/*.md` 13-file deletion: grep moved content in `agent-pack/shared/rules/*.mdc` + `agent-pack/lighthouse/rules/*.mdc` + `docs/pages/**`+`context/**`; if content exists at new path, record mapping in `DECISIONS.md` D48 note; if missing, revert those files from `origin/main` | Loom | Mapping list or revert commit |
| 0.3 | Decide fate of `apps/delivery-ops/client/src/components/TeamOrg/*.js` 3-file deletion vs relocation: check `AdminPanel/TeamForm/LeaderNodeForm/LeadershipTree` absorb; record | Loom | Decision note |
| 0.4 | Review dirty `companionTicketService.js` delta (release-companion label + combined OR + bracket guard): add/extend `test/release-companion-test.sh` blind-password test to cover bracket-summary 400 guard + dupe keeper; do not merge until test green | Loom | Test pass |
| 0.5 | Add `mrcl-run/` + `out/` to `.gitignore` if missing; confirm `apps/delivery-ops/server/JIRA-fields-history-for-project-dates.json` is gitignored or documented as artifact | Loom | `git check-ignore -v` proof |
| 0.6 | `npm run check:compile` (shared + both MCP) + `check:prompt-sync` + `check:no-localhost` on restored HEAD | Loom | CI log |

---

### Phase 1 — Live Verification Gate (must pass before any feature work)

**Goal:** Prove current `main` does not regress the hardest-learned bugs, and new
endpoints are live.

DoD: Every touched endpoint has `check:api-data` PASS (live non-empty).

| Step | Action | Owner | Evidence |
|------|--------|-------|----------|
| 1.1 | **Re-run E2E-DENSE-001 on current main** — `POST /api/jira/release-items {fixVersions:["NDB-3.0"],teamId:"ndb"}` must equal `POST /api/ai/release-summary` `intelligence.totalFeatures`; assert `31 == 31` (or current expected) and `Green 8+Amber 11+Red 10+NotSet 2` (or current). Verify `labels not in ("ndb-not-por")` has single dash in requested JQL | Loom via `shared/src/connectors/env.ts` PAT (never ask sponsor for PAT) | `curl` log + `commitJql.js` JQL proof |
| 1.2 | **E2E-DENSE-002** — dense 6-col RAG-sectioned HTML `<80KB`, 640px, legend, 3-contact only | Loom | `check-rendered-output` + HTML size |
| 1.3 | **AI per-ticket CHUNK 10** — `POST /api/ai/project-assessments` batch 31 completes without 504 | Loom | HAR / log |
| 1.4 | **Past Releases live** — `GET /api/past-releases?period=overall&teamId=ndb` 200, `GET /api/quality-loop?period=overall` + picked FY/CY pill both 200; `pill count >=4` | Loom | HAR |
| 1.5 | **SoS live** — `filter="NDB-All-SoS"` case-sensitive; `total 25` features + flags for all 25 (17 fresh + 5 touched-no-update + 3 untouched) | Loom | JIRA `search?jql=filter="NDB-All-SoS"` proof |
| 1.6 | **Component Report live** — `/api/component/{list,health,data,kpi-breakdown}` live non-empty; `X-JQL == cited[0].jql`; deferred wildcard is team-scoped `ndb*deferred` | Loom | `check:api-data` pass |
| 1.7 | **Quality Loop** — FY/CY toggle `[FY|CY]`, CY branch, hero outside guard, no dangle after QA | Loom | Pills + CY + hero check |
| 1.8 | **Companion tickets** — new behavior: release-companion label, combined OR JQL, bracket guard, dupe keeper | Loom | `test/release-companion-test.sh` blind-password |

If any step fails, **fix before proceeding** — do not open new weaves.

---

### Phase 2 — Branch Reconciliation (harden the 26-commit main)

**Goal:** Reconcile `feat/dense-release-email-continue` (NDB-2.12 SoT work) with
current `main`'s 26 commits, and de-duplicate the 18 worktrees.

| Step | Action | Owner | Evidence |
|------|--------|-------|----------|
| 2.1 | Create `docs/plans/branch-reconciliation-2026-12-17.md` listing: current `main` 26 commits (grouped: release-quality-full / companion-tickets / cfdcfi / matrix-a / skill-anatomy / team-page-redesign salvage / route-shrink), handover branch deltas (dense email SoT + NDB-2.12 `releaseVersionsEmailConfig.json` SoT + gate movement), and worktree ownership (which worktree owns which feature) | Loom | Plan doc |
| 2.2 | Cherry-pick or merge the **non-overlapping** pieces of `feat/dense-release-email-continue` onto current `main`: `shared/src/utils/gateMovement.ts`, `shared/src/services/denseReleaseEmailRenderer.ts` sectioned tables, `server/utils/commitJql.js` labelPrefix normalization, `NDB-2.12 released:true + _jira + defaults` SoT | Loom | Commits |
| 2.3 | Resolve `releaseVersionsEmailConfig.json` SoT: ensure `NDB-2.12` (and successor) shows `released:true, _jira {released, projectKey:ERA}` and `defaultTeamId/defaultReleaseVersion` auto-bump via `persistDefaultReleaseVersion` | Loom | `cat releaseVersionsEmailConfig.json` proof |
| 2.4 | Re-run Phase 1 gates after merge; `main` must stay green | Loom | Gate log |
| 2.5 | Decide fate of stale `feat/`/`fix/` worktrees: merge or archive each; bring `git worktree list` to ≤ 10 by retiring done worktrees (`weave/*` merged into `main`) | Loom | `worktree list` |
| 2.6 | Audit stashes 0–5 (main-related): pop or drop; document non-dropped ones | Loom | Stash audit note |

---

### Phase 3 — D1 Sweep (D35) — Product-Agnostic Proof

**Goal:** No remaining hardcoded product string governs a JQL that could leak
across products; one live proof with a second product.

| Step | Action | Owner | Evidence |
|------|--------|-------|----------|
| 3.1 | Grep audit: `NDB-2\.\d+` / `project = ERA` outside `teamBoardConfig.json`/`productService`/`teamBoardConfig` tests; `ndb-.*-deferred` literal; `ndb-*not-por` literal | Loom | Grep log |
| 3.2 | Fix remaining `releaseGantt`/`execSummary`/ad-hoc JQL call sites to `productService.getXxx(productId)` + `getLabelJql` taxonomy | Loom | Diffs |
| 3.3 | One live second-product proof: add `cerebro-dr` or DataLens team to `teamBoardConfig.json` (`projectKey`, `labelPrefix`, `releasePrefix`, `baseFilter`), then `GET /api/past-releases?teamId=cerebro-dr` returns no NDB leakage (empty or own), and deferred `getTeamDeferredLabels("cerebro-dr")` uses its prefix | Loom | HAR |
| 3.4 | `npm run check:product-agnostic` green | Loom | CI log |

---

### Phase 4 — Port Hygiene & Deferred Backlog (PRD alignment)

**Goal:** Update the stale REQUIREMENTS.md flag/path/version, and make CONSOLIDATION.md truth.

| Step | Action | Owner | Evidence |
|------|--------|-------|----------|
| 4.1 | Patch `docs/product/REQUIREMENTS.md` (or mark legacy): `REACT_APP_ENABLE_RELEASE_VERSIONS` removed, default `NDB-2.11 → NDB-3.0`, `/all-status → /project-status` | Doc specialist | Diff |
| 4.2 | Confirm `docs/product/PRD.md` 2.0 already replaces REQUIREMENTS.md for delivery-ops scope; note requirement source in `docs/ai-audit/LEARNINGS.md:58` follow-up | Doc specialist | PRD note |
| 4.3 | Update `docs/architecture/CONSOLIDATION.md` status for newly-wired items (release-companion #?, past-releases D50, component report D51, tpm-daily-brief) | Loom | Tracker diff |
| 4.4 | File or triage D31/D32 with PM input (Confluence audit target + outside-app audit) — document decision or keep open with blocker | PM | Note in DECISIONS.md |
| 4.5 | Push `main` to `origin/main` (after Phase 1–3 green) | Loom | `git push` |

---

### Execution Rules for Every Phase

- **No new weaves open during Phase 0–1.** New work waits for live gates.
- **PAT via loom env** — `shared/src/connectors/env.ts` / `apps/delivery-ops/server/.env`; never ask sponsor for a PAT (LEARNINGS 2026-12-15).
- **One question per round** to sponsor; answers enrich the Goal Contract.
- **Verification gates are fail-closed** (D49): `missingTestTarget` / empty stage / non-zero blocks.
- **`main` is protected**: every phase ends with `npm run check` green (`compile`, `no-localhost`, `product-agnostic`, `prompt-sync`, `rendered-output`, `smoke-harness`, `d26`, `docs-verify`, `api-data` live).
- **Decision hygiene**: any new product choice → add to `DECISIONS.md` (D31/D32/D35 when settled); any cross-page mistake → add to `docs/ai-audit/LEARNINGS.md`.

---

## 10. Decisions Required from Sponsor

Before Phase 0 completes, confirm with one-line answers:

| # | Question | Options | Default (if no reply) |
|---|----------|---------|-----------------------|
| 1 | May Loom push `main` to `origin/main` after Phase 1–3 gates, or should the push be a sponsor-approved PR? | (a) Push directly (b) Open PR for review | (b) PR for review |
| 2 | Fate of the 13 deleted `context/domain/*.md` files — are they intentionally collapsed per D48, or should they be restored? | (a) Collapsed intentionally (b) Restore to `origin/main` | (a) |
| 3 | Fate of `apps/delivery-ops/client/src/components/TeamOrg/*` 3 deleted files — relocated to AdminPanel, or should they be restored? | (a) Relocated (b) Restore | (a) |
| 4 | D31 preference: where should date-mover Confluence audit land (per-release page vs status-page section vs per-product log)? | (a) Per-release (b) Status page (c) Per-product (d) Keep open | (d) |
| 5 | Second-product pilot for Phase 3: which team to use for D1 proof? | (a) `cerebro-dr` (b) DataLens (c) Another (d) Defer | (d) Defer |

No other sponsor input is required — Loom executes Phases 0–1 autonomously.

---

## Appendix — Complete Decision ID Reference (for grep)

```
D0.1 D0.2 D0.3 D0.4
D1 D2 D3 D4 D5 D6 D7 D8 D9
D10 D11 D12 D13 D14 D15 D15a D15b D15c D15d
D16 D17 D18 D19 D20 D24 D25 D26
D30 D31 D32 D33 D34 D35 D36 D37 D38 D39 D40 D41 D42 D43 D44 D45 D46
D47 D48 D49 D50 D51
```

---

*Author: AI Coach (automated full-repo audit, 2026-12-17).*
*Source: `DECISIONS.md` (1366 lines), `LEARNINGS.md` (567+ lines, 30 entries),*
*`ARCHITECTURE.md` (378 lines), `CONSOLIDATION.md` (123 lines),*
*`docs/product/{PRD,REQUIREMENTS}.md`, `docs/known-issues/KNOWN_ISSUES.md`,*
*`SESSION_MASTER_HANDOVER.md` (2026-12-09), `git log` (26 ahead), `git diff`
*(152 files +23588 −13852), `git stash list` (41), `git worktree list` (18).*

