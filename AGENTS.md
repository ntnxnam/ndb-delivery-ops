# portfolio-delivery-ops — AGENTS

## Purpose
- Loom = builder pack (`agent-pack/loom` + `mcp/loom`): plans, weaves, checks.
- Lighthouse = product app (`agent-pack/lighthouse` + `mcp/lighthouse` + `apps/delivery-ops`): portfolio delivery for any product via Jira/Confluence.
- Shared = connectors + domain/services (`shared/src`, `@portfolio-delivery-ops/shared`): one feature, one place.

## Folder map
- `apps/delivery-ops/` — React 8899 + Express 8001 web app (release, sprint, KPIs, chat)
- `apps/tpm-confluence-tools/` — legacy Streamlit → React (bulk Confluence, gate checklist)
- `mcp/lighthouse/` — product MCP (bin `lighthouse-mcp`, 10 tools: 2 product + 8 shared)
- `mcp/loom/` — builder MCP (bin `loom-mcp`, 8 shared tools)
- `mcp/shared/` — deduped tool source (8 tools + env + glossary)
- `shared/` — 5 connectors + domain models + services
- `agent-pack/lighthouse/` — product prompts/context/skills/rules/identity (orchestrator `ops-assistant`)
- `agent-pack/loom/` — builder prompts/context/skills/rules/identity (orchestrator `loom`)
- `agent-pack/shared/rules/` — canonical shared rules (no-hardcoding, no-localhost, etc.)
- `docs/` — active decisions, handoff, guides, audits
- `scripts/` — checks (no-localhost, product-agnostic, compile, api-data)
- `.opencode/` — OpenCode config + custom commands

## Commands
- Run: `npm --workspace ndb-status-sender run dev` (client 8899 + server 8001) | `npm run delivery-ops:dev`
- Build: `npm --workspace @portfolio-delivery-ops/shared run build` | `npm run mcp:build`
- Test: `npm --workspace ndb-status-sender run test` | `npm --workspace @portfolio-delivery-ops/shared run test` | `npm run check:compile`
- Deploy: ONLY when explicitly asked — never auto-deploy, never install packages.

## Hard rules
- Product-agnostic: no tenant hardcoding, all NDB values config-driven.
- Product-specific values live only in config/. check:hardcoding must pass.
- 5 connectors only (`jira`/`confluence`/`github`/`slack`/`email`) in `shared/connectors`; no parallel impls.
- No secrets in code/logs (PATs, .env, API keys); never open/print them.
- No localhost/fallback ports (React 8899, Express 8001 fixed).
- Never add product fallbacks or allowlist entries to make tests pass; fix fixtures instead.
- Citation-first + persona-aware output (`audience:` declared).
- Workflows for recurring artefacts, agents for ad-hoc questions.
- Never delete: move to `_archive/<original path>`.
- No app-code edits on token-diet tasks (config/docs/manifests only).
- LOCALHOST TEST CHECKPOINT: every major step (lettered group A/U/B/C/S…) ends with a stop — list 3–5 things for Namratha to click at http://localhost:8899 and wait for "checkpoint passed" before continuing; PARKED means "resume after localhost testing passes".

## Read only when needed
| Task | Read |
|------|------|
| Product domain | `agent-pack/lighthouse/context/INDEX.md` + `prompts/INDEX.md` |
| Decisions in force | `docs/decisions-active.md` (history is `DECISIONS.md`) |
| Architecture/layers | `ARCHITECTURE.md` |
| Page/feature brief | `agent-pack/lighthouse/context/pages/*.md` |
| Builder flow | `agent-pack/loom/rules/weave.mdc` + `agent-pack/loom/context/plan-mode.md` |
| Current handoff | `docs/handoff.md` |
| Checks before commit | `package.json` scripts `check:*` |

