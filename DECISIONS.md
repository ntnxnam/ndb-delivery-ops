# Decision Log — Portfolio Delivery Ops

A chronological record of product/architecture decisions made with the
Portfolio Manager (Namratha). Every entry is a **locked** decision; reversing
one requires explicit re-litigation in chat. Use IDs (`D1`, `D2`, …) to
reference decisions from other docs.

> **Numbering note (2026-11-19 editorial pass):** Round numbers were re-sequenced to eliminate gaps and a duplicate "Round 7 — Pending" heading. Original numbers are preserved as `<!-- originally Round N -->` comments on each heading. Decision IDs (`D*`) are immutable and were never renumbered. `D24`/`D26` (decided 2026-10-05) were appended after `D43` out of numeric order; they remain in place with an out-of-sequence banner — see the note at the start of Round 6.

---

## Round 0 — Consolidation foundation (already executed)

| ID | Decision | Status |
|---|---|---|
| D0.1 | Consolidate 17 legacy projects into one monorepo at `~/NDB-Ops-Tools/ndb-delivery-ops/` | done |
| D0.2 | Tier-B projects (7) become MCP tools, not standalone apps | done |
| D0.3 | Tier-D projects (8) are archived only, not migrated | done |
| D0.4 | Old project folders deleted; tarballs kept in `~/NDB-Ops-Tools/_archive/` | done |

---

## Round 1 — Product strategy (locked this session)

### D1 — Platform is product-agnostic

**Statement.** The platform is not "an NDB tool." It is a delivery-ops platform
that supports any product. NDB is one tenant; DataLens, NCM, and future
products are equally valid.

**Implications.**
- Rename `ndb-delivery-ops` → `portfolio-delivery-ops` (see D2)
- Every NDB-specific string in code becomes a config lookup
- `teamBoardConfig.json` is a multi-team registry (D43); NDB is one entry, not the only one
- Audience definitions reference "the active product's Team Executive", not "NDB Team Executive"
- MCP tools take `productId` as input
- Agents load product context at session start

**Scope intentionally excluded.** Full multi-tenancy with separate orgs / auth
domains. We do **product-aware config** (D5), not SaaS-grade tenancy.

### D2 — Rename to `portfolio-delivery-ops`

**Statement.** Repo, root directory, and product name become
`portfolio-delivery-ops`. The web app may still be called `delivery-ops`
under `apps/`.

**Implications.**
- `~/NDB-Ops-Tools/ndb-delivery-ops/` → `~/NDB-Ops-Tools/portfolio-delivery-ops/`
- `package.json` `name` field updated
- Internal references across READMEs, scripts, mcp.json updated
- Git remote re-set (deferred until rename session)

**Deferred to.** A dedicated rename session — the rename touches many files
and we don't want to do it mid-feature.

### D3 — Five connectors are first-class

**Statement.** The platform integrates with five external systems via
dedicated connector modules in `shared/connectors/`:

1. **JIRA** — issues, sprints, boards, dates
2. **Confluence** — pages, templates, storage XML
3. **GitHub** — commits, PRs, repos, CI/CD signals
4. **Slack** — read channels, post messages, DM agent
5. **Email** — send digests; potentially read inbox for status pings

**Implications.**
- Each connector is **one TS module**, single source of truth
- No more 2 Confluence clients (one Python, one JS) — consolidate
- GitHub connector extracted out of the existing `leadershipCommitReport.ts`
- Slack + Email are new builds (Phase B in `ARCHITECTURE.md` rollout)
- New connector category goes through the same auth/retry/error patterns

### D4 — Team Executive is a primary agent user, not just a report consumer

**Statement.** The Engineering Team Executive uses the platform **directly** via natural
language. They do not write JQL. They do not click through menus. They ask
plain-language questions ("how's NDB-2.11?") and expect back an **executive
dashboard** of 3–5 charts.

**Implications.**
- Team Executive becomes an agent user (was: report recipient only)
- New Layer-3 service: `chartService` — renders RAG-over-time, predictability,
  top-risks-by-owner, scope-creep, etc., as inline images/SVG
- New Layer-3 service: `nlpQueryService` — natural language → tool-call plan
- The Ops Assistant agent gains "Team Executive mode" — different presenter, different
  density, charts-first per `audience.md`
- The Team Executive exec dashboard composition: agent runs 3–5 service calls in parallel,
  collects chart data, composes layout (Anthropic's *parallelization* pattern)

**Specific Team Executive exec dashboard view (locked).** 3–5 charts:
- RAG over time
- Top risks by owner
- Predictability (say vs do)
- Scope creep
- (+ one optional headline narrative)

### D5 — Product-aware config, not full multi-tenancy

**Statement.** Configure which products a user can see via per-user product
list. Don't build separate auth domains, separate databases, or org
boundaries until a non-NDB organisation actually signs up.

**Implications.**
- One auth realm (JIRA PAT)
- Per-user `activeProducts: [ndb, datalens, ...]`
- Data is filtered by product list at the service layer
- Agents and reports respect the active product set

### D6 — Tab visibility, default landing, and role lens (revised 2026-05-19)

**Statement.** Three distinct concepts; the original D6 conflated them.

**(a) Tab visibility — admin-only filter, nothing else.**
- Admin tabs (user mgmt, team config, system settings) are gated by admin role.
- Every other tab is visible to every user, regardless of specialist role.
- A Team Executive can navigate to Date Mover if they want; they just won't by default.

**(b) Default landing page — per-role UX default (not a filter).**
- Team Executive / Director → Ops Assistant chat (D4: Team Executive is agent-first)
- Portfolio Manager / Admin → Ops Assistant chat + Release Versions
- TPM → Release Versions
- RM → Sync Hub (Phase E rebuild) / Release Versions
- FEAT Manager → Release Versions filtered to their FEAT
- EM / Team Manager → My Team Profile
- IC → My Tickets
- QA Lead → Sprint Insights
- Architect → Release Timeline
- This is a UX default. The user can navigate anywhere else freely.

**(c) Role lens (preview-as-X) — universal, available to every user.**
- Every page that emits audience-sensitive output has a lens dropdown in the header.
- A user clicks "preview as Team Executive" to re-render the current page in `vp` density
  (chart-first, RAG-first, citation-first, no JQL inline per `audience.md`).
- Useful for: Team Executives spot-checking what their report will look like; the
  Portfolio Manager drafting an EM-facing artefact; TPMs previewing their
  weekly status as the Team Executive will read it.
- Default lens = the user's primary role.

**Implications.**
- The existing `apps/delivery-ops/client/src/auth/constants/permissions.js` `TAB_PERMISSIONS` mechanism (at the time `client/src/auth/constants/permissions.js`) only filters admin tabs — non-admin tabs need no permission check.
- The `Sidebar.js` `visibleItems` filter applies the admin gate only.
- Default-landing is a user-preference value (per-role default, overridable).
- The role lens dropdown is a header-level component on every audience-sensitive page.
- Mutating actions (cascade rename, bulk date move) are gated by separate
  **action-level authorization**, NOT tab visibility — see D26.

**What this is NOT.**
- It is NOT role-based nav filtering for specialist roles. Everyone sees
  every (non-admin) tab.
- It is NOT a security boundary. Tab visibility is a UX convenience; data
  access is enforced by the JIRA PAT's permissions at the connector layer.

### D7 — Agent surface = web chat embedded in delivery-ops

**Statement.** The Ops Assistant agent's primary user-facing surface is a
**web chat panel inside the delivery-ops React app**, not Cursor and not
Slack (for now).

**Implications.**
- New React component: persistent chat panel (sidebar or modal)
- Streaming responses, message history per session
- Charts/tables embedded inline in chat answers
- Cursor IDE chat continues to work for development
- Slack bot deferred (later round, when web chat proves out)

### D8 — Reactive load is the dominant design driver

**Statement.** Portfolio Manager's week is **70%+ reactive** — responding to
pings from Team Executive, RMs, TPMs, EMs. The platform's primary value is reducing this
load by making the agent self-service to others (so they ping the agent, not
the human).

**Implications.**
- Web chat must support **non-Portfolio-Manager users** with the same agent
- Agent must adopt audience tone automatically (caller's role drives presenter)
- Quality of agent answers is more important than dashboard polish
- "Time saved per day for the Portfolio Manager" is the headline KPI

### D9 — Team-Executive Report is the single most-hated artifact

**Statement.** Among recurring artifacts, the Team-Executive Report is the one
the Portfolio Manager would most like to never hand-produce again. It's the
priority candidate for a deterministic **workflow** (vs an agent).

**Implications.**
- `agent-pack/lighthouse/workflows/quarterly-team-exec-report.md` is the highest-value workflow (at the time `.cursor/workflows/vp-executive-report.md` per D33)
- Output formats (locked in later sub-decision): Markdown + email HTML +
  Confluence storage XML (pushable as a page directly)
- Reuses `statusService`, `predictabilityService`, `chartService`
- Triggered from a button in delivery-ops AND from the agent

---

## Round 2 — Team Executive persona deep-dive (locked this session)

### D10 — Dual trust model for Team Executive-facing agent answers

**Statement.** Different Team Executives have different tolerance for AI output. The
platform must support **both** workflows simultaneously:

- **Draft mode** — agent produces output → Portfolio Manager reviews →
  forwards/publishes to Team Executive
- **Direct mode** — agent answers Team Executive directly, with citations on every claim

**Implications.**
- Every numerical or status claim in agent output must include a citation:
  JIRA ticket key, query, or data source link
- Confidence indicator on every assertion (high / medium / low) — Team Executive knows
  when to push back
- "Escalate to Portfolio Manager" button on any agent response in Team Executive-lens
- Audit log of which mode was used per Team Executive per question (helps tune trust)
- Citation-first design is a global rule (not Team Executive-only) — promote to a rule in `agent-pack/lighthouse/rules/citation-first-output.mdc` (at the time `.cursor/rules/citation-first-output.mdc`; now `agent-pack/lighthouse/rules/` via D38)

### D11 — Pages fetch live; Sync Hub is not a product surface

**Statement.** Pages hit JIRA on load, scoped to the selected team's `baseFilter`.
The Sync Hub UI was removed. Empty disk is not a dead end.

**Implications.**
- Version dropdowns list **unreleased** versions from
  `GET /rest/api/2/project/{team.projectKey}/versions` (one call). Choose
  team → that team's `projectKey` (e.g. ENG) → unreleased versions.
  Missing `projectKey` is HTTP 400; never silently fall back to another
  team. Ticket queries still AND `team.baseFilter`.
- Project Status, Release Brief / Retrospective, SoS, and chat grounding
  fetch live. SoS may fall back to disk only on HTTP 429, keyed by the
  selected team id (never another team's cache).
- Client in-memory TTL is 5 minutes. **Refresh** busts that TTL and re-hits
  the same live endpoints — it does not call `/api/release-dataset/refresh-now`
  or trigger a product sync.
- `/sync-hub` redirects to Project Status. No sidebar item. No page reads
  syncMeta or a disk bundle. Server sync endpoints may remain unused.

**Implications (legacy cache).**
- Caching layer remains on `statusService` / `predictabilityService` for
  derived views
- Cache key includes `(productId, releaseName, audience)` — `productId` is
  the selected team id, never a silent default of another team
- Charts in `chartService` invalidate when underlying data refreshes

### D12 — Team Executive default landing = all active releases (per active product set)

**Statement.** When the Team Executive lands in chat without a prompt, the Ops Assistant
greets them with a summary of **all currently-active releases** for their
active products, RAG roll-up across them.

**Implications.**
- "Active release" = needs precise definition (see open D-question below)
- Team Executive lens default render:
  - Summary line: "Showing 3 active releases — 1 green, 1 amber, 1 red"
  - One card per release with RAG + 1-sentence headline + click-through
  - Below: the 3–5 charts from D4 aggregated across releases (predictability,
    top risks by owner, scope creep)
- "Refresh now" (D11) sits in the header
- Product picker (D1, D5) controls which products' releases get aggregated

---

### D13 — "Active release" = explicit tag, set by Portfolio Manager

**Statement.** A release is "active" iff the Portfolio Manager has explicitly
marked it active in release config. No auto-detection from gate dates or
ticket activity. Manual but precise.

**Implications.**
- New field in release config: `status: planning | active | shipped | archived`
- Default for newly-created releases: `planning`
- Migration: existing releases need to be re-tagged (likely a one-time UI
  pass by Portfolio Manager)
- Release Setup / Release Config UI gets a status toggle per release
- All "give me active releases" queries (Team Executive landing, dashboards, weekly
  status email) read from this single field
- `statusService` exposes `getActiveReleases(productId)` as the canonical
  filter

### D14 — Team Executive cadence is per-Team Executive, not platform-wide

**Statement.** Different Team Executives check the platform at different cadences —
daily, weekly, or only when something escalates. The platform does not
assume a cadence.

**Implications.**
- No mandatory daily digest, no forced weekly cron
- **Per-user notification preferences**: each Team Executive (or any user) can opt into:
  - Daily digest email (default: off)
  - Weekly digest email (default: off)
  - Alert on RAG-status change (default: off)
  - Alert on predictability drop (default: off)
- The agent and dashboards are "always there when needed"; they don't push
- This makes Email and Slack connectors (D3) *opt-in proactive channels*

---

### D15 — Team Executive answer protocol (the compound question + risk-register answer + always-clarify)

**Statement.** Every Team Executive question is effectively the same compound question:
**"When are we landing a release?"** *and* **"What's blocking us?"** — even
when only one half is voiced. The agent always answers **both halves** and
always asks a clarifying question first if scope is ambiguous.

**The locked protocol for the Ops Assistant agent in Team Executive lens.**

```
1. Receive Team Executive question.
2. If scope is ambiguous (no release named):
     ASK ("Which release? Active right now: NDB-2.11 (amber), NDB-3.0 (green), …")
   Else proceed.
3. In parallel (Anthropic *parallelization* pattern):
     A. predictabilityService.predictLanding(release)  → date + confidence + chart
     B. statusService.topBlockers(release)            → ranked risk list w/ owners + mitigation
4. Render in Team Executive lens (risk-register format, NOT 3-bullet summary):
     - Headline: release name + RAG + landing-date-with-confidence
     - Risk register: every high-impact risk, each with:
         · what
         · owner
         · expected resolution date
         · mitigation status
         · impact on landing date
     - Supporting chart: landing-date confidence band + risk burndown
5. Cite every claim with a JIRA key or query (per D10 citation-first).
6. Offer drill-in: "Want me to dig into [risk X]?"
```

**D15a — compound question.** "When are we landing?" + "what's blocking us?"
are inseparable. Agent answers both even if only one is asked.

**D15b — answer shape.** Risk-register format. NOT "1 headline + 2 bullets."
The list is as long as the risks demand — leadership wants exhaustiveness
on high-impact items, not artificial compression.

**D15c — clarifying questions.** Agent always asks scope before answering.
Builds trust; prevents the wrong-release embarrassment.

**D15d — chat vs. email digest are the same protocol, different renderers.**
The 6-step protocol above produces one canonical answer object. Three
rendering targets share it:

| Surface | Trigger | Renderer |
|---|---|---|
| Team Executive-in-chat | Team Executive types in the chat panel | inline HTML in chat (charts as SVG, citations as JIRA links) |
| Team Executive-in-email-digest | scheduled cron (opt-in per Team Executive, D14) | inline-CSS HTML email, max 800px, citations as full URLs |
| Team Executive-in-Confluence-page | "Publish to Confluence" button or weekly workflow | Confluence storage XML (after width cleanup, per existing skill) |

Same content. Three renderers. Solves the format-conversion repetitive task
(D8) at the protocol level: the canonical answer is built once, never re-authored.

**Implications.**
- Becomes a `agent-pack/lighthouse/skills/team-exec-status-answer/SKILL.md` so the protocol is reproducible across sessions (at the time `.cursor/skills/team-exec-status-answer/SKILL.md`)
- `topBlockers` is a new method on `statusService` — ranks by `impact ×
  uncertainty × proximity-to-RTM`
- The chart `chartService` must emit is "landing-date confidence + risk
  burndown" — design this as one of the canonical chart types
- Drill-in (step 6) implies the agent maintains conversation memory per
  session so "dig into risk X" can resolve which X
- Every status email and Team Executive report must use the same answer shape — no two
  formats for the same content

---

## Round 3 — TPM persona + Agent design (locked this session) <!-- originally Round 4 -->

### D16 — Agent design: orchestrator-workers (Anthropic pattern)

**Statement.** The agent layer follows Anthropic's **orchestrator-workers**
pattern:

- **One user-facing orchestrator**: `.cursor/agents/ops-assistant.md`. This is
  what every user (Portfolio Manager, Team Executive, RM, TPM, EM, FEAT, IC) interacts with.
- **N specialist sub-agents** internal to the orchestrator, each deep on one
  persona or task. Sub-agents are not directly addressable by users; the
  orchestrator delegates.

**Specialist sub-agents (initial set).**
- `team-exec-specialist` — Team Executive protocol (D15: compound question, risk register,
  citation-first, parallel calls, drill-in)
- `tpm-specialist` — weekly status, cross-team dependencies, triage flow
- `rm-specialist` — release readiness, cascade renames, gate dates
- `triage-specialist` — bug categorisation, ownership proposals
- `confluence-publisher-specialist` — bulk page creation, template apply,
  width cleanup
- `dependency-tracker-specialist` — cross-team dependency model (TBD; see open D)

**Implications.**
- Delete: existing `.cursor/agents/tpm-assistant.md` + `rm-assistant.md`
  (their content migrates into specialist sub-agents + skills)
- Create: `.cursor/agents/ops-assistant.md` (orchestrator) — now canonical at `agent-pack/lighthouse/identity/ops-assistant.md` per D38/D44; `.cursor/agents/` is a symlink adapter
- Each specialist lives in `.cursor/agents/specialists/<name>.md` with a
  tight scope — now `agent-pack/lighthouse/identity/specialists/<name>.md` (and `agent-pack/loom/identity/specialists/` for builder specialists)
- The orchestrator decides delegation; user never picks a specialist by name
- Skills (`.cursor/skills/` at the time — now `agent-pack/lighthouse/skills/` and `agent-pack/loom/skills/`) are the "how" — sub-agents reference skills rather than re-implementing protocols
- Aligned with Anthropic guidance: "Start with one agent + tools. Add
  multi-agent only when the single-agent is insufficient." Sub-agents are
  the *next* tier, not the default.

### D17 — Weekly status email = 3-tier hybrid, broad leadership audience

**Statement.** The weekly status email (TPM's most-hated artifact, same as
Team Executive report is to Portfolio Manager) has a fixed 3-tier structure:

1. **Top — Release-level**: per-release RAG + landing-date + 1-line "why" for each active release.
2. **Middle — Team-level**: per-team weekly delta (what shipped, what's at risk, what's blocked).
3. **Bottom — FEAT-level callouts**: standout features whose status changed this week, each as a paragraph with citations.

**Audience**: Team Executive + Directors + EMs + principal engineers + other TPMs. Each
tier of the email serves a different segment — Team Executives read the top, EMs read
the middle for their team, FEAT owners check the bottom for callouts.

**Implications.**
- New skill: `.cursor/skills/weekly-status-email/SKILL.md` (now `agent-pack/lighthouse/skills/weekly-status-email/SKILL.md`)
- Service calls (in parallel):
  - `statusService.releaseRagByActive(productIds)` for the top tier
  - `statusService.teamWeeklyDelta(teams)` for the middle tier
  - `statusService.featCallouts(features, sinceWeek)` for the bottom tier
- Renderer: one HTML email (inline CSS, max 800px), reusable as Confluence
  storage XML (per D15d's multi-renderer pattern)
- Schedulable as a cron job (Mondays, opt-in via D14 user prefs) — sent
  automatically OR previewed and approved by the Portfolio Manager first
- Each callout in the bottom tier cites the underlying JIRA ticket(s) per
  D10 citation-first

---

### D18 — Cross-team dependencies are inconsistently tracked today; canonicalise to JIRA

**Statement.** Today dependencies are scattered across JIRA links, Confluence
tables, spreadsheets, and Slack pings. The platform standardises on **JIRA
`blocks`/`is blocked by` links as the canonical source**, while reading
from the other places to surface untracked dependencies.

**Implications.**
- New feature: **Dependency Map** page (`domains/planning/DependencyMap`)
  showing the JIRA dependency graph for active releases — team-to-team and
  ticket-to-ticket views
- New service: `dependencyService` (Layer 3) — reads JIRA `issuelinks` of
  type `Blocks`/`is blocked by`, models them as a graph, computes critical
  paths and team-to-team blocker counts
- Agent skill: `dependency-walk` — given a ticket, traverse upstream
  blockers and report them
- "Audit dependencies" workflow: periodically scan Confluence pages and
  Slack for dependency mentions not yet in JIRA, prompt the Portfolio
  Manager to formalise
- Service is product-agnostic (D1) — works the same way for DataLens, NCM, etc.
- Maps onto Anthropic's "Augmented LLM" pattern: the agent's tools include
  `dependencyService.upstreamOf(ticket)` and `dependencyService.teamGraph(release)`

---

### D19 — Triage has four flavours; the 4th is novel

**Statement.** Triage on NDB means **four** distinct activities:

1. **Bug triage** — new defects need owner / priority / component / severity / fix-in-this-release-or-defer.
2. **Crisis triage** — P0 / blocker / exec-escalation: immediate ownership and response coordination.
3. **Stale-ticket sweep** — tickets idle for N weeks; re-prioritise, reassign, or close.
4. **Pending-response chase** (NEW) — track requests that need a *response* and aren't getting one. Two main subtypes:
   - **Dependency responses** — team X asked team Y for something; Y hasn't answered yet.
   - **Deferral responses** — a ticket / feature was proposed for deferral; the relevant owner hasn't confirmed.

**Implications.**
- 4 distinct triage skills under `.cursor/skills/` (now `agent-pack/lighthouse/skills/`): `bug-triage`, `crisis-triage`, `stale-ticket-sweep`, `pending-response-chase`
- New service: `pendingResponseService` — tracks ask comments without a reply comment, ages them, surfaces stuck ones
- This is the agent's job par excellence: scan the corpus daily, surface what's stuck, prompt the Portfolio Manager to chase. Saves time on the "all of the above" repetitive load (D8).
- Detection mechanism is locked in **D24**: unreplied JIRA comment threads only.

### D20 — TPM Confluence pages incl. data-driven Release Gates Checklist

**Statement.** Besides the weekly status (D17), the TPM produces:

1. **Release plan page** — scope, dates, team commitments per release.
2. **Cross-team dependency / risk page** — living document updated weekly.
3. **Release Gates Checklist** — currently a static Confluence checklist; needs to become a **data-driven UI in delivery-ops that writes back to JIRA**.

**Implications.**
- Release plan + dependency page are renderers over data services (D17 pattern):
  - `releaseService.plan(release)` → renderable as Confluence storage XML
  - `dependencyService.teamGraph(release)` → renderable as Confluence table
- **Release Gates Checklist is a real new feature**, not a markdown task. Out
  of scope for Phase A (AI layer). Scheduled as **Phase F** in the build:
  - Each gate (EC, CC, Commit Gate, Promotion Gate, RTM) has structured checklist items
  - Items checked off in delivery-ops UI
  - Each check writes back to JIRA (custom field, ticket comment, or both — TBD)
  - Gate completion percentage feeds into release RAG roll-up
  - Currently lives in Confluence; the rebuild canonicalises it in the tool
- This feature crosses RM + TPM personas — RMs own the gates, TPMs ensure their programs progress through them.

### TPM persona — closed

TPM is now defined enough to build. Locked decisions covering TPM:
D3 (Confluence connector), D16 (agent design, incl. `tpm-specialist`),
D17 (weekly status email), D18 (cross-team deps), D19 (4 triage flavours),
D20 (Confluence pages). Pending-response detection is locked in D24
(unreplied JIRA comment threads).

---

## Round 4 — Phase A build plan (completed 2026-05-20, commit 54bb48a) <!-- originally Round 6 — "next session" -->

Phase A is the **AI layer rebuild** — all markdown, no React code. Touches (historical checklist — completed in `54bb48a`; paths now `agent-pack/lighthouse/{identity,specialists,skills,rules}/` per D38/D44, with `.cursor/*` as generated adapters via `agent-pack/harness/`):

- `.cursor/agents/ops-assistant.md` — the orchestrator (NEW) → now `agent-pack/lighthouse/identity/ops-assistant.md`
- `.cursor/agents/specialists/team-exec-specialist.md` (NEW) → now `agent-pack/lighthouse/identity/specialists/team-exec-specialist.md`
- `.cursor/agents/specialists/tpm-specialist.md` (NEW, replaces existing `tpm-assistant.md`) → now `agent-pack/lighthouse/identity/specialists/tpm-specialist.md`
- `.cursor/agents/specialists/rm-specialist.md` (NEW, replaces existing `rm-assistant.md`) → now `agent-pack/lighthouse/identity/specialists/rm-specialist.md`
- `.cursor/agents/specialists/triage-specialist.md` (NEW) → now `agent-pack/lighthouse/identity/specialists/triage-specialist.md`
- `.cursor/agents/specialists/confluence-publisher-specialist.md` (NEW) → now `agent-pack/lighthouse/identity/specialists/confluence-publisher-specialist.md`
- `.cursor/agents/specialists/dependency-tracker-specialist.md` (NEW) → now `agent-pack/lighthouse/identity/specialists/dependency-tracker-specialist.md`
- `.cursor/skills/team-exec-status-answer/SKILL.md` (NEW — protocol from D15) → now `agent-pack/lighthouse/skills/team-exec-status-answer/SKILL.md`
- `.cursor/skills/weekly-status-email/SKILL.md` (NEW — protocol from D17) → now `agent-pack/lighthouse/skills/weekly-status-email/SKILL.md`
- `.cursor/skills/bug-triage/SKILL.md` (NEW) → now `agent-pack/lighthouse/skills/bug-triage/SKILL.md`
- `.cursor/skills/crisis-triage/SKILL.md` (NEW) → now `agent-pack/lighthouse/skills/crisis-triage/SKILL.md`
- `.cursor/skills/stale-ticket-sweep/SKILL.md` (NEW) → now `agent-pack/lighthouse/skills/stale-ticket-sweep/SKILL.md`
- `.cursor/skills/pending-response-chase/SKILL.md` (NEW) → now `agent-pack/lighthouse/skills/pending-response-chase/SKILL.md`
- `.cursor/skills/dependency-walk/SKILL.md` (NEW) → now `agent-pack/lighthouse/skills/dependency-walk/SKILL.md`
- `.cursor/skills/confluence-width-cleanup/SKILL.md` (refresh existing) → now `agent-pack/lighthouse/skills/confluence-width-cleanup/SKILL.md`
- `.cursor/rules/persona-aware-output.mdc` (NEW) → now `agent-pack/lighthouse/rules/persona-aware-output.mdc`
- `.cursor/rules/citation-first-output.mdc` (NEW per D10) → now `agent-pack/lighthouse/rules/citation-first-output.mdc`
- `.cursor/rules/product-agnostic.mdc` (NEW per D1) → now `agent-pack/lighthouse/rules/product-agnostic.mdc`
- Existing rules: confirm they're copied into the monorepo (lost when `~/ndb-status-sender/` was deleted) — builder-only rules remain in `.cursor/rules/` per AGENTS.md:88
- `~/.cursor/context/ndb-ops/audience.md` — refactor to be product-agnostic (D1) — now `agent-pack/lighthouse/context/audience.md` (`.cursor/context/` is a symlink stub)
- `.cursor/AGENTS.md` — update to point to new structure — now `agent-pack/harness/` adapters
- `AGENTS.md` (root) — update persona

**Deferred to later phases** (not Phase A):

- React Sidebar persona-awareness + product picker + role lens (Phase B)
- Embedded chat panel in delivery-ops (Phase C)
- Connectors consolidation into `shared/connectors/` (Phase D)
- Streamlit → React rewrite of release-analytics (Phase E)
- Streamlit → React rewrite of tpm-confluence-tools + Release Gates Checklist (Phase F)
- New MCP-backed pages: Capacity Planner, Bin-Packing, Story Points page, Date Mover, Say vs Do (Phase G)
- Gap features (Sprint Planner, Status Page Auto-Publisher, etc.) (Phase H)

## Round 5 — Tab visibility revision + action authorization (2026-05-19) <!-- originally Round 7 -->

D6 was revised this round (see updated text above).

### D25 — Default-landing-page is a user preference (not hard-coded)

**Statement.** Each role has a sensible default landing page (per D6(b)),
but the **specific value is stored as a user preference**, overridable per
user. A new Team Executive can change theirs from "Ops Assistant chat" to "Team Executive Exec
Dashboard" if they prefer.

**Implications.**
- Add `defaultLandingPage` field to user prefs (stored alongside
  notification prefs from D14).
- Auth context loads user's `defaultLandingPage`; redirects from `/` to it
  on first navigation per session.
- Per-role *fallback* (used if user has no explicit preference) comes from
  a `ROLE_DEFAULT_LANDING` constant on the client.

---

## Round 6 — Consolidation porting (2026-05-19) <!-- originally Round 8 -->

### D33 — Drop "Team Executive" terminology; use "team-exec" (Team Executive)

**Statement.** Across the platform, every "Team Executive" / "Team Executives" / "Team Executive" /
"Team Executive Report" reference is replaced with **team-exec** (display: "Team
Executive"). No backward-compatible aliases; the old term is dropped.

**Rationale.**

1. **D1 alignment.** The platform is product-agnostic and tenant-aware.
   Different orgs and different products use different titles for the
   same role — Team Executive (Nutanix), Director, Sr Director, GM, Head of
   Engineering, etc. Baking "Team Executive" into audience IDs, skill names, and
   report prefixes leaks Nutanix-isms into a platform that explicitly
   serves DataLens, NCM, and future products.
2. **Role > title.** What this audience actually is: *the leader the
   team rolls up to*. They consume the team-executive view because
   they're accountable for the team's delivery, regardless of org chart
   level. "Team Executive" names the role neutrally.
3. **Avoid recurrence.** The Portfolio Manager flagged this directly:
   "I hate that I said Team Executive" — the term carried implicit assumptions
   about a Nutanix-specific persona that the platform must not encode.

**Locked replacements (deterministic).**

| Old | New |
|---|---|
| audience id `vp` | `team-exec` |
| display name "Team Executive" | "Team Executive" *(display unchanged by design)* |
| `vp-specialist` | `team-exec-specialist` |
| `vp-status-answer` skill | `team-exec-status-answer` |
| `vp-release-report` skill | `team-exec-release-report` |
| `predictive-vp-analytics` skill | `predictive-team-exec-analytics` |
| `quarterly-vp-report` workflow | `quarterly-team-exec-report` |
| report file prefix `VP-` | `TeamExec-` |
| code identifiers `VpReport*`, `VpSpecialist`, etc. | `TeamExecReport*`, `TeamExecSpecialist`, etc. |

**Scope of the rename.**

- All active files in the monorepo: `agent-pack/{lighthouse,loom,harness}/`, `shared/`, `mcp/*/`, `apps/delivery-ops/` (source + docs) — at the time `.cursor/`, `shared/`, `mcp-server/` (see D44).
- User-level skills at `~/.cursor/skills/` are renamed too — they are read by the project agent and must match (now via `agent-pack/harness/{cursor,claude,codex}.json`).
- **NOT** renamed: historical reports in `reports/CrystalBall-Enhanced-Team Executive-Report-*.md` and similar (per `documentation-consistency.mdc`: "files already in `reports/`: leave them"). New reports use the `TeamExec-` prefix.
- **NOT** renamed: archived code (e.g. `crystalball-i/` tarball in `~/NDB-Ops-Tools/_archive/` per D0.4) and similar archived sub-trees — that code is on the retirement list and doesn't shape the consolidated platform's surface.

**Implications.**

- `audience.md` at `~/.cursor/context/` updates its role catalog.
- Any external doc / chat / email that previously used `vp-*` URLs
  (e.g. `/team-exec-status`) needs a redirect — handled at the route level if
  we ever published any such URL, otherwise nothing to do.
- DECISIONS.md entries D4, D9, D10–D15, D17 etc. that used "Team Executive" in
  their prose are not retroactively edited (decision text is immutable
  for audit trail); when those decisions are *applied*, the new term
  is what surfaces.

### D30 — Date mover requires a reason, audited to Confluence

**Statement.** When an authorised user moves a release gate date (Code
Complete, Commit Gate, Promotion Gate — `customfield_11067 / 35863 /
35864` on FEAT / X-FEAT / Capability tickets) through the consolidated
app, the app MUST:

1. Require a free-text **reason** before the mutation is sent to JIRA.
   The form rejects empty / whitespace-only reasons.
2. Apply the JIRA field update.
3. Append a structured row to a Confluence audit page in the same
   request lifecycle. The row carries: timestamp, actor (display name +
   ldap), ticket key, field, old → new value, reason.
4. If the Confluence write fails, the JIRA mutation MUST be rolled
   back (or a follow-up retry queued) — the audit trail is not optional.

**Authorisation.** RM and TPM roles can move dates. Other roles (Team Executive,
IC, etc.) see history but the move action is hidden / 403'd.

**Scope locked now.**
- Fields in scope: Code Complete (`customfield_11067`), Commit Gate
  (`customfield_35863`), Promotion Gate (`customfield_35864`). Other
  fields the legacy app tracked (Test plan, FS/DS, `customfield_45660`)
  remain *view-only* in the new app unless re-promoted later.
- Audit-trail medium: **Confluence**, not a JIRA ticket comment, not a
  JIRA custom field. JIRA's per-field changelog continues to exist for
  raw before/after; Confluence is the *human-readable narrative log*.

**Deferred to port time.**
- Exact Confluence target — dedicated "Date Change Log" page per
  release vs. section appended to the existing release status page vs.
  shared per-product log — will be settled when implementation lands
  against the actual execution page format (Portfolio Manager will
  point at the page in chat at that time).
- Whether the same audit also fires for moves made directly in JIRA
  (outside this app) is a future question; first cut is "only moves
  through our app".

**Why this matters.** Today the reason for a date slip lives in
people's heads or in random chat threads. The release goes from "we
slipped by 2 weeks" to "we slipped by 2 weeks because vendor X missed
delivery and we redirected a sprint to security CVE-2026-1234" only
when the right human is awake. Capturing the reason inline makes the
delivery narrative reconstructable from the artifact itself, which is
exactly the workflow product this platform is building toward.

**Implications for the port (capability #10 in `docs/architecture/CONSOLIDATION.md` — at the time bare `CONSOLIDATION.md`).**
- `dateMoverService.ts` takes `{ ticketKey, fieldId, newValue, reason,
  actor }` and orchestrates JIRA + Confluence in one atomic-ish step.
- The Confluence connector (`shared/connectors/confluenceConnector.ts`)
  is now a hard dependency of #10 — it can no longer be deferred to
  "port #12 only". It must land before or alongside #10.
- The legacy `ndb-date-mover/backend/ai_summarizer.py` (344 LOC) is
  retained as a port: it can pre-fill / suggest the reason from
  surrounding context (recent status updates, comments, etc.), but the
  user still has to confirm or override.

---

### D34 — productService is the only source of `projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar`

**Decision:** Every D1-shaped input the new TypeScript services demand
(`projectKey`, `labelPrefix`, `productPrefix` / `releasePrefix`,
`sprintCalendar`) is resolved exclusively through `productService` reading
`teamBoardConfig.json`. No service may accept these as untyped strings from
a route handler that hardcodes them; the route must resolve via
`getProductService().getXxx(productId)` and pass the result through.

**Defaults (when a product config omits a field):**
- `labelPrefix` → `product.id` (lowercase, e.g. `ndb`)
- `releasePrefix` → `${product.name}-` (e.g. `NDB-`, `DataLens-`)
- `sprintCalendar` → **no default; throws.** Sprint cadence varies per
  team and a silent fallback would corrupt every sprint-derived metric.

**Why this came up:** I built a clean D1-shaped pipeline (`payloadJqlService`,
`releaseDatasetService`, `releaseClassificationService`, `sprintsService`,
`releaseInsightsService`) where every service requires these inputs, but no
production caller was supplying them. The contract existed on paper, not in
code. This decision closes the API+config side of that gap. Wiring at every
call site remains an open follow-up (see D35).

**Verified by** `shared/scripts/smoke-product-service-d1.mjs` — productService
supplies all four knobs for NDB end-to-end through `buildEngineeringPayloadJql`,
`buildReleasePayloadJql`, `getWishlistQuery`, `buildAllTicketsJql`,
`classifyRelease`, `enumerateSprints`.

---

### D36 — "Payload" splits into Engineering Payload and Release Payload

**Decision:** There are two distinct payload concepts. They are first-class,
named separately, and queried by separate functions. Neither replaces the
other.

**Engineering Payload** — the 5-bucket union scoped to a single
engineering JIRA project (e.g. `project = ERA AND (5 buckets)` for NDB).
This is what the legacy chatbot computed and what current completion-%
numbers everyone trusts are derived from. Audience: EM, IC, sprint
burndown, dev velocity. Function: `buildEngineeringPayloadJql`.

**Release Payload** — the 5-bucket union with **no project filter**.
Captures every ticket carrying the release fixVersion regardless of which
contributing team's project it lives in (ERA dev work + TECHPUBS docs +
FEAT capability + PM intake + anything else). Audience: TPM, RM, Team
Exec, "are we actually shipping?" dashboards. Function:
`buildReleasePayloadJql`. **NEW concept — did not exist in legacy.**

**Why the split exists:** NDB is a product / portfolio (D5), not a single
team. The NDB engineering team uses ERA; tech pubs use TECHPUBS; PM uses
PM; feature intake uses FEAT. All those teams routinely set
`fixVersion = NDB-2.11` on their own tickets when contributing to the
release. The legacy code's `project = ERA AND ...` wrapper silently
dropped non-ERA contributors from the count. That was fine for an
"engineering view" but wrong as "the release payload."

**Pollution guard:** None today. We trust `fixVersion`. If an unrelated
project mis-tags `NDB-2.11`, that's surfaced as a JIRA hygiene issue at
the data-quality layer, not silently filtered out by the query. Revisit
if pollution becomes a real problem.

**Migration impact:**
- `buildPayloadJql` renamed to `buildEngineeringPayloadJql`. The only
  callers were `shared/scripts/smoke-product-service-d1.mjs` and the
  re-export in `shared/src/index.ts`; both updated atomically.
- **2026-06-13 update:** `releaseDatasetService.fetchReleaseData` now
  **defaults to Release Payload** (no project scope). Pass `projectKey`
  to `fetchBucket` options to get the Engineering Payload. `syncReleaseDataset`
  no longer passes `projectKey` to the bucket fetches (only uses it for the
  cache key and the `getProjectVersions` call for Group 3). Existing reports
  and routes that haven't yet been wired to `fetchReleaseData` are unaffected.
- **5-bucket → 6-bucket:** `epics_of_projects` (Bucket 1B) added to both
  `payloadJqlService.PAYLOAD_BUCKET_KEYS` and the fetch plan. This closes
  the gap where Epics under Feature/Initiative roots were missing from the
  flat dump, causing `Portfolio Parent Key` lookups to return sparse results.
- **Group 2 (moved-out) and Group 3 (long-term funded)** are now fetched
  alongside Group 1 in every sync. Their tickets appear in the flat cache
  with distinct `Components` tags (`moved_out`, `long_term_projects`, etc.).
  `payloadJqlService` exports builders for all three groups.
- All existing reports and routes continue to show the same numbers they
  did before. The Release Payload metrics will be labeled explicitly when
  the first dashboard consumer lands.

**Verified by** the smoke test's new assertions: `buildEngineeringPayloadJql`
starts with `project = ERA AND`; `buildReleasePayloadJql` does NOT contain
`project = ` but does anchor by `fixVersion = NDB-2.11`.

---

### D37 — Bin-packing app ships as a static mount, not a React port

**Decision:** The legacy `ndb-projects-bin-packing/` standalone JS app
(7,000 LOC across HTML/JS/CSS, including an 800-LOC bin-packing algorithm
with resource pools, dev-blocker dependencies, and 3-tier display) is
brought into the monorepo as a static asset folder at
`apps/bin-packing/`, served by the existing delivery-ops Express server
at the URL prefix `/bin-packing/*`. A sidebar entry in the delivery-ops
React client provides same-tab navigation plus a `↗` new-tab
affordance.

**What this is NOT:** A React rewrite. The algorithm core was not
extracted to `shared/services/binPackingService.ts`. The HTML pages
(`index.html`, `upload.html`, `dependencies.html`, `bottom-up.html`,
`allocation.html`) are still vanilla DOM + ES modules in the browser.
The existing MCP tool `bin_pack_projects` remains a simplified
First-Fit-Decreasing algorithm and does NOT yet match the legacy app's
behavior (no resource pools, no dependency awareness).

**Why this shape:** User asked for "urgent + port" with "running today"
+ "CSV upload only" (no JIRA wiring). The legacy app is mature, the
algorithm has years of tuning, the CSV-driven flow is the actual
workflow. A React port is days of work that produces no functional
improvement; the static mount delivers exactly what the user uses today
inside the new monorepo, with one navigation click instead of a separate
deployment.

**Trade-offs accepted:**
- Two visual styles — bin-packing app has its own design language,
  delivery-ops has another. The sidebar entry **opens the app in a new
  browser tab** (target=_blank) so the two UIs never have to share a
  viewport. Tried in-place navigation first; user-tested poorly because
  in dev the React server (8888 at the time; now 8899) and backend (6001 at the time; now 8001) are different ports
  and CRA's string-proxy doesn't forward HTML requests. New tab sidesteps
  the dev/prod port asymmetry entirely.
- The sidebar link's URL is computed dynamically: in dev (port 8888 at the time; now 8899 React
  server) it points at `${hostname}:${REACT_APP_BACKEND_PORT || 6001}/bin-packing/` (now `|| 8001`);
  in prod (same origin) it's a relative `/bin-packing/`. Helper
  `getBinPackingUrl()` in `Sidebar.js`. No hardcoded localhost per
  `no-localhost.mdc` — hostname read from `window.location`.
- No auth on `/bin-packing/*` — matches legacy behavior (was on internal
  port 3847, no auth). Revisit when delivery-ops gets exposed beyond
  internal network.
- MCP tool drift — `bin_pack_projects` does NOT call the real algorithm;
  it's a simpler FFD. Anyone using MCP for capacity planning gets
  different (worse) output than the web app. Acceptable for now because
  the web app is the canonical surface.

**Migration path when a real port is needed:**
1. Extract `js/bin-packing.js` + `js/ranking.js` + `js/sizing.js` +
   `js/resource-groups.js` (~1,500 LOC) into
   `shared/services/binPackingService.ts` with full types and tests.
2. Rewrite the MCP tool to call the real service.
3. Build a React surface in `apps/delivery-ops/client/src/components/BinPacking/`.
4. Keep the static mount available behind a feature flag during
   migration; cut over when the React surface reaches parity.
5. Decommission `apps/bin-packing/` once the React surface is the only
   consumer.

**Verified by:** server route mount at `apps/delivery-ops/server/index.js`
serving from `path.join(__dirname, '..', '..', 'bin-packing')`; sidebar
entry in `Sidebar.js` rendering a native `<a>` (not react-router `<Link>`)
because the target is outside the React app boundary.

---

### D38 — Agent pack is portable; Cursor is one adapter

**Statement.** Identity, skills, workflows, constitutional rules, and
the memory schema live in `agent-pack/`. That pack is the source of
truth for every runtime. Cursor (`.cursor/` symlinks), the delivery-ops
web agent, MCP, and any future host are **adapters**. The product must
be liftable to another agent host without rewriting SOPs.

**Implications.**
- Never add a new skill, identity, or workflow only under `.cursor/` — canonical packs are `agent-pack/lighthouse/` (product), `agent-pack/loom/` (builder), and `agent-pack/harness/` (adapter registry) per D44; `.cursor/{agents,skills,workflows}` are generated symlinks via `agent-pack/harness/`
- Any host loads the pack via `loadAgentPack()` in `@portfolio-delivery-ops/shared` (or `AGENT_PACK_ROOT` — pass `lighthouse` vs `loom` tenancy)
- Tools stay MCP + Layer 3 services — already host-agnostic
- Builder-only Cursor rules (`minimal-architecture`, API/page doc gates, Gerrit push, `weave.mdc`/`one-shot.mdc`) stay in `.cursor/rules/` and `agent-pack/loom/rules/` and do **not** ship with a lifted product agent
- A new host = a new file under `agent-pack/adapters/`, not a fork of skills
- Capability type (`deterministic` / `generative` / `agent` / `agentic`) and tool class (`read` / `draft` / `mutate`) are declared in `agent-pack/{lighthouse,loom}/manifest.json` (umbrella `agent-pack/manifest.json` at the time of D38)

**What this is NOT.** Replacing Cursor as a builder. Developers may
still edit markdown in the IDE. The IDE is not allowed to be the only
place those files can run.

---

### D39 — Web chat is an agent runtime, not a mailbox

**Statement.** `POST /api/ai/chat` must run `shared/agentRuntime`
(`runAgentTurn`): load the portable pack (D38), perceive from the
release snapshot, then loop tools until a final answer. Wave 1 shipped
read-only tools; Wave 4 (D42) runs `draft` and pauses `mutate` in HITL.
Stuffing the snapshot into a system prompt and calling
`chatCompletion` once is not the product.

**Implications.**
- Exec-summary and release-briefing stay one-shot `chatCompletion`
  (transcript + computed health). Do not add chat SOPs to `naiService`
- Wave 1 tools are `toolClass === 'read'` only. Wave 4 (D42) runs
  `draft` and pauses `mutate` in HITL; D26 names who may execute after
  approval. The runtime still records `blocked_d26` until that gate is coded.
- Response keeps `reply` / `scope` / `snapshotMeta` and adds `trace`
  + `runtime: "agent"`
- `nlpQueryService` (D4) remains unbuilt; the tool loop is the planner

**What this is NOT.** The execution gate itself. Who may approve a
mutate is D26. The inbox is D42.

---

### D40 — One JIRA connector; Data Center PAT Bearer only

**Statement.** MCP and Express call `shared/connectors/jiraConnector`.
There is no MCP-private JIRA client. Authentication is **JIRA Data
Center Personal Access Token** sent as `Authorization: Bearer <pat>`.
Not Cloud email+API-token Basic auth, not OAuth, not `cloudId`.

**Implications.**
- `mcp/lighthouse` and `mcp/loom` tools import `JiraConnector` from `@portfolio-delivery-ops/shared` (at the time singular `mcp-server` per D44)
- Express CJS hosts use `server/utils/jiraClient.js` (`getJira`,
  `searchPages`) onto the same connector. `jiraService.js` is
  risk-indicator UI only — no axios, no Bearer headers
- `move_jira_dates` is a thin adapter over `DateMoverService` (D30) —
  same mandatory reason + Confluence audit as
  `POST /api/date-mover/move-gate-date`
- `Env.jiraPat` is always a Data Center PAT, whether it came from
  process env (MCP / scheduler) or the user's Bearer header (web)

**What this is NOT.** Changing how users log into JIRA Cloud. This
deployment is Data Center.

---

### D41 — Domain derives live in shared, not in pages or fat routes

**Statement.** Pages, hooks, and Express routes fetch and render.
`shared/` owns derive / aggregate so MCP, web chat, and Express call
the same functions. Wave 3 lifts:

| Capability | Shared home | App leftover |
|---|---|---|
| Exec-summary signals (`deriveSignals`) | `shared/src/domain/execSummarySignals.cjs` | CJS shim in `server/utils/execSummarySignals.js` |
| Exec-summary analytics | `shared/src/domain/execSummaryAnalytics.cjs` | Route injects `gateDates` + `formatDate` |
| Release intelligence buckets | `shared/src/services/releaseIntelligence.ts` | App service keeps JIRA fetch + existing JQL |
| Sprint health rates | `shared/src/services/sprintMetrics.ts` (+ `.cjs`) | `sprintService` keeps live JIRA I/O |
| Bundle-first page derives | `shared/src/domain/bundleDerive.js` | CRA adapter copy in `client/.../bundleUtils.js` |

**Implications.**
- No new LLM. No JQL edits. Auth stays Data Center PAT Bearer (D40)
- Shared must not import app JSON (`releaseVersionsEmailConfig`);
  callers inject gate dates
- CRA cannot import `@portfolio-delivery-ops/shared` without pulling
  Node connectors — keep a same-export client copy, smoke-checked

**What this is NOT.** The JIRA HTTP consolidation (D40). Write-back
to JIRA (D26).

---

### D42 — Open the door safely: memory, provenance, HITL (Wave 4)

**Statement.** Web chat persists session/user/org memory (pack schema),
writes an append-only provenance row per turn, and pauses `mutate`
tools in a HITL inbox. Who may execute after approval is **D26**
(locked 2026-10-05). Until the role gate is coded, Approve still
records `blocked_d26` and does not call `execute()`.

**Implications.**
- Memory is JSON files under `AGENT_RUNTIME_DIR` (default
  `.cache/agent-runtime`). Not a vector store
- Provenance logs `{tools, dataScopes, replySha256, unknownKeysInReply,
  mode}` — citations stay in the reply; unknown keys are recorded, not
  silently rewritten
- `remember_correction` is `draft` (auto persist preference)
- Execute only when the caller matches the D26 matrix

**What this is NOT.** The role gate implementation. Settling the matrix
is D26. Model routing (router vs reasoner). Unattended workflow engine.

---

### D43 — Multi-team registry after the app stabilized

**Statement.** The 2026-05-20 NDB-only freeze (`docs/technical/ARCHITECTURE_TARGET.md` v2 — at the time bare `ARCHITECTURE_TARGET.md`: `teamBoardConfig.json` has one entry; ProductService never resolves anything but NDB) is **lifted**. The app is stable enough to onboard other teams
(Prism-Infra, MSP, future) through Admin. Each team is one object in
`teamBoardConfig.json`. NDB stays the default tenant (`defaultTeamId`).

**Implications.**
- Admin Save must persist the new team to `teamBoardConfig.json` on the
  running server’s disk — not only into the browser’s Team dropdown
- Version lists, Project Status, and live JIRA fetches use that team’s
  `baseFilter` / `projectKey`. No silent fallback to NDB
- ProductService already reloads when the file’s mtime changes
- Do not restore the file to an NDB-only template after a successful save

**What this is NOT.** Full SaaS multi-tenancy (still D5). Re-adding the
old DataLens/NCM blocks unless those teams are onboarded again through Admin.

> **Out-of-sequence IDs (2026-10-05):** `D24` and `D26` were decided after `D43` (Round 6) and appended here out of numeric order for audit continuity. They are retained in place; see also `D19 → D24` (pending-response) and `D42 → D26` (HITL authorization). Round 6 was originally "Round 8" before the 2026-11-19 resequencing.

---

### D24 — Pending-response detection is unreplied JIRA comments — *out of numeric order, decided 2026-10-05; see D19*

**Statement.** A dependency or deferral ask is stuck when a JIRA comment
that requests a response has no reply comment. Labels, workflow status,
custom fields, Confluence tasks, and Slack are not detection signals.
Locked 2026-10-05.

**Implications.**
- `pendingResponseService` and `pending-response-chase` scan JIRA comment
  threads only
- Default stale threshold stays 5 days with no reply
- The chase is a JIRA comment on the same ticket (chase channel matches
  the ask channel)
- Confidence is high when the unreplied comment is found; there is no
  second "inferred" signal

**What this is NOT.** A `needs-response` label, a Pending Response status,
a Response Due Date field, Confluence checklists, or Slack acks.

---

### D26 — Action-level authorization — *out of numeric order, decided 2026-10-05; see D42*

**Statement.** Tab visibility is not the security boundary (D6). After
HITL approval, a mutate executes only for a role that owns that action.
Portfolio Manager may approve every mutate. Team Executive and Director
are read + draft only. Locked 2026-10-05.

| Action | Who may execute |
|---|---|
| Cascade rename, gate-date move | RM, Portfolio Manager |
| Bulk triage, pending-response chase comment | TPM, Portfolio Manager |
| Admin config | Admin, Portfolio Manager |
| Any other mutate | Portfolio Manager |

Team Executive and Director never execute a mutate.

**Implications.**
- Chat may propose a write for any signed-in user
- Approve calls `execute()` only when the approver's role is in the row
- The runtime still records `blocked_d26` until this table is coded

**What this is NOT.** Hiding tabs by role. A blanket "any approver can
write." Lifting the code block in this decision — that is a follow-on
change.

---

## Round 7 — Lighthouse / Loom tenancy + package scope (2026-11-18) <!-- originally Round 9 -->

The late-2026 codebase split into **Lighthouse** (product) and **Loom** (builder)
landed in code first (`ce2cbad`, `e2d1441`, `ab01097`, `b86b241`, …) without a
decision entry. `ARCHITECTURE.md` was updated to describe the split; this round
catches `DECISIONS.md` up. No new architecture is invented — these entries
describe what exists on `weave/delivery-ops-all-phases-20261118`.

### D44 — Lighthouse vs Loom tenancy — product and builder split

**Statement.** The repo has two tenancies — **Lighthouse** (product: delivery-ops)
and **Loom** (builder: dev tooling) — plus **shared** code they both consume.

* **Lighthouse** owns the product surface:
  `apps/delivery-ops/` (React on `:8899` + Express on `:8001`),
  `mcp/lighthouse/` (product MCP server, bin `lighthouse-mcp`, 2
  lighthouse-only tools — `build_jql`, `team_overall_report` — plus 8 shared
  tools from `mcp/shared/`), `agent-pack/lighthouse/` (orchestrator
  `ops-assistant`, 7 specialists, 19 skills, domain `context/`, production
  `prompts/`, product `rules/`, `workflows/`, `memory/schema.json`),
  and `scripts/lighthouse/` (see D46).
* **Loom** owns the builder surface:
  `mcp/loom/` (builder MCP server, bin `loom-mcp`, 8 shared tools only),
  `agent-pack/loom/` (orchestrator `loom`, 3 builder specialists —
  `frontend-dev`, `backend-dev`, `connector-dev` — 5 skills incl. `weave`,
  builder `rules/` incl. `weave.mdc`/`one-shot.mdc`, `memory/schema.json`
  independent of Lighthouse), `scripts/loom/` (see D46),
  and the harness adapters in `agent-pack/harness/` (`mcp.json` now
  registers both `mcp-lighthouse` and `mcp-loom` on distinct bins).
* **Shared** (no tenancy prefix):
  `shared/` (`@portfolio-delivery-ops/shared` — connectors, services,
  `agentPack`, `agentRuntime`, domain derives), `mcp/shared/`
  (`@portfolio-delivery-ops/mcp-shared` — 8 deduped tools + `config/env`
  + `resources/ndbGlossary` — imported by both MCP servers, not copied),
  `apps/bin-packing/` (static-mounted, `@portfolio-delivery-ops/bin-packing`),
  `crystalball-i/` archived to `~/NDB-Ops-Tools/_archive/` per D0.4 (no active path), `_archive/`, `docs/`, and `scripts/open-pr.sh`.

**Implications.**
- `mcp-server/` is gone (replaced by `mcp/lighthouse`, `mcp/loom`, `mcp/shared`). Former single-server references in `AGENTS.md` and `ARCHITECTURE.md` were stale until the 2026-11-19 editorial pass; read them as `mcp/lighthouse|loom|shared` and `mcp/*/src/tools/` respectively.
- A new MCP tool that is product-facing (JQL, status, forecast, capacity,
  triage, publishing) is registered in `mcp/shared/tools/` and wired into
  **both** servers from `mcp/{lighthouse,loom}/src/index.ts` when
  appropriate; a lighthouse-only product tool lives in
  `mcp/lighthouse/src/tools/` (`buildJql`, `teamOverallReport` today).
- A new skill/rule/prompt/specialist that shapes product answers or
  product pages lives in `agent-pack/lighthouse/`; a skill/rule that
  shapes how we *build* the product (weave, review, exec, deploy,
  csv-import) lives in `agent-pack/loom/`. Do not cross-mount.
- `shared/` never imports from `mcp/` or `agent-pack/`; it is the
  dependency sink (D41, D40).
- `mcp/shared/tools/` is the single source for deduped tools — do not
  re-fork a tool into a tenancy-local copy to "customise" it.

**What this is NOT.**
- A micro-repo split. One git repo, one `workspaces: [apps/*, shared, mcp/*]`
  graph. Lighthouse and Loom share the same commit history and CI.
- A runtime isolation boundary. Both MCP servers can run in the same host
  today; the split is organisational, not a deployment requirement.

### D45 — npm scope is `@portfolio-delivery-ops`; app package still `ndb-status-sender`

**Statement.** The monorepo's published scope is
`@portfolio-delivery-ops`. Packages that have been renamed already use it;
the delivery-ops app package has not.

**What's done.**

| Package | Scope status |
|---|---|
| `shared/` | `@portfolio-delivery-ops/shared` |
| `mcp/shared/` | `@portfolio-delivery-ops/mcp-shared` |
| `mcp/lighthouse/` | `@portfolio-delivery-ops/mcp-lighthouse` (bin `lighthouse-mcp`) |
| `mcp/loom/` | `@portfolio-delivery-ops/mcp-loom` (bin `loom-mcp`) |
| `apps/bin-packing/` | `@portfolio-delivery-ops/bin-packing` |
| `apps/delivery-ops/server/` | `@portfolio-delivery-ops/shared` consumer (`*` dep) |
| `package.json:workspaces` | `mcp/*` (was `mcp-server`) |

**What's still `ndb-*` (intentionally deferred with D2).**

| Location | Current name | Why not renamed yet |
|---|---|---|
| `package.json:1` (root) | `ndb-delivery-ops` | Tracks D2 filesystem rename `~/NDB-Ops-Tools/ndb-delivery-ops/` → `portfolio-delivery-ops` |
| `apps/delivery-ops/package.json:2` | `ndb-status-sender` | App package + `client/package.json` `ndb-status-sender-client` + `server/package.json` `ndb-status-sender-server` |
| Git remote + GH repo name | `ndb-delivery-ops` | Same D2 deferral |

**Implications.**
- New workspaces MUST use `@portfolio-delivery-ops/<name>` (enforced by
  `scripts/lighthouse/checks/check-product-agnostic.js` + convention). Do
  not create a new `ndb-*` package.
- `mcp:build` (`package.json:18`) builds `@portfolio-delivery-ops/shared`
  then both MCP servers — the old `mcp-server` build target is gone.
- Do not bulk-rename `ndb-status-sender` to `@portfolio-delivery-ops/delivery-ops`
  outside the D2 rename session — it touches `client/package.json:proxy`,
  deploy scripts, and the GH repo simultaneously.

**What this is NOT.** A decision to keep `ndb-status-sender` forever. It is
a waypoint: the scope migration is mid-flight and intentionally pauses at
the D2 boundary.

**Deferred to.** Dedicated D2 rename session (filesystem + root `package.json`
+ app `package.json` + GH repo) — same session that retires
`~/NDB-Ops-Tools/ndb-delivery-ops` on disk.

### D46 — Script tenancy follows the tenancy it serves

**Statement.** `scripts/` split in `ce2cbad` to mirror the Lighthouse/Loom
tenancy. A script lives where its consumer lives; top-level `scripts/`
no longer exists (except `open-pr.sh`, which is repo-wide).

| Tenancy | Scripts | Purpose |
|---|---|---|
| `scripts/lighthouse/checks/` | `check-no-localhost.js`, `check-product-agnostic.js` | Product guardrails; `npm run check` runs both |
| `scripts/lighthouse/docs/` | `docs-build.js`, `docs-verify.sh` | Product docs hub + stale-path gate |
| `scripts/lighthouse/jira/` | `fetch-field-history.js`, `seed-feature-components.js` | Product JIRA data maintenance |
| `scripts/lighthouse/reports/` | `generate-past-release-report.mjs`, `nai-capability-summary.mjs` | Product report generation |
| `scripts/loom/checks/` | `check-mcp-bins-unique.js` | Builder guardrail: `lighthouse-mcp` ≠ `loom-mcp` |
| `scripts/loom/archive/` | `archive-decommissioned-projects.sh` | Builder archive hygiene |
| `scripts/loom/jira/` | `fetch-jch-tickets.sh` | Builder JIRA sweep |
| `scripts/` (root) | `open-pr.sh` | Repo-wide; stays put |

**Implications.**
- `npm run check` runs `check:no-localhost` + `check:product-agnostic`
  (Lighthouse) + `check:mcp` + `check:compile` + `check:api-data` (Loom) — see `package.json:14-21`.
- A new product check/doc/jira/report script goes in
  `scripts/lighthouse/<area>/`; a new builder/archive/check script goes
  in `scripts/loom/<area>/`. Do not recreate a top-level `scripts/`
  folder for tenanted code.
- `docs-verify.sh` path is now `scripts/lighthouse/docs/docs-verify.sh`
  — the only verified path; `scripts/docs-verify.sh` and
  `scripts/lighthouse/docs-verify.sh` are stale per `ce2cbad`.

**What this is NOT.** A ban on repo-wide scripts. `open-pr.sh` remains at
`scripts/open-pr.sh` because it serves both tenancies equally.

---

## Round 8 — Intent control plane + verification (2026-12-14)

### D47 — A harness-independent control plane prepares every non-trivial request

**Statement.** Before an agent executes, a shared control plane turns the
user's request into a Goal Contract, selects the minimum relevant context, and
selects the verification plan. This is a shared runtime capability, not a
Cursor prompt and not a second user-facing chatbot.

**What's done.**

| Piece | Location | Responsibility |
|---|---|---|
| Intake | `shared/src/agentRuntime/controlPlane/intake.ts` | One material question per round; raw input + structured answers; outcome/scope/non-goals/constraints/acceptance criteria |
| Context router | `controlPlane/contextRouter.ts` | Loom vs Lighthouse selection by intent, keywords, changed files, and token budget |
| Catalog | `controlPlane/catalog.ts` | Build routable artifacts from pack manifests; skill bodies are summaries, full SOPs load on demand |
| Verification planner | `controlPlane/verificationPlanner.ts` | Pick focused tests, pre-check-in smoke, and pre-production system/regression commands |
| Verification runner | `controlPlane/verificationRunner.ts` | Execute the selected stage; fail closed on missing test targets, unsafe paths, empty required stages, or command failure |
| Goal card renderer | `controlPlane/goalCard.ts` | Emit the Loom Goal KPI Card shape from the runtime contract |
| Composition | `controlPlane/index.ts` | `prepareExecution`, `prepareExecutionFromPacks`, `renderGoalKpiCard`, `runVerificationPlan` |

- `runAgentTurn` loads the prepared primary pack unless `AGENT_PACK_ROOT` is
  explicitly set; selected skills/specialists are enforced by `createPackTools`.
- Web chat is wired end-to-end: `useChat` keeps clarification state and sends
  cumulative `clarificationAnswers` + `clarificationDraft`; `/api/ai/chat` and
  `chatService` merge the answers into the contract and re-resolve snapshot
  scope. `clarificationDraft.sourceMessage` preserves the original request so
  the next round does not mistake enriched answer text for raw input.
- Clarification predicates use raw input + structured answers. Enriched text is
  for the resulting contract only. Deploy requires both target and artifact;
  work-type options are validated as Question / Code change / Documentation
  change / Production operation.

**Implications.**
- Hosts call `prepareExecution` or `prepareExecutionFromPacks`; they do not
  invent their own context-loading or clarification protocol.
- `alwaysApply` is a Cursor/host concern. Runtime selection uses manifest
  `routing` metadata and the request contract.
- The control plane is not an LLM planner. It is deterministic, testable, and
  replaceable by a future planner only if it preserves the same contract.

**What this is NOT.** A new user-facing agent, a second chatbot, or permission
to load the whole pack because it is convenient.

### D48 — Rules and context are split by intent, with shared invariants canonicalized

**Statement.** Loom owns builder practice, Lighthouse owns product reasoning and
output policy, and shared invariants have one canonical source. File size alone
is not a reason to split or merge; intent, consumer, trigger, owner, and loading
mode are.

**What's done.**

- `agent-pack/shared/rules/` holds canonical `no-hardcoding`, `no-localhost`,
  `no-defensive-statements`, `confluence-cleanup-clarification`,
  `react-useeffect-infinite-loop-prevention`, and `product-agnostic`.
  Lighthouse/Loom paths are symlinks to those files.
- `program-management-pov` moved from an always-on rule to
  `agent-pack/lighthouse/context/domain/program-management-pov.md` with routing
  metadata. It remains one coherent document.
- `tpm-phase-fetch` replaces four duplicated phase SOPs. The public IDs
  `tpm-execution`, `tpm-at-release`, `tpm-post-release`, and `tpm-overall`
  remain manifest aliases, so schedules, routes, and saved configs keep working.
- The deprecated umbrella `agent-pack/manifest.json` is now a thin `extends`
  pointer to Lighthouse, not a second registry.
- `csv-to-binpacking` is registered. `read_skill` returns explicit chunks with
  `offset`, `limit`, `totalChars`, `truncated`, and `nextOffset`.
- Lighthouse `alwaysApply` content fell from 60,327 to 16,444 bytes;
  `weave.md` fell from 71,689 to 12,447 bytes. Frozen Weave learnings moved to
  `docs/ai-audit/weave-learnings-archive-2026-11.md`.

**Implications.**
- A new rule/skill declares its intent, consumer, trigger, owner, and loading
  mode. Every `alwaysApply` rule needs a written global justification.
- Do not create one file per heading or merge unrelated intents for a metric.
  Keep coherent content together; split only when consumers or triggers differ.
- Public skill IDs used by schedules, routes, or tests require an alias or a
  compatibility path before renaming.

**What this is NOT.** A file-count target or permission to delete product
knowledge because it is long.

### D49 — Verification is executable, risk-tiered, and fail-closed

**Statement.** Test-first is the default for code and docs changes. Focused
smoke runs before every check-in; system/regression gates run before production
or merge. A planned command is not evidence — the runner must execute it and
return `ok: true`.

**What's done.**

- `planVerification()` maps changed files to focused test files, pre-check-in
  commands, and pre-production commands. It covers `shared/`, `apps/*`,
  `agent-pack/`, `mcp/*`, `scripts/*`, and docs.
- `runVerificationPlan()` executes the selected stage and blocks when:
  - a code change has no safe, runnable test target (`missingTestTarget`);
  - a required stage has no commands (`requiresPreCheckIn` /
    `requiresPreProduction`);
  - any command exits non-zero.
- Paths are validated before entering shell commands; unsafe paths are rejected.
- MCP changes get workspace typecheck/build commands; script changes get syntax
  checks plus the compile/check pipeline; docs get `docs-verify` and
  `docs-build`.
- Read-only `answer`, `release`, and `triage` intents do not require code tests.

**Implications.**
- `runVerificationPlan(plan, { stage: 'pre-check-in' })` is required before
  check-in; `stage: 'pre-production'` is required before merge/production.
- `ok: false` blocks delivery. Callers must recalculate the plan after the
  actual diff exists and pass `changedFiles` + `availableTests`.
- `check:api-data` still requires a live server on `8001`; it is not part of the
  offline focused gate.

**What this is NOT.** Proof that a test was written first. Red → green evidence
is still recorded by the implementing agent; the runner proves the selected
commands executed and passed.

---

## Round 9 — Past Releases on /release-quality (2026-12-14)

### D50 — Past Releases lives on /release-quality with period-filtered ERA versions

**Statement.** The exec-facing "releases in last two years and what actually shipped" question is served by a dedicated **Past Releases** section on `/release-quality` (canonical; aliases `/quality-loop` redirect). The section reuses Release Loop's period semantics (Overall / month / quarter / year / date) and the existing ERA project version source. It fetches live JIRA versions once per period change via the single `JiraConnector` and derives the displayed releases from that list, not from a hard-coded release table.

**What's done.**

| Piece | Location | Responsibility |
|---|---|---|
| Service | `apps/delivery-ops/server/services/pastReleasesService.js` | `getPastReleases({token,period,value,teamId})` — `listFixVersionsForTeam(team,jira,{includeReleased:true})` one call, `effectiveReleaseDate` (JIRA `releaseDate` \|\| gate solid GA from `releaseVersionsEmailConfig.json`), window filter via `qualityLoopPeriod.resolvePeriodWindow`, released-flag gate for "actually shipped", then batched `searchAll(buildPastReleasesJql(ver,team), fields)` with `fixVersion="VER" AND issuetype in (Feature,Initiative) AND status!=Cancelled AND <porExclude>` |
| Route | `apps/delivery-ops/server/routes/pastReleases.js` | Thin `GET /api/past-releases?period=&value=&teamId=&productId=` via `validateJiraTokenMiddleware` + `apiLimiter`; no new connector, no mutation |
| Hook | `apps/delivery-ops/client/src/hooks/usePastReleases.js` | `prPeriod/prValue` query params (isolated from QualityLoop's `period/value`), `authenticatedGet('/api/past-releases')`, abort-safe, 300ms-debounced via route remount |
| Component | `apps/delivery-ops/client/src/components/QualityLoop/PastReleasesSection.jsx` | Per-release card with `GateStrip` (team gate dates from `releaseGateDates`), then two SOS-pattern sections: **PM Asks** (Feature) and **Engineering Initiatives** (Initiative). Columns: JIRA ticket (linked), Summary, Assignee, Test Lead + QA Contact, Gate Dates (item CC/CG/PG + release gates). Own pills/picker reusing `getPeriodPills()` |
| Page | `apps/delivery-ops/client/src/components/QualityLoop/QualityLoopPage.js` | Mounts `PastReleasesSection` beneath `SvpPulseSection`; owns no JIRA fetch itself — one feature, one place |

**Decision details.**

- **Release source is ERA, resolved via team config.** `ERA` is not hard-coded in shared logic; `team.projectKey` from `teamBoardConfig.json` (NDB → ERA) supplies `getProjectVersions` target. This preserves D1 product-agnostic.
- **Date filter reuses QualityLoop's FY calendar.** Period windows come from `qualityLoopPeriod` (Nutanix FY Aug–Jul). A version belongs to the window iff its `effectiveDate` (JIRA `releaseDate` \|\| latest solid GA from `releaseGateDates`) lies in `[window.start, window.end]`. Undated/placeholder versions (`master`, `Era Future` with null effective date) are excluded.
- **Shipped means `released:true` in JIRA.** The service filters `released!==true` out of Past Releases. `releaseDate` alone is not sufficient — this corrects stale-bundle counts and matches the live ERA audit (NDB-2.12 now `released:true` in both JIRA and `_jira` SoT; pre-fix it was `released:false` in JIRA despite a gate date).
- **JQL reuses central taxonomy.** `buildPastReleasesJql` resolves `labelPrefix` via team config and central `porExclude` (`labels not in ("<prefix>-not-por")`) through `getLabelJql`. No parallel POR string.
- **Grouping mirrors SOS Summary.** Feature vs Initiative split follows `SosSummaryPage`'s `ReleaseSection` classification. PM Asks ← Feature, Eng Initiatives ← Initiative. No new classification rule.

**Implications.**

- `/release-quality` is now the single place for the past-release inventory. SOS Summary stays the live SoS view; no duplicate past-release page is added.
- Adding a product only requires a team entry with `projectKey`/`labelPrefix`/`releasePrefix`; no code change to Past Releases.
- Future NAI grouping or KPI matrix can layer on `pastReleasesService.getPastReleases` without re-fetching versions.

**What this is NOT.** A second release-dataset cache, a new JIRA connector, or an executive narrative/Confluence export. Those remain in `past-releases-report` skill and `releaseDatasetService` if needed.

---

## Round 10 — Component Report redo as company dashboard (2026-12-15)

### D51 — Component Report is component-as-company, ownership via JIRA lead + Team Management override + dev leadership tree, 3 buckets × released/unreleased, KPI per component from kpiConfig, deferred is team-scoped ndb*deferred via labelDiscovery (page-dependent)

**Statement.** `/component-report` is a **component-as-its-own-company business-state dashboard** — health + ownership + projects in 3 buckets × released/unreleased + team KPIs sliced to component — with proper UX using the existing design system. Component is the primary entity, not release. Every count cites `cited[].jql` or `file:line`; ownership cites `JIRA lead` → `componentOwnership` override → `leadership` tree (Ramesh V dev leadership); KPI slicing cites `kpiConfig` + live `searchCount`. Deferred handling is page-dependent: component report (not release-tied) uses team-scoped `ndb*deferred` via `labelDiscovery` (hit JIRA for that team\'s distinct labels → `^ndb.*-deferred$` → `labels in (...)`, e.g. `datalens*deferred` for DataLens), so no `fixVersion` scope; release-tied pages (Deferred Insights etc.) use version-specific `labels = "prefix-version-deferred"` via `discoverReleases() + getLabelPattern(lifecycle.deferred)`. Reuse vs rebuild: deferred JQL must be reused via `getLabelPattern`/`labelDiscovery`, not rebuilt.

**What's done.**

| Piece | Location | Responsibility |
|---|---|---|
| Route | `apps/delivery-ops/server/routes/component.js:11-66` | Thin `validate→service→respond` (66 lines, 4 GETs `/list,/health,/data,/kpi-breakdown` via `auth = [apiLimiter, validateJiraTokenMiddleware, requireAuth]` at `:9`); no JQL or derive inside route (D41) |
| Service | `apps/delivery-ops/server/services/componentReportService.js:13-211` | Delegates to `shared/src/domain/componentReportDerive.cjs` SoT (`require` at `:13`); owns JIRA I/O (`fetchComponentsFromERA:49-69` lead-enriched, `fetchComponentPayload:94-109` 8 `safeJqlSearch` parallel, `getComponentKpiBreakdown:172-198` per-KPI `searchCount` with `isDeferred` branch at `:182-188`); product-agnostic via `getProductMeta:23-47` → `teamBoardConfig.json` `labelPrefix/releasePrefix/activeVersionNames/baseFilter/leadership/componentOwnership` |
| Derive SoT | `shared/src/domain/componentReportDerive.ts:1-479` (+ `.cjs` shim) | Browser-safe pure functions: `resolveComponentOwner:135-171` (JIRA lead → `componentOwnership` → `leadership` tree walk for `director=Naveen Kumar, exec=Ramesh Velureunni`), `deriveComponentHealth:180-250` (RAG/verdict from `p0Count/p1Count/avgAge`), `buildProjectBreakdown:260-380` (3 buckets Projects=Feature/Initiative, PSIs=`issuetype=PSI`, Spare=Direct Tickets × released/unreleased via `fixVersion` vs `releasePrefix+activeVersionNames`), `buildComponentKpiJql:191-212` (`(component = "X" OR "Primary Component" = "X") AND (kpiJQL) AND (fixVersion)` with `labels ~ "*-deferred"` wildcard at `:201-202` when `kpiBaseQuery` is `deferred/*-deferred`), `deriveAvailableReleases:300-350`, helpers `ageInDays/classifyIssueType/hasMismatch` |
| Client | `apps/delivery-ops/client/src/components/ComponentReport/index.js:1-168` (168) + `HealthCard.jsx:1-91` + `ProjectsTable.jsx:1-137` + `KpiChips.jsx:1-38` + `LegendDrawer.jsx:1-68` + `hooks/useComponentReport.js:1-113` | `index.js` owns URL `?component=&releases=&team=` sync at `:56-75` + `?component=` entity drilldown, `HealthCard` renders `data-testid="component-header"` with `owner/director/exec` props, `ProjectsTable` renders 3-bucket matrix × released/unreleased pills, `KpiChips` renders per-KPI chip `count→drill, Open in JIRA→jql` dual-action + dashed `*-deferred` chip; all use `var(--space/*) var(--radius) var(--fs/*) shadow/card` tokens, no hex literals |
| Config | `apps/delivery-ops/server/config/teamBoardConfig.json:15,126-131,132-139,167-212,213-222,431` | `ndb` team `projectKey:"ERA"`, `components:["NDB","Era","NDB Databases","NDB Service"]` at `:126`, `leader_outlook_dls` 6 at `:132`, `leadership` depth 2 Ramesh V → Naveen/Pranay/Jovan/Ashish/Anil at `:167-212`, `componentOwnership` `NDB/Storage→akshay` at `:213`, `defaultTeamId:"ndb"` at `:431`; `server/config/api.js:17-33` `JIRA_API_V2` centralized `JIRA_BASE_URL` |
| Product-agnostic | `server/routes/component.js:14,31,61` `teamId || loadTeamBoardConfig().defaultTeamId` (not `|| 'ndb'`) | `server/services/componentReportService.js:15-47` `getProjectKeyForTeam/getProductMeta` via `teamBoardConfig.json`, not literals; `shared/src/services/kpiJqlService.ts:298-346` `buildComponentKpiJqlForProduct` via `productService.getLabelPrefix` with `*-deferred` fallback |
| Docs | `docs/pages/ComponentReport-requirements.md` + `ComponentReport-data-layer.md` | Sync mirrors `apps/delivery-ops/docs/pages/`; `data-layer.md:4` cites route 62 lines + shared SoT; `requirements.md:30` ownership chain `Storage → Akshay → Naveen → Ramesh V` with file:line cites |

**Decision details.**

- **Component-as-company:** Header is first viewport (not below tables) at `HealthCard.jsx:25` `data-testid="component-header"` showing `componentName + owner (JIRA lead or Team Management override) + director/exec from leadership tree + health RAG/verdict` with `cite` badges per name. Every header literal cites `teamBoardConfig.json:167`/`213` or `fetchComponentsFromERA` `lead` — invented `Priya Nair/Rajesh Kumar/Anil Madan` removed (see LEARNINGS 2026-12-15 evidence-first entry).
- **Ownership chain:** `resolveComponentOwner(component, jiraLead, componentOwnership, leadership)` at `shared/src/domain/componentReportDerive.ts:135-171` prioritizes `jiraLead.displayName` (from `fetchComponentsFromERA` at `componentReportService.js:64-67` which never discards `lead`) → `componentOwnership[component]` override (e.g. `Storage → akshay` at `teamBoardConfig.json:213-222`) → defaults to `leadership` tree walk for `director`/`exec`. `GET /api/component/health` at `routes/component.js:26-39` returns `{health, actions, ownership}` where `ownership = resolveOwner(component, cachedEntry.lead, teamId)` at `:37`. If both sources null, `HealthCard.jsx:43` shows `Unassigned` with cite `lead=null` — never invent.
- **3 buckets × released/unreleased:** `buildProjectBreakdown(payload, opts, getFieldValue)` at `componentReportDerive.ts:260-380` splits into `Projects` (`issuetype in (Feature,Initiative)`), `PSIs` (`issuetype=PSI`), `Spare/Direct Tickets` (`issuetype not in (Feature,Initiative,Epic,X-FEAT,Capability) AND "Epic link" is EMPTY`) each × `released/unreleased` evident per `fixVersion` vs `releasePrefix+activeVersionNames` (`teamBoardConfig.json:17-18` `releasePrefix:"NDB-", activeVersionNames:["master","Era Future"]`). Each bucket cell counts by work-type `Bugs/Tasks+UnitTests/Improvements/Tests/Others` with `P0/P1` sub-counts via `classifyIssueType:234-241`. `ProjectsTable.jsx:1-137` renders released/unreleased tabs/chips with per-cell counts.
- **KPI per component from kpiConfig:** `getComponentKpiBreakdown({component, teamId, jiraToken, fixVersionScope})` at `componentReportService.js:172-198` loads `kpiConfig.json` via `teamConfig.js:71-99` `loadKpiConfigSync()` (merges `standardKpis` + `teams[teamId]`) and `getKpisForTeam` at `:134-143`, then for each active KPI builds `jql = buildComponentKpiJql({component, kpiBaseQuery, teamBaseFilter, fixVersionScope, labelPrefix})` at `shared/src/domain/componentReportDerive.ts:191-212` = `(component = X OR "Primary Component"=X) AND (kpiJql) AND (fixVersion scope)`, live `jira.searchCount(jql)` at `componentReportService.js:193`, returns `{id,name,baseQuery,jql,count,error,deferred,cited:{jql}}`. `KpiChips.jsx:1-38` shows each chip `count + dual-action (count→drill, Open in JIRA→jql)`. No hardcoded KPI names — `kpiConfig.teams[teamId]` is sole source.
- **Deferred is *-deferred wildcard:** Not-release-tied page means deferred chip is `labels ~ "*-deferred"` (no prefix, no `fixVersion`) at `shared/src/domain/componentReportDerive.ts:201-202` and `componentReportService.js:185` `kpiBaseQuery:'labels ~ "*-deferred"'` with `teamBaseFilter:null, fixVersionScope:null` at `:186-187`. Earlier `labels = "ndb-{version}-deferred"` violated product-agnostic and filtered too narrowly. Product-agnostic prefix-aware variant when needed is via `shared/src/services/kpiJqlService.ts:334-336` `productService.getLabelPrefix`.

**Implications.**

- Any new component-facing page must reuse `shared/src/domain/componentReportDerive.*` SoT — do not duplicate `buildProjectBreakdown/deriveComponentHealth/buildComponentKpiJql` in route/client; D41 one-feature-one-place enforced by `wc -l` budgets `index.js <300, route <80`.
- Ownership never hardcodes `Priya Nair` etc. — always `JIRA lead → componentOwnership override → leadership tree` via `resolveComponentOwner`; `check-no-hardcoded-owner.sh` can enforce `Priya Nair|NDB_CTX` absence.
- Adding a product only requires a `teamBoardConfig.json` team entry with `projectKey/labelPrefix/releasePrefix/components/leadership/componentOwnership`; no code change to Component Report.
- Future NAI grouping or KPI matrix can layer on `fetchComponentPayload` + `buildProjectBreakdown` without re-fetching components.

**What this is NOT.** A rewrite of Deferred Insights or CFD/CFI; a change to JIRA component creation or custom fields; a new JIRA auth model; a Streamlit `tpm-confluence-tools` change. Streamlit stays until Phase F. `defaultTeamId` remains `ndb` until a tenant switch — not a multi-tenant auth boundary (still D5/D43).

---

## Pending decisions (open)

| ID | Decision needed | Blocked on | Status |
|---|---|---|---|
| ~~D27~~ | ~~Which legacy projects to permanently cut vs rebuild~~ | — resolved in D0.2/D0.3 (Tier-B → MCP tools, Tier-D archived; see `docs/architecture/CONSOLIDATION.md`) | ~~retired 2026-11-19~~ |
| ~~D28~~ | ~~First gap to build (post-Phase-A)~~ | — resolved: `apps/bin-packing` static mount (D37) + `dateMoverService` (D30) were the first gaps shipped | ~~retired 2026-11-19~~ |
| ~~D29~~ | ~~Next role to deep-dive (RM / Director / EM)~~ | — superseded: Phase B/C (Sidebar, chat panel, `agentRuntime`) consumed the next cycles; RM persona partially covered in D30/D42 authorization | ~~retired 2026-11-19~~ |
| D31 | Exact Confluence target for date-change audit log (per-release page / section on status page / per-product shared log) | Build-time of #10, when PM points at the actual execution page format (D30 Deferred) | open |
| D32 | Whether date moves made outside our app (directly in JIRA) should also be audited to Confluence (via webhook or scheduled diff) | After #10 ships first cut | open |
| D35 | Wiring every D1 consumer through `productService` — trunk landed (`fetchReleaseData` defaults to Release Payload with 3 groups + 6 buckets, `velocity`/`forecast` cache-first routes live); remaining call sites (`releaseGantt`, `execSummary`, ad-hoc JQL hand-rolls) still hardcode `projectKey`/`releasePrefix`. Tracked in `docs/architecture/CONSOLIDATION.md`. | Resolve call-site by call-site as new consumers land (Phase H / D34 sweep) | open |

---

## Principles (derived from the decisions above)

These are non-negotiables baked into all future design:

1. **One feature, one place** — services are shared; pages, MCP tools, and agents are thin consumers (D16, D41, `ARCHITECTURE.md`).
2. **Product-agnostic by design** — never assume NDB. Every product-specific value reads from config; `productService` is the only source for `projectKey`/`labelPrefix`/`releasePrefix`/`sprintCalendar` (D1, D5, D34, D36, D43).
3. **Audience-aware output** — every artefact declares an audience and respects the corresponding style; terminology itself is product-neutral per the team-exec rename (D4, D6, D10, D15, D33, `audience.md`).
4. **Agent-first for reactive load** — when in doubt about how a user finds information, the answer is "they ask the agent" (D7, D8, D39).
5. **Workflow for recurring artefacts, agent for ad-hoc questions** — strict adherence to Anthropic's pattern selection; the team-exec report (D9/D15) and weekly status email (D17) are workflows, triage/chat are agents (D9 vs D7, D15d, D17, D19).
6. **Single connector per external system** — no parallel implementations; JIRA is Data Center `Authorization: Bearer` PAT only (D3, D40).
7. **Role lens is a presenter, not a filter; action auth is the boundary** — never hide capability from a user; only re-frame the output. Mutations are gated by action-level authorization, not tab visibility (D6, D25, D26, D30).
8. **Agent pack is portable** — cookbook lives in `agent-pack/`; every host is an adapter. Do not lock SOPs to Cursor; Lighthouse (`lighthouse`) and Loom (`loom`) are separate packs sharing one repo (D38, D44, D46).
9. **Tenancy is organisational, not a repo split** — Lighthouse (product) and Loom (builder) share one repo and one `workspaces` graph; `mcp/shared` and `shared/` are the only cross-tenancy code. Scope `@portfolio-delivery-ops/*` is the tenanted scope — new packages use it, legacy `ndb-status-sender` remains only until the D2 filesystem/GH rename (D2, D44, D45, D46).
10. **Intent before context** — load only the artifacts the request needs. Rules, skills, and context declare intent/consumer/trigger/owner; `alwaysApply` is a host concern, not a runtime default (D47, D48).
11. **Clarification is state, not a dead end** — one material question per round; answers enrich the contract and are never re-asked. Slot predicates use raw input + structured answers (D47).
12. **Verification is a gate, not advice** — test-first, focused smoke before check-in, system/regression before production, and `ok: false` blocks delivery (D49).
