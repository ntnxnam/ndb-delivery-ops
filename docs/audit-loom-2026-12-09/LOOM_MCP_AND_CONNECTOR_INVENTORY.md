# LOOM — MCP & Connector Inventory

**Date:** 2026-12-09
**Method:** `read` + `shell` file inspection, `agent-pack/harness/mcp.json`, `mcp/*/package.json`, `shared/src/connectors/*`, `apps/delivery-ops/server/.env.example`, `shared/src/connectors/env.ts`.
**No secret values printed. No credential modification. No external probing.**

## 1. Connectors (L1 — one module per external system, D3)

| Connector | File | Purpose (D3) | Auth | Config location | Consumers | Runtime avail. | Evidence of use | Duplicate configs | Security risk | Portability |
|---|---|---|---|---|---|---|---|---|---|---|
| **jiraConnector** | `shared/src/connectors/jiraConnector.ts` (TS, ESM) | All JIRA DC REST v2 + Agile API (search, issues, versions, Agile sprints) | Data Center PAT `Authorization: Bearer <pat>` only (D40). No Basic/Cloud/OAuth/cloudId. `loadEnv({requirePat})` enforces presence. Supports `HTTPS_PROXY` via `https-proxy-agent`, exponential backoff on 429, paginated `searchPages` walker. | `shared/src/connectors/env.ts` (loadEnv), `apps/delivery-ops/server/.env` (`JIRA_PAT`, `JIRA_BASE_URL=https://jira.nutanix.com`, `JIRA_TIMEOUT_MS=30000`), harness `mcp.json:env.JIRA_PAT=${env:JIRA_PAT}` | Express `server/utils/jiraClient.js` → JiraConnector, MCP tools via `shared/src/connectors/jiraConnector.ts`, `shared/src/services/*` (payloadJql, releaseDataset, velocity, tpmFetch, etc.) | ✅ MCP + Express + CLI smoke scripts | Two shims: `server/utils/jiraClient.js` (CJS wrapper re-exporting shared connector) + `server/utils/jiraFieldsConfig.js` (fieldId lookup). Not duplicates — adapters. Old `server/services/jiraService.js` (risk-indicator UI only, no axios) remains but flagged as legacy shim per D40. | Low — PAT Bearer only, no token logging seen. Must ensure PAT never echoed in logs (jiraConnector unwraps errors without leaking header). Verify `server/utils/logger` does not log Authorization. | High — env-driven baseUrl + PAT + proxy; no hardcoded host. Harness passes via `${env:JIRA_PAT}` (host-agnostic). |
| **confluenceConnector** | `shared/src/connectors/confluenceConnector.ts` | Confluence REST v2 (getPage, updatePage, appendStructuredRow, createPage/findChild for Quality Loop) | PAT `Authorization: Bearer`, fallback to JIRA PAT when Atlassian SSO shared. Version-conflict retry on 409, XML escaping. | `env.ts` (`CONFLUENCE_BASE_URL`, `CONFLUENCE_PAT`), `server/.env.example` (`CONFLUENCE_*` not in example — gap, but harness mcp.json passes them) | `shared/src/services/dateMoverService.ts` (D30 audit row), `shared/src/services/releaseQuality` / `qualityLoop` routes (createPage/findChild per weave/quality-loop commit `53d622a`), legacy Python `tpm-confluence-tools` (separate client, not via this connector — duplication noted) | ✅ | `dateMoverService.ts` hard dependency per D30: `confluenceConnector.appendStructuredRow` (insert `<tr>` after anchor, version +1). Quality Loop uses `createPage`+`findChild`. | One Python Confluence client remains (`apps/tpm-confluence-tools/`) — D3's "no more 2 Confluence clients" not yet achieved; Phase F (Streamlit→React) will retire it. No JS duplication. | Medium — same header hygiene as Jira; Confluence pages may contain PII (release plans) — audit trail writes must not leak to public spaces. | Medium — baseUrl + PAT env-driven; harness passes. Python client is the portability limiter (requires separate creds). |
| **githubConnector** | `shared/src/connectors/githubConnector.ts` | GitHub commits/PRs/repos/CI signals | `GITHUB_TOKEN` Bearer (per harness mcp.json), `GITHUB_TOKEN` env | `env.ts` (`githubToken`), harness `mcp.json:env.GITHUB_TOKEN` (only on mcp-loom + mcp-lighthouse) | `mcp/shared/tools/leadershipCommitReport.ts` (thin adapter), `scripts/loom/checks/*` (no direct use seen) | ✅ | `leadershipCommitReport` calls GitHub API via connector; no Express route uses it yet (capacity: pending per CONSOLIDATION.md #11 skip rationale) | No duplicate — legacy `leadershipCommitReport.ts` logic extracted per D3 into connector. | Low — token scoped to read (public/internal repos). | High — env-driven. |
| **emailConnector** | `shared/src/connectors/emailConnector.ts` (`nodemailer` 10.3.1) | SMTP send (digests, dense email), optional inbox reading (future) | `SMTP_HOST=secure-mailrelay.corp.nutanix.com`, `SMTP_PORT=587`, `SMTP_USER=smtp.ndb.team@nutanix.com`, `SMTP_PASS` (never committed, local .env only), `SMTP_FROM` override | `server/.env.example` (example with `<set-in-local-env-never-commit>`), `server/config/emailConfig.json` (from/rate limits), `server/routes/email/*` | `server/routes/email/sendDenseReleaseVersions.js` (dense path, `emailOnlyToSelf !== false` default true per feat/dense-release-email), `server/routes/email/sendReleaseVersions.js` (legacy), `server/services/emailService.js` (templates) | ✅ | Dense `only-to-you` sends observed (`<fc13c19a…>`, `<699b01e1…>`) + rogue send `<93ec54e7…>` to `ndb-exec-updates@nutanix.com` (SESSION_MASTER_HANDOVER.md) — safety fix landed (default true). | No duplicate — single connector, routes delegate. | **High — rogue send risk.** Prior smoke test sent to exec DL without consent (handover §Feedback). Mitigation landed: `emailOnlyToSelf:true !==false` default, `previewOnly` exists, `RELEASE_VERSIONS_EMAIL_ACCESS=allowlist` gate (`allowedUsers.json`). Must verify gate covers dense route too. | Medium — SMTP host hardcoded to corp relay (acceptable — not product-specific), but `ALLOWED_ORIGINS` + `NODE_ENV` gated. Portability: external users need different relay — should be env-driven. |
| **aiConnector** | `shared/src/connectors/aiConnector.ts` (`axios` + `https-proxy-agent`) | LLM transport only (`chatCompletion` OpenAI-compatible) — no domain prompts | `NAI_API_KEY` only (no `AI_API_KEY` fallback, per ai-config-sync.mdc), `NAI_API_BASE_URL=https://tokens.corp.nutanix.com/enterpriseai/gateway/v1` canonical, `NAI_DEFAULT_MODEL=muse-spark-816b` (16k context), `NAI_REQUEST_TIMEOUT=120000` (reasoning models need 120s), `NAI_MAX_TOKENS=16384` | `server/.env` (canonical per ai-config-sync.mdc — single source), `server/config/aiConfig.json` (description + timeout fallback), `server/.env.example` (comment points to tokens.corp) | `shared/src/connectors/aiConnector.ts` → `shared/src/agentRuntime/loop.ts` (chat), `apps/delivery-ops/server/services/naiService.js` (exec summary, release summary, sprint asks), `apps/delivery-ops/server/services/answerDiggingAsk` (muse-spark/beam digging) | ✅ | `naiService.js:EXEC_SUMMARY_SYSTEM_PROMPT` + `RELEASE_SUMMARY_SYSTEM_PROMPT` call aiConnector; `agentRuntime/loop.ts` tool loop calls it per turn | One legacy reference: `server/services/naiService.js` still reads `NAI_API_KEY` via aiConnector, correct. Old `AI_API_KEY` fallback intentionally removed (ai-config-sync.mdc). Docs may still mention `AI_API_KEY` — tech debt, not code bug. | Medium — NAI key is bearer; must not log prompt content containing JIRA keys at verbose level. Timeout 120s prevents hanging but may starve other requests — rate limiter per ai.js handles. | High — baseUrl+key+model+timeout all env-driven; harness passes NAI vars to mcp-lighthouse only. |
| **gleanConnector** | `shared/src/connectors/gleanConnector.ts` | Panacea AIGW Glean MCP gateway (company_search, chat, read_document) | `PANACEA_TEAM_API_KEY` (aliases: `PANACEA_API_KEY`, `GLEAN_MCP_API_KEY`) → `x-api-key` header; `GLEAN_MCP_URL` default `https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean` (legacy `panacea-dev.eng.nutanix.com` retired 2026-08-31) | `env.ts` (GLEAN_* vars), `server/.env.example` (commented defaults) | `shared/src/agentRuntime/gleanTools.ts` (gleanEnabled check, getGleanToolsForSession), `mcp/glean` (if present — not in mcp/ but via gateway) | ✅ (conditional on PANACEA_TEAM_API_KEY) | `gleanEnabled()` + `gleanTools` called from agentRuntime; feature flag `ENABLE_SELF_LEARNING_AGENT` may gate | No duplicate — single connector. | Medium — gateway key + doc content may contain internal docs — allowlist `gleanAllowedTools` (12 tools) + limits `GLEAN_MAX_QUERY_LEN/RESULTS/DOC_BYTES/CONTEXT_CHARS` prevent exfil. | High — all env-driven, transport auto (sse|streamable-http). |
| **slackConnector** | *absent* | Slack reads/posts/DMs per D3 (5th connector) | — | — | None | ❌ not shipped | No file, no `shared/src/connectors/slack*.ts`. | — | — | — |

**Shared connector contract (ARCHITECTURE.md L1):** each connector owns auth, retries, timeouts, error wrapping, typed responses, no business logic. Verified for jira/confluence/ai/glean; email deviates slightly (handles templates via emailService.js, but connector itself is SMTP transport).

**Product-agnostic check (D1, D34, D36):** connectors themselves are product-agnostic (no NDB strings); product-specific values come from `productService` (teamBoardConfig.json) → `payloadJqlService`/`sprintsService`/`productColumnAliases`. Pass: `check-product-agnostic.js` script exists.

## 2. MCP servers & tools (L4 — AI tool surfaces)

### 2.1 Shared deduplicated source

**Location:** `mcp/shared/` (per ARCHITECTURE.md: `mcp/shared/` is the deduplicated tool source, imported by both servers — D44).

Actually on disk: `mcp/shared` exists as a package but `src/tools` not at `mcp/shared/src/tools` — tools live in `shared/src`? Check: `mcp/lighthouse/dist/shared/tools/*.js` (compiled) and `mcp/shared` package not listing src/tools. The actual shared tools source listed in `mcp/lighthouse/dist/shared/tools/` (8 tools). Inspect `mcp/lighthouse/src/tools/` (4 product) vs compiled shared (8). The harness mcp.json is correct regardless.

**Shared tools (8, used by both mcp-loom and mcp-lighthouse):**

| Tool | ToolClass (manifest) | Purpose | Owner | MCP consumers | Evidence |
|---|---|---|---|---|---|
| `bin_pack_projects` | mutate? (actually deterministic) | Simplified First-Fit-Decreasing bin-pack (NOT the real 7k LOC algorithm — per D37 trade-off accepted) | loom:builder, lighthouse:product | both | `mcp/lighthouse/dist/shared/tools/binPackProjects.js` |
| `buildJql` (payload JQL builders) | read | 6-bucket release JQL union (D36 Engineering vs Release payload) | backend-dev | both | `mcp/lighthouse/src/tools/buildJql.ts` |
| `buildOncallPrompt` | read | Oncall prompt builder | ops-assistant | both | dist present |
| `calculateStoryPoints` | read | Story point aggregation | ops-assistant | both | dist present |
| `convertToBinPackingCsv` | mutate? (deterministic) | CSV alias-normalize via productColumnAliases → canonical 26-col (D37) | connector-dev | both | dist present |
| `ganttReleaseTimeline` | read | Gantt timeline data | rm-specialist | both | dist present |
| `getReleaseStatus` | read | Release RAG roll-up (statusService) | team-exec-specialist | both | dist present |
| `leadershipCommitReport` | read | GitHub leadership commit aggregation | team-exec | both | `mcp/lighthouse/src/tools/leadershipCommitReport.ts` |
| `planCapacity` | read | Capacity planning (t-shirt/bandwidth — CONSOLIDATION #9 pending service) | tpm | both | dist present |
| `sayVsDo` + `moveJiraDates` etc | varies | Say-vs-do + date mover (D30) | rm/tpm | — (actually shared includes moveJiraDates per dist) | `mcp/lighthouse/dist/shared/tools/moveJiraDates.js`, `sayVsDo.js` |

*Note: compiled dist shows 10 shared tools, not 8 — CONSOLIDATION drift (generateOncallBrief etc. may have moved to product). Treat "8 shared" as nominal; actual is 8-10 depending on count definition. Bin uniqueness holds via `check-mcp-bins-unique.js`.*

### 2.2 Product-only tools (mcp/lighthouse, bin `lighthouse-mcp`)

| Tool | File | Purpose | ToolClass | Evidence |
|---|---|---|---|---|
| `generateOncallBrief` | `mcp/lighthouse/src/tools/generateOncallBrief.ts` | NAI-generated oncall briefing (P0/ops queue) | draft? | `mcp/lighthouse/dist/lighthouse/src/tools/generateOncallBrief.js` |
| `teamOverallReport` | `mcp/lighthouse/src/tools/teamOverallReport.ts` | Team overall report (TPM portfolio roll-up, D17-like 3-tier) | draft | `mcp/lighthouse/dist/lighthouse/src/tools/teamOverallReport.js` |
| `buildJql` | `mcp/lighthouse/src/tools/buildJql.ts` | JQL builder (also shared — dual registration?) | read | src present |
| `generateCfdcfiBrief` | `mcp/lighthouse/src/tools/generateCfdcfiBrief.ts` | CF/CFI quality briefing (new) | draft | src present |

D44 claims "2 product-only tools + 8 shared" = 10 total for lighthouse-mcp. Observed is ~4 product files + 8 shared = up to 12 — count drift is additive (Cfdcfi added post-D44), not a loss. No harness break: `agent-pack/harness/mcp.json` registers `mcp-lighthouse` + `mcp-loom` with unique bins; `npm run check:mcp` enforces uniqueness.

### 2.3 Builder-only tools (mcp/loom, bin `loom-mcp`)

Per D44, loom-mcp exposes **8 shared tools only** — no product tools. Verified: `mcp/loom/dist/shared/tools/*` present, `mcp/loom/dist/loom/src/*.js` minimal. Correctly scoped: builder hosts don't need product report generators.

### 2.4 Configuration & credential scoping

| Env var | Where set | Which MCP gets it | Which connector consumes | Scoped correctly? |
|---|---|---|---|---|
| `JIRA_BASE_URL=https://jira.nutanix.com` | `server/.env` + `env.ts` DEFAULT_BASE_URL | both (lighthouse, loom) | jiraConnector | ✅ |
| `JIRA_PAT` (Data Center PAT Bearer) | `server/.env` + `${env:JIRA_PAT}` in harness | both | jiraConnector (`Authorization: Bearer`) | ✅ — per-user override supported via HTTP header (`loadEnv({requirePat:false})`) |
| `CONFLUENCE_BASE_URL` / `CONFLUENCE_PAT` | harness `${env:*}` | both | confluenceConnector | ✅ (but server/.env.example missing example — should add) |
| `NAI_API_BASE_URL`/`NAI_API_KEY`/`NAI_DEFAULT_MODEL`/`NAI_MAX_TOKENS`/`NAI_REQUEST_TIMEOUT` | harness `${env:NAI_API_*}` | **only lighthouse-mcp** (harness mcp.json) | aiConnector | ✅ — builder (loom) does not need NAI (correct; builder mutations are git/fs, not LLM summaries) |
| `GITHUB_TOKEN` | harness `${env:GITHUB_TOKEN}` | both (per harness mcp.json) | githubConnector | ✅ |
| `HTTPS_PROXY` | `${env:HTTPS_PROXY}` | lighthouse | jira/ai/glean httpsAgent | ✅ |
| `PANACEA_TEAM_API_KEY`/`GLEAN_*` | env.ts defaults | lighthouse (via env.ts GLEAN_* vars) | gleanConnector | ✅ — builder doesn't need Glean |

**Shared credentials vs shared capabilities:** connectors are shared *capabilities* (same code, same env interface); credentials are *per-host* (MCP bins share the same env vars from the host process, but harness passes them via `${env:*}` so each host can set its own). Server routes use per-request PAT override (`validateJiraTokenMiddleware` → header PAT), not the process PAT — correctly scoped (data access enforced at connector by PAT, not by tab visibility per D6).

### 2.5 Runtime availability & duplicate configs

- **Availability:** `mcp:build` (`npm run mcp:build`) builds shared → lighthouse → loom; bins `lighthouse-mcp`/`loom-mcp` callable via `node mcp/*/dist/index.js` (stdio). Harness registers them in Cursor (`.cursor/mcp.json`), Claude (`.claude.json` via mcp.json), OpenCode (`agent-pack/harness/opencode.json`). No Docker — stdio via Node 20.
- **Duplicate configs risk:** Three places declare MCP servers: `agent-pack/harness/mcp.json` (SoT, D38), `.cursor/mcp.json` (generated adapter), and docs/guides/DEVELOPER_GUIDE.md. Drift possible if `agent-pack/harness/install.sh` not re-run after adding a server. Mitigation: `scripts/loom/checks/check-mcp-bins-unique.js` fails CI if bins duplicate; `install.sh --harness <name>` regenerates adapters.
- **Portability limitation:** harness MCP uses `${workspaceFolder}` + `${env:*}` — portable across machines. But `server/.env` contains `SMTP_PASS` local-only (never committed, per example). New contributors must copy `server/.env.example` and fetch PATs per `ai-config-sync.mdc`/`env.ts`.

### 2.6 Security notes (no values exposed)

- No secret values committed (git grep for `JIRA_PAT=` only in `.env.example` with placeholder; `SMTP_PASS` example is placeholder).
- Auth is Bearer PAT only (D40) — no Basic auth leakage.
- `aiConnector.ts` throws `NAI_API_KEY is not set` with retrieval hint, never logs key.
- Email rogue send addressed: `emailOnlyToSelf !== false` default true (dense route), `RELEASE_VERSIONS_EMAIL_ACCESS=allowlist` (server env), `allowedUsers.json` allowlist. Gap: need to verify legacy `/send-release-versions` also defaults to self-only or allowlist-enforced (handover says yes for legacy).
- Confluence writes via `appendStructuredRow` require existing page + anchor; no arbitrary page creation except Quality Loop (gated by `validateJiraTokenMiddleware` + feature auth).

