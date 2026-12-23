# AGENTS — portfolio-delivery-ops

## Monorepo
- Root: `ndb-delivery-ops` workspaces `apps/*`, `apps/delivery-ops/{server,client}`, `shared`, `mcp/*`. Node >=20.
- `apps/delivery-ops` — web app (React `:8899` + Express `:8001`, ports fixed, no fallback). Package `ndb-status-sender`; nested `ndb-status-sender-server` + `ndb-status-sender-client`.
- `apps/tpm-confluence-tools` — Streamlit legacy (bulk Confluence, gate checklist). `apps/bin-packing` — static-mounted vanilla app served at `/bin-packing/*`.
- `shared` (`@portfolio-delivery-ops/shared`, ESM, `tsc`) — connectors + domain + services. `mcp/shared` — deduped tool source. `mcp/lighthouse` bin `lighthouse-mcp` (2 product + 8 shared tools), `mcp/loom` bin `loom-mcp` (8 shared only).
- `agent-pack/{lighthouse,loom}` + `agent-pack/shared/rules` + `agent-pack/harness` — portable identity/skills/rules/workflows/manifests. Hosts (Cursor/Claude/Codex/OpenCode) are adapters: `bash agent-pack/harness/install.sh --harness <cursor|claude|opencode|all>` to sync.

## Commands
- Dev: `npm run delivery-ops:dev` (root) or `npm --workspace ndb-status-sender run dev` — concurrently `client` (`PORT=8899`) + `server` (`:8001`). Client proxies to `http://localhost:8001`.
- Build: `npm run mcp:build` (= shared → lighthouse → loom, in order). Single: `npm --workspace @portfolio-delivery-ops/shared run build`, `npm --workspace @portfolio-delivery-ops/mcp-lighthouse run build`.
- Checks (before commit): `npm run check` runs 9 checks (`no-localhost`, `product-agnostic`, `mcp`, `compile`, `api-data`, `prompt-sync`, `rendered-output`, `smoke-harness`, `d26`). Focused: `npm run check:compile`, `npm run check:hardcoding`, `npm run check:no-localhost`.
- Tests — shared (node native): `npm --workspace @portfolio-delivery-ops/shared run test`; single file `npm --workspace @portfolio-delivery-ops/shared run build && node --experimental-strip-types --test shared/tests/<file>.mjs`.
- Tests — server (jest ESM): `npm --workspace ndb-status-sender-server test -- __tests__/routes/admin.test.js`.
- Tests — client (react-scripts): `npm --workspace ndb-status-sender-client test -- --testPathPattern=AdminPanel --watchAll=false`.

## Env & wiring quirks
- Server loads `.env` from 3 candidates (in order, no override): `apps/delivery-ops/server/.env` (canonical for `NAI_API_KEY`/SMTP) → `apps/delivery-ops/.env` → repo root `.env`. `JIRA_BASE_URL`/`CONFLUENCE_BASE_URL` injected from `apps/delivery-ops/server/config/jiraConfig.json` / `confluenceConfig.json` if env missing — no hardcoded default.
- Connectors: single module per system in `shared/src/connectors/` (`jira`, `confluence`, `github`, `email`, `ai` + `glean`). No ad-hoc `axios.get(JIRA_URL)` in routes/components. Jira auth is Data Center PAT `Authorization: Bearer` only (D40).
- Product-agnostic (D1/D34): `productService` is sole source for `projectKey`/`labelPrefix`/`releasePrefix`/`sprintCalendar`; values live in `teamBoardConfig.json`/config — never hardcode `ERA`/`NDB-*`/`TECHPUBS` in code. `check:hardcoding` + `check:product-agnostic` enforce this.

## Hard rules
- No secrets in code/logs (PATs, `.env`, API keys) — never open/print them.
- No `localhost`/`127.0.0.1` in `apps/delivery-ops/client/src` or `server` (except `client/package.json:proxy`). `check:no-localhost` fails the build.
- No new connectors outside `shared/connectors`; no parallel impls.
- Never add product fallbacks or allowlist entries to make tests pass — fix fixtures instead.
- Never delete — move to `_archive/<original path>`.
- Never `npm install` or deploy without explicit user ask.
- Citation-first + persona-aware output (`audience:` declared). Workflows for recurring artefacts, agents for ad-hoc questions. LOCALHOST TEST CHECKPOINT for lettered groups: list 3–5 clicks at `http://localhost:8899`, wait for "checkpoint passed" (`PARKED` = resume after).

## Read when needed
| Need | Read |
|---|---|
| Decisions in force | `docs/decisions-active.md` (history `DECISIONS.md`) |
| Architecture (5 layers, payload Eng vs Release D36) | `ARCHITECTURE.md` |
| Setup (install/run/env, fixed ports :8899/:8001) | `docs/guides/SETUP.md` (canonical; `DEVELOPER_GUIDE.md §0` is thin wrapper) |
| User guide (product-agnostic usage) | `docs/guides/USER_GUIDE.md` |
| Page/skill brief | `agent-pack/lighthouse/context/pages/*.md`, `agent-pack/*/skills/*/SKILL.md` |
| Builder pipeline | `agent-pack/loom/rules/weave.mdc`, `agent-pack/loom/context/plan-mode.md` |
| Current handoff | `docs/handoff.md` |
