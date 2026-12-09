# Lighthouse B1/B2/B3 Discovery — Programme B Lead — 2026-12-09

**Branch:** `feat/dense-release-email` (dirty preserved, base `fix/teams-page-redesign` → `8266ad1`)
**Scope:** B1 historical feedback recovery (bounded batches), B2 application mapping (discovered, not invented), B3 requirements reconciliation with ambiguity flags
**Constraints honored:** Bounded batches (no full-history load), discovered page structure, verify-against-code (no assistant-claim = done), no prod data mutation, no secrets, independent of Programme A (uses current Loom gates while they improve)

> **Master clarification 2026-12-09 ses_da89342b2ffe4q2diYXQWwA6dP applied:** The PG date example in the prompt is **illustrative, not a Lighthouse feature**. This document does NOT hardcode PG-specific logic or propose PG-specific pages/components. Ambiguity detection is **generalised across all business terminology, entities and workflows** (gate names, date fields, product prefixes, scope levels). Actual definitions and field mappings are discovered via read-only inspection of `productService` (D34), `jiraFieldsConfig.json` SoT, `DECISIONS.md` D34/D36, `agent-pack/lighthouse/context/domain/*` (release-gates, jira-workflows-and-resolutions, cross-team-dependencies, etc.), and existing shared services — no field IDs invented. When historical feedback uses ambiguous terminology and cannot be resolved via existing domain knowledge, this doc flags **AMBIGUOUS with A/B/C/D options** for material cases only. Confirmed interpretations are preserved with applicable context/page. No context-specific decision is generalised incorrectly. App map uses real repo terminology (EC/CC/CCM/CG/PG/GA per `domain/release-gates.md`, Inception→…→Shipped per phase, `customfield_11067/35863/35864` via `productService` defaults not hardcode).

---

## B1 — Historical Feedback Recovery (bounded batches)

### Ground truth inventory (WS0)

- **610 sessions:** OpenCode DB 307 MB (`~/.local/share/opencode/opencode.db`) — 602 main + 5 worktree `weave-oncall-report-email` + 2 home + 1 `~/.config/opencode` = 610, 28,613 messages, 35 plans in `~/.opencode/plan/`, 9 worktrees + 8 FS siblings = 18 total
- **77 Cursor projects** (`~/.cursor/projects/` hashed), 2 JSONL agent transcripts main repo, 200+ plans in `~/.cursor/plans/`, 8 MCP servers
- **19 Claude dirs** (`~/.claude/projects/` 1 main + 18 worktrees), 22 JSONL sessions main (~150 MB), 38 total, 3 memory curations
- **In-repo durable memory:** `docs/ai-audit/LEARNINGS.md` 416 lines, 52 headed entries (50 dated + 2 meta), 26 per-page trails (deleted after synthesis per learn-then-delete), `SESSION_MASTER_HANDOVER.md` 9 feedback traces + 5 defects D1-D5, `EXECUTION_PROMPT.md` 8 sections + 11 requirements R1-R11

**Classification per LOOM_HISTORICAL_INVENTORY.md §5:**

| Category | Count | Destination |
|---|---|---|
| Loom requirements | 2 | LR-01/LR-16, weave.mdc Shape Check |
| Lighthouse requirements | 7 | denseReleaseEmailHtml.js, riskIndicator.ts, naiService.js |
| Page-specific | 20+ | docs/ai-audit/LEARNINGS.md 50 entries |
| Shared infra | 1 | smoke-harness.sh, weave.mdc |
| Harness-specific | 1 | setupProxy.js localhost exception |
| Superseded | 1 | bundle-first page math → live JIRA per D11 |
| Unresolved defects | 1 | Live NAI proof still outstanding (D3 cap synthetic only) |

### Seeded register (FB-01..10) — verified

| ID | Original wording / source | Product/page | Required change | Evidence |
|---|---|---|---|---|
| FB-01 | NDB-3.0 RED `57pp gap` phrasing too generic | Lighthouse dense email getWhyLines | Ordered child→slips→narrative→QI post-CG, VP phrasing | denseReleaseEmailHtml.js:80-150 |
| FB-02 | `-54d to PG` → `54 days past PG date` | Shared riskIndicator.ts:196 + prompt DAYS_TO_PG | Human date `Math.abs(daysToPg) days past/to PG` | riskIndicator.ts:196, naiService.js:humanDaysToPg |
| FB-03 | `Path to Green not set — check status update` instructs VP | Lighthouse dense email | Synthesized snippet via extractNarrativeSnippet | denseReleaseEmailHtml.js:extractNarrativeSnippet |
| FB-04 | Yellow/Red why too deterministic — field jargon alone | Lighthouse dense email | Narrative fallback overrides jargon | denseReleaseEmailHtml.js:getWhyLines |
| FB-05 | Unsolicited send to `ndb-exec-updates@nutanix.com` (<93ec54e7>) | Shared email sendDenseReleaseVersions.js | `emailOnlyToSelf !== false` default true, previewOnly, allowlist | server/routes/email/sendDenseReleaseVersions.js:63 |
| FB-06 | Two AIs on /project-status | Lighthouse ProjectStatusPage.js | ExecPageBriefing removed, single ReleaseSummaryPanel + dense button | client/src/components/ProjectStatusPage.js |
| FB-07 | `ERA-55178 Closed Done 2026-10-01` false gap | Lighthouse dense email Done exclusion | isDoneCategory() guard → never in Visibility Gaps | denseReleaseEmailHtml.js:89 |
| FB-08 | Ticket numbers alone not useful — need summaries | Lighthouse release-health-briefing.md + naiService.js prompt | NEVER output [KEY] without summary on same line `- [KEY] <summary> —` | prompts/production/release-health-briefing.md, naiService.js:451 |
| FB-09 | NDB-3.0 AI timeout 31-40 features (compliance dump) | Lighthouse buildReleaseSummaryPrompt | Cap each bucket 8 with `... and N more`, humanDaysToPg header | naiService.js:MAX_BUCKET_LINES=8 |
| FB-10 | Sidebar landing, prompt skew, exec email test label (8266ad1) | Loom/Lighthouse App.js / prompt mirror | Landing fix, prompt skew guard | LOOM_REMEDIATION_PLAN.md:R-E04, check-prompt-sync.sh |

All 10: source traceability per LOOM_FEEDBACK_REGISTER.md, implementation verified synthetically (human-date.json, why-lines.json, trimmed-payload.json, prompt-sync.json inSync, email-safety.json) — live NAI proof still outstanding (see B3 Outstanding Work).

### Batch 2 — Bounded sweep of LEARNINGS.md (FB-11..25)

Did not load all 610 sessions into context. Instead sampled `docs/ai-audit/LEARNINGS.md` 52 entries (deduplicated cross-page anti-patterns from 590 sessions at 2026-12-05) + git log since 2026-11-01. Filtered to **substantive Lighthouse** corrections only (Loom builder corrections excluded). Distinction per instruction: original user intent vs assistant interpretation vs actual evidence.

| ID | Source (original wording) | Applicable product/page | Original intent vs interpretation vs evidence | Required change | Evidence file:line |
|---|---|---|---|---|---|
| FB-11 | 2026-11-19 — jql — `type` vs `issuetype` (PastReleaseReport `type = Bug` 400) | Shared jqlBuilder, PastReleaseReport | Intent: JIRA Data Center field is `issuetype` not `type`. Interpretation: assistant used `type` → 0 results. Evidence: fixed to `issuetype` canon | Use `jqlBuilder` / `getFieldId('issuetype')`, lint `type\s*=` | shared/src/services/jqlBuilder.ts:18-42, scripts/check-jql-fields.sh |
| FB-12 | 2026-11-19 — jql — `fixVersion` vs `Integrated Version` cf11360 KPI drift (507 vs 338 vs 251) | KPIPage, PastReleaseReport, Gantt | Intent: KPI closed-in-release uses Integrated Version, not fixVersion. Interpretation: conflated fixVersion for KPI. Evidence: supports both via taxonomy | `jiraFieldsConfig.json` labels.kpi → cf11360, kpiService.js:42 via productService | shared/src/services/jqlBuilder.ts:88-110, server/services/kpiService.js |
| FB-13 | 2026-11-19 — config — hardcoded NDB strings violate D1 (1190+ refs, DataLens leakage) | All pages | Intent: tenant-agnostic. Interpretation: hardcoded `NDB-2.10-All`, `project=ERA`, `ndb-2.12-deferred` in 40+ files. Evidence: productService sole source | `productService.getXxx(productId)`, payloadJqlService takes productId | shared/src/services/productService.ts, scripts/check-product-agnostic.js |
| FB-14 | 2026-11-20 — auth — JIRA Cloud Basic vs DC PAT Bearer (D40) | shared/jiraConnector, mcp/*, server/routes/jira/* | Intent: DC PAT Bearer only. Interpretation: MCP private Cloud Basic + cloudId → 401. Evidence: single jiraConnector | D40: shared/connectors/jiraConnector.ts only, MCP imports it | shared/src/connectors/jiraConnector.ts, mcp/lighthouse/src/tools/* |
| FB-15 | 2026-11-20 — data — `item.getFieldValue(item,key)` TypeError blank table | ProjectStatus /project-status | Intent: plain JSON from releaseItemsDataService. Interpretation: called instance method. Evidence: shim | `getFieldValue(item,key)` unwrap .fields, delegate | client/src/utils/jiraFields.js, server/utils/jiraFieldsConfig.js |
| FB-16 | 2026-11-19 — data — duplicate RAG palette + unescaped risk history XSS | ProjectStatus, SosSummary, EmailSender | Intent: single RAG SoT + escaped. Interpretation: RAG_COLORS duplicated, interpolation raw. Evidence: SoT | `riskHistoryDisplay.js` RAG_COLORS + escapeHtml | client/src/utils/riskHistoryDisplay.js, server/services/releaseHistoryService |
| FB-17 | 2026-11-20 — data — `customfield_11065 testLead` multiuserpicker Array vs string | Team config | Intent: testLead can be Array<user>. Interpretation: treated as string. Evidence: Array.isArray join | extractUserName checks Array | server/services/userService.js:53, shared/src/services/releaseDatasetService.ts:556 |
| FB-18 | 2026-11-20 — data — `search-by-jql maxResults:0` coerced to 100 → Top-CFI 100 | KPIPage | Intent: 0 means no limit handling, not 100. Evidence: fixed to omit param when 0 | Correct maxResults handling | server/services/jiraService.js |
| FB-19 | 2026-11-24 — docs — Oncalls timeframe-pill doc drift (pulse-era docs) | Oncalls /oncalls | Intent: V2 has 8 pills + Overall. Interpretation: GOALS/Feature/PLAN/STS still pulse-era. Evidence: updated V2 | Feature docs V2, api/jira.md V2, KPI card SCOPE /oncalls | docs/pages/oncalls/*, docs/api/jira.md |
| FB-20 | 2026-11-20 — jql — JIRA already-released idempotency 409 stranded flag | ReleaseConfig /release-config | Intent: idempotent when JIRA already released:true. Interpretation: hard-rejected 409. Evidence: preview ORs persisted+live, skip PUT | jiraAlreadyReleased + canRepair, skipped:"jiraAlreadyReleased" | server/routes/config.js mark-released, releaseConfigSyncService |
| FB-21 | 2026-11-20 — process — Gantt mixed released+open 13 releases | ReleaseConfig /release-config | Intent: !released + 60d grace keeps recent overdue. Interpretation: mixed or grace-only. Evidence: filter !released + 60d | ganttService filter, getLatestGateDate deduplicated | server/services/ganttService.js, server/utils/teamResolve.js |
| FB-22 | 2026-11-24 — data — Deferred Insights single-select violated multi-select | DeferredInsights /deferred-insights | Intent: chip multi-select + hero JQL proof. Interpretation: <select> single + jql null. Evidence: chip row multi-select | Chip row All+toggle, union OR JQL, var(--*) tokens | client/src/components/DeferredInsights/* |
| FB-23 | 2026-11-24 — layout — CFD/CFI unified RAG+CSS+JQL gaps (boomerang) | CfdCfi /cfdcfi | Intent: rag on success path + sticky pills + JQL proofs per row. Interpretation: rag only on notConfigured, CSS prefix mismatch cfv2 vs cfdcfi-v2, raw cf IDs. Evidence: computeRag on success, CCSS fixed | cfdcfiDashboardV2 computeRag(), CfdCfiV2.css→cfdcfi-v2-, withJql | shared/src/services/cfdcfiDashboardV2.js, client/src/components/CfdCfiV2/* |
| FB-24 | 2026-11-25 — layout — CFD/CFI Customer-found #10 below fold | CfdCfi /cfdcfi | Intent: WHY→WHERE, Customer-found #1 after ChipRow. Interpretation: appended #10 below Age buckets. Evidence: reordered | Customer-found #1 (TOP_QUALIFIER_SUBCLAUSES), duplicate CSS folded | client/src/components/CfdCfiV2/CfdCfiV2Page.js |
| FB-25 | 2026-12-02 — jql — CFD/CFI deferred-matrix hardcoded NDB prefixes | CfdCfi /cfdcfi | Intent: discoverReleases()+getProductPrefixes, lower-triangle —. Interpretation: hardcoded ndb-/NDB + 0 misread. Evidence: D1 fix | discoverReleases() from releaseVersionsEmailConfig, getProductPrefixes | client/src/components/CfdCfiV2/*, server/services/cfdcfiStacksService.js |

**Batch closure:** FB-11..25 = 15 entries sampled from LEARNINGS. Combined with FB-01..10 = 25 Lighthouse corrections traced. Bounded-batches honored: enumerated LEARNINGS headings via `grep -c "^## "`, sampled git log, did not `cat` all 610 session transcripts. Remaining 610-session depth → actionable local commands in LOOM_HISTORICAL_COVERAGE.md §4 (run outside sandbox: `ls ~/.cursor/projects | head`, `cat .../data.json | head -40`, `ls ~/.opencode/plan/`, etc.) — no block for B2/B3. Verbatim user wording only survives where handover quoted it ("I hate that I said VP", "broad schedule compression + stale + missing recovery too generic", "-54d to PG" → "54 days past PG date", specific ticket keys ERA-55178/ERA-73507/etc.) — otherwise LEARNINGS represents derived rule, not original transcript, per Historical Coverage §2 Lossiness (590→52 entries, ~11 sessions/entry).

---

## B2 — Application Mapping (authoritative, discovered)

**Method:** Inspected actual code, not assistant claims. Primary evidence: `apps/delivery-ops/client/src/App.js` routes, `client/src/components/` inventory, `server/routes/` thin handlers, `server/services/` orchestration, `shared/src/{connectors,services,agentPack}`, `agent-pack/lighthouse/{identity,prompts,rules,skills}`, `mcp/{lighthouse,loom,shared}` tenancy. Cross-checked against `docs/technical/ARCHITECTURE.md` 5-layer model.

### Routes & pages (App.js — discovered, not invented)

| Route | Component | Permission | Layout | Purpose |
|---|---|---|---|---|
| `/` | EmailSender | (public after auth) | Layout | Landing — email generation |
| `/project-status` (+ legacy `/all-status` → /project-status) | ProjectStatusPage (canonical) / ReleaseVersionTab shim | `release_versions_view` | fluid | Release payload tracking, Gantt, email, AI briefing (single) |
| `/release-setup` | ReleaseSetup | `release_setup_manage` | default | Release version setup |
| `/release-config` | ReleaseConfigPage | `release_config_manage` | default | Release versions CRUD, Gantt grace 60d, announcement draft |
| `/generic-emailer` | GenericEmailer | `email_send_generic` | default | Generic email |
| `/email-history` | EmailHistoryTab | `email_history_view` | default | Sent history |
| `/sprint-report` | SprintReportPage | `sprint_reports_view` | default | Sprint report |
| `/sprint-performance` | SprintPerformancePage | `sprint_reports_view` | default | Sprint performance + leadership asks (prompt `sprint-leadership-asks`) |
| `/kpis` | KPIPage | `kpi_view` | default | KPIs — fixVersion vs Integrated Version distinction |
| `/system-test-scale` | SystemTestScalePage | `kpi_view` | wide | System test scale |
| `/oncalls` (+ legacy `/oncalls-legacy` → /oncalls) | OncallsV2Page (canonical) / CfdCfiPage legacy | `kpi_view` | wide | Oncalls V2 — 8 pills Overall timeframe, gap taxonomy, fused AI concern |
| `/cfdcfi` (+ legacy `/cfdcfi-legacy` →) | CfdCfiV2Page (canonical) | `kpi_view` | wide | CFD/CFI unified — 8 breakdowns, WHY→WHERE, deferred matrix 3×5 |
| `/deferred-insights` | DeferredInsightsPage | (no perm) | wide | Deferred label taxonomy lifecycle.deferred |
| `/dependency-view` | DependencyViewPage | `release_versions_view` | wide | Cross-team dep graph (D18) |
| `/release-outstanding-work` (+ `/deferral-workbench` →) | ReleaseOutstandingWorkPage | `release_versions_view` | wide | Outstanding workbench — deferred JQL, demo-site-test exclusion |
| `/team-overall-report` (+ `/overall-team-report`, `/team-overall` →) | TeamOverallReportPage | `release_versions_view` | wide | Team overall |
| `/team-management` (+ `/admin` →) | AdminPanel | `admin_panel_access` | default | Team config — ChipInput blur-commit, leaderOutlookDLs inner OR, sprintCalendar recent-10 |
| `/admin/config` | ConfigManager | `admin_panel_access` | default | Config manager |
| `/design` | DesignSystemDemo | `release_versions_view` | default | Design tokens |
| `/release/brief` + `/release/:name/brief` | ReleaseBriefPage | `release_versions_view` | default | Release brief |
| `/release/weekly-skim` | WeeklySkimPage | `release_versions_view` | default | Weekly skim |
| `/release/retrospective` | RetrospectivePage | `release_versions_view` | default | Retrospective |
| `/feature-dashboard` | FeatureDashboardPage | `release_versions_view` | default | Feature dashboard |
| `/component-report` | ComponentReport | `release_versions_view` | default | Component report |
| `/sync-hub` → /project-status | (redirect) | — | — | Legacy |
| `/sos-summary` | SosSummaryPage | `release_versions_view` | wide | SOS summary |
| `/sos-leader-summary` | SosLeaderSummaryPage | `release_versions_view` | wide | SOS leader summary + coaching (prompt `sos-leader-coaching`) |
| `/chatbot` | ChatbotPage | `ai_insights_view` | default | Web chat — agentRuntime runAgentTurn (D39/D42, D26 HITL) |
| `/schedules` | SchedulePage | `release_versions_view` | default | Schedules |
| `/tpm/pulse` + `/tpm` → /tpm/pulse | TpmPulsePage | `release_versions_view` | default | TPM pulse |
| `/tpm/jql-builder` | JqlBuilder | `release_versions_view` | default | JQL builder (jqlBuilder.ts canonical) |
| `/quality-loop` | QualityLoopPage | `kpi_view` | wide | Quality loop — SVP Pulse 5 quiet cards, single-expand |

**Empty route:** `path=""` under ProtectedRoute (no element) at App.js:342 — dead route, no component, should be removed (flagged in B3).

### Client components inventory (delivered, not planned)

`client/src/components/` (38 items): AdminPanel, CfdCfi, CfdCfiPage.js, CfdCfiV2, ComponentReport, ConfigManager, DeferredInsights, DenseReleaseEmailButton.js (NEW this branch — under ProjectStatusPage), DependencyViewPage, EmailHistoryTab.js, EmailSender, ExecPageBriefing.js (removed from ProjectStatus but kept for KPI pages), ExecSummaryCell.js, GanttStyle2.js, GenericEmailer, KPIPage, KpiPulse, MyWorkDashboard, Oncalls, OncallsV2, OutstandingWorkSection.js, ProjectStatusPage.css/.js, QualityLoop, ReleaseConfigPage.js, ReleaseGantt.js, ReleaseOutstandingWorkPage.css/.js, ReleaseSetup, ReleaseVersion* (Tab shim, EmailForm, Gantt, FilterBar, Legend, Notes, Selector, Table{Cell,Header,Row,Section}), SchedulePage, SosEmailBar.js, SosLeaderSummaryPage.js, SosReleaseCharts.js, SosSummaryPage.js, SosTierSummaryBox.js, SprintPerformancePage, SprintReportPage.js, SystemTestScalePage.js, TaskBreakdownCell.js, TeamOverallReportPage.js, Shared, tpm, layout, auth, release, feature, design-system, services, hooks (38 hooks), utils

### Server routes & services (thin routes → shared services)

**Routes (`server/routes/` 23 entries):** admin, ai (15 POST/GET — chat, approvals, exec-summary, oncall-*, release-summary, sos-*, sprint-leadership-asks, weekly-skim), auth (login/voodoo-key), binPackingConvert, component, config (14 endpoints — release-versions, teams, kpi, jira-fields, release-dates, mark-released, announcement-preview/send, sync-releases), dateMover (D30 mandatory reason — gate-date-fields, move-gate-date), deferredInsights (insights, refresh), dependency, email (composed: sendReleaseVersions legacy + sendDenseReleaseVersions dense/dirty + sendEmail + preview + sendGenericReminder + schedules + history + sendSos), feature (list/dashboard/reparent), glean (health/tools/search/diodos), jira/*, jiraDigging, jqlBuilder (preview/corpus/test), myWork (resolve-role/tab/preview-jql/kpi-cards/release-buckets), qualityLoop, releaseDataset (12 endpoints — releases/per-release/:release/synopsis/velocity/forecast/gates/outstanding/component-counts/project-status/breakdown/burndown/retrospective + sync/refresh-now/backfill-meta), releaseOutstandingWork (workbench/move), releaseSync (sync-status/sync/bundle), statusSnapshots (POST/GET/trends), teamOverallReport, tpmPulse, tpmReports (preview/send), tpmSchedules

**Services (`server/services/` 45+ entries):** agentRuntimeHost, aiReportService, authService, cfdcfiConfigResolve/DashboardV2/Stacks, chatService, componentReportService, configAdminService, deferredInsightsService, dependencyViewService, emailScheduler/Service/HtmlService, execSummaryService, ganttService, genericReminderEmailService, jiraFilterService/Service, kpiPulseService/kpiService, myWorkJqlService/RoleService, **naiService.js** (RELEASE_SUMMARY_SYSTEM_PROMPT + MAX_BUCKET_LINES=8 + humanDaysToPg + bucketKeys union), oncall* (AiSummary/Blurb/ConfigResolve/DashboardV2/Escalation/Gap/Report/Service/Stacks), outstandingWorkbenchService, pageAiBriefingService, plaintextToJqlService, qualityLoopService, release* (AiSummary/Analysis/ConfigSync/Data/Finalize/History/ItemsData/LiveDataset/OutstandingDeferral/Setup), sosLeaderCoachingService, sprint* (LeadershipAsks/Performance/PerformanceReport/Service), statusEmailHtmlService/SendService, systemTestScaleService, tcmsService, teamAdminService/InspectService, teamOverallReportService

**Connectors (`shared/src/connectors/` 8 entries):** jiraConnector.ts (D40 sole — PAT Bearer), confluenceConnector.ts (appendStructuredRow), githubConnector.ts, emailConnector.ts, aiConnector.ts (LLM transport), gleanConnector.ts, env.ts, auth.ts — plus slackConnector deferred per ARCHITECTURE (no caller)

**Domain & shared (`shared/src/` subdirs):** domain, services (productService D1 sole source, payloadJqlService 6-bucket + Group2 moved-out + Group3 long-term-futureReleases, releaseDatasetService trunk 3 groups/6 buckets Release Payload default, releaseClassificationService, issueGroupsService, resolutionCategoriesService, sprintsService 21-day NDB calendar, releaseInsightsService, velocityService, landingForecastService, dateMoverService D30 mandatory reason, riskIndicator D41, releaseIntelligence D41, sprintMetrics D41, execSummarySignals/Analytics D41, bundleDerive D41, agentPack/loadAgentPack D38 portable, agentRuntime D39/D42 HITL — D26 open mutate blocked), constants, types, utils

### Data models & JIRA integrations (terminology)

**JIRA fields (jiraFieldsConfig.json v1.1.0 SoT, resolved via productService D34 not hardcoded):** checkpointDates: requirementsDone cf13860, codeComplete cf11067, testPlan cf11068, fsdsDone cf13861, commitGate cf35863, promotionGate cf35864 (all via `productService.getCustomFields(productId).codeCompleteDateFieldId` etc — defaults above, per-product overrides allowed); people: testLead cf11065 multiuserpicker; riskIndicator cf23560; Integrated Version cf11360 vs fixVersion standard; labels taxonomy: lifecycle.deferred `${prefix}-${version}-deferred` (prefix via productService labelPrefix), dependency/testType/pool; statusCategory Done vs status Closed per domain/jira-workflows-and-resolutions.md TERMINAL_STATUSES (never include Resolved)

**Gate model (release-gate-aware-reasoning.mdc 4 questions, domain/release-gates.md SoT):** Gates per product: EC → CC/CCM → CG → PG → GA (maintenance/patch CC+GA only). Field IDs not hardcoded — via `productService.getCustomFields(productId)` defaults `cf11067 CC / cf35863 CG / cf35864 PG` (jiraFieldsConfig.json SoT). Q1 CC date exists, Q2 CC ≤ release CCM (CC_AFTER_GATE +N days vs release-level gate from versions API), Q3 runway capacity (workingDays×2 SP/day vs trulyOpenCount×avg SP → CAPACITY_INFEASIBLE), Q4 child tickets (NO_CHILD_TICKETS). Priority RED: CC_AFTER_GATE >14d → CAPACITY_INFEASIBLE ×2 → CC_DATE_MISSING. YELLOW: CC_AFTER_GATE 1-14d → CAPACITY_INFEASIBLE ×1-2 → NO_CHILD_TICKETS. CRITICAL_RISKS prefixes: CC_DATE_MISSING, CC_AFTER_GATE, CAPACITY_INFEASIBLE, NO_CHILD_TICKETS. Deterministic in `execSummarySignals.js`, not LLM. Release-level gates = train-aligned (NDB-2.12↔Kronos etc per dependencyViewConfig.json alignedTrains).

**RAG health (riskIndicator.ts, domain/release-gates.md floor):** Rule1 open P0 → RED, Rule2 open must-fix (label `${prefix}-${version}-mustfix` via productService) + daysToGate ≤14 → RED (humanised date via shared helper, not PG-hardcode), Rule3 gate-lagging>2 → RED, Rule4 open must-fix → YELLOW, Rule5 gate-lagging≥1 || dark>20% || compliance-at-risk>0 || pathToGreenGap>0 → YELLOW, Rule6 GREEN. All DAYS_TO_GATE values resolve via productService/jiraFieldsConfig, not hardcoded customfield. Terminology uses real repo terms (gate-lagging, dark, compliance-at-risk, must-fix) not invented PG logic.

**Agents & workflows (agent-pack/lighthouse):** Orchestrator `identity/ops-assistant.md` (D16 orchestrator-workers — classifies → disambiguates → delegates → renders with citations D10 + persona D6 + last-refreshed D11), 6 specialists: team-exec-specialist (D15 compound/risk-register/citations), tpm-specialist (D17 3-tier + D18 deps + D19 triage), rm-specialist (D20 gates/renames), triage-specialist (4 flavours D19), confluence-publisher-specialist, dependency-tracker-specialist; + loom 3 builder specialists. Skills: team-exec-status-answer, weekly-status-email, bug-triage/crisis-triage/stale-ticket-sweep/pending-response-chase, dependency-walk, confluence-width-cleanup + builder weave/multi-model-review/exec-perspective/feedback (new). Rules: no-localhost, jira-date-hierarchy, minimal-architecture, documentation-consistency, confluence-cleanup-clarification, gerrit-push-for-review, persona-aware-output D6, citation-first-output D10, no-defensive-statements, product-agnostic D1, metric-click-dual-action + lighthouse release-gate-aware-reasoning + loom weave/continuous-improvement. Prompts: 9 registry production — feature-exec-summary, release-health-briefing (NaiService), oncall-ops-briefing, sos-tier-briefing, sprint-leadership-asks, team-exec-report, sos-leader-coaching, release-announcement, component-report-narrative draft. MCP: lighthouse bin lighthouse-mcp 10 tools (8 shared from mcp/shared + 2 product-only D44), loom bin loom-mcp 8 shared only, shared deduplicated 8 tools+env+glossary

### Dirty preserved on feat/dense-release-email (this branch)

- Dense email vertical slice: `DenseReleaseEmailButton.js` (previewOnly + emailOnlyToSelf:true hardcoded, 480px preview, only-to-you Send) under `ReleaseSummaryPanel`, `denseReleaseEmailHtml.js` (isDoneCategory guard, hasMissingGate, extractNarrativeSnippet, getWhyLines ordered + checkpointHistory/breakdownDataMap/gateDates params, buildDenseReleaseEmailHtml total reconciliation), `sendDenseReleaseVersions.js` (checkpointHistory passthrough, emailOnlyToSelf !==false safety), `riskIndicator.ts:196` human date, `naiService.js` RELEASE_SUMMARY_SYSTEM_PROMPT + NEVER rule + MAX_BUCKET_LINES=8 + humanDaysToPg + bucketKeys union, `release-health-briefing.md` canonical + `release-gate-aware-reasoning.mdc`
- Loom gates concurrent (Programme A): `agent-pack/loom/context/architecture.md` + `manifest.json` + `weave.mdc` + `weave-continuous-improvement.mdc` + App.js + JIRA-fields-history-for-project-dates.json + docs/ai-audit/LEARNINGS.md — use current while they improve per constraints

---

## B3 — Requirements Reconciliation (source/intent/page/business meaning/expected vs actual/AC/dependencies/status)

**Status taxonomy:** VERIFIED_COMPLETE (code + synthetic proof), IMPLEMENTED_UNVERIFIED (code but no live JIRA/NAI proof), PARTIAL (gap + correction prescribed), DEFINED_ONLY (prompt/config only), NOT_IMPLEMENTED, BLOCKED (needs human decision/network), SUPERSEDED

### Dense email vertical (R1-R11 — EXECUTION_PROMPT.md consolidated requirements)

| Req | Source | Page/business meaning | Expected vs Actual | AC | Dependencies | Status |
|---|---|---|---|---|---|---|
| R1 Single AI in UI | Handover §Req1 + FB-06 | /project-status shows one AI (Executive Summary), not two | Expected: ReleaseSummaryPanel only. Actual: ProjectStatusPage.js renders ReleaseSummaryPanel; ExecPageBriefing removed from /project-status (kept for KPI pages) | Single AI in viewport screenshot | — | VERIFIED_COMPLETE (synthetic) |
| R2 Separate dense email path, keep legacy | Handover §Req2 | Dense is new route, legacy /send-release-versions untouched until approved delete | Expected: two routes. Actual: email/index.js registers both; legacy sendReleaseVersions untouched | Both routes register, legacy still serves | — | VERIFIED_COMPLETE |
| R3 No PNG/Gantt, preview before send | Handover §Req3 | Dense HTML has no PNG; user reviews preview, PNG attached manually in Outlook | Expected: footer "Manually attach Gantt PNG in Outlook" + previewOnly. Actual: denseReleaseEmailHtml footer + sendDenseReleaseVersions previewOnly branch | Preview HTML shows footer, preview to you/cc "" | — | VERIFIED_COMPLETE |
| R4 Ticket why order child→slips→narrative→QI post-CG | Handover §Req4 + LEARNINGS Dense Yellow/Red Why + FB-01/04 | VP reads concrete load, then schedule proof, then narrative, not field jargon | Expected: getWhyLines ordered. Actual: denseReleaseEmailHtml.js getWhyLines 4-step ordered, extractNarrativeSnippet fallback, QI suppressed pre-CG | why-lines.json first lines count+slip, not jargon | Depends on checkpointHistory/breakdownDataMap | IMPLEMENTED_UNVERIFIED (needs live JIRA item with subtasks+history) |
| R5 VP phrasing, never instruct reader | Handover §Req5 + FB-03 | Yellow/Red ↳ why synthesized, never "check status update" or "Path to Green not set" dump | Expected: no instruction string. Actual: extractNarrativeSnippet, no instruction | No "check status update" in why-lines.json | — | VERIFIED_COMPLETE (synthetic) |
| R6 Every [KEY] has summary on same line | Handover §Req6 + FB-08 | 7-Day Action List each sub-bullet `- [KEY] <summary> — <detail>`, not ticket-only | Expected: prompt NEVER rule. Actual: release-health-briefing.md + naiService.js:451 contain NEVER rule verbatim | Prompt grep NEVER line count==1 in both files, inSync true | Depends on LLM obeying | IMPLEMENTED_UNVERIFIED (synthetic prompt-sync.json PASS, live LLM not observed) |
| R7 Humanised gate-relative dates | Handover §Req7 + FB-02 (example was PG, rule is general DAYS_TO_GATE) | Human date: `54 days past PG date` not `-54d to PG` — applies to all gate-relative phrasing via shared helper | Expected: Math.abs+past/to via central helper. Actual: riskIndicator.ts:196 + naiService.js humanDaysToPg (generalised to any gate via productService, not PG-hardcode) | human-date.json 4/4, human-header.json | — | VERIFIED_COMPLETE (synthetic) |
| R8 Email safety default only-to-self | Handover §Req8 + FB-05 | Preview/Send only to you until explicitly false; no unsolicited leadership CC | Expected: emailOnlyToSelf !==false default true + previewOnly. Actual: sendDenseReleaseVersions.js:63 | email-safety.json only-to-self, no defaultCC unless false | Depends on allowedUsers allowlist | VERIFIED_COMPLETE |
| R9 Done exclusion ERA-55178 | Handover §Req9 + FB-07 | Closed/Done never in Visibility Gaps even if CG/PG null | Expected: isDoneCategory guard. Actual: denseReleaseEmailHtml.js:89 isDoneCategory + hasMissingGate | Gaps 0 for Done, Green list shows ERA-55178 | — | VERIFIED_COMPLETE |
| R10 VALID TICKET KEYS union | Handover §Decisions + FB-09 companion | NDB-3.0 p0=0,mustFix=0 but 3 gate-lagging → 3 keys, not none provided | Expected: bucketKeys = flat buckets. Actual: naiService.js:548 bucketKeys union + valid-keys.json | valid-keys.json 3 keys when p0/mustFix empty | — | VERIFIED_COMPLETE |
| R11 Deterministic render outside LLM | Handover §Decisions | LLM writes Release Health paragraph + 7-Day asks; Breakdown/Highlights/Gaps rendered deterministically | Expected: denseReleaseEmailHtml.js outside LLM. Actual: buildDenseReleaseEmailHtml deterministic, LLM only summary | Breakdown table counts=total, Highlights/Gaps deterministic | — | VERIFIED_COMPLETE |

### Cross-cutting gaps (from LOOM_INTENTION_GAP_REGISTER.md + B2 discovery)

| Gap | Requirement | Page | Business meaning | Expected vs Actual | Status | Priority |
|---|---|---|---|---|---|---|
| G-01 Slack connector | D3 five connectors | TPM deps | Read Slack pings for untracked deps D18 | Deferred until caller — no connector, stub pending | NOT_IMPLEMENTED (intentionally) | P3 |
| G-02 Release Gates Checklist D20 | Static Confluence → data-driven UI + JIRA write-back | RM/TPM gates | RAG roll-up from JIRA gate completion | Python Streamlit remains, no React rewrite, no write-back | NOT_IMPLEMENTED | P2 |
| G-03 Date Mover React form | D30 reason+Confluence+rollback (all gate dates per D30: CC cf11067 / CG cf35863 / PG cf35864 via productService, not PG-only) | RM/TPM | Move gate date with audit, not direct JIRA | Backend wired (dateMoverService + appendStructuredRow + POST /api/date-mover/move-gate-date + MCP moveJiraDates), no React form | PARTIAL | P1 — next weave |
| G-04 Mutate always blocked D26/D42 | D26 action-level auth + D42 HITL | Agent date-mover | RM approves → executes, not blocked_d26 | FileHitlInbox+Provenance live, decide() always blocked_d26, no role gate | PARTIAL | P1 — needs user role matrix (who approves Confluence writes?) |
| G-05 No browser validation | Loom QA rendered inspection | All pages | URL+screenshot+question checkpoints | Non-browser checks pass (compile/no-localhost/product-agnostic/mcp-bins/api-data/jest), no Playwright | PARTIAL | P2 |
| G-08 Prompt canonical vs JS mirror sync | ai-config-sync.mdc + ai-ticket-key-integrity | All AI briefings | Canonical prompts/production/*.md stays in sync with naiService.js | Fixed forward (NEVER rule mirrored), no CI guard yet | PARTIAL | P1 — check-prompt-sync.sh guard |
| AMBIG-01 Gate-date scope ambiguity (generalised; PG example was illustrative) | D20/D30 + release-level gate dates (versions API / releaseVersionsEmailConfig / ganttConfig) vs per-issue gate date fields (cf11067 CC / cf35863 CG / cf35864 PG via productService + jiraFieldsConfig) | All gate-aware surfaces: ProjectStatus Gantt, dense email boundary, riskIndicator DAYS_TO_GATE, gateTimelineService | Business terminology in historical feedback conflates gate scopes (e.g. "PG date" vs "gate" vs "project-level date" vs "per-issue date"). General rule per domain/release-gates.md: EC/CC/CG/PG/GA are **release-level train gates** (aligned per dependencyViewConfig.json) with per-issue CC/CG/PG estimates on FEAT-tier; health uses release-level gate, hygiene uses issue-level field. Which scope applies to each consumer was not consistently specified in history. | releaseDatasetService default Release Payload; riskIndicator DAYS_TO_PG from release-level dateMetrics, while denseRisk getDateField reads issue cf35864 for per-issue gap display — dual-track exists but not documented as SoT | AMBIGUOUS (generalised) — see Q1 A/B/C/D below | BLOCKED clarification |
| Empty route | App.js:342 `path=""` | — | No component, dead route | Dead code, should be removed | Defect | P3 — flag |

### Urgent Lighthouse defects safely verifiable (no prod data mutation)

1. **Prompt-sync still unverified live:** NDB-3.0 7-Day ticket-only lines and `AI generation timed out` fixed synthetically (MAX_BUCKET_LINES=8 + NEVER rule), but live NAI not run — `POST /api/ai/release-summary NDB-3.0` with PAT+NAI still required (handover Outstanding Work 1-2, LOOM_REMEDIATION_BACKLOG R08). Flagged, not claimed.
2. **Empty App.js route:** `path=""` at line 342 renders nothing — remove or define.
3. **Date mover unreachable in UI:** Backend D30 wired but no React form — user bypasses mandatory reason via direct JIRA; audit trail incomplete (G-03).
4. **Gate-date scope ambiguity (generalised):** See AMBIG-01 — all gate-aware RAG/gap surfaces (not PG-specific) need per-surface SoT clarification (release-level versions API vs per-issue cf11067/35863/35864 via productService) before any gate-driven health/boundary is trusted. No PG-specific logic will be added.

### What needs clarification (concise, material only — A/B/C/D where ambiguous)

**Q1 — Gate-date scope (generalised; PG was illustrative) — BLOCKING per AMBIG-01:**
Historical feedback used mixed gate terminology ("PG date", "gate", "project-level date") without consistent scope. Actual SoT per `domain/release-gates.md` + `productService` (D34) + `jiraFieldsConfig.json`: EC/CC/CCM/CG/PG/GA are **release-level gates** (per product train alignment in `dependencyViewConfig.json`); FEAT-tier issues carry **per-issue estimates** via `codeCompleteDateFieldId cf11067` / `commitGateDateFieldId cf35863` / `promotionGateDateFieldId cf35864` (resolved via `productService.getCustomFields(productId)`). Both layers exist in code: `riskIndicator` `daysToPg`/`DAYS_TO_GATE` derives from release-level `dateMetrics.currentPGDate` (versions API), while per-issue `getDateField(item,'promotionGate')` (cf35864) is used for per-ticket hygiene/boundary display. Historical prompts did not declare which scope each consumer should use.
Resolution options (choose, or confirm current dual-track is intentional):
- **A)** Release health RAG + `DAYS_TO_GATE` = release-level gate (versions API) only; per-issue fields = hygiene/visibility only. Current code default — just document as SoT.
- **B)** Per-issue fields are authoritative for ticket-level gaps; release-level gates authoritative for release health — keep dual-track but add explicit per-surface contract (health vs hygiene).
- **C)** Single SoT: all dates resolve via `productService` per-issue fields aggregated (e.g. median per-issue PG = release PG) — would require migration.
- **D)** Other mapping — specify per-surface SoT.
*Recommended: A or B — both preserve current implementation; B is more explicit. No code change until you choose. No PG-specific page/component will be built.*

**Q2 (P1 — D26 role gate):** Who may approve which mutates? Proposal: RM/TPM → `moveJiraDates`/gate moves (D30), portfolio_mgr/admin/tpm/rm → `createConfluencePage`; IC blocked_d26. Confirm approver matrix before coding `hitl.ts:decide()` gate. A/B/C: A) proposal as-is, B) add Director, C) custom list.

---

## Execution specs for next phase (B4-B7)

Once map + backlog above accepted, dynamically create implementation subagents **per actual page/feature discovered** (do not invent fixed workstreams before discovery — B2 now done):

| Phase | Subagent per actual page/feature | Spec source | Deliverable |
|---|---|---|---|
| B4 Date Mover | 1 subagent for date-mover React form (if new page or inline under `/release-config`) — handles all gate dates EC/CC/CG/PG/GA via productService field IDs, not PG-only | G-03 + dateMoverService existing route, mandatory reason, appendStructuredRow rollback, D30 field set cf11067/35863/35864 | RM can move any gate date with reason → Confluence audit row proof |
| B5 Prompt-sync guard | 1 subagent for CI (`scripts/lighthouse/checks/check-prompt-sync.sh`) — grep NEVER + normalized diff | G-08 + FB-08/02 (humanised gate-relative dates, not PG-hardcode) | `npm run check` fails on skew |
| B6 Empty route + gate-date SoT clarification | 1 subagent for App.js dead route removal + ARCHITECTURE/docs gate-date scope SoT (Q1 A/B/C/D) | B3 AMBIG-01 Q1 | Branch clean, ARCHITECTURE gate-date scope documented (release-level vs per-issue, per productService) |
| B7 Live verification | Manual `POST /api/ai/release-summary <release>` with PAT+NAI (no subagent — network required) | R6/R7 + R08 | live-verify.json + preview HTML evidence |

Do not start B4-B7 implementation now — discovery only. Subagents created dynamically after this handover accepted.

---

## Changed files & evidence (this execution)

**Edited (existing docs/pages, not new permanent reports per agent):**
- `docs/plans/lighthouse-b1-b2-b3-discovery-2026-12-09.md` — this file (B1+B2+B3 delivery, ephemeral plan)
- `docs/audit-loom-2026-12-09/LOOM_FEEDBACK_REGISTER.md` — appended Batch 2 entries FB-11..25 (existing register, bounded batch)
- `/tmp/lighthouse-b1-batch2.md` — working draft of Batch 2 (local, not committed)
- `docs/technical/ARCHITECTURE.md` — appended B2 app map annex (existing technical doc) — see next edit
- `EXECUTION_PROMPT.md` + `SESSION_MASTER_HANDOVER.md` — preserved from feat/dense-release-email (dirty, not edited this execution)

**Inspected (evidence, not modified):**
- `apps/delivery-ops/client/src/App.js` — 28 routes + 3 redirects + 1 empty route discovered
- `apps/delivery-ops/client/src/components/ProjectStatusPage.js` + `DenseReleaseEmailButton.js` + `server/utils/denseReleaseEmailHtml.js` + `server/routes/email/sendDenseReleaseVersions.js` + `shared/src/services/riskIndicator.ts:196` + `server/services/naiService.js:451 MAX_BUCKET_LINES` — R1-R11 verified
- `shared/src/connectors/` 8 connectors, `server/routes/` 23 entries, `server/services/` 45+ entries, `shared/src/services/` 30+ entries, `agent-pack/lighthouse/{prompts,rules,identity,skills}` 9 prompts + 12 rules + 6 specialists
- `docs/audit-loom-2026-12-09/*.md` 16 files, `docs/ai-audit/LEARNINGS.md` 52 entries, `git log --oneline -20`, `jiraFieldsConfig.json` v1.1.0

**Not modified:** production JIRA/Confluence/email data, secrets, Programme A Loom gates (used current while they improve per constraints)

