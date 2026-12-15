---
id: architecture
scope: builder
apply: globs
globs:
  - "apps/**"
  - "shared/**"
  - "mcp-server/**"
description: Layer model, file-size limits, no-localhost, requestGate
---

# Architecture

Layer model: Connectors → Domain Models → Services → API+MCP → UI.
**One feature, one place** (D1, D3). See `ARCHITECTURE.md`.

## Four hard lines

1. **Components render. Hooks fetch. Services transform.**
   No raw `axios`/`fetch` inside React component bodies. Put network calls in
   `client/src/hooks/` or the API service. If you delete the JSX, no network
   call should vanish with it.

2. **Route files route.** Business logic lives in services/utils.
   Handler shape: validate → call service → respond (under ~40 lines).

3. **JIRA custom field IDs live in one place.**
   Server/shared: `productService` (backed by `jiraFieldsConfig.json` +
   product field maps). Client: fetch field IDs from the server — do not
   hard-code `customfield_NNNNN` or invent a parallel constants file.

4. **File size is a forcing function.**

| Layer | Soft warn | Hard limit |
|---|---|---|
| React component | 300 | 600 |
| Custom hook | 150 | 300 |
| Server route handler | 80 | 150 |
| Service / util | 200 | 500 |
| MCP tool | 100 | 250 |
| Connector | 200 | 500 |

Split before adding the next feature when approaching the hard limit.

## No hardcoded localhost
Production / bundled code must never hard-code `localhost` or `127.0.0.1`.
Use relative paths (`/api/...`) or env (`REACT_APP_*`, `ALLOWED_ORIGINS`,
`PORT`). Allowed exceptions: React `"proxy"` in package.json, same-host
nginx `proxy_pass`, and local test/scripts not shipped.

## HTTP client
All client HTTP goes through `requestGate` (`authenticated*` or `apiService`).
Do not add a parallel ungated `axios`/`fetch` client.

## Duplication
Before creating a util, search for an existing one. Shared logic lives in
`shared/connectors/` — the client asks the server, not external systems.

## Never do
- `axios`/`fetch` in a React component body
- Route handlers longer than 150 lines
- `customfield_NNNNN` outside `productService` config
- Grow a file past its hard limit without splitting first
