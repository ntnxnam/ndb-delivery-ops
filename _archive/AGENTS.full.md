# portfolio-delivery-ops — project AGENTS

This is the **project-level** persona delta. Read alongside the user-level
persona at `~/.cursor/AGENTS.md` and the audience definitions at
`~/.cursor/context/audience.md`. Do not redefine concepts that already
live there.

The repo will be renamed `portfolio-delivery-ops` per **D2**; in the meantime
it lives at `~/NDB-Ops-Tools/ndb-delivery-ops/`. All code is product-agnostic
per **D1** — NDB is one tenant, DataLens and others are equally valid.

## What this repo is

A single monorepo for **portfolio delivery operations** across products.
Designed for one consumer category — the **Portfolio Manager** — and its
adjacent personas (Team Executive, Director, TPM, RM, EM, FEAT Mgr, IC, QA, Architect).

| Workspace | Stack | Purpose |
|---|---|---|
| `apps/delivery-ops/` | Node/Express + React | Web app — release versions, sprint reports, KPIs, exec dashboard, status emailer, embedded chat panel (D7). |
| `apps/tpm-confluence-tools/` | Python / Streamlit (Phase F: rewrite in React) | Bulk Confluence pages, templates, Release Gates Checklist (D20). |
| `mcp/lighthouse/` | TypeScript, `@modelcontextprotocol/sdk` | Product MCP server — bin `lighthouse-mcp`, 2 product-only tools + 8 shared tools (D44, D45). |
| `mcp/loom/` | TypeScript, `@modelcontextprotocol/sdk` | Builder MCP server — bin `loom-mcp`, 8 shared tools only (D44). |
| `mcp/shared/` | TypeScript | Deduplicated tool source — 8 tools + env + glossary imported by both MCP servers (D44). |
| `shared/` | TypeScript | Connectors (5 per D3), domain models, services consumed across workspaces (`@portfolio-delivery-ops/shared`). |

## Architecture — see `ARCHITECTURE.md`

5-layered: Connectors → Domain Models → Services → API+MCP → UI & AI Surfaces.
**One feature, one place**.

## Five connectors (D3)

`shared/connectors/` — one TypeScript module per external system:

| Connector | Purpose |
|---|---|
| `jiraConnector` | All JIRA Data Center REST + Agile calls (`Authorization: Bearer` PAT only, D40) |
| `confluenceConnector` | All Confluence REST calls |
| `githubConnector` | GitHub commits / PRs / repos / CI signals |
| `slackConnector` | Slack reads/posts/DMs |
| `emailConnector` | Send digests, optional inbox reading |

(Plus `aiConnector` for LLM calls — separate category.)

## AI layer — orchestrator-workers pattern (D16)

**One user-facing orchestrator agent**: `agent-pack/lighthouse/identity/ops-assistant.md` (D38, D44). Every host — Cursor, web chat, future Slack — loads this pack. Builder hosts may also load `agent-pack/loom/identity/loom.md`.

**Specialist sub-agents** (in `agent-pack/lighthouse/identity/specialists/` + `agent-pack/loom/identity/specialists/`, D38, D44):

- `team-exec-specialist` — Team Executive protocol (D15: compound question, risk register, citations)
- `tpm-specialist` — weekly status (D17), cross-team deps (D18), 4 triage flavours (D19)
- `rm-specialist` — release readiness, cascade renames, gate dates
- `triage-specialist` — bug / crisis / stale-ticket / pending-response (D19)
- `confluence-publisher-specialist` — bulk pages, templates, width cleanup
- `dependency-tracker-specialist` — cross-team dep graph (D18)
- *(Loom)* `frontend-dev`, `backend-dev`, `connector-dev` — builder specialists (D44)

The orchestrator decides delegation; users never address a specialist by name.

Web chat (`POST /api/ai/chat`) runs `shared/agentRuntime` (D39, D42) —
perceive, memory, tool loop, provenance. `read`/`draft` may run; `mutate`
is HITL-queued and never executed while D26 is open.

Domain derives (signals, briefing buckets, sprint rates, bundle-first page math) live in `shared/` (D41). Pages and routes fetch and render.

## Context + prompts (`agent-pack/lighthouse/context/`, `agent-pack/lighthouse/prompts/`)

Host-agnostic domain briefs and canonical LLM system prompts. Start at `agent-pack/lighthouse/context/INDEX.md` and `agent-pack/lighthouse/prompts/INDEX.md` (product pack; builder pack in `agent-pack/loom/`). Loaded by `loadAgentPack('lighthouse'|'loom')` as `pack.context` / `pack.prompts`. Cursor stubs under `.cursor/context/` point here via `agent-pack/harness/` — do not fork long-form context only for Cursor.

## Skills (`agent-pack/lighthouse/skills/` + `agent-pack/loom/skills/`)

Reusable capabilities the agent reads on demand. Each one is task-specific and
references the specialist that owns it. The runtime resolves aliases; hosts do
not fork skill copies.

- **Product:** `team-exec-briefing`, `weekly-status-email`, `tpm-report`,
  `tpm-phase-fetch` (aliases `tpm-execution`, `tpm-at-release`,
  `tpm-post-release`, `tpm-overall`), `tpm-schedule`, `backlog-triage`,
  `crisis-triage`, `dependency-walk`,
  `release-gate-ops`, `release-dataset-sync`, `ticket-insights`,
  `kpi-pulse-analytics`, `sprint-gantt-chart`, `past-releases-report`,
  `csv-to-binpacking`, `confluence-width-cleanup`, and the five `doc-*` skills.
- **Builder:** `weave`, `plan`, `review` (alias `multi-model-review`), `exec`
  (alias `exec-perspective`), `feedback`, `csv-import`, and `deploy`.
- Deprecated names such as `bug-triage`, `team-exec-status-answer`,
  `move-gate-date`, and `fetch-project-tickets` are merged into the canonical
  skills above; do not recreate them.

## Rules + context

Rules are split by intent, not by whichever host happens to load them:

| Location | Owns |
|---|---|
| `agent-pack/loom/rules/` | Builder practice: `weave`, `minimal-architecture`, React safety, API/page docs, worktree and merge policy |
| `agent-pack/lighthouse/rules/` | Product output policy: `citation-first-output`, `persona-aware-output`, AI/JIRA/release-specific constraints |
| `agent-pack/lighthouse/context/` | Product knowledge: release gates, portfolio reasoning, JIRA workflows, page briefs |
| Shared invariants | `no-hardcoding`, `no-localhost`, `no-defensive-statements`, `concise-comms`, `product-agnostic` — canonicalize once, do not fork |

Cursor's `alwaysApply` is a host concern. Runtime routing uses each manifest's
`routing` metadata. Do not make a rule global without a written justification.

## Recipient roles (audience tiers)

Eleven audiences defined in `~/.cursor/context/audience.md`. Every output
declares `audience: team-exec | director | portfolio_mgr | tpm | rm | feat |
team_lead | team_mgr | ic | qa_lead | architect`.

## Project defaults

- **Product-agnostic by design** (D1) — every NDB-specific value is config-driven
- **5 connectors, no parallel implementations** (D3)
- **Citation-first output** (D10) — every claim sourced
- **Persona-aware output** (D6) — declare audience, use presenter
- **Workflows for recurring artefacts; agents for ad-hoc questions** (D8, D9)
- **Fixed ports — no fallback:** React `8899` (`client/package.json` `PORT=8899`), Express `8001` (`server/.env` `PORT=8001`, `server/index.js:25` default `8001`); `8888` was stale and conflicts on shared hosts — do not reintroduce fallback/auto-detect
- **Single React runtime** — no Streamlit in user-facing path
- **Web chat panel** (D7) is the agent surface for non-IDE users
- **Agent pack is portable** (D38) — cookbook in `agent-pack/`; Cursor is one adapter

## Phase plan (see `DECISIONS.md` → Round 4)

| Phase | Scope |
|---|---|
| A (this commit) | AI layer rebuild: rules, audience.md, orchestrator, specialists, skills |
| B | Persona-aware Sidebar + role lens (D6) + product picker (D1) |
| C | Embedded chat panel (D7) in delivery-ops React |
| D | Connectors consolidation into `shared/connectors/` (5 connectors per D3) |
| E | Streamlit → React rewrite of release-analytics |
| F | Streamlit → React rewrite of tpm-confluence-tools + Release Gates Checklist (D20) |
| G | New MCP-backed pages: Capacity Planner, Bin-Packing, Story Points, Date Mover, Say-vs-Do |
| H | Gap features: Sprint Planner, Status Page Auto-Publisher, etc. |

## When you start a task in this repo

1. **Intake before execution.** For non-trivial work, use
   `agent-pack/loom/skills/plan/SKILL.md` or `prepareExecution()` to turn the
   user's request into a Goal Contract: outcome, scope, non-goals, guardrails,
   acceptance criteria, and bounded helper prompts. Ask one material product
   question per round; the answer must enrich the next contract. The sponsor is
   not expected to make code-level decisions.
2. **Route context by intent.** `prepareExecution()` (single pack) or
   `prepareExecutionFromPacks()` (Loom + Lighthouse catalog) selects the right
   artifacts and a verification plan. Do not load every rule, skill, and context
   file. Read `DECISIONS.md`, `ARCHITECTURE.md`, and `audience.md` only for the
   sections relevant to the task.
3. **Test first.** Add or update the focused test, watch it fail for the right
   reason, implement, then capture the pass. Before each check-in run
   `runVerificationPlan(plan, { stage: 'pre-check-in' })`; before
   production/merge run the `pre-production` stage. `ok: false` or
   `missingTestTarget: true` blocks check-in/merge.
4. **Execute through the pipeline.** For non-trivial builder work, follow
   `agent-pack/loom/rules/weave.mdc` (alias `multi-agent-delivery-pipeline`):
   Dev → Review → QA → UX → PM → Exec → JIRA check → Fix → Merge → handoff.
   Code Review may use `review`; Exec sign-off uses `exec`.
   <!-- PAUSED: Security stage / `security-review` sub-agent — skip until re-enabled -->
5. Pick the workspace (`apps/*`, `mcp/*`, `shared`) and layer (Connector,
   Domain Model, Service, API/MCP, UI/AI). Product code lives in
   `mcp/lighthouse` + `agent-pack/lighthouse`; builder tooling in `mcp/loom` +
   `agent-pack/loom`; deduplicated tools in `mcp/shared` (D44).
6. Never duplicate existing services or connectors. Record durable lessons in
   `docs/ai-audit/LEARNINGS.md`, not as new historical sections in `weave.mdc`.

<!-- BEGIN GENERATED RULES INDEX -->
<!-- Generated by scripts/sync-agent-rules.mjs — do not edit by hand. Source: agent-pack/{shared,loom,lighthouse}/rules/*.md -->

## Rules

Canonical: `agent-pack/{shared,loom,lighthouse}/rules/*.md` (`conduct`, `react-effects`, `architecture`, `docs-gates`, `jql-change-approval`, `ui-streamlit`, `ui`, `output-trust`, `product-agnostic`, `release-health`). Adapters:
`scripts/sync-agent-rules.mjs` → `.cursor/rules/`, `CLAUDE.md`.
Context docs: `agent-pack/lighthouse/context/`. Audience: `agent-pack/lighthouse/context/domain/audience.md`.
<!-- END GENERATED RULES INDEX -->
