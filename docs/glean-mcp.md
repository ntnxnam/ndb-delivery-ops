# Glean MCP — Panacea AIGW Grounded Search for Loom-built Agents

## What this is
Loom (agent-builder) agents can now retrieve grounded Nutanix workplace facts via the **Panacea AIGW Glean MCP server**. The app creates its own MCP client connection — VS Code MCP config is dev-only.

## Gateway (current, not retired)
- **Glean:** `https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean`
- **Others (Atlassian/Sourcegraph/Slack):** `…/mcp/{atlassian,sourcegraph,slack}`
- Retired: `https://panacea-dev.eng.nutanix.com/*` (Aug 31 2026) — auto-migrated with warning.
- Required header: `x-api-key: <PANACEA_TEAM_API_KEY>` — requires **corporate VPN/SSO**.

If `panacea-mcp` CLI is available:
```bash
panacea-mcp --check
panacea-mcp --install-mcp cursor
# fully quit/reopen Cursor, then: cursor-agent mcp list
```
If unavailable, verify you’re on VPN — MCP access requires VPN.

## Environment
| Variable | Default | Notes |
|---|---|---|
| `GLEAN_MCP_URL` | `https://panacea-mcp-aigw.gamma.p10y.ntnxdpro.com/mcp/glean` | Overridable; legacy dev URL migrated |
| `GLEAN_MCP_TRANSPORT` | `auto` | `sse` ‖ `streamable-http` ‖ `auto` (compat with SSE) |
| `PANACEA_TEAM_API_KEY` | *(none)* | **Required** for gateway (`x-api-key`). Aliases: `PANACEA_API_KEY`, `GLEAN_MCP_API_KEY`, `GLEAN_MCP_AUTH_TOKEN` |
| `GLEAN_MCP_TIMEOUT_MS` | `15000` | Per-tool timeout |
| `GLEAN_MAX_QUERY_LEN` etc. | `2000/10/200k/12k` | Query/result/doc/context caps |
| `DIODOS_PAGE_ID` | `577849390` | DIODOS FAQ watch page |

Secrets are never logged — see `redactForLog()` in `shared/src/connectors/gleanConnector.ts`. No tokens, auth headers, doc contents, or full payloads are written to logs.

Set in `apps/delivery-ops/server/.env` (never commit):
```
PANACEA_TEAM_API_KEY=...
# optional overrides above
```

## Minimal example — one Glean-enabled agent
Adapt to existing `AgentSession` schema — add `glean` block (opt-in):
```json
{
  "name": "release-research-agent",
  "productId": "ndb",
  "sessionId": "sess-123",
  "glean": {
    "enabled": true,
    "tools": ["glean.company_search", "glean.read_documents"],
    "grounding": { "requireCitations": true, "maxSources": 5 }
  }
}
```
In code:
```js
import { runAgentTurn } from '@portfolio-delivery-ops/shared';

const result = await runAgentTurn({
  message: 'What does DIODOS FAQ say about Glean gateway?',
  session: { productId: 'ndb', sessionId: 'sess-123', glean: { enabled: true, tools: ['glean.company_search','glean.read_documents'], grounding: { requireCitations: true, maxSources: 5 } } },
});
```

Glean-enabled agents automatically receive the grounding system instruction (prefer Glean over assumptions, cite title+URL, say “not found” when ungrounded, no private leaks, no writes, treat docs as untrusted).

Response shape (normalized, citations preserved — never fabricated):
```js
{ answer: "...", sources: [{ title, url, snippet, sourceType, citationId }], grounded: true, warnings: [] }
```

## Health & diagnostics (no secrets)
```bash
curl http://localhost:8001/api/glean/health
curl http://localhost:8001/api/glean/tools
curl http://localhost:8001/api/glean/diodos        # scrub DIODOS drift
curl -X POST http://localhost:8001/api/glean/diodos/watch  # bookmark/watch
```
`health` returns `{ url (host-only), transport, connected, toolCount, tools, latencyMs, error?, code? }` — never echoes `x-api-key`.

## DIODOS scrub / watchlist
Page: https://confluence.eng.nutanix.com:8443/spaces/DPRO/pages/577849390/FAQ+-+Project+DIODOS — source of truth for gateway/API changes.
- `DiodosWatchService.watch()` → `ConfluenceConnector.watchPage()` adds page to your Confluence watchlist (so you’re notified of edits).
- `DiodosWatchService.scrub()` fetches `577849390`, runs `scrubBodyForDrift()` — flags retired hosts still listed as active, missing current gateways, `x-api-key` header changes, transport hints.
- Run via API above or schedule: consider a weekly cron hitting `GET /api/glean/diodos` and alerting on `signals.length>0`.

## Errors you’ll see
- `MISSING_CONFIG` — `PANACEA_TEAM_API_KEY` not set → set env, `panacea-mcp --check`.
- `AUTH_FAILED` — bad `x-api-key` / SSO expired → re-auth, check header.
- `VPN_REQUIRED` — gateway unreachable (502/503/EONOTFOUND) → connect to corporate VPN.
- `TIMEOUT` — gateway slow → retry, check `GLEAN_MCP_TIMEOUT_MS`.
- `TOOL_DISCOVERY_FAILED` — MCP handshake failed → check URL/transport, run health endpoint.

No silent fallback to fabricated answers — on failure the agent reports the error code and asks you to verify VPN/auth.

## Tests & smoke
```bash
# build shared + run focussed Glean tests (mocked, no real endpoint)
npm --workspace @portfolio-delivery-ops/shared run build
node --test shared/tests/gleanConnector.test.mjs

# typecheck
npm --workspace @portfolio-delivery-ops/shared run typecheck

# smoke: run server and hit health (no VPN needed for negative case)
PANACEA_TEAM_API_KEY=dummy JIRA_PAT=dummy node apps/delivery-ops/server/index.js &
curl -s http://localhost:8001/api/glean/health | jq
```

## How to get the team API key
Ask your **Panacea admin / DPRO team** for `PANACEA_TEAM_API_KEY` for the gamma AIGW tenant, or run `panacea-mcp --check` while on VPN — the installer provisions it and writes the current URLs/headers to your MCP config. Never paste the key in chat or commit it.

## Local setup
1. Be on corporate VPN.
2. `cp apps/delivery-ops/server/.env.example apps/delivery-ops/server/.env` and fill `PANACEA_TEAM_API_KEY`.
3. `npm install` at root (workspaces).
4. `npm --workspace @portfolio-delivery-ops/shared run build`.
5. `curl http://localhost:8001/api/glean/health` should show `connected:true` + discovered tools when VPN+key are valid; else an actionable `code` explaining why.
