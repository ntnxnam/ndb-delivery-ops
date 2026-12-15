# Lighthouse Rearchitecting Plan — Agents, Skills, Connectors

> **Status:** Approved — implementation complete. Rearchitect committed as d49fba5 (bounded agents + workflows + skills) + e1467cf (confluence-publish/inspire skills). Branch weave/lighthouse-rearchitect ready for Review→Merge.
> **Date:** 2026-12-15
> **Branch:** weave/lighthouse-rearchitect (d49fba5 → e1467cf)
> **Decisions:** D1, D3, D6, D10, D11, D16, D18, D26, D30, D38, D40, D41, D44, D45, D47, D48, D49
> **Template sources:** `agent-pack/shared/templates/agent/BOUNDED_AGENT_CARD_TEMPLATE.md` v1 (12-slot agent), Anthropic *Building Effective Agents* Dec 2024 (agent vs workflow vs skill), `agent-pack/lighthouse/manifest.json` v3.0.0, `agent-pack/loom/manifest.json` v3.0.0

---

## 0. Executive Summary

**Loom is done. Lighthouse is not.**

| Pack | Orchestrator | Specialists | Cards | State |
|------|-------------|-------------|-------|-------|
| **Loom** (builder) | `loom` | 11 subs: pm-lead, goal-agent, arch-lead, backend-dev, frontend-dev, connector-dev, test-lead, doc-lead (moved 6c5135f), merge-lead, review-lead, ux-lead | 12/12 bounded (v1, `agent-pack/shared/templates/agent/BOUNDED_AGENT_CARD_TEMPLATE.md`) | **Committed** `ee5ce90`, `9e4d263`, `f55be33` etc. |
| **Lighthouse** (product) | `ops-assistant` | 6 subs: team-exec, tpm, rm, triage, confluence-publisher, dependency-tracker — plus `doc-specialist` already moved to Loom as `doc-lead` | 0/7 bounded (old narratives) | **Pending** — this plan |

**Why rearchitect now:**

1. **No bounded cards** — Lighthouse's 7 identity docs are narrative prose, not 12-slot cards with falsifiable goals, budgets, evaluators, and refusals. Loom proved the card format catches scope creep and silent failures; Lighthouse needs the same discipline.
2. **Pandora's box opened by clean-slate analysis** — the current roster confuses roles:
   - *Ops is only front door.* Sponsor never names a specialist. Ops picks agent, agent picks skill. Some "specialists" are really deterministic workflows wearing agent costume.
   - *Confluence publishing* and *dependency graph math* are deterministic transforms (template + data → XML/Confluence; JQL + issuelinks → graph), not LLM judgement. They should be workflows/services, not agents.
   - *`ai-summary`* and *`dependency`* were missing as first-class agents, then added in analysis. The experiment question ("What are dependencies on NDB-3.0, which team, which release, today's status") proves Lighthouse today fails: file-grep Loom vs JIRA-grounded Lighthouse, companion/dependency conflation, PSI/Epics/orphans missed, Group 1-only, no link-type taxonomy, silent depth-5 truncation.
3. **3-bucket release model is not wired through skills** — Group 1 (committed: NDB + Nutanix EW + Global EW partnerships), Group 2 (moved-out: `fixVersion was X AND not in X`), Group 3 (long-term funded: `futureReleases[]` → 3 buckets) per `shared/src/services/payloadJqlService.ts` exists in the dataset but skills like `tpm-phase-fetch`, `weekly-status-email`, `dependency-walk`, `teamGraph`, `backlog-triage` still assume Group 1 only.
4. **Companion vs dependency is unresolved** — `dependency_rule.md` (2026-10-15) defines Dependency (Mode: JIRA links) vs Partnership (hierarchy) vs project type (global-ew/nutanix-ew/ndb-ew/team-internal) with wishlist/ask labels, but the dependency graph code (`shared/src/services/dependencyService.ts`) still walks raw `blocks/is blocked by` without classifying companion co-development (same fixVersion+parent+paired team) vs true Blocks, and without detecting misused Blocks that should be Relates.
5. **Skills need the lighter 7-slot bounded skill template** — distinct from the 12-slot agent card (Anthropic: agents have autonomy, skills are deterministic SOPs with fixed inputs/outputs). Lighthouse has 23 skills today; several need upskilling to be 3-bucket-aware and link-type-aware.

**What this plan does:** inventories current state, proposes target roster, spells out per-agent/per-skill/per-connector improvements with evidence, defines companion handling, ai-summary 3-mode, implementation order, acceptance criteria, and risks. **No code until human approves.**

---

## 1. Current State Inventory

### 1.1 Lighthouse Agents (7 identity docs — 0 bounded)

Source: `agent-pack/lighthouse/identity/` + `manifest.json:identities` (v3.0.0).

| # | Identity file | Role in manifest | Audience | Owns today | Bounded? |
|---|---------------|------------------|----------|------------|----------|
| 1 | `ops-assistant.md` | orchestrator | any | Front door: classify → disambiguate (D15c) → delegate → render in audience preset (D6) → cite (D10) + drill-in | No — narrative ~300 lines |
| 2 | `specialists/team-exec-specialist.md` | specialist | team-exec, director | Compound Q + risk register (D15), exec dashboard charts, `team-exec-briefing` (3 modes: status/report/briefing) | No |
| 3 | `specialists/tpm-specialist.md` | specialist | tpm, portfolio_mgr | Weekly 3-tier status (D17), cross-team deps (D18), phase-fetch/report/schedule, TPM Confluence pages (D20) | No |
| 4 | `specialists/rm-specialist.md` | specialist | rm, portfolio_mgr | Release readiness, gate progression, cascade rename, bulk date moves, gate-dates roll-up | No |
| 5 | `specialists/triage-specialist.md` | specialist | tpm, portfolio_mgr | Backlog health (new/stale/pending) + crisis P0 per D19/D24 | No |
| 6 | `specialists/confluence-publisher-specialist.md` | specialist | tpm, rm, portfolio_mgr | Bulk pages, templates, width cleanup, read-modify-write | No — **candidate for workflow** |
| 7 | `specialists/dependency-tracker-specialist.md` | specialist | tpm, rm, portfolio_mgr, feat | Upstream/downstream walk, teamGraph, critical path, untracked suggestions per D18 | No — **graph math is workflow; agent owns taxonomy + hygiene UI** |

Notes:
- `doc-specialist` already moved to Loom as `doc-lead` (commits `6c5135f`, `9e4d263`) — 5 doc skills (`doc-known-issues`, `doc-release-notes`, `doc-user-guide`, `doc-admin-guide`, `doc-tech-guide`) still listed in `manifest.json:skills` with `owner: doc-specialist` but that identity no longer exists in `agent-pack/lighthouse/identity/` — **manifest cleanup required** (either retarget owner to remaining agent or move skills to Loom; they are doc output, so Loom ownership is correct per D44 builder vs product split).
- `mcp/lighthouse/` bin `lighthouse-mcp` exposes 10 tools (8 shared + 2 product-only) per D44; `mcp/loom/` bin `loom-mcp` exposes 8 shared only. Shared source `mcp/shared/tools/` (`binPackProjects`, `ganttReleaseTimeline`, `getReleaseStatus`, `calculateStoryPoints`, `sayVsDo`, `leadershipCommitReport`, etc.) per D45. This tenancy is correct and unchanged by this plan.
- `agent-pack/lighthouse/rules/` 19 constitutional rules, `context/domain/` 8 domain briefs + `context/pages/` 23 page briefs, `workflows/` 3 (monday-release-status, quarterly-team-exec-report, release-cascade-rename). Rules/context not in scope for this plan except where agent cards must reference them.

### 1.2 Shared — 0 agents by design

`agent-pack/shared/` holds only `BOUNDED_AGENT_CARD_TEMPLATE.md` + `rules/` (shared invariants: `no-hardcoding`, `no-localhost`, `no-defensive-statements`, `concise-comms`, `product-agnostic`). No agents live here — correct per D44.

### 1.3 Skills Inventory (23 in manifest — 0 bounded)

Source: `manifest.json:skills` (v3.0.0) + `agent-pack/lighthouse/skills/` filesystem.

| Skill | Owner | CapabilityType / ToolClass | Audience | State |
|-------|-------|---------------------------|----------|-------|
| `team-exec-briefing` (merged 2026-11-12 from 3) | team-exec | agentic / draft | team-exec, director, portfolio_mgr | Narrative; needs 7-slot bound + 3-bucket awareness |
| `predictive-team-exec-analytics` | team-exec | generative / read | team-exec | Narrative |
| `weekly-status-email` | tpm | agentic / draft | tpm, portfolio_mgr | Narrative; **needs product-agnostic + 3-bucket** |
| `release-retrospective` | tpm | generative / read | tpm | Narrative |
| `ticket-insights` (merged fetch-project-tickets + issue-type-breakdown) | tpm | deterministic / read | tpm | Narrative |
| `kpi-pulse-analytics` | tpm | deterministic / read | tpm, team-exec, director, qa_lead | Narrative |
| `sprint-gantt-chart` | tpm | deterministic / read | tpm, rm, portfolio_mgr | Narrative |
| `backlog-triage` (merged bug-triage + stale + pending-response-chase) | triage | agentic / draft | tpm, portfolio_mgr | Narrative; **needs confidence + 3-bucket** |
| `crisis-triage` | triage | agent / draft | tpm, portfolio_mgr | Narrative |
| `dependency-walk` | dependency-tracker | agent / read | tpm, rm, portfolio_mgr, feat | Narrative; **needs taxonomy + 3-bucket** |
| `release-gate-ops` (merged move-gate-date + update-release-date) | rm | deterministic / mutate | rm, tpm, portfolio_mgr | Narrative |
| `confluence-width-cleanup` | confluence-publisher | deterministic / draft | tpm, rm, portfolio_mgr | Narrative; **always-run concern, stays workflow** |
| `release-dataset-sync` | rm | deterministic / read | rm, portfolio_mgr | Narrative |
| `csv-to-binpacking` | dependency-tracker | agentic / draft | portfolio_mgr | Narrative |
| `doc-*` (5 skills) | doc-specialist (gone) | deterministic / draft | — | Orphaned owner — retarget |
| `past-releases-report` | team-exec | generative / read | team-exec | Narrative |
| `tpm-phase-fetch` (+ aliases tpm-execution/at-release/post-release/overall) | tpm | deterministic / read | tpm, portfolio_mgr, rm, director | Narrative; **needs 3-bucket** — generic by `lifecyclePhase` tag already, but scope = team/release/org still Group 1-only |
| `tpm-report` (fans out to phases) | tpm | deterministic / draft | tpm | Narrative |
| `tpm-schedule` | tpm | deterministic / read | tpm | Narrative |

Workflows (not skills but related): `monday-release-status`, `quarterly-team-exec-report`, `release-cascade-rename` — all `agent-pack/lighthouse/workflows/`.

**Gaps (confirmed via chat analysis, not invented):**
- No `feature-exec-summary` / `ai-summary` skill with the 3 modes the user clarified (one-feature tree → all-features+PSI/Epics/tickets → release+3 buckets Groups 1/2/3). Current `team-exec-briefing:briefing` (RAG+blockers+7-day) + `release-retrospective` + `predictive-team-exec-analytics` cover executive views but not the feature-centric PSI payload the Release Brief/Dashboard renders.
- `tpm-phase-fetch` 3-bucket gap, `weekly-status-email` product-agnostic gap, `dependency-walk` taxonomy gap — detailed in §4.
- `csv-to-binpacking` is product-agnostic alias-resolving per `shared/src/services/productColumnAliases.ts` — actually sound; keep as-is, just bound it.

### 1.4 Connectors Inventory

Source: `shared/src/connectors/` (canonical) / `shared/connectors/` alias.

| Connector | File | Purpose in Lighthouse context | State |
|-----------|------|-------------------------------|-------|
| `jiraConnector` | `jiraConnector.ts` | All JIRA DC REST + Agile — Bearer PAT only (D40), retry on 429, paginated `/search` with `searchAll`, `getIssue`, `getIssueLinks`, `bulkUpdate` | Needs hardening: all issue types, 3 buckets, link-type catalog, live status, budget |
| `confluenceConnector` | `confluenceConnector.ts` | `upsertPage`, `getPage`, `updatePage`, `appendStructuredRow` (used by `dateMoverService` audit) | Needs width-cleanup-always guarantee |
| `githubConnector` | `githubConnector.ts` | Commits/PRs/repos/CI for `leadershipCommitReport`, team weekly delta | No change needed for Lighthouse scope |
| `slackConnector` | (present) | Read/post/DM — no Lighthouse caller yet per `ARCHITECTURE.md` | No new connector — deferred per D3 scope rule |
| `emailConnector` | `emailConnector.ts` + `nodemailer.d.ts` | Send digests; SMTP only | No change |
| `aiConnector` | `aiConnector.ts` | LLM transport `chatCompletion` — no domain prompts | No change; `ai-summary` agent will call it via service |
| `auth.ts` | `auth.ts` | PAT/JWT helpers | No change |
| `env.ts` | `env.ts` | `jiraBaseUrl`, `jiraPat`, `jiraTimeoutMs`, proxy, confluence/github, defaultProductId, Glean | No change |
| `gleanConnector.ts` | `gleanConnector.ts` | Glean MCP via Panacea gateway | Out of scope for this plan (not agent/skill/connector concern per task) |

**No new connector needed** — Lighthouse rearchitecting is about hardening `jiraConnector` and `confluenceConnector` usage, not adding Slack/Email callers or a sixth connector.

---

## 2. Target State Architecture

### 2.1 Principle: Ops is only front door

```
Sponsor (any harness: Cursor / OpenCode / Claude / web / future host)
  │
  ▼
loadAgentPack('lighthouse') → pack.orchestrator = ops-assistant
  │
  ▼
ops-assistant (orchestrator, 12-slot bounded)
  │  1. classify question (intents + keywords + fileGlobs from manifest:routing)
  │  2. disambiguate scope if needed (D15c: which release? which product? which timeframe?)
  │  3. ASK one material question per round (D47), answers enrich Goal Contract
  │  4. delegate to exactly one specialist (D16 orchestrator-workers)
  │  5. compose + render in audience preset (D6 lens — re-render, never re-query)
  │  6. cite every claim (D10) + offer drill-in
  │
  ├─► team-exec agent    ──► picks skill(s): team-exec-briefing, predictive-team-exec-analytics, past-releases-report, ai-summary(3-mode) where feature-exec
  ├─► tpm agent          ──► picks skill(s): tpm-phase-fetch(3-bucket), tpm-report, weekly-status-email(product-agnostic+3-bucket), ticket-insights, kpi-pulse-analytics, sprint-gantt-chart
  ├─► rm agent           ──► picks skill(s): release-gate-ops, release-dataset-sync
  ├─► triage agent       ──► picks skill(s): backlog-triage(confidence), crisis-triage
  ├─► dependency agent   ──► picks skill(s): dependency-walk(taxonomy+3-bucket), csv-to-binpacking  + owns companion-vs-Blocks heuristic
  └─► ai-summary agent   ──► picks skill(s): feature-exec-summary(3-mode) — see §8 for mode routing by page context
  │
  Workflows (deterministic, not agents):
    • confluence-publish workflow  (publisher math: template + data → storage XML → width-cleanup → upsert)
    • dependency-graph workflow    (graph math: JQL + issuelinks → DepGraph + teamGraph + criticalPath + hygiene faults)
    • release-cascade-rename / monday-release-status / quarterly-team-exec-report (existing workflows, unchanged)
```

**User never addresses a specialist by name.** Delegation is internal to `ops-assistant` via `manifest.json:routing.identities` (intents/keywords/fileGlobs/priority — same shape Loom uses). Loom's 11 specialists remain untouched.

### 2.2 Roster decision — 6 agents + 2 workflows (reasoning)

**Proposed Lighthouse roster: 6 agents (12-slot) + 2 deterministic workflows (7-slot skills).**

| Entity | Type | Why this type — evidence |
|--------|------|--------------------------|
| `ops-assistant` | orchestrator agent (12-slot) | **Must be agent** — classifies ambiguous natural language, asks clarifying questions, picks downstream agent, renders in audience preset. Judgement-heavy, not deterministic. Anthropic: orchestrator is the canonical agent role. |
| `team-exec` | specialist agent | **Must be agent** — compound question (D15a: "when landing?" + "what's blocking?" even if only one half voiced), risk register ordering by impact×proximity×uncertainty, escalation ladder — requires LLM judgement over retrieved data. |
| `tpm` | specialist agent | **Must be agent** — 3-tier composition (release/team/FEAT), broad-leadership audience blending, scope-change feasibility ("can we still do X by Y?" → capacity + deps). |
| `rm` | specialist agent | **Must be agent** — release readiness roll-up across gates, deciding whether a scope change needs cascade vs single-gate move, gate-dates roll-up with missing-field detection. |
| `triage` | specialist agent | **Must be agent** — backlog-triage proposes owner/priority/component/severity/fix-or-defer with confidence; crisis-triage owns immediate response plan. LLM judgement on severity from reporter+symptoms. |
| `dependency` | specialist agent | **Must be agent (reworked)** — owns link-type taxonomy (Blocks vs Cloners/Relates/dependency labels), companion-vs-true-Blocks heuristic, misused-Blocks detector ("suggest Relates"), 3-bucket + all-issue-type + live-status + hygiene faults. The graph walk math itself is deterministic (workflow), but interpreting the graph, classifying edges, and advising on hygiene requires agent judgement. See §7. |
| `ai-summary` | specialist agent (**new**) | **Must be agent** — 3-mode summary (one-feature tree → all-features+PSI/Epics/tickets → release+3 buckets) per user clarification. LLM composes RAG verdict, narrative, action lists from retrieved payload. Distinct from `team-exec-briefing` (executive audience) — ai-summary serves the Release Brief/Dashboard feature pages with PSI/Epics/work-items structure. See §8. |
| `confluence-publish` | workflow (7-slot) | **Must be workflow, not agent** — bulk pages, template substitution, width cleanup are deterministic transforms. Template + data → storage XML → `confluence-width-cleanup` → `confluenceConnector.upsertPage`. No LLM judgement on what to write — agents compose payload, workflow publishes it. Downgrade from specialist to workflow. |
| `dependency-graph` | workflow (7-slot) | **Must be workflow, not agent** — BFS walk over `issuelinks`, team aggregation, cycle detection, truncation flag are pure graph math in `shared/src/services/dependencyService.ts` + `dependencyViewService.ts`. Agent `dependency` interprets the graph; workflow computes it. |

**Why not merge rm + dependency as "release-readiness" (user's table question):**

Keep separate. Bounded-ness principle: one card = one bounded goal with one evaluator. RM's goal is "release readiness one-pager + gate progression"; dependency's goal is "every dependency on X with team/release/status/citations." Merging creates a two-headed evaluator ("is the one-pager good AND is the dep table complete?") and a fat tool allowlist. They compose (rm calls dependency for its open-dependencies section) but stay separate cards. Same answer the chat gave, preserved here with reasoning: **separation = boundedness, not headcount.**

**Why keep 6 separate specialists (not fewer):**

Each has a distinct audience, goal, evaluation method, and refusal set. Merging tpm+team-exec would conflate Team Executive chart-first density with TPM 3-tier density. Merging triage with anything else would conflate proposal-review HITL with status reporting. 6 is the roster that keeps each card's evaluator binary-checkable.

**Manifest cleanup (doc identity):**

`manifest.json` currently lists `owner: doc-specialist` for 5 doc skills. After `doc-specialist → doc-lead` move to Loom, those skills belong in Loom's manifest (correct per D44: builder owns doc output via `review/ux/doc` stages). Remove them from Lighthouse manifest and add to Loom manifest if not already there (verify `agent-pack/loom/manifest.json:skills` after). Lighthouse agents do not need doc skills.

---

## 3. Agent Improvements — Per-Agent 12-Slot Bounded Card Spec

Each card replaces its legacy narrative doc on merge — no ghost duplicates (per Q3 user rule). Template: `agent-pack/shared/templates/agent/BOUNDED_AGENT_CARD_TEMPLATE.md` v1. Manifest `capabilityType/toolClass` wins if conflict.

Common to all cards (not repeated per-card): `pack: lighthouse`, tenancy `lighthouse-mcp` + 10 tools (8 shared `mcp/shared/tools/` + 2 product-only `mcp/lighthouse/src/tools/`), `productService.getXxx(productId)` via `teamBoardConfig.json` (D1/D34), `jiraFieldsConfig.json` for field IDs (never hardcode `customfield_*`), Bearer PAT only (D40), HITL queued while D26 open, citation-first per D10, persona-aware per D6.

### 3.1 ops-assistant — Orchestrator (front door)

| Slot | Content |
|------|---------|
| **What it does** | Only user-facing agent. Loads `loadAgentPack('lighthouse')`, classifies every question, disambiguates scope (D15c), delegates to one specialist per D16, composes + renders in audience preset (D6 lens), cites (D10) + offers drill-in. Entry for every harness via `agent-pack/harness/` symlinks. |
| **Why in Lighthouse** | Product front door; builder front door is `loom`. D44 tenancy split requires separate orchestrator per pack. |
| **Plain-English goal** | Route every question to the right specialist and return a cited, audience-appropriate answer — or ask one clarifying question if scope (release/product/timeframe) is missing. |
| **One checkable goal** | For 100% of user inputs, emit either a delegated answer with citations + audience declaration + drill-in offer, or a single explicit ASK listing active releases/products to disambiguate — never guess. |
| **How must improve** | Bound from narrative to 12-slot card: add explicit budget, evaluator, refusal set, routing table mirroring Loom's `manifest.json:routing.identities`, and ai-summary + dependency routing entries. Fix doc-specialist ghost routing. Wire page-context → ai-summary mode selection (see §8). |
| **Budget** | Per-turn: ≤3 connector calls in sequence (parallel fan-out preferred); ≤1 LLM call for classification + 1 for final render; must load only intent-routed context (not whole pack) per D48. |
| **Evaluator** | `runVerificationPlan` stage `pre-check-in`: `ok:true` + every reply has `audience` field + ≥1 citation or explicit low-confidence qualification + no fabricated ticket keys (check `shared/src/services/ticketKeyValidator.ts` if present, else regex `^[A-Z]+-\d+$` + JIRA verify). Fail if any claim uncited or scope guessed. |
| **Refusals** | Will not fabricate ticket keys/owners/counts; will not execute `mutate` while D26 open; will not hardcode product literals; will not answer without disambiguating ambiguous release/product. |

File: `agent-pack/lighthouse/identity/ops-assistant.md` (replace). Manifest: `orchestrator: ops-assistant` unchanged.

### 3.2 team-exec — Executive Protocol

| Slot | Content |
|------|---------|
| **What it does** | Owns D15 compound question + risk register (every question = "when landing?" AND "what's blocking?"), Team Executive dashboard charts (3–5 per D4), risk escalation ladder, 6-section systematic readout (dense bullets), briefing RAG+blockers+7-day (≤400 words), past-releases report, predictive analytics. |
| **Why in Lighthouse** | Team Executive is primary agent user per D4 — chart-first, no JQL inline, RAG-first density. Product surface, not builder. |
| **Plain-English goal** | Answer any Team Executive/Director question with a RAG verdict, landing prediction with confidence, risk register ordered by impact×proximity×uncertainty, and drill-in offers — cited, chart-first, no JQL in body. |
| **One checkable goal** | For any active release queried, return RAG + headline why + landing date (confidence) + risk register entries (each with title/owner/ETA/mitigation/impact-on-landing + citations) + ≥1 chart ref + drill-in offers. |
| **How must improve** | Bound to 12-slot: name `team-exec-briefing` 3 modes (status/report/briefing) explicitly in card §3 Instructions, wire `ai-summary` as peer for feature-exec payloads (do not conflate — team-exec is audience, ai-summary is feature payload), add `teamGraph` hygiene call for upstream risk. Add HITL note: Team Executive/Director are **read+draft only** per D26 matrix — never approves mutate. |
| **Budget** | 3 parallel service calls (`predictLanding`, `topBlockers`, `teamGraph`) + `chartService` renders. No sequential waterfall. |
| **Evaluator** | Every risk entry cited (ticket + source), landing has confidence, no JQL in Team Executive body (appendix only), table ≤5 cols, charts present. `verification:runVerificationPlan` + visual smoke for chart tokens `[chart:*]`. |
| **Refusals** | Will not invent RAG; will not output >5-col table to Team Executive; will not inline JQL to Team Executive; will not hide citations inside charts. |

File: `agent-pack/lighthouse/identity/specialists/team-exec-specialist.md`. Owner of `team-exec-briefing`, `predictive-team-exec-analytics`, `past-releases-report`.

### 3.3 tpm — Programme Coordination

| Slot | Content |
|------|---------|
| **What it does** | Weekly 3-tier status (release/team/FEAT — broad leadership, D17), TPM phase fetches (execution/at-release/post-release/overall via `tpm-phase-fetch` alias), TPM report (fans out to phases), TPM schedule, release plan / dep-tracking Confluence pages (delegates publish to workflow), scope-change feasibility (landing + capacity + dep walk). |
| **Why in Lighthouse** | Portfolio Manager wears TPM hat on NDB today; other-product TPMs are future consumers (D1). Programme-level rollup is product domain. |
| **Plain-English goal** | Produce the weekly 3-tier status and any TPM phase/report/schedule view with every number cited, only standout FEAT callouts, and last-refreshed timestamp — product-agnostic and 3-bucket-aware. |
| **One checkable goal** | `weekly-status-email` top tier = active releases (D13) only, middle tier = per-team delta (commits via githubConnector + risks via jiraConnector), bottom tier = standout FEATs only (RAG transition/gate hit/date slip >2d) — each tier cited, inline-CSS ≤800px, no external assets. `tpm-phase-fetch` every KPI result carries `jql + ts + jiraUrl`. |
| **How must improve** | Bound to 12-slot: make `product-agnostic` explicit (no hardcoded ERA/FEAT/teamBoard strings — resolve via `productService`), wire 3-bucket awareness (see §4.1: `tpm-phase-fetch` must query Group 1 + Group 2 + Group 3 where phase = execution/release, not Group 1 only), wire live-status (open vs Done via `statusCategory`), add dependency-agent delegation for cross-team section (not self-graph-walking). |
| **Budget** | Weekly status: 3 parallel calls (`releaseRagByActive`, `teamWeeklyDelta`, `featCallouts`). Phase fetch: generic `lifecyclePhase` filter — adding a KPI tag auto-includes without code change. |
| **Evaluator** | `weekly-status-email` has 3 tiers with correct audiences per tier, citations on every claim, active-only top tier, standout-only bottom tier. `tpm-phase-fetch` every total has `jql+ts` and JIRA URL reproduces count. No hardcoded product strings (`check-product-agnostic`). |
| **Refusals** | Will not include planning/shipped releases in top tier unless explicitly overridden; will not fabricate FEAT callouts — standout-only; will not emit non-inline-CSS email. |

File: `agent-pack/lighthouse/identity/specialists/tpm-specialist.md`. Owner of `weekly-status-email`, `tpm-phase-fetch` (+ aliases), `tpm-report`, `tpm-schedule`, `ticket-insights`, `kpi-pulse-analytics`, `sprint-gantt-chart`.

### 3.4 rm — Release Management

| Slot | Content |
|------|---------|
| **What it does** | Release readiness one-pager (gates EC/CC/CG/PG/RTM + predictability say-vs-do + top blockers + open deps), gate dates roll-up (all X-FEAT/Capability/Feature/Initiative + missing-field detection), single gate-date move (Route J/C via `release-gate-ops` skill → `dateMoverService`), version cascade rename (preview → confirm → `releaseCascadeRename`), date cascade impact analysis. |
| **Why in Lighthouse** | RM is read+draft+mutate (with HITL) per D26 — product release lifecycle owner. |
| **Plain-English goal** | For any release, return gate progression + predictability + blockers + open dependencies (via dependency agent) with citations, and move gate dates only via confirmed preview with mandatory reason + Confluence audit (D30). |
| **One checkable goal** | Gate progression table has EC/CC/CG/PG/RTM with ✓/◐/○ + dates, predictability (say-vs-do last 4 sprints) with confidence, blockers cited, open deps delegated to dependency agent. Gate-date move always shows preview (target/field/old→new/reason) and waits for explicit "yes" — never mutates without reason or without D26-approved approver (RM/Portfolio Manager). |
| **How must improve** | Bound to 12-slot: own `release-dataset-sync` + `release-gate-ops` explicitly, delegate open-deps to dependency agent (not self-walk), surface gate `missing_required_field` faults, handle `inconsistent_state` (JIRA changed but Confluence rollback failed — caps escalation per D30). Clarify: RM + TPM are the two gate-move authorizers (D26 matrix) — card must quote current matrix verbatim. |
| **Budget** | One-pager: parallel fetches (gates + sayVsDo + blockers + dependency teamGraph). Gate move: 1 JIRA write + 1 Confluence audit row in same operation (D30 transaction). |
| **Evaluator** | One-pager has all gates + say-vs-do + cited blockers + delegated deps. Gate move preview→confirm→audit trail present; 403 surfaced verbatim; `inconsistent_state` escalated visibly. `check:api-data` gate passes for any touched route. |
| **Refusals** | Will not move date without non-empty trimmed reason; will not move Epic `duedate`/sprint dates via gate service (different audit path); will not auto-apply cascade rename without preview. |

File: `agent-pack/lighthouse/identity/specialists/rm-specialist.md`. Owner of `release-gate-ops`, `release-dataset-sync`.

### 3.5 triage — Backlog Health + Crisis

| Slot | Content |
|------|---------|
| **What it does** | Routes to `backlog-triage` (mode=new/stale/pending/all, merged D19 — bug-triage + stale-ticket-sweep + pending-response-chase D24) or `crisis-triage` (P0 fire). Proposes owner/priority/component/severity/fix-or-defer or reassign/close/defer or chase comment — never auto-applies. Audit log per apply. |
| **Why in Lighthouse** | Backlog hygiene is product delivery throughput — every TPM/RM review touches triage. |
| **Plain-English goal** | For any triage request, propose a reviewable table of actions (one row per ticket with rule that fired + confidence high/medium/low) and wait for bulk/per-ticket approval before mutating — audit every apply. |
| **One checkable goal** | Every proposal cites rule + data source + confidence; P0/sev1 escalates to `crisis-triage` (never fix-or-defer sev1 here); pending-chase is JIRA-comments-only (D24); never double-chases within N days; audit log at `reports/audit/triage-<mode>-<ts>.json`. |
| **How must improve** | Bound to 12-slot: name all 5 flavours explicitly (new/stale/pending/all + crisis), add confidence-per-proposal as first-class field (currently prose, needs structured `confidence` + threshold for auto-surface vs low-confidence flagged), add 3-bucket awareness for stale sweep (default excludes planning-release tickets; `scope` must respect Groups 2/3 intent — don't sweep long-term-funded as stale). |
| **Budget** | `backlog-triage:all` = 3 sequential mode runs (new → stale → pending) rendered as 3-section output. Each mode single `jiraConnector.searchAll` with bounded `maxIssues`. |
| **Evaluator** | Every proposal has rule+source+confidence; sev1→crisis escalation present; pending D24 JIRA-comments-only; audit log present; no auto-apply without approval gesture. `runVerificationPlan` includes triage fixtures. |
| **Refusals** | Will not auto-apply any proposal; will not auto-close tickets; will not treat planning-release tickets as stale by default; will not double-chase; will not handle sev1 fix-or-defer (hands off). |

File: `agent-pack/lighthouse/identity/specialists/triage-specialist.md`. Owner of `backlog-triage`, `crisis-triage`.

### 3.6 dependency — Cross-Team Dependency with Taxonomy

| Slot | Content |
|------|---------|
| **What it does** | Owns dependency taxonomy + hygiene per `domain/dependency_rule.md`: Dependency (Mode: JIRA links `blocks/is blocked by`) vs Partnership (hierarchy FEAT→Epic→work), project type `global-ew/nutanix-ew/ndb-ew/team-internal`, wishlist/ask labels, Release Commit + fixVersion commitment hygiene, companion-vs-true-Blocks heuristic, misused-Blocks→Relates detector. Interprets graph produced by `dependency-graph` workflow; advises UI two-lane split; answers "dependencies on NDB-3.0" with team/release/status/citations. |
| **Why in Lighthouse** | D18 canonicalises on JIRA links + Confluence/Slack signals; dependency is product delivery risk (landing-critical). Loom file-grep fails by design — only Lighthouse's JIRA-grounded graph can answer. |
| **Plain-English goal** | For any ticket or release, return every dependency (upstream/downstream/both) with for each: team, release, today's live status, link type, and whether it's a true Blocks, a companion co-dev bundle, or a hygiene fault — cited, with truncated flag if depth-5 hit. |
| **One checkable goal** | `teamGraph` for a release aggregates by team via `productService.getTeamForTicket` (component→team mapping), `upstreamOf`/`downstreamOf` BFS with `visited` + cycle detection + `truncated` flag, every edge has `sourceLink` or inferred phrase, cross-release edges flagged, companion bundles separated from true Blocks (see §7), misused-Blocks flagged as "suggest Relates" with reason. |
| **How must improve** | Complete rework (most of current doc is graph-math that belongs in workflow): (a) extract BFS/teamGraph/criticalPath/untrackedSuggestions math to `dependency-graph` workflow + `shared/src/services/dependencyService.ts` (already started — `upstreamOf`/`downstreamOf` live, `teamGraph` is stub); (b) add link-type catalog handling (D18 today is blocks/is blocked by + Relates/Cloners etc. as non-Blocks); (c) add 3-bucket scoping (see §4.4); (d) add all-issue-type handling (not just FEAT — Epics, Stories, Tasks, Bugs, PSI-named improvements all appear as nodes); (e) add live-status (open vs Done per current JIRA, not dataset snapshot); (f) add PSI/Epics/orphans inclusion (see acceptance Q). |
| **Budget** | Graph walk: BFS depth-capped (default maxDepth 5, configurable higher for release-level walks — but must set `truncated:true` + warning when hit). Release-level `teamGraph`: one `searchAll` per team + per-ticket `getIssue` for links (or batch via expanded `issuelinks` field). Budget field in card names `maxIssues` cap for release-wide walks. |
| **Evaluator** | Release Q (§10) table complete: every dependency row has team, release, status (live), link type, companion vs Blocks lane, citations, never-invented keys, truncated flag correct. `runVerificationPlan` includes dependency fixtures with companion and misused-Blocks cases. |
| **Refusals** | Will not fabricate keys; will not auto-create JIRA links for inferred deps (D18: suggest only); will not blend companion bundles into dependency edges; will not truncate silently. |

File: `agent-pack/lighthouse/identity/specialists/dependency-tracker-specialist.md` (reworked — rename to `dependency-specialist.md` on merge to drop "tracker" per new taxonomy). Also own `dependency-walk`, `csv-to-binpacking`.

### 3.7 ai-summary — Feature/Release Summary (new)

| Slot | Content |
|------|---------|
| **What it does** | Produces the 3-mode AI summary the user clarified — see §8. Mode picked by `ops-assistant` from page context (not by user naming a mode). |
| **Why in Lighthouse** | Release Brief/Dashboard payload is product surface (PSI, Epics, tickets, 3 buckets Groups 1/2/3). Loom has no JIRA-grounded payload; only Lighthouse can fetch the Release Payload via `payloadJqlService` + `releaseDatasetService`. Builder vs product split D44. |
| **Plain-English goal** | Given a feature key, a release payload, or a release+3 buckets request, return a concise, cited summary of that scope: for one-feature its whole tree; for all-features the PSI/Epic/ticket mix; for release+3 buckets the current + moved-out + long-term Groups 1/2/3. |
| **One checkable goal** | Mode 1 returns full tree for that feature key (feature → Epics → work items + linked deps). Mode 2 returns all-features payload grouped by PSI/Epics/orphan tickets with bucket-aware counts. Mode 3 returns release + Groups 1/2/3 with per-bucket counts + moved-out reasons + long-term funded horizons. Every claim cited; no invented keys; last-refreshed timestamp. |
| **How must improve** | Net new — no legacy doc. Card must name all 3 modes, mode-routing rule (page context, not user keyword), and that `team-exec-briefing` stays executive audience while `ai-summary` stays feature/release payload audience (distinct owners, distinct presenters). |
| **Budget** | Mode 1: single feature fetch (`jiraConnector.getIssue` + children via `issuelinks`/`parent`). Mode 2: Release Payload via `payloadJqlService.buildReleasePayloadJql` (6-bucket union) + `fetchReleaseData`. Mode 3: add Group 2 (`getMovedOutQuery`) + Group 3 (`getLongTermProjectsQuery/getLongTermEpicsQuery/getLongTermWorkQuery` with `futureReleases[]`). |
| **Evaluator** | Mode 1 tree depth matches JIRA hierarchy; Mode 2 PSI/Epic/ticket grouping matches `releaseDatasetService` 56-column derived output; Mode 3 bucket counts match `payloadJqlService` 6 buckets + 2 groups + 3 long-term buckets. No uncited counts; `runVerificationPlan` includes 3-mode fixture. |
| **Refusals** | Will not mix modes (ask which scope if page context ambiguous); will not invent PSI names; will not show Group 1 counts as release total (must label buckets). |

File: `agent-pack/lighthouse/identity/specialists/ai-summary-specialist.md` (new, 12-slot). Owner of new skill `feature-exec-summary` (or `ai-summary` — name TBD at card PR, keep manifest `capabilityType/toolClass` consistent).

---

## 4. Skill Improvements — 7-Slot Bounded Skill Spec

Distinct from agent cards: skills are deterministic SOPs — Identity (which agent owns it), Goal, Instructions (numbered SOP), Tools, Context, Inputs/Outputs, Evaluator+Guardrails. Lighter than 12-slot agent. Template per Anthropic Agent Skills blueprint (Building Effective Agents Dec 2024) — deterministic SOP with fixed I/O, not autonomous.

Anthropic selection rule applied: agentic/workflow/once-through decision is made before writing the skill — deterministic skills stay deterministic; only `team-exec-briefing`, `weekly-status-email`, `backlog-triage`, `dependency-walk` need agentic because they compose LLM judgement.

### 4.1 tpm-phase-fetch — Make 3-bucket-aware

**Why:** Already generic by `lifecyclePhase` tag — adding a KPI with that tag auto-includes. But `scope: team|release|org` still builds Group 1-only JQL. A TPM asking "execution health for NDB-3.0" misses moved-out (Group 2) and long-term (Group 3) contributions to that phase, so open counts are wrong.

**Must change:**
- `scope: release` must AND the phase KPI's base query with the Release Payload filter (6-bucket union), not just Group 1 filter. Use `payloadJqlService.buildReleasePayloadJql(productId, release)` as base, then AND each KPI's `baseQuery`.
- `scope: team` / `org` fan-out: each team's slice must also be payload-derived when release is in context (pass `releaseVersion` through `TpmScope` — currently optional, make required when 3-bucket requested).
- Add `includeBuckets?: ('group1'|'group2'|'group3')[]` input (default `['group1']` for back-compat; caller passes `['group1','group2','group3']` for full release view). Per-bucket breakdown in `kpiBreakdown` when expanded.
- Every bucket slice cites its `jql + ts + jiraUrl` separately — never collapse Group 2/3 citations into Group 1's URL.

**7-slot bound skill:** `agent-pack/lighthouse/skills/tpm-phase-fetch/SKILL.md` — add `Inputs: { phase, scope, jqlExtra, includeBuckets }`, `Outputs: TpmFetchResult with bucketBreakdown?`, `Context: kpiConfig.json + teamBoardConfig.json`, `Evaluator: every total has jql+ts+jiraUrl + live searchCount within tolerance`.

Owner `tpm`, `toolClass: read` unchanged.

### 4.2 weekly-status-email — Make product-agnostic + 3-bucket

**Why:** Fixed 3-tier structure is sound (D17), but top tier hardcodes NDB assumptions (release naming, team list) and middle tier's `teamWeeklyDelta` + `featCallouts` are Group 1-only. Broad-leadership audience (Team Exec top, EM middle, FEAT bottom) needs Groups 2/3 signal too — e.g. "3 features moved out this week" belongs in top tier.

**Must change:**
- Top tier: active releases per D13 via `productService.listActiveReleases(productIds)` — not NDB-only filter. Each row's RAG source is payload-derived (6 buckets) — not Group 1 count.
- Top tier add Group 2/3 callout line when `includeBuckets` expanded: "Moved out: 3 (see Group 2) · Long-term funded: 8 across NDB-3.1/3.2".
- Middle tier `teamWeeklyDelta`: per-team commit source is `githubConnector` + `sprintService` (unchanged), but risks source must be 3-bucket-aware (if expanded).
- Bottom tier standout FEAT callouts: include Group 2 standouts (e.g. FEAT slipped from NDB-3.0 → NDB-3.1 this week) as separate subsection — not hidden.
- Product-agnostic: `teamBoardConfig.json` via `productService` for all product/project/label strings; skill prose must not contain literal `NDB`, `ERA`, `FEAT`.

**7-slot bound skill:** Inputs `{ productIds, asOfDate, sinceWeek, outputSurface, includeBuckets }`, Outputs 3-tier HTML (inline-CSS ≤800px) or storage XML, Context `teamBoardConfig + releaseVersionsEmailConfig + kpiConfig`, Evaluator `check-product-agnostic` + 3-tier structure intact + active-only top tier.

### 4.3 feature-exec-summary (ai-summary 3-mode) — New skill

**Why:** No existing skill composes the one-feature → all-features+PSI/Epics/tickets → release+3 buckets ladder the user clarified. `team-exec-briefing:briefing` is close but is RAG+blockers+7-day for Team Executive audience, not feature-payload for Release Brief/Dashboard.

**Must change (net new):**

| Mode | Input | Fetch | Output |
|------|-------|-------|--------|
| **1. One-feature** | `featureKey` (e.g. FEAT-123) | `jiraConnector.getIssue(featureKey, [issuelinks, parent, fixVersions, status])` + BFS down `issuelinks`/hierarchy to work items + upstream deps | Tree: feature → Epics (with PSI if present) → Stories/Tasks/Bugs + blocked-by chain (via dependency workflow) — cited |
| **2. All-features + PSI/Epics/tickets** | `productId + release` (e.g. ndb, NDB-3.0) → Release Brief/Dashboard context | `payloadJqlService.buildReleasePayloadJql` (6 buckets) + `releaseDatasetService.fetchReleaseData` → 56-col derived + `deriveSignals` buckets | Grouped payload: PSI sections + Epics under each PSI + orphan tickets + status roll-up — cites release JQL + timestamp |
| **3. Release + 3 buckets** | `productId + release + futureReleases[]` | Mode 2 + Group 2 `getMovedOutQuery` + Group 3 `getLongTermProjectsQuery/getLongTermEpicsQuery/getLongTermWorkQuery` + `futureReleases[]` | Current (Group 1) + moved-out (Group 2 with was→now per ticket) + long-term funded (Group 3 per future release) — per-bucket counts + reasons — never show Group 1 as "release total" |

Routing: **Ops picks mode from page context**, not user keyword. Release Brief page → Mode 2; one-feature drill page → Mode 1; Release + Buckets dashboard (Groups 1/2/3) → Mode 3. If page context ambiguous, ASK one question.

See §8 for full routing table and payload shapes.

**7-slot bound skill:** `agent-pack/lighthouse/skills/feature-exec-summary/SKILL.md` (or `ai-summary`) — Inputs `{ mode, featureKey?, productId, release?, futureReleases? }`, Outputs `{ mode, payload, citations, refreshedAt }`, Context `teamBoardConfig + payloadJqlService + jiraFieldsConfig`, Evaluator per-mode fixture + no invention + bucket labels present.

Owner `ai-summary`, `toolClass: read` (summary is read-only composition; email publish is separate workflow).

### 4.4 dependency-walk + teamGraph — Add taxonomy + 3-bucket + live status

**Why:** Today's `dependency-walk` SKILL.md + `dependencyService.upstreamOf(teamGraph stub)` walk raw `blocks/is blocked by` to depth 5, miss PSI/Epics/orphans (Group 1 assumed all FEATs), only Group 1, no link-type catalog, no companion-vs-Blocks split, no misused-Blocks detector, `teamGraph` is stub returning `[]`, silently truncate.

**Must change:**

1. **All issue types** — nodes are not just FEAT. Epics (duedate-derived), Stories/Tasks/Bugs (sprint-derived), Improvements with PSI labels, orphans — all appear as nodes. Fetch via `payloadJqlService` release base filter (6 buckets) when release-scoped; single-key walk when ticket-scoped.
2. **3 buckets** — release-scoped walks must have `includeBuckets` (default Group 1, opt-in Group 2/3). Group 2 edges often cross-release (`crossRelease:true`) — high signal for RAG. Group 3 edges are long-term — show horizon release, not current.
3. **Link-type catalog** — JIRA has `Blocks`, `is blocked by`, `Relates to`, `Cloners`, `Duplicate`, etc. Catalog explicitly (read from `jiraConnector.getIssueLinkTypes()` or `jiraFieldsConfig.json` allowlist). Only `Blocks`/`is blocked by` are true dependency edges; `Relates`/`Cloners` are informational — distinct lane in output, never counted as blocker. See §7.
4. **Companion vs dependency** — heuristic `same fixVersion + same parent FEAT/Initiative + paired team` → companion bundle (co-development), not edge. Two-lane UI: Companions (bundled) vs Dependencies (true Blocks). See §7.
5. **Misused Blocks detector** — if `Blocks` edge looks like it should be `Relates` (e.g. no wait semantics, informational reference, cross-product doc bug) → flag "suggest Relates" with reason (see §7).
6. **`teamGraph` real impl** — aggregate `dependencyService.teamGraph` by team via `productService.getTeamForTicket` (component → team). Edges weighted by blocker count. Most-blocking / most-blocked ordering. Fix the stub.
7. **Live status** — each node's `status` is live via `jiraConnector.getIssue(key, [status])` or expanded `issuelinks` fields, not dataset snapshot staleness. `refreshedAt` timestamp present.
8. **`truncated` never silent** — BFS depth cap hits → `truncated:true` + warning "depth 5 hit — N more edges truncated" + offer to re-run with higher `maxDepth`.

**7-slot bound skill:** `agent-pack/lighthouse/skills/dependency-walk/SKILL.md` — add Inputs `{ startKey|productId+release, direction, maxDepth, includeBuckets, linkTypeFilter? }`, Outputs `DepGraph { nodes, edges, teams, truncated, cycles, inferredCount, refreshedAt, citations }` + `TeamGraph` when release-scoped, Context `dependency_rule.md + cross-team-dependencies.md + teamBoardConfig`, Evaluator dependency fixtures (companion + misused-Blocks + 3-bucket + truncation).

### 4.5 backlog-triage — Add confidence

**Why:** Today's 3-mode (new/stale/pending) proposes owner/priority/component/severity/fix-or-defer with prose reasons but no structured confidence. Low-confidence proposals look identical to high-confidence ones, so reviewers cannot triage the triage.

**Must change:**
- Every proposal gets `confidence: high|medium|low` derived from rule match strength (e.g. `R3 Customer-reported + Severity=High → fix-this-release high`; `keyword component guess → low`).
- Render confidence as column (or chip) in proposal table; evaluator checks every row has confidence.
- 3-bucket: stale sweep excludes planning-release tickets by default — but Group 3 long-term-funded tickets are not "stale" (they're intentionally parked) — exclude when `includeBuckets` not expanded; when expanded, show Group 3 stale as FYI only.

**7-slot bound skill:** `agent-pack/lighthouse/skills/backlog-triage/SKILL.md` — add `confidence` to `Proposal` output shape, Evaluator `every row has confidence + rule+source`.

### 4.6 ticket-insights — 3-bucket-aware

**Why:** 8-clause cross-project FEAT-walk JQL (`ticketFetchService`) assumed Group 1. Insights (counts, breakdowns) need Group 2/3 opt-in for complete picture — e.g. "how many FEATs are we tracking?" must say Group 1 vs total.

**Must change:** Add `includeBuckets` input, AND with Release Payload filter when release-scoped. Output per-bucket breakdown when expanded.

**7-slot bound skill:** Lightweight — add `includeBuckets?` to Inputs, conditional payload filter.

### 4.7 Other skills — Bind as-is

Minimal change — just wrap in 7-slot template with current SOP preserved:

- `release-gate-ops`, `release-dataset-sync` (rm) — already deterministic, already cite D30; just bound.
- `kpi-pulse-analytics`, `sprint-gantt-chart` (tpm) — deterministic, no 3-bucket issue (they are per-KPI drill-ins, not release totals).
- `crisis-triage`, `confluence-width-cleanup`, `csv-to-binpacking`, `past-releases-report`, `predictive-team-exec-analytics`, `release-retrospective`, `tpm-report`, `tpm-schedule` — bind with current SOP, no semantic change.

---

## 5. Connector Improvements

### 5.1 jiraConnector — Harden (5 concerns, no new connector)

**Current:** `shared/src/connectors/jiraConnector.ts` + `env.ts` — Bearer PAT, retry on 429, `searchAll` pagination with `pageSize/perPageDelayMs/maxIssues`, `get/put/post/request`, typed `JiraIssue/JiraSearchResponse/JiraIssueLink`.

**Must harden — 5 concerns:**

| # | Concern | Why | How | Evidence |
|---|---------|-----|-----|----------|
| 1 | **All issue types** | Dependency graph + ai-summary must walk Epics, Stories, Tasks, Bugs, Improvements, PSIs — not just FEAT | `getIssue(key, fields)` already generic; `searchAll` JQL must not hardcode `issuetype = FEAT` when release-scoped — use `payloadJqlService` 6-bucket JQL (which is issuetype-agnostic via project + fixVersion/label filters). Verify no `issuetype` hardcode remains in connector callers via `grep -r "issuetype.*FEAT" shared/src/services/ apps/delivery-ops/server/services/` | Grep must return 0 or only `jqlBuilder` canonical mapping |
| 2 | **3 buckets** | Groups 1/2/3 are release-scoped JQL unions (6 buckets + Group 2 + 3×Group 3) — connector must support long `searchAll` with large `maxIssues` (cap 100k default) + per-page delay to avoid DC throttling | Already supports `pageSize/maxIssues/perPageDelayMs` — just ensure callers pass them. Add `SearchAllOptions.budgetNote` doc so agents quote budget in card §4. No new connector method — just correct JQL via `payloadJqlService` | `payloadJqlService.buildReleasePayloadJql` + `getMovedOutQuery` + `getLongTerm*Query` |
| 3 | **Link-type catalog** | `dependencyService.walk` reads `issuelinks[].type.name` but only checks `blocks/is blocked by`. Must know full catalog (Blocks, Relates, Cloners, Duplicate, etc.) to split lanes and detect misused Blocks | Add `JiraConnector.getIssueLinkTypes(): Promise<Array<{name,inward,outward}>>` via `GET /rest/api/2/issueLinkType` (DC API). Cache per process. `dependencyService` imports catalog to classify each edge. Doc the catalog in `domain/dependency_rule.md` §link-types | DC REST `GET /rest/api/2/issueLinkType` exists per Atlassian docs |
| 4 | **Live status** | Sprint Report + dependency answers need today's `status`/`statusCategory`, not dataset cache staleness | Already live via `getIssue(key, [status])` — but `dependencyService.walk` fetches `status` per node already. Ensure `ticketFetchService` / `tpm-phase-fetch` callers use live `searchCount` (not cached) for KPI totals — already does (`kpiConfig` JQL → `searchAll` count). Add `refreshedAt` propagation so every answer stamps live-fetch timestamp | `dependencyService.ts:upstreamOf` already fetches `summary/status/issuelinks/components/fixVersions` live |
| 5 | **Budget** | Release-wide walks (`teamGraph`, ai-summary Mode 3 with `futureReleases[]`) can fan out to many `getIssue` calls — needs explicit budget cap (maxIssues, maxDepth, maxNodes) in card §4 Tools table | Every card that uses `searchAll` declares `maxIssues` budget; `dependencyService.walk` declares `maxDepth` + `maxNodes` (nodes visited cap, e.g. 500) with `truncated:true` when hit. Add `SearchAllOptions.maxIssues` budget note to `jiraConnector.ts` docstring if not already there | `jiraConnector.ts:SearchAllOptions.maxIssues // Hard cap; throws if exceeded. Default 100k` already exists |

**What not to change:** Auth (Bearer PAT only D40), retry, httpsAgent, env — all sound. No new connector (Slack/Glean/Glean out of scope per task).

### 5.2 confluenceConnector — Width-cleanup always

**Current:** `shared/src/connectors/confluenceConnector.ts` — `upsertPage`, `getPage`, `updatePage`, `appendStructuredRow` (with version-conflict retry).

**Must guarantee:** `confluence-width-cleanup` runs on every write path — today it's delegated to `confluence-publisher-specialist` but that's agent-dependent. As a workflow, guarantee it by making `confluenceConnector.upsertPage` / `updatePage` call `confluenceWidthCleanup(storageXml)` internally before PUT (or make the `confluence-publish` workflow always call it — pick one, document which owns it). Either way, no page lands without cleanup.

**Budget:** Confluence writes are `draft` class — human sends; `mutate` via `appendStructuredRow` is HITL-queued per D26 (same as gate move).

No new connector.

---

## 6. Companion vs Dependency Handling

Source: `domain/dependency_rule.md` (2026-10-15, confirmed with owner) + `domain/cross-team-dependencies.md` + experiment gap ("Lighthouse today mixes companions with dependencies").

### 6.1 Catalog `issueLinkType`

| JIRA link type | Meaning in NDB | Expected use |
|----------------|---------------|-------------|
| `Blocks` / `is blocked by` | True wait — "I cannot proceed until you finish" | **Dependency lane** — counted as dependency, shown in teamGraph, risk register |
| `Relates to` / `relates to` | Informational — "FYI, related work, no wait semantics" | **Informational lane** — never counted as blocker; never in critical path |
| `Cloners` / `is cloned by` | Duplication tracking | **Informational lane** — not dependency |
| `Duplicate` / `is duplicated by` | Duplicate | **Informational lane** — not dependency |
| `Dependency` / `dependent` (custom if present) | Some instances alias Blocks | Canonicalise alias → Blocks if inward/outward matches Blocks semantics; else catalog as separate and ask owner |
| Custom EW labels (`global-ew`, `nutanix-ew`, `ndb-ew`) | Project type (not Mode) — widest-wins | Not link type — label on issue, not edge; drives matrix cell but not companion heuristic |

**Connector change §5.1 #3** exposes full catalog via `GET /rest/api/2/issueLinkType` so `dependencyService` can classify every edge against this table, not just Blocks.

### 6.2 Heuristic: same fixVersion + parent + paired team → companion bundle, not edge

**Definition (heuristic, not JQL):** Two tickets are **companion co-development** (not a dependency edge) when all three hold:

1. **Same `fixVersion`** (e.g. both `NDB-3.0`) — same release intent.
2. **Same parent FEAT/Initiative** via `parent` or `issuelinks` hierarchy (e.g. both under `FEAT-19454` or Initiative ABC).
3. **Paired team** — components map to teams that are paired on that parent per `teamBoardConfig.json` or parent's component/assignee mix (e.g. ERA + ENG co-implementing one capability).

When all three match, the `Blocks` edge between them is **reclassified as a companion bundle** — they are co-developing, not waiting.

**Implementation:** `dependencyService.classifyCompanionBundle(edge, nodes, teamBoardConfig)` runs after BFS walk, before output. Bundle = `{ parentKey, members: [keys], release: fixVersion, reason: "same fixVersion + same parent + paired team" }`.

**UI: two lanes, never mixed:**

- **Companions (bundled)** — grouped by parent, collapsed by default, labelled "Co-development bundles — not counted as blockers".
- **Dependencies (true Blocks)** — edges only, with team/release/status, counted in teamGraph, critical path, risk register.
- Single toggle or two-column layout — see `dependency-view.md` page brief.

### 6.3 Misused Blocks detector — suggest Relates

**Signal:** A `Blocks` edge should probably be `Relates to` when:

- No wait semantics (both Done, or target is informational/doc bug referenced as FYI).
- Cross-product doc/config mention without delivery dependency (e.g. "see also ERA doc" modelled as Blocks).
- Team-internal (type 4 FYI) modelled as Blocks between same team's tickets for tracking convenience.

**Implementation:** `dependencyService.detectMisusedBlocks(edge, nodes)` flags edge as `hygieneFault: { kind: 'misusedBlocks', suggestion: 'Relates to', reason }`. Output row shows "⚠ Suggest Relates — <reason>". Never auto-migrates — suggest only, owner approves.

### 6.4 Hygiene faults in output

Combine §7 table + misused-Blocks + companion bundles into unified hygiene section per `dependency_rule.md §6`:

| Fault | Owner | Surface |
|-------|-------|---------|
| Mode Dependency without wishlist on NDB side | NDB | dependency agent hygiene card |
| Mode Dependency without ask/train label on partner side | Them / process gap | hygiene card (still highlight) |
| Release Commit Commit/Stretch without real fixVersion | Them | hygiene card |
| Real fixVersion without Release Commit Commit/Stretch | Them | hygiene card |
| Misused Blocks → suggest Relates | Us | row flag + hygiene summary |
| Companion bundle | — | separate lane, not fault |

---

## 7. Ai-Summary 3-Mode Design

Source: user clarification 2026-12-15 + Release Brief/Dashboard pages + `payloadJqlService` 6-bucket + 3-group model.

### 7.1 Routing — Ops picks mode from page context (never user keyword)

| Page / trigger context | Ops routes to | Mode |
|------------------------|---------------|------|
| One-feature drill (user clicked feature row, or asked "summary for FEAT-123") | `ai-summary` | **Mode 1 — One-feature tree** |
| Release Brief / Dashboard whole Release Payload view (user asks "summary for NDB-3.0" while on Brief/Dashboard, or `ops-assistant` sees `release` + `productId` with no feature key) | `ai-summary` | **Mode 2 — All-features + PSI/Epics/tickets** |
| Release + 3 buckets dashboard (Groups 1/2/3 view, user asks "what's in NDB-3.0 including moved-out and long-term") | `ai-summary` | **Mode 3 — Release + 3 buckets (Groups 1/2/3)** |

If page context ambiguous (e.g. chat without page affordance), ASK one question: "One feature (which FEAT?), all features in this release, or release with moved-out + long-term buckets?" — D47 one-question rule.

### 7.2 Mode 1 — One-feature (that Feature's tree)

**Input:** `featureKey` (FEAT / X-FEAT / Capability / Initiative — resolved via `issueType`).

**Fetch:**

```
getIssue(featureKey, [summary, status, fixVersions, issuelinks, parent, components, labels, description])
  → for each child (Epics via hierarchy/parent, work items via issuelinks where linkType indicates child/sub-task):
      getIssue(childKey, same fields) + BFS expansion
  → upstream deps via dependency-graph workflow (linkType = Blocks only, lane split per §6)
```

**Output — tree:**

```
FEAT-123 "Add NDB HA" (NDB-3.0, In Progress, team: storage)
  ├─ Epic ERA-456 "HA controller" (In Progress, team: storage) — PSI: control-plane
  │   ├─ ERA-789 Story "leader election" (Done)
  │   └─ ERA-790 Bug "failover race" (In Progress, blocked by ENG-100 via Blocks — team: eng, release: Kronos.1, status: In Progress)
  ├─ Epic ERA-457 "HA UI" (To Do, team: frontend) — PSI: ui
  └─ Dependencies (true Blocks): 1 (ERA-790 → ENG-100)
     Companions (bundled): 0
```

**Citations:** every feature/Epic/ticket key cited + JQL for child fetch + timestamp.

### 7.3 Mode 2 — All-features + PSI/Epics/tickets (Release Brief/Dashboard payload)

**Input:** `productId + release` (e.g. `ndb`, `NDB-3.0`) — from Release Brief/Dashboard page context or user naming release.

**Fetch:**

```
payloadJqlService.buildReleasePayloadJql(productId, release)           // 6-bucket union: buckets 1A/1B/1C/2? actually 1A+1B+1C+? see payloadJqlService.ts
  → releaseDatasetService.fetchReleaseData(jql, { includeDerived: true }) // 56-col ProcessedTicketWithDerived
  → deriveSignals + group by PSI (from labels/components or dedicated field) → Epics under PSI → tickets
```

**Output — grouped payload (what Release Brief/Dashboard renders today):**

```
Release NDB-3.0 — Release Payload (Group 1, 6 buckets) — 87 items — refreshed 2026-12-15T12:30Z
  JQL: <payloadJqlService.buildReleasePayloadJql>  [open in JIRA ↗]

PSI: control-plane — 3 features — 24 tickets
  ├─ FEAT-100 (P0, In Progress, CC: 2026-06-01, CG: 2026-07-15, PG: 2026-08-01)
  │   ├─ Epic ERA-200 (In Progress, duedate: 2026-06-01)
  │   └─ … 8 Stories/Tasks/Bugs
  └─ FEAT-101 …
PSI: data-services — 2 features — 18 tickets
Epics (no PSI) — 4 epics — 12 tickets
Orphan tickets (no parent FEAT/Epic) — 15 tickets
```

**Why not just reuse `team-exec-briefing`:** `team-exec-briefing` is executive audience (chart-first, RAG, risk register); this is feature payload for the Release Brief/Dashboard page — PSI hierarchy, team/owner columns, expandable rows. Distinct presenters per D6.

### 7.4 Mode 3 — Release + 3 buckets (current + moved-out + long-term Groups 1/2/3)

**Input:** `productId + release + futureReleases[]` (e.g. `ndb`, `NDB-3.0`, `futureReleases: [NDB-3.1, NDB-3.2]` from `releaseVersionsEmailConfig.json` or page multi-select).

**Fetch:**

```
Mode 2 (Group 1) +
Group 2: payloadJqlService.getMovedOutQuery(release)                 // fixVersion was X AND fixVersion not in X (single broad)
  → fetch + per-ticket now-release derivation from fixVersions array
Group 3: payloadJqlService.getLongTermProjectsQuery(futureReleases)   // long-term funded projects
       + payloadJqlService.getLongTermEpicsQuery(futureReleases)
       + payloadJqlService.getLongTermWorkQuery(futureReleases)
  → 3 buckets, each deduped within releaseKey for Wishlist+deferred+extension sidecars
```

**Output — 3 sections, never conflate counts:**

```
Release NDB-3.0 — Full payload — 87 committed + 12 moved-out + 18 long-term — refreshed 2026-12-15T12:30Z

Group 1 — Committed to NDB-3.0 (6 buckets, 87 items)
  <Mode 2 grouped payload>

Group 2 — Moved out of NDB-3.0 (12 items)
  FEAT-200 "Foo" was NDB-3.0 → now NDB-3.1 (status: In Progress, team: storage) [changelog: fixVersion changed 2026-11-20]
  FEAT-201 … was NDB-3.0 → now NDB-3.2

Group 3 — Long-term funded (futureReleases: NDB-3.1, NDB-3.2 — 18 items)
  Bucket: longTermProjects — 8 (FEAT-level long-term)
  Bucket: longTermEpics   — 6 (Epic-level long-term)
  Bucket: longTermWork    — 4 (work-item long-term)
```

**Rule:** Never show Group 1 count as "release total" — always label buckets. Group 2 moved-out reason is changelog-derived (`fixVersion was X` implies history, surface `from → to`). Group 3 horizon labels come from `futureReleases[]`.

---

## 8. Companion vs Dependency — §6 is the SoT (cross-reference)

This section intentionally empty beyond reference — §6 above is the companion vs dependency handling SoT (catalog, heuristic, two lanes, misused Blocks detector, hygiene faults). Every dependency card/skill points to §6.

---

## 9. Implementation Order

**No code until human approves this plan.** When approved, execute as sequential `weave/<slug>` branches via Loom (one weave per phase, per Loom pattern — no parallel weaves on same base).

### Phase 1 — Bound 4 priority agents (highest leverage, unblocks rest)

**Why first:** Agents are the routing + evaluation surface. Without bounded `ops-assistant`, routing to new agents (ai-summary, dependency rework) has no contract.

| Step | Scope | Files | Acceptance |
|------|-------|-------|------------|
| 1.1 | Bound `ops-assistant` (orchestrator) | `agent-pack/lighthouse/identity/ops-assistant.md` + `manifest.json:routing` add ai-summary + dependency + page-context routing | Card replaces narrative; routing table includes intents/keywords/priority for new agents; `prepareExecution` integration tests pass |
| 1.2 | Bound `team-exec` + `tpm` | `identity/specialists/team-exec-specialist.md`, `tpm-specialist.md` | Cards have 12 slots with budget/evaluator/refusals; manifest `identities` unchanged but card paths verified |
| 1.3 | Bound `rm` + `triage` | `identity/specialists/rm-specialist.md`, `triage-specialist.md` | Same; triage includes 5 flavours + confidence field |

**Verification:** `runVerificationPlan({stage: pre-check-in}) ok:true` + `check:compile` + byte-count smoke for card shape (12 slots present).

### Phase 2 — Downgrade publisher + graph math to workflows

**Why second:** Removes agent-costume confusion before reworking dependency.

| Step | Scope | Files | Acceptance |
|------|-------|-------|------------|
| 2.1 | Extract `confluence-publish` workflow | `agent-pack/lighthouse/workflows/confluence-publish.md` (new, 7-slot) + `shared/src/services/confluencePublishService.ts` (if not already) — template → storage XML → width-cleanup → upsert | Workflow replaces `confluence-publisher-specialist` card; `confluence-width-cleanup` skill stays but owner retargets to workflow; `manifest.json` remove confluence-publisher identity, add workflow entry |
| 2.2 | Extract `dependency-graph` workflow | `agent-pack/lighthouse/workflows/dependency-graph.md` (new, 7-slot) + harden `shared/src/services/dependencyService.ts` (fix `teamGraph` stub → real) + `shared/src/services/dependencyViewService.ts` | Workflow owns BFS/teamGraph/criticalPath/untrackedSuggestions; `truncated` + `cycles` + `refreshedAt` always present; verify against fixtures |

**Verification:** Workflow docs pass `check:doc` (harness); `dependencyService` unit tests pass (upstream + cycle + truncation).

### Phase 3 — New ai-summary + dependency rework

**Why third:** Depends on Phase 1 routing + Phase 2 graph workflow.

| Step | Scope | Files | Acceptance |
|------|-------|-------|------------|
| 3.1 | New `ai-summary` agent (12-slot) + `feature-exec-summary` skill (7-slot) | `identity/specialists/ai-summary-specialist.md` + `skills/feature-exec-summary/SKILL.md` + page-context routing in `ops-assistant` | 3 modes (§7) each have input/output contract; mode routing by page context (Release Brief/Dashboard → Mode 2, feature drill → Mode 1, Groups 1/2/3 → Mode 3); fixture tests per mode |
| 3.2 | Rework `dependency` agent (12-slot) | `identity/specialists/dependency-tracker-specialist.md` → `dependency-specialist.md` (rework per §6: link-type catalog, companion heuristic, misused-Blocks detector, 3-bucket, all issue types, live status) | Card owns taxonomy; delegates graph math to `dependency-graph` workflow; §6 companion vs Blocks table present; `teamGraph` uses `productService` team mapping |

**Verification:** `runVerificationPlan({stage: pre-check-in}) ok:true` + ai-summary 3-mode fixtures + dependency companion/misused-Blocks fixtures.

### Phase 4 — Upskill 3-bucket skills

**Why fourth:** Depends on dependency + ai-summary contracts for shared vocabulary (Groups 1/2/3, link-type taxonomy).

| Step | Scope | Files | Acceptance |
|------|-------|-------|------------|
| 4.1 | `tpm-phase-fetch` → 3-bucket-aware | `skills/tpm-phase-fetch/SKILL.md` + `shared/src/services/tpmKpiService.ts` + `shared/src/services/payloadJqlService.ts` (if needed for bucket JQL input) | `includeBuckets` input, per-bucket `kpiBreakdown`, each bucket slice cited `jql+ts+jiraUrl`; `lifecyclePhase` tag still Sole selector |
| 4.2 | `weekly-status-email` → product-agnostic + 3-bucket | `skills/weekly-status-email/SKILL.md` + `apps/delivery-ops/server/services/` (email render service) | Top tier active-only (D13), Group 2/3 callout when expanded, product-agnostic (check-product-agnostic passes) |
| 4.3 | `dependency-walk` → taxonomy + 3-bucket + live status | `skills/dependency-walk/SKILL.md` + `shared/src/services/dependencyService.ts` (all-issue-type + link-type + companion + misused-Blocks) | §6 lanes present, `teamGraph` real, `truncated` never silent, `refreshedAt` present; `check:compile` passes |
| 4.4 | `backlog-triage` + `ticket-insights` → confidence + 3-bucket | `skills/backlog-triage/SKILL.md`, `skills/ticket-insights/SKILL.md` | Every proposal has `confidence`; stale sweep respects Groups 2/3 scoping |

**Verification:** Per-skill fixtures + `runVerificationPlan({stage: pre-check-in}) ok:true` + no hardcoded product strings.

### Phase 5 — Harden jiraConnector + confluencePublisher

**Why last:** Connector hardening is last because it is most cross-cutting and needs all upstream callers (Phase 4 skills) to define what "harden" means in practice. Hardening first would be speculative; hardening last is demand-driven.

| Step | Scope | Files | Acceptance |
|------|-------|-------|------------|
| 5.1 | `jiraConnector` 5 concerns (§5.1) | `shared/src/connectors/jiraConnector.ts` + callers | `getIssueLinkTypes()` present + cached; no `issuetype=FEAT` hardcode in callers (grep 0); `maxIssues/maxNodes/maxDepth` budgets declared in cards; `truncated` semantics documented |
| 5.2 | `confluenceConnector` width-cleanup-always | `shared/src/connectors/confluenceConnector.ts` or `confluence-publish` workflow | Every write path runs width-cleanup; test with storage XML fixture containing `style="width"` |
| 5.3 | Manifest cleanup + final sweep | `agent-pack/lighthouse/manifest.json` (remove doc-specialist owners, add ai-summary + dependency routing, workflows), `agent-pack/loom/manifest.json` (add doc skills) | `loadAgentPack('lighthouse')` + `loadAgentPack('loom')` both load without warnings; `docs-build` passes |

**Verification:** `runVerificationPlan({stage: pre-production}) ok:true` (full suite) + `check:compile` + `check:api-data` for touched routes.

---

## 10. Acceptance Criteria — "What are dependencies on NDB-3.0, which team, which release, today's status"

This is the experiment question that proves Lighthouse must be JIRA-grounded, not file-grep.

### 10.1 Question + success predicate

**User asks (plain English, no JQL):**

> "What are dependencies on NDB-3.0, which team, which release, today's status"

**Success:** System returns a complete, cited table — no invention, no silent truncation — that a TPM/RM can act on.

### 10.2 Required output shape (table with who calls + where used)

| Column | Source | Who calls | Where used |
|--------|--------|-----------|------------|
| **Dependency key** | `Blocks` edge `from→to` where `from` in NDB-3.0 Release Payload (6 buckets) and `to` outside NDB-3.0 team scope — or NDB-3.0 ticket blocked by external (I wait on them) or external blocked by NDB-3.0 (They wait on me) — both directions | `ops-assistant` → `dependency` agent → `dependency-graph` workflow (`dependencyService.teamGraph` + `upstreamOf`/`downstreamOf` fan-out) | Team Executive risk register, TPM weekly cross-team section, RM readiness open-deps, Dependency View page (`pages/dependency-view.md`) |
| **Summary** | `jiraConnector.getIssue(key, [summary])` | Same | Inline in table (never key alone per D10) |
| **Team** | `productService.getTeamForTicket(productId, ticket)` via `components` → team mapping (`teamBoardConfig.json`) | Same | Table column + teamGraph aggregation |
| **Release** | `fixVersions[0].name` (or denylist-filtered real version per `dependency_rule.md §5` — `master`/`ERA Future` not counted) | Same | Table column + cross-release flag |
| **Status (today, live)** | `status.name` + `statusCategory` live via `getIssue` expanded fields — not dataset snapshot | Same; `refreshedAt` timestamp on response | Table column + RAG chip |
| **Link type** | `issuelinks[].type.name` cataloged (§6.1) — Blocks vs Relates vs Cloners etc. | Same; `getIssueLinkTypes()` catalog | Lane split: Dependency vs Informational |
| **Companion vs Blocks** | §6.2 heuristic: same fixVersion+parent+paired team → companion bundle (separate lane, not counted as dependency) | `dependencyService.classifyCompanionBundle` | Two-lane UI; teamGraph excludes companions |
| **Hygiene** | Misused Blocks → suggest Relates (§6.3) + wishlist/ask/Release Commit faults (§6.4) | `detectMisusedBlocks` + hygiene rule engine | Row flag + hygiene summary section |
| **Citation** | `issuelink#<id>` or `dependencyService:upstreamOf(NDB-3.0, maxDepth=5) @ <ts>` + JIRA search URL | Workflow provenance row | Every row + footer `refreshedAt` |

### 10.3 Concrete example (illustrative, not asserted as NDB-3.0 truth)

```
Dependencies on NDB-3.0 — as of 2026-12-15T12:30Z — 23 Dependencies (true Blocks) + 4 Companion bundles + 2 Informational (Relates)

| Dependency (NDB-3.0 side) | Blocks / Blocked-by | Team | Release | Status today | Link type | Lane |
|---------------------------|---------------------|------|---------|--------------|-----------|------|
| ERA-67814 "HA failover" (In Progress, storage) | blocked by ENG-100 "Kronos HA" | eng | Kronos.1 | In Progress | Blocks | Dependency |
| NDB-91011 "UI HA panel" (To Do, frontend) | blocked by NDB-91012 "HA API" | storage | NDB-3.0 | In Progress | Blocks | Companion bundle (FEAT-19454, same fixVersion+parent+paired team) — not counted |
| ERA-88001 "doc bug FYI" | relates to NCN-500 | ncn | Kronos | Done | Relates | Informational — not counted |
| FEAT-20001 "Cross-product search" | blocked by ACCT-300 | account | Leto | To Do | Blocks | Dependency — ⚠ suggest Relates (no wait semantics, informational reference) + hygiene: missing ndb-leto-ask on ACCT-300 |

Citations: [ERA-67814 via issuelink#54321 @ 12:30Z], [ENG-100 live status @ 12:30Z], [dependencyService.teamGraph(ndb, NDB-3.0) @ 12:30Z], [fixVersion was NDB-3.0 for Group 2 — none in this example].
Truncated: no (actualDepth=2, maxDepth=5).  Teams touched: storage, eng, frontend, ncn, account.
Hygiene: 2 faults — missing wishlist on NDB side for ENG-100 (us), missing ask label on ACCT-300 (them).
```

### 10.4 Must-have acceptance predicates (all binary)

| # | Predicate | Fails if |
|---|-----------|----------|
| 1 | **Every row cited** — `issuelink#` or `jql + ts + jiraUrl` present | Any row uncited |
| 2 | **Never invented** — every ticket key verified via `jiraConnector.getIssue` or `searchAll` result; no synthetic keys | Unknown keys in reply (per `unknownKeysInReply` check) |
| 3 | **Truncated flag correct** — `truncated:true` + warning when `actualDepth == maxDepth` with frontier remaining | Silent truncation at depth 5 (current bug) |
| 4 | **Companions separated** — companion bundles in separate lane, not counted as dependencies | Mixed companions with dependencies (current bug) |
| 5 | **Link-type taxonomy** — Blocks counted, Relates/Cloners/Informational in separate lane — not blended | Only Blocks shown, or Relates counted as blocker |
| 6 | **PSI/Epics/orphans included** — not just FEAT — Epic duedate-derived + Story sprint-derived + Improvements + orphans all appear as nodes when in Release Payload | Group 1 assumed = FEAT only (current bug) |
| 7 | **Groups 2/3 opt-in** — `includeBuckets` expands to moved-out + long-term when requested; Group 2 cross-release edges flagged | Group 1-only always (current bug) |
| 8 | **Team + release + live status per row** — team via `productService`, release via `fixVersions` (real version, denylist-filtered), status live + `refreshedAt` | Missing team/release/status or snapshot staleness |
| 9 | **Citations present** — each edge has `sourceLink` or inferred phrase; no edge uncited | Uncited edges |
| 10 | **No file-grep** — answer sourced from `jiraConnector` + `payloadJqlService` + `dependencyService`, not `grep`/file search (Loom failure mode) | File grep used for dependency answer |

---

## 11. Risks & Mitigations

| # | Risk | Impact | Mitigation |
|---|------|--------|------------|
| 1 | **Scope creep — plan becomes code** | Human gate bypassed, half-bounded cards committed | Plan-only session rule: no `write`/`edit` outside `docs/plans/` in this branch. Implementation only via Loom weaves after human approval. |
| 2 | **Doc-specialist ghost in manifest blocks `loadAgentPack`** | `loadAgentPack('lighthouse')` throws unknown owner for 5 doc skills | Phase 5 manifest cleanup is explicit step with verification (`loadAgentPack` both packs load without warnings). Verify Loom manifest already lists doc skills before removing from Lighthouse. |
| 3 | **3-bucket JQL cost — Group 2/3 blow up pagination** | `searchAll` with `futureReleases[]` × 3 buckets → many pages, DC throttling, timeout | Budgets in cards (§5.1 #5): `maxIssues` cap 100k (already default), `perPageDelayMs` 200ms, `maxNodes` 500 for graph walks. Callers that expand buckets must declare budget; `truncated:true` when hit. |
| 4 | **Companion heuristic false positives** | Two legitimately blocking tickets share fixVersion+parent+paired team and get mis-bundled as companions, hiding real blocker | Heuristic is 3-way AND (fixVersion + parent + paired team) — narrow, not just fixVersion match. Make it overridable: edge carries `lane: companion` + `reason` string so reviewer can disagree; future ML signal can refine via `LEARNINGS.md`. |
| 5 | **Misused-Blocks detector false positives** | Real Blocks flagged as Relates because heuristic thinks "no wait semantics" | Detector is suggest-only — never auto-migrates. Flag reads "⚠ Suggest Relates — <reason>" with reason traceable (e.g. "both Done, no status impact"). Owner decides. |
| 6 | **Ai-summary mode confusion — Ops picks wrong mode** | User on Release Brief gets one-feature tree, or vice versa | Page-context routing table (§7.1) is deterministic: Release Brief/Dashboard page affordance → Mode 2; one-feature drill → Mode 1; Groups 1/2/3 dashboard → Mode 3. Chat without page context ASKs. Test each mapping in fixtures. |
| 7 | **Loom vs Lighthouse tenancy bleed** | Loom accidentally governs product output or Lighthouse governs builder pipeline | Card §0 Meta `pack` field is law: `pack` matches `identity/<path>` and `manifest.json` wins on conflict. `shared/` invariants + `harness/` symlinks stay host-agnostic. Loom's 12 cards already enforce this — Lighthouse cards copy the same guardrail line. |
| 8 | **JIRA DC `issueLinkType` API unavailable or paginated unexpectedly** | Link-type catalog fetch fails, dependency taxonomy incomplete | Cache catalog; on failure, fall back to hardcoded Blocks/Relates/Cloners/Duplicate allowlist with warning. Retry with proxy support via `env.httpsProxy`. |
| 9 | **Evaluators not runnable — "good summary" stays subjective** | Ai-summary Mode 2/3 evaluator is "does PSI grouping match dataset?" — if dataset fixture drifts, evaluator flakes | Fixtures are hand-written small payloads (5–10 tickets per PSI) checked into `shared/tests/fixtures/aiSummaryMode{1,2,3}.json` — deterministic, not live JIRA. Live smoke runs separately via `releaseDatasetService` smoke fixture (already exists). |
| 10 | **Worktree/merge hygiene — Lighthouse weaves collide with Loom work** | Lighthouse `weave/lighthouse-*` branch created on different base than Loom's active work | Use Loom Stage 0 isolation: check `git status`, `worktree list` before each weave; dirty/different-goal → new worktree via `worktree_create` + `session.move`. Lighthouse weaves branch from `origin/main` (product) while Loom weaves from their own base — explicit in plan §9. |

---

## 12. Learnings to Capture

When implementation completes (or when this plan is approved and work begins), record in `docs/ai-audit/LEARNINGS.md` per existing `weave.mdc` pattern — not as new historical sections in `weave.mdc`. Per `AGENTS.md` §6 + `loom:*` rule: durable lessons go to `LEARNINGS.md`, not `weave.mdc`.

| Lesson | Source | What to capture |
|--------|--------|-----------------|
| **Doc-lead move (6c5135f/9e4d263)** | Loom bounded: doc-specialist moved Lighthouse → Loom as doc-lead (builder owns doc output via review/ux/doc stages) — Lighthouse manifest still lists 5 doc skills under dead owner | Capture: "Doc output is builder concern (D44) — skills `doc-*` belong in Loom manifest, not Lighthouse. Manifest `owner` must match `identities` — otherwise `loadAgentPack` warns. Verify both manifests after every identity move." |
| **Review/UX missing leads → review-lead + ux-lead (ee5ce90)** | Loom closed 12/12 only after adding review-lead + ux-lead — prior "scrub weave, close missing leads" trail | Capture: "Every Weave stage needs an owner. Unowned stages accumulate ad-hoc prose. Close the loop by naming a lead before bounding." |
| **Companion vs dependency (Pandora's box)** | Clean-slate analysis: Ops is only front door, picks agent, agent picks skill; companion co-development (same fixVersion+parent+paired team → bundle) vs true Blocks was the load-bearing insight the experiment question exposed | Capture: "Cross-team dependency has 3 axes per `dependency_rule.md`: project type (EW labels), Mode (Dependency=links vs Partnership=hierarchy), aligned release trains. Companion bundles are not edges — two-lane UI. Misused Blocks → suggest Relates. These are product domain invariants, not agent opinions." |
| **Automation in agent costume** | `confluence-publisher` + `dependency graph math` are deterministic workflows — template→XML and BFS→graph — not LLM judgement. Keeping them as agents hides the real judgement (taxonomy, hygiene) | Capture: "Agent vs workflow decision: if the SOP is a deterministic transform with fixed I/O, it's a workflow/skill (7-slot). If it requires LLM judgement over retrieved data (compound Q, risk ordering, hygiene interpretation), it's an agent (12-slot). Check `BOUNDED_AGENT_CARD_TEMPLATE.md` vs Anthropic Agent Skills blueprint." |
| **Some skills look like agents and vice versa** | Same analysis — `team-exec-briefing` felt agent-like (compound Q + risk register), `confluence-width-cleanup` felt skill-like, `dependency-tracker` was both | Capture: "Bounded-ness test: one card = one goal = one evaluator. If the evaluator needs two sentences joined by 'and', split the card. `rm+dependency` as 'release-readiness' failed this test — keep separate." |
| **Ai-summary 3 modes from page context** | User clarified Mode 1 (one-feature tree) → Mode 2 (all-features+PSI/Epics/tickets) → Mode 3 (release+3 buckets Groups 1/2/3); Ops picks from page context, not user keyword | Capture: "Feature-centric vs release-centric vs release+buckets are distinct payloads with distinct fetch paths (one-feature BFS vs Release Payload 6 buckets vs Groups 1/2/3 with futureReleases[]). One agent, three modes, page-context routing — not three agents." |
| **Dependency experiment: Loom file-grep vs Lighthouse JIRA graph** | "What are dependencies on NDB-3.0…" — Loom fails by construction (no JIRA); Lighthouse today mixes companions with dependencies, misses PSI/Epics/orphans, only Group 1, no link-type taxonomy, silent depth-5 truncation | Capture: "Dependency answer provenance is `jiraConnector` (issuelinks) + `payloadJqlService` (release base filter) + `dependencyService` (BFS+classification). File grep must never answer dependency. Evaluator must check: citations present, no invented keys, truncated flag correct, companions separated, link-type lane split, PSI/Epics/orphans included, Groups 2/3 opt-in." |
| **3-bucket model not wired through skills** | `payloadJqlService` has 6-bucket union + Group 2 `was X` + Group 3 `futureReleases[]→3 buckets` — but `tpm-phase-fetch`, `weekly-status-email`, `dependency-walk` assumed Group 1 only | Capture: "Release Payload is `buildReleasePayloadJql` (6 buckets, cross-project, D36). Group 2 = `getMovedOutQuery`, Group 3 = `getLongTerm*Query(futureReleases)`. Skills that render release totals must accept `includeBuckets?` and label buckets — never show Group 1 as 'total'." |
| **Who calls + where used table** | User asked for who calls / where used for every specialist | Capture: "Every specialist row needs Owner (which agent delegates), Caller (ops-assistant via routing intents/keywords), Consumers (which pages/skills/workflows call it). Capture in manifest routing + card §4 Tools table — not as separate prose." |
| **Bounded skill template v1 (7 slots)** | Needed per Anthropic Agent Skills blueprint — Identity, Goal, Instructions, Tools, Context, Inputs/Outputs, Evaluator+Guardrails — lighter than 12-slot agent | Capture: "Skills are deterministic SOPs with fixed I/O; agents have autonomy. Skill template is 7 slots (lighter) vs agent 12 slots. Location: `agent-pack/shared/BOUNDED_SKILL_TEMPLATE.md` (create if not present — currently only `BOUNDED_AGENT_CARD_TEMPLATE.md` exists). All 23 Lighthouse skills migrate to it; Phase 4 owns it." |
| **One feature, one place (D41) + 5 connectors (D3)** | Architecture 5-layer rule — violation was 2 Confluence clients, parallel JIRA clients | Capture: "No JIRA/Confluence/GitHub/Slack/Email client outside `shared/src/connectors/` — verified via grep. Domain derives (signals, briefing buckets, sprint rates, bundle-first page math) live in `shared/` — verified via `no-hardcoding` + `no-shared-code` (separate module invoked, never copy-pasted)." |

---

## 13. File Paths & Manifest References (engineers)

| Artifact | Path |
|----------|------|
| Lighthouse manifest | `agent-pack/lighthouse/manifest.json` v3.0.0 — `identities`, `skills`, `workflows`, `routing`, `constitutionalRules`, `memorySchema`, `context` |
| Loom manifest | `agent-pack/loom/manifest.json` v3.0.0 — 12/12 bounded, doc-lead lives here |
| Bounded agent card template (12-slot) | `agent-pack/shared/templates/agent/BOUNDED_AGENT_CARD_TEMPLATE.md` v1 |
| Bounded skill template (7-slot — create) | `agent-pack/shared/BOUNDED_SKILL_TEMPLATE.md` v1 (new — Anthropic blueprint) |
| Orchestrator card (replace) | `agent-pack/lighthouse/identity/ops-assistant.md` |
| Specialist cards (replace/rework/new) | `agent-pack/lighthouse/identity/specialists/{team-exec,tpm,rm,triage,dependency,ai-summary}-specialist.md` — `ai-summary-specialist.md` new, `dependency-tracker-specialist.md` → `dependency-specialist.md` on merge |
| Skills (bind/upskill) | `agent-pack/lighthouse/skills/{team-exec-briefing,weekly-status-email,tpm-phase-fetch,tpm-report,tpm-schedule,ticket-insights,kpi-pulse-analytics,sprint-gantt-chart,backlog-triage,crisis-triage,dependency-walk,release-gate-ops,release-dataset-sync,csv-to-binpacking,past-releases-report,predictive-team-exec-analytics,release-retrospective,confluence-width-cleanup}/SKILL.md` + `skills/feature-exec-summary/SKILL.md` (new) |
| Workflows (existing + new) | `agent-pack/lighthouse/workflows/{monday-release-status,quarterly-team-exec-report,release-cascade-rename}.md` + `workflows/{confluence-publish,dependency-graph}.md` (new) |
| Connectors | `shared/src/connectors/{jiraConnector,confluenceConnector,githubConnector,slackConnector,emailConnector,aiConnector,env}.ts` (canonical) — alias `shared/connectors/` |
| Services | `shared/src/services/{productService,payloadJqlService,releaseDatasetService,tpmKpiService,tpmExecutionService,dependencyService,dependencyViewService,dateMoverService,etc}.ts` + `apps/delivery-ops/server/services/{chatService,jiraService,etc}.js` |
| Domain context | `agent-pack/lighthouse/context/domain/{release-gates,jira-workflows-and-resolutions,cross-team-dependencies,dependency_rule,deferral-tracking,velocity-and-sprints,program-management-pov,app-surface-map}.md` |
| Page briefs | `agent-pack/lighthouse/context/pages/{dependency-view,project-status,release-brief,etc}.md` — `dependency-view.md` references §6 taxonomy |
| Rules | `agent-pack/lighthouse/rules/{citation-first-output,persona-aware-output,product-agnostic,no-hardcoding,no-localhost,release-gate-aware-reasoning,ndb-gate-status-semantics,jira-date-hierarchy,metric-click-dual-action}.mdc` |
| Control plane | `shared/src/agentRuntime/controlPlane/{prepareExecution,routing,catalog}.ts` + `shared/src/agentPack/{loadAgentPack,registry}.ts` |
| Verification | `shared/src/agentRuntime/verificationPlanner.ts` + `shared/src/agentRuntime/runVerificationPlan.ts` (D49) |
| MCP | `mcp/shared/tools/` shared source + `mcp/lighthouse/src/tools/` product-only + `mcp/lighthouse/src/index.ts` (`lighthouse-mcp`, 10 tools) + `mcp/loom/src/index.ts` (`loom-mcp`, 8 tools) |
| Worktree/merge | `agent-pack/loom/rules/weave.mdc` (pipeline Stages 0→11), `agent-pack/loom/context/plan-mode.md`, `agent-pack/loom/context/goal-kpi-card.md` |

---

## 14. Appendix — Current Roster Snapshot (for next context window — no re-ask needed)

**Loom 12/12 bounded (loom + 11 subs — all 12-slot cards, plain English, owner dynamic via harness, manifest wins):**

| # | Agent | Card path | Does what (one-liner) | Status |
|---|---|---|---:|---|
| 1 | **loom** (orchestrator) | `agent-pack/loom/identity/loom.md` | Thinker + top manager — judges feature/fix/improvement, locks Goal Card, runs 14-stage weave pipeline | ✅ bounded, committed `f55be33` |
| 2 | **pm-lead** | `agent-pack/loom/identity/specialists/pm-lead.md` | Discovery — 3 rounds, ask where ambiguous else Loom decides with learning, challenge premise with evidence | ✅ bounded |
| 3 | **goal-agent** | `agent-pack/loom/identity/specialists/goal-agent.md` | Synthesis — rephrase with intent intact + reconfirm, SMART DONE WHEN + per-lead KPIs | ✅ bounded |
| 4 | **arch-lead** | `agent-pack/loom/identity/specialists/arch-lead.md` | Impact Scout 1.5 — look wide (map-reduce), holistic vs isolated, lead order `connector→backend→frontend` | ✅ bounded |
| 5 | **backend-dev** | `agent-pack/loom/identity/specialists/backend-dev.md` | L2→L4 — domain → services → thin routes/MCP tools, all 3 MCP spots, blocks merge if breaks frontend | ✅ bounded |
| 6 | **frontend-dev** | `agent-pack/loom/identity/specialists/frontend-dev.md` | L5 UI — React components/pages/hooks, any feature/fix/improvement, invoke test-lead only for tests | ✅ bounded |
| 7 | **connector-dev** | `agent-pack/loom/identity/specialists/connector-dev.md` | L1 5 doors — one file per system, no hard-coding, both paths kept, workflow + needs human ok | ✅ bounded |
| 8 | **test-lead** | `agent-pack/loom/identity/specialists/test-lead.md` | Killer bouquet — picks/writes tests alongside code, bouquet `<5 min`, full suite only at pre-production | ✅ bounded, committed `796770f` |
| 9 | **doc-lead** | `agent-pack/loom/identity/specialists/doc-lead.md` | Build-cycle docs — USER/ADMIN/TECH guides + known-issues sections + api/page docs at Stage 8.5, blocks merge — **moved from lighthouse/doc-specialist**, learned before delete | ✅ bounded, moved `6c5135f/9e4d263` |
| 10 | **merge-lead** | `agent-pack/loom/identity/specialists/merge-lead.md` | Final gate — rebase from main → merge to parent → resolve plain language → delete branch/worktree + cleanup temps, needs your `ok` | ✅ bounded |
| 11 | **review-lead** | `agent-pack/loom/identity/specialists/review-lead.md` | Adversarial review — buggy always Blocking, multi-model for fundamental changes, never fixes | ✅ bounded, committed `ee5ce90` |
| 12 | **ux-lead** | `agent-pack/loom/identity/specialists/ux-lead.md` | UX verifier — density 1280/768 crushed=Blocking, story-loop, drill-down, embed fallback only if iframe, both Stage 4 + 8.6 + after reviewer UI feedback | ✅ bounded, committed `ee5ce90` |

**Lighthouse 7→6 (after doc-specialist move — 0/7 bounded, all still old narrative docs, next to bound):**

| # | Agent | Card path (old) | Does what (one-liner) | Status |
|---|---|---|---:|---|
| 1 | **ops-assistant** (orchestrator) | `agent-pack/lighthouse/identity/ops-assistant.md` | Only front door you ever talk to — figures who you are, picks agent+skill, asks where ambiguous, renders for your role, cites every number, HITL for writes | ⏳ old narrative, not yet bounded |
| 2 | **team-exec-specialist** | `agent-pack/lighthouse/identity/specialists/team-exec-specialist.md` | Team Exec risk-register — landing date + confidence chart + exhaustive high-impact risks | ⏳ old narrative |
| 3 | **tpm-specialist** | `agent-pack/lighthouse/identity/specialists/tpm-specialist.md` | TPM 3-tier weekly email + phase reports/schedules | ⏳ old narrative |
| 4 | **rm-specialist** | `agent-pack/lighthouse/identity/specialists/rm-specialist.md` | Release gates + date-move impact + cascade rename (only writer) | ⏳ old narrative |
| 5 | **triage-specialist** | `agent-pack/lighthouse/identity/specialists/triage-specialist.md` | Backlog health — new/stale/pending/P0, proposes, never auto-applies | ⏳ old narrative |
| 6 | **confluence-publisher** | `agent-pack/lighthouse/identity/specialists/confluence-publisher-specialist.md` | All Confluence publishes — HTML → storage XML + width-cleanup + preview | ⏳ old narrative — should become **workflow** (deterministic) that any agent can call, not a sub-agent |
| 7 | **dependency-tracker** | `agent-pack/lighthouse/identity/specialists/dependency-tracker-specialist.md` | Cross-team graph — walks `blocks` links, team graph, critical path — today mixes companions with true blocks, only Group 1, silently truncates at depth 5 | ⏳ old narrative — needs **companion vs Blocks taxonomy** + all issue types + 3 buckets (see §6) |
| — | **doc-specialist** | `agent-pack/lighthouse/identity/specialists/doc-specialist.md` — **moved to loom/doc-lead 6c5135f** — 5 skills (known-issues + release-notes deprecated, user/admin/tech guides kept as sections) | — | ✅ moved, deleted |

**Shared (no agents — just tools/rules/templates both packs import):**
* 8 shared tools `mcp/shared/tools/` + `shared/connectors/*` (5 + aiConnector, one module per system, Bearer PAT)
* `agent-pack/shared/templates/agent/BOUNDED_AGENT_CARD_TEMPLATE.md` v1 (12-slot) + `agent-pack/shared/BOUNDED_SKILL_CARD_TEMPLATE.md` v1 (7-slot, Anthropic Agent Skills — deterministic SOP, 304 lines)
* `docs/ai-audit/LEARNINGS.md` updated 2026-12-15 with 2 entries (bounded agents vs skills + companion vs dependency)

## 15. Confirmation

**Plan written to:**

```
docs/plans/lighthouse-rearchitect-plan.md
```

**Also ready for next window:**
* Bounded agent card template: `agent-pack/shared/templates/agent/BOUNDED_AGENT_CARD_TEMPLATE.md` (14K, 12-slot)
* Bounded skill card template: `agent-pack/shared/BOUNDED_SKILL_CARD_TEMPLATE.md` (17K, 7-slot — Anthropic blueprint)
* Learnings: `docs/ai-audit/LEARNINGS.md` (112K, 2 new 2026-12-15 entries)
* Loom 12/12 committed: `796770f` + `f55be33` + `6c5135f/9e4d263` + `ee5ce90` — see appendix above for full roster, no re-ask needed

**Summary:** Full Lighthouse rearchitecting plan covering Loom 12/12 → Lighthouse 0/7 gap, current 7-agent/23-skill/8-connector inventory, target 6-agent+2-workflow roster with reasoning (keep 6 separate, rm+dependency stay separate, publisher/graph are workflows), per-agent 12-slot bounded card specs (plain-English goals, checkable goals, budgets, evaluators, refusals), per-skill 7-slot upskilling (tpm-phase-fetch/weeklies/ai-summary/dependency-walk/backlog-triage 3-bucket + taxonomy), connector hardening (jiraConnector 5 concerns: all issue types, 3 buckets, link-type catalog, live status, budget; confluence width-cleanup always), companion vs dependency handling (catalog, heuristic same fixVersion+parent+paired team → bundle, misused Blocks→Relates, two lanes), ai-summary 3-mode design (one-feature tree → all-features+PSI/Epics/tickets → release+3 buckets, Ops picks mode from page context), 5-phase implementation order (bound 4 agents → downgrade workflows → new ai-summary+dependency rework → upskill 3-bucket skills → harden connectors), acceptance criteria for "dependencies on NDB-3.0" with who-calls/where-used table (team/release/status/citations never-invent truncated flag), risks/mitigations, and learnings to capture in `LEARNINGS.md`. **Human-in-loop required before implementation — no code until approved.**

