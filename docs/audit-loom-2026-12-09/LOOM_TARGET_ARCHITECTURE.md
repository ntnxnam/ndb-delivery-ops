# LOOM — Target Architecture (preserves working functionality, enables reliability)

**Date:** 2026-12-09
**Constraints per audit §11:** Preserve Loom vs Lighthouse distinction; preserve working functionality; enable portability, persistent memory, parallel workstreams, independent validation, minimal context, no unnecessary duplication.

## 1. Target topology (no restructuring, clarifying boundaries)

```
User harness (Cursor | Claude Code | OpenCode | future-host)
  │  loadAgentPack('loom'|'lighthouse') via AGENT_PACK_ROOT
  ├─▶ agent-pack/loom/          ── builder SoT (D44) ── loom + 7 specialists + 5 skills + 18 rules + contexts
  ├─▶ agent-pack/lighthouse/    ── product SoT (D44) ── ops-assistant + 7 specialists + 28 skills + prompts + rules
  ├─▶ agent-pack/harness/       ── adapter registry (mcp.json dual MCP, cursor/claude/codex/opencode.json, install.sh)
  └─▶ agent-pack/manifest.json  ── REMOVE after one release (G-09) — per-tenancy manifests canonical

Shared infrastructure (host-independent, D1/D34-D36/D38/D40-D42)
  ├── shared/src/connectors/    ── jira (Bearer PAT D40) + confluence (appendStructuredRow D30) + github + email + ai (NAI only) + glean (Panacea AIGW)
  │                              Slack stub NOT_IMPLEMENTED_BUT_LABELED (G-01) — not built until caller exists
  ├── shared/src/services/      ── productService (D34 only source of projectKey/labelPrefix/releasePrefix/sprintCalendar)
  │                              payloadJqlService (D36 Engineering vs Release, 6-bucket + Group2/3), releaseDataset* (trunk #1b),
  │                              velocity/landingForecast (trunk consumers), riskIndicator (D41), etc.
  ├── shared/src/domain/        ── execSummarySignals.cjs + sprintMetrics.cjs + bundleDerive.js (D41 single SoT + shims)
  ├── shared/src/agentPack/     ── loadAgentPack() + frontmatter parser + AGENT_PACK_ROOT resolver
  ├── shared/src/agentRuntime/  ── runAgentTurn() (perceive→memory→pack→tool loop, 4 steps cap) + memoryStore (JSON) + provenance (JSONL) + HITL (blocked_d26)
  └── scripts/{lighthouse,loom}/checks/  ── check-compile, check-mcp-bins-unique, check-no-localhost, check-product-agnostic, docs-verify, ai-audit rebuild

MCP layer (stdio, MCP SDK 1.29, zod 4.6)
  ├── mcp/shared/               ── deduplicated tool source (8-10 shared tools + env + glossary) — imported by both servers (never edited per-server)
  ├── mcp/lighthouse/ bin lighthouse-mcp  ── 8 shared + 4 product tools (buildJql, generateOncallBrief, generateCfdcfiBrief, teamOverallReport)
  └── mcp/loom/ bin loom-mcp           ── 8 shared only (builder) — NAI vars NOT passed (correct per D42)

Apps
  ├── apps/delivery-ops/client  ── React 18.3 :8899 (single runtime, persona-aware sidebar, role lens D6, product picker D1/D5, chat panel D7)
  ├── apps/delivery-ops/server  ── Express :8001 (thin routes, services own logic per minimal-architecture.mdc, 5-layer L4→L1)
  ├── apps/tpm-confluence-tools ── Python/Streamlit — KEPT until Phase F port (no dual-running, no deletion this audit)
  └── apps/bin-packing/         ── static mount D37 at /bin-packing/* (new-tab entry, algorithm extraction deferred to #14 full port)
```

**Changes vs today:** None structural. Clarifications only:
- Slack = stub labeled NOT_IMPLEMENTED (G-01), not missing silently.
- Umbrella `agent-pack/manifest.json` removed (G-09) after one release.
- Docs note that product `mutate` stays `blocked_d26` until D26 role gate coded (G-04).

## 2. Principles (retained from ARCHITECTURE.md, made auditable)

1. **One feature, one place** — every derive/service/connector owns its domain; mcp/shared is never forked.
2. **Product-agnostic by design (D1)** — every NDB string via `teamBoardConfig.json`→`productService`; `check-product-agnostic.js` enforces. Portability means same Loom weaves DataLens with different config.
3. **Connectors are sacred (D3)** — all Jira/Confluence/GitHub/Email/AI/Glean via `shared/connectors/*`; no ad-hoc axios in routes/components (enforced by `check-no-localhost.js` + review).
4. **Services own logic; routes/pages are thin** (`minimal-architecture.mdc`, `page-docs-required.mdc`, `api-docs-required.mdc`).
5. **One React runtime** — Streamlit not in user path; fixed ports 8899/8001 (`port-and-env-contracts.mdc`).
6. **Personas drive presentation, not access (D6)** — tab visibility admin-only, role lens preview-as-X, action-level auth (D26) separate.
7. **AI is a surface** — MCP tools + skills are the AI face of same services; `naiService.js` prompts mirror pack canonical prompts (with CI sync guard per G-08).
8. **Workflows for recurring artifacts, agents for ad-hoc (D8/D9)** — Lighthouse workflows (quarterly team-exec report, monday release status, cascade rename) vs agents (ops-assistant Q&A).

## 3. Loom execution model (target = current, with documented resumption)

```
Stage 0  Worktree isolation (git worktree add -b weave/<slug> origin/main; Detect where you are; never pile features)
Stage 0.5 Mock-first (new page route → clickable mock + user go/lgtm or WAIVED:"<quote>")
Stage 1   Dev (frontend-dev L5 ∥ backend-dev L2-4 ∥ connector-dev L1 per layer, one feature one place)
Stage 1.7 Compile Gate (check-compile.sh — shared+mcp tscheck + node --check server) — non-waivable
Stage 2   Code Review (skills/review multi-model-review, advisory — never replaces pipeline)
Stage 3   QA (owns re-checks, link integrity docs-verify, embed-fallback)
Stage 4   UX (story-loop-pattern + entity-drilldown-contract for flow/quality pages)
Stage 5   PM (Goal KPI card met?)
Stage 6   Exec (skills/exec exec-perspective, high→low then drill-down)
Stage 7   JIRA query check (JQL determinism via payloadJqlService/ticketFetchService, filter vs fixVersion scope documented)
Stage 8   Fix loop (until KPIs MET or waived, re-runs compile gate on any .ts/.js touch)
Stage 8.5 Doc gate (scaffold ephemeral ai-audit journal → Mistakes&Corrections → patch LEARNINGS/rules/checks → git rm journal → rebuild INDEX/timeline)
Stage 8.6 Final Acceptance (QA owns UX acceptance, re-runs compile gate — catches post-Fix regressions)
Stage 9   API Data Gate (check-api-data.sh)
Stage 8.9 Weave Retro (what slowed us + ≥1 durable improvement or none—<reason>; cross-page → LEARNINGS.md)
Stage 10  Merge (merge-lead, merge-rebase-policy, refs/for/<branch> if Gerrit, git worktree remove)
  └─ Context exhaustion → persist: commit worktree + update ~/.opencode/plan/weave-<slug>.md Status → re-invoke "weave <slug> resume" continues from Fix (G-07)
  └─ User ok required before Merge (never auto-merge); security sub-agent re-enabled only when policy restored
```

**Lighthouse runtime (separate, not Loom):** `POST /api/ai/chat` → `agentRuntime/runAgentTurn` (perceive snapshot → pack bootstrap → tool loop max 4, TOOL_RESULT_CAP 16k, mutate→HITL blocked_d26, provenance JSONL, memory JSON).

## 4. Knowledge & context continuity (target — explicit)

| Memory tier | Location | Owner | Resumption contract |
|---|---|---|---|
| **Durable anti-repeat** | `docs/ai-audit/LEARNINGS.md` (36 entries) | Loom loom (pre-weave read) | Mandatory read before every weave — not optional |
| **Per-page durable** | `apps/delivery-ops/client/src/components/**/ai-audit-docs/<Page>/INDEX.md` + `docs/ai-audit/timeline.md` | Loom Doc gate 8.5 | Rebuilt via `node scripts/loom/ai-audit/rebuild-indexes.js` after every weave that touches a page |
| **Ephemeral journal** | `ai-audit-docs/YYYY-MM-DD__kebab__weave-<slug>.md` (ephemeral — learn→incorporate→delete) | Loom Doc gate 8.5 | Created per weave, patched into rules/LEARNINGS, deleted before merge — MISS if kept to main |
| **Execution checkpoint** | `~/.opencode/plan/weave-<slug>.md` + git worktree branch | Loom thinker + merge-lead | Stage 0 writes it; any mid-pipeline interruption resumes from it (git status + plan Status) |
| **Session/user/org memory (product)** | `AGENT_RUNTIME_DIR/.cache/agent-runtime/{memory/{session,user,org},provenance.jsonl,hitl/approvals.json}` | Lighthouse agentRuntime (FileMemoryStore/FileProvenanceLog/FileHitlInbox) | Not Loom-managed; survives harness switch if AGENT_RUNTIME_DIR on disk |
| **Harness chat history** | `.cursor/projects` / `~/.claude/projects` / OpenCode session store | Harness | **Not project memory** — ephemeral; worktree+plan are SoT (audit §13) |

Context exhaustion protocol (target — new, minimal):
- No auto-split needed for most weaves (bounded analysis batches already per audit §13).
- If approaching limit during a weave: commit worktree as-is, append `Status: paused at <stage> — resume with weave <slug> resume` to plan file, and instruct: "Re-invoke with same slug to continue from Fix stage; worktree at `<path>` remains." Document in `agent-pack/loom/context/architecture.md` (add § Resumption).

## 5. Credential & permission model (target — implements D26)

```
Credentials (shared capabilities, scoped credentials):
  JIRA_PAT (Bearer DC PAT) — process env OR per-request header (validateJiraTokenMiddleware → overrides env for that turn)
  CONFLUENCE_PAT — same or fallback to JIRA PAT (shared Atlassian SSO)
  GITHUB_TOKEN — mcp + server (read)
  SMTP_PASS+smtp.ndb.team@nutanix.com — server/.env only (never committed, local)
  NAI_API_KEY — server/.env only (tokens.corp), passed to lighthouse-mcp only (mcp.json)
  PANACEA_TEAM_API_KEY — env only, lighthouse Glean gateway

Permissions (action-level, D26):
  Build mutations (git/fs) — always allowed (Loom) — no gate.
  Product reads (getReleaseStatus, buildJql, etc.) — any authenticated user (JIRA PAT authenticates).
  Product mutates (moveJiraDates, createConfluencePage, date-mover) — HITL queued → approver must be RM/TPM (gate-date moves D30) or Portfolio Manager/Admin (Confluence writes) — implement in hitl.ts:decide() role check (G-04).
  Email sends — RELEASE_VERSIONS_EMAIL_ACCESS={all|allowlist|none} + allowedUsers.json + emailOnlyToSelf !== false default (dense route) — unify legacy + dense under emailPolicyService (G-04 follow-on).
```

Never log PAT/NAI/SMTP_PASS; never expose via AI tool output (provenance sanitizes).

## 6. Harness adapter model (target = current, with one addition)

- Adapters: `agent-pack/harness/{cursor,claude,codex,opencode}.json` + `agent-pack/harness/mcp.json` (SoT) + `install.sh --harness <name>` regenerates host configs.
- Common contract (§5 MCC) unchanged: loadAgentPack + mcp:build + git worktree + shell + builder-allow/product-HITL + fixed ports + markdown memory.
- **One addition:** `scripts/loom/harness/smoke-harness.sh` (loads both packs, checks compile+mcp unique+port contracts) — runs on demand, not every weave.
- OpenCode `automation.create` (cron/every/at/event) optionally wires one opt-in cron example (weekly status D14/D17) — not mandatory.

## 7. What changes vs what stays

| Change type | Items | Rationale |
|---|---|---|
| **Necessary (P1, closes user-visible breakage)** | G-03 Date Mover React form, G-04 D26 role gate, G-08 prompt-sync CI guard | Closes audit-blocked features (audit §5/7) |
| **Necessary for reliability (P2)** | G-05 enforce 3 checkpoint pauses + optional screenshot helper, G-07 exhaustion+resume doc, G-10 harness smoke | Enables §13 continuation + §7 rendered validation without restructuring |
| **Optional improvement (P3, defer)** | G-01 slack stub, G-09 shim removal, G-06 automation daemon, G-11 Phase F Gates UI, G-12 transcript importer | Aesthetic/forward backlog — do not block audit close |
| **Must preserve (no change)** | Loom builder vs Lighthouse product tenancy (D44), 5-layer services, worktree isolation, LEARNINGS+rule durable memory, compile gate non-waivable, dual MCP bins, D26 HITL blocking until coded | Working functionality — audit §11 "Preserves existing working functionality" |

No restructuring: no repo rename (D2 deferred), no Streamlit deletion (Phase F pending), no service layer move, no host fork.
