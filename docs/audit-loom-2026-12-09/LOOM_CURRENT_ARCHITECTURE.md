# LOOM — Current Architecture (as observed 2026-12-09)

**Branch:** feat/dense-release-email (dirty carries 3 existing files + 5 new audit docs in this run)
**Commit base:** main HEAD `8266ad1` + open worktree `feat/dense-release-email`
**Inspection:** read-only (`read`, `shell`, `grep`, `glob`), no code mutation, no credential read.

## 1. Actual repository topology

```
portfolio-delivery-ops (~/NDB-Ops-Tools/ndb-delivery-ops — D2 rename pending)
├── agent-pack/                          # SoT per D38 — host-agnostic
│   ├── lighthouse/                      # Product pack (D44): ops-assistant + 7 specialists + ~28 skills + prompts + rules + workflows
│   ├── loom/                            # Builder pack (D44): loom + 7 specialists + 5 skills + rules + context
│   ├── harness/                         # Adapter registry: mcp.json (dual MCP), cursor/claude/codex/opencode.json, install.sh
│   └── manifest.json                    # DEPRECATED umbrella shim → lighthouse/manifest.json
├── shared/                              # @portfolio-delivery-ops/shared (ESM, TS 5.4, Node≥20, tsc build)
│   ├── src/connectors/                  # L1: jiraConnector.ts, confluenceConnector.ts, githubConnector.ts, emailConnector.ts, aiConnector.ts, gleanConnector.ts, env.ts
│   ├── src/services/                    # L3: 30+ services (payloadJql, releaseDataset*, velocity, landingForecast, productService, riskIndicator, etc.)
│   ├── src/domain/                      # L2 derives: execSummarySignals.cjs, sprintMetrics.cjs, bundleDerive.js + types/
│   ├── src/agentPack/                   # loadAgentPack() — resolves AGENT_PACK_ROOT → reads manifest + md frontmatter
│   └── src/agentRuntime/                # runAgentTurn() — perceive→memory→pack→tool loop + memoryStore (JSON) + provenance + HITL inbox
├── mcp/                                 # Layer 4 — AI tool surfaces (stdio, MCP SDK 1.29, zod 4.6)
│   ├── shared/                          # Deduplicated tool source (8 shared tools + env + glossary) — imported by both servers
│   ├── lighthouse/                      # Bin: lighthouse-mcp (10 tools: 8 shared + 2 product-only per D44, actually 4 product files in src/tools/)
│   └── loom/                            # Bin: loom-mcp (8 shared tools only)
├── apps/
│   ├── delivery-ops/                    # THE single user runtime (D7, fixed ports 8899/8001)
│   │   ├── client/ (React 18.3, react-scripts)   # L5: pages by domain (status, planning, sprint, kpi, admin, etc.) + layout/Header/Sidebar
│   │   └── server/ (Express, CJS)                 # L4: routes/* (thin, ~20 route files), services/* (naiService.js, releaseAiSummaryService.js), utils/*, config/*
│   ├── tpm-confluence-tools/            # Python/Streamlit — Phase F rewrite pending, still in repo
│   └── bin-packing/                     # Static mount (D37) — vanilla JS app at /bin-packing/*, new-tab sidebar entry
├── .cursor/                             # Cursor adapter — AGENTS.md, {agents,skills,workflows} symlinks → agent-pack, rules/* (builder-only)
├── .claude/                             # Claude Code adapter — MCP registration present, no settings.json found
├── .opencode/                           # OpenCode worktree state (+ /Users/namratha.singh/.opencode/plan/ outside repo)
├── docs/                                # Hub docs: api/, architecture/, pages/, ai-audit/ (LEARNINGS.md + per-page INDEX), technical/
├── Documentation/ + generated/ + scripts/ # Legacy + harness scripts (lighthouse/loom splits, checks, ai-audit rebuild)
└── server/ (root) + package.json        # Workspace root — workspaces: apps/*, shared, mcp/*; scripts check:* / mcp:build
```

**Active worktrees (git worktree list 2026-12-09):**
main `8266ad1` clean + `feat/dense-release-email` (dense email renderer + prompt hardening) + ~15 open weave/fix branches (`weave/cfdcfi`, `weave/deferred-matrix`, `fix/oncall-cerebro-dr-tpm`, etc.) — Stage 0 isolation is actively used.

## 2. Loom vs Lighthouse vs Shared vs Harness — actual boundaries

| Concern | Loom (builder) | Lighthouse (product) | Shared infrastructure | Harness adapters |
|---|---|---|---|---|
| Identity | `agent-pack/loom/identity/loom.md` + 7 specialists (pm-lead, goal-agent, arch-lead, frontend-dev, backend-dev, connector-dev, merge-lead) | `agent-pack/lighthouse/identity/ops-assistant.md` + 7 specialists (team-exec, tpm, rm, triage, confluence-publisher, dependency-tracker, doc-specialist) | `shared/src/agentPack/loadAgentPack.ts` (resolves pack root, frontmatter parser, symlink-compatible) | `.cursor/AGENTS.md` bootstraps `loadAgentPack('loom'|'lighthouse')`; `.cursor/agents` symlink |
| Skills | `agent-pack/loom/skills/weave, review, exec, csv-import, deploy, feedback` | `agent-pack/lighthouse/skills/*` (~28, including team-exec-briefing merged D15+D9+briefing, weekly-status-email D17, 4 triage D19, dependency-walk D18, tpm-*, predictive-*, etc.) | `mcp/shared/tools/*` (8 shared MCP tools) | `.cursor/skills` symlinks → pack skills |
| Rules | `agent-pack/loom/rules/weave.mdc` (alwaysApply), `merge-rebase-policy`, `api-docs-required`, `page-docs-required`, `ai-audit-docs`, `minimal-architecture`, `one-shot`, etc. (18 entries in loom manifest) | `agent-pack/lighthouse/rules/*.mdc` (19 entries: citation-first, persona-aware, product-agnostic, ndb-gate-status, metric-click-dual-action, etc.) | `shared/scripts/*` checks (`check-no-localhost`, `check-product-agnostic`, `check-compile`, `check-mcp-bins-unique`) | `.cursor/rules/*` builder-only (weave/one-shot/minimal-architecture) per AGENTS.md:88 — intentionally NOT in pack |
| MCP | `mcp/loom` bin `loom-mcp` — 8 shared tools only | `mcp/lighthouse` bin `lighthouse-mcp` — 8 shared + product tools (buildJql, generateOncallBrief, generateCfdcfiBrief, teamOverallReport) | `mcp/shared` is the deduplicated source (env.ts, jiraFields, ndbGlossary, 8 shared tools) | `agent-pack/harness/mcp.json` registers both bins; `.cursor/mcp.json` is generated adapter |
| Connectors | Loom does not own connectors — it delegates connector work to `connector-dev` who edits `shared/connectors/*` | Lighthouse owns product use of connectors (reads Jira/Confluence, never mutates while D26 open) | `shared/src/connectors/*` — single SoT per D3 (jira PAT Bearer only D40, Confluence appendStructuredRow D30, email SMTP, aiConnector NAI only, gleanConnector Panacea AIGW) | Env injection via harness `mcp.json:env` (`${env:JIRA_PAT}` etc.) + `apps/delivery-ops/server/.env` + `shared/src/connectors/env.ts:loadEnv()` |
| Services | None — Loom is not a service runtime | Lighthouse services: `shared/src/services/*` (releaseDataset, payloadJql, velocity, riskIndicator, tpm*) + `apps/delivery-ops/server/services/*` (naiService.js, releaseAiSummaryService.js) | `shared/src/domain/*` derives (D41: signals, sprintMetrics, bundleDerive) consumed by both product routes and MCP tools | — |
| UI | None — Loom produces worktrees + plan files + LEARNINGS patches | `apps/delivery-ops/client` (single React runtime, product-agnostic D1 via `teamBoardConfig.json` + productService D34/D36) | `shared/src/constants`, `shared/src/types/*` | `client/package.json PORT=8899`, `server/.env PORT=8001` (fixed, no fallback per AGENTS.md) |
| Persistence | `docs/ai-audit/LEARNINGS.md` + per-page `INDEX.md` + ephemeral `ai-audit-docs/*.md` (learn→delete) + `~/.opencode/plan/weave-<slug>.md` | `AGENT_RUNTIME_DIR/.cache/agent-runtime` (session/user/org JSON + hitl/approvals.json + provenance log) per D42 | `apps/delivery-ops/server/config/aiAudit.config.json` registers which pages need journals | Worktrees on disk + `git branch -a` (~15 open weaves) — session persistence is git, not harness chat memory |

## 3. Execution path for a user feature request (as actually implemented)

```
User: "weave <feature>" in Cursor/Opencode/Claude Code
  → harness loads agent-pack/loom (cursor.json/opencode.json → AGENT_PACK_ROOT=agent-pack/loom)
  → Loom (loom.md) classifies ask, asks one clarification if needed, writes ~/.opencode/plan/weave-<slug>.md
  → invokes skills/weave/SKILL.md → executes weave.mdc pipeline inside a worktree (Stage 0):
      0  Worktree isolation (git worktree add -b weave/<slug> origin/main)
      0.5 Mock-first (if new page route — clickable mock + user go/lgtm)
      1   Dev (frontend-dev/backend-dev/connector-dev in parallel per layer, one feature one place)
      1.7 Compile Gate (check-compile.sh — shared+mcp tscheck + node --check server)
      2   Code Review (review skill / multi-model-review — advisory, does not replace fix loop)
      3   QA (owns re-validation, link integrity docs-verify, embed fallback)
      4   UX (story-loop / drill-down contract for flow pages)
      5   PM (goal→KPI check, scope drift detection)
      6   Exec (exec skill, high-level first then drill-down)
      7   JIRA query check (JQL determinism via payloadJqlService/ticketFetchService)
      8   Fix (loop until KPIs MET or waived, re-runs compile gate)
      8.5 Doc gate — scaffold ephemeral ai-audit journal, fill Mistakes&Corrections, patch LEARNINGS/rules, git rm journal, rebuild INDEX/timeline
      8.6 Final Acceptance — QA owns UX acceptance, re-runs compile gate
      9   API Data Gate (check-api-data.sh — validates server route data shapes)
      8.9 Weave Retro — one paragraph what slowed us + ≥1 durable improvement
      10  Merge (merge-lead, merge-rebase-policy, gerrit refs/for/<branch> if configured, then worktree remove)
    ← merge hands back to user with URL+screenshot+evidence

Lighthouse ad-hoc path (for comparison, not Loom):
  POST /api/ai/chat (validateJiraTokenMiddleware) → if datasetId/jqlHash → answerDiggingAsk (muse-spark/beam, read-only D26)
                                           → else runAgentTurn (shared/agentRuntime/loop.ts — 4-step max, tool loop, HITL enqueue on mutate)
```

**Loom does not invoke Lighthouse stakeholders** — weave.mdc stages are builder-owned (Dev→QA→UX→PM→Exec→Merge). Lighthouse `ops-assistant` specialists are product Q&A; they are not called during a weave. The only cross-over is that a weave may edit a Lighthouse skill/prompt/page, then Lighthouse later uses the updated artifact at runtime.

## 4. What exists vs what the docs claim

| Claim (ARCHITECTURE.md / DECISIONS.md) | Observed |
|---|---|
| Phase A AI layer (orchestrator + 6 specialists + 13 skills) ✅ done 2026-05-20 | Implemented as lighthouse pack (now 7 specialists — doc-specialist added, 28 skills after merge in 2026-11-12); loom pack separate — superset of claim. |
| 5 connectors (D3) one TS module each | 5 +2 actually: `jiraConnector.ts` ✅, `confluenceConnector.ts` ✅, `githubConnector.ts` ✅, `emailConnector.ts` ✅, `slackConnector` ❌ missing (no file in shared/connectors/), `aiConnector.ts` ✅ + `gleanConnector.ts` (new, not in D3 but canonical). Slack remains deferred. |
| Web chat panel (D7, D39, D42) embedded in delivery-ops React | `POST /api/ai/chat` exists (ai.js) with `runAgentTurn` + digging branch; client chat panel component not verified in this audit slice (file search deferred) — route is real, panel UI not audited. |
| Product-agnostic (D1, D34, D36) via productService | `shared/src/services/productService.ts` exists, reads `teamBoardConfig.json`, enforces D34 defaults; D36 Engineering vs Release payload split implemented (`payloadJqlService.ts` buildEngineeringPayloadJql vs buildReleasePayloadJql, 6-bucket + Group2/3). |
| Streamlit → React rewrites (Phases E/F) | `apps/tpm-confluence-tools/` still present (Python/Streamlit); consolidation tracker shows #1b trunk ported but not wired, #12 Confluence template pending — phases E/F NOT done. |
| Fixed ports 8899/8001, no localhost | `client/package.json PORT=8899`, `server/.env PORT=8001` observed; `check-no-localhost.js` script exists; harness MCP uses `${workspaceFolder}` + `${env:*}` not hardcoded. |
| Agent pack portable (D38) | `loadAgentPack()` resolves AGENT_PACK_ROOT or walks to agent-pack/manifest.json; harness install.sh generates adapters; umbrella manifest still present as deprecated shim — migration incomplete but functional. |

## 5. Credential & config flow (actual)

```
Process env (shell) or server/.env (dotenv loads apps/delivery-ops/server/.env + ../.env + cwd/.env)
  → shared/src/connectors/env.ts:loadEnv({requirePat}) — strict (throws if JIRA_PAT missing unless requirePat:false for HTTP per-request PAT)
  → JiraConnector(env) Bearer PAT only (D40, no Basic/cloudId), optional HTTPS_PROXY, 30s timeout, 429 backoff
  → ConfluenceConnector(env) — PAT or fallback to JIRA PAT (shared Atlassian SSO)
  → AiConnector — NAI_API_KEY only (no AI_API_KEY fallback, per ai-config-sync.mdc), NAI_API_BASE_URL canonical (tokens.corp.nutanix.com), 120s timeout (muse-spark needs it)
  → GleanConnector — GLEAN_MCP_URL default panacea-mcp-aigw.gamma.p10y.ntnxdpro.com, x-api-key PANACEA_TEAM_API_KEY, allowlist 12 tools

Harness MCP (Cursor/Claude/OpenCode):
  agent-pack/harness/mcp.json mcpServers.lighthouse-mcp + mcp-loom → each gets JIRA_PAT/CONFLUENCE_PAT/GITHUB_TOKEN/NAI_API_KEY via ${env:*}

HTTP per-request:
  validateJiraTokenMiddleware → req header PAT → overrides env.jiraPat for that turn (loadEnv({requirePat:false}) path)
  → JIRA calls use per-user PAT; approval actor recorded for D26

Email allowlist:
  apps/delivery-ops/server/config/allowedUsers.json (releaseVersionsEmailSenders, releaseVersionsEmailReceivers) + emailConfig.json gates
```

No secret values read or printed during this audit.

## 6. Known architectural drift

- Slack connector absent (D3 promised 5, only 4 shipped + Glean added outside D3).
- `slackConnector` deferred explicitly in ARCHITECTURE.md ("Deferred — no caller yet. Do not add unused client.") — drift is intentional, not accidental.
- `mcp/lighthouse/src/tools/` has 4 product files vs D44's claimed 2 — count drift is additive (generateCfdcfiBrief added later), not a removal.
- `agent-pack/manifest.json` shim still present (D45 says deprecated one-release proxy) — removal overdue.
- `apps/delivery-ops/server/services/naiService.js` remains CJS JS with hardcoded prompts mirrored from canonical `agent-pack/lighthouse/prompts/production/*.md` — flagged in prior feedback as sync risk (feat/dense-release-email now adds `check: api-data` + prompt-sync check to address).
- Legacy CJS shims `server/utils/execSummarySignals.js` etc. remain alongside `shared/src/domain/*.cjs` (D41) — intentional CRA adapter, but duplication persists.
