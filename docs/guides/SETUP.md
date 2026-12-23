# Setup — Install / Run / Env

> **audience:** `ic` · `team_lead` · `architect` — first-time contributors.<br>
> **Canonical for:** prerequisites, clone, install, env, dev ports, build, checks. Architecture and deeper reference live in [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md).

## Prerequisites

- **Node ≥ 20**, npm (see `package.json` `engines`). No other runtime required.
- Jira Data Center PAT for live Jira calls (optional for docs-only work).

## Clone

```bash
git clone <repo-url> ndb-delivery-ops && cd ndb-delivery-ops
```

## Install

```bash
npm install
```

> Hard rule: never run `npm install` unless you explicitly intend to — it is never done by tooling without your ask.

This single workspace install covers `apps/*`, `shared`, and `mcp/*`.

## Env

**Server env (canonical):** `apps/delivery-ops/server/.env` — holds secrets `NAI_API_KEY` / SMTP (`SMTP_HOST/PORT/USER/PASS`).

```bash
cp apps/delivery-ops/server/.env.example apps/delivery-ops/server/.env
# Fill JIRA_PAT (or JIRA_TOKEN), NAI_API_KEY, SMTP_* — never commit .env
```

Resolution order (first found wins, no override): `apps/delivery-ops/server/.env` → `apps/delivery-ops/.env` → repo root `.env`.

`JIRA_BASE_URL` / `CONFLUENCE_BASE_URL` are injected from `apps/delivery-ops/server/config/jiraConfig.json` / `confluenceConfig.json` when env is absent — no hardcoded default.

Client env (optional): `apps/delivery-ops/client/.env` — `REACT_APP_API_URL` (empty = same origin), `REACT_APP_BACKEND_PORT` (bin-packing URL helper).

## Run (fixed ports — no fallback)

- Client **:8899** (`PORT=8899` in `client/package.json`), server **:8001** (`PORT=8001` in `server/.env`, default in `server/index.js`). Client dev proxy (`setupProxy.js`) forwards `/api` and `/docs` to the server port.

```bash
npm run delivery-ops:dev          # root — concurrently client :8899 + server :8001
# equivalent: npm --workspace ndb-status-sender run dev
# legacy helper: cd apps/delivery-ops && ./restart
```

Open the app at port **8899** (React) and verify API at port **8001** (`/api/health`). Docs hub at `/docs/` (served from `docs/`).

## Build (MCP)

```bash
npm run mcp:build   # shared → lighthouse → loom (order matters)
# Single: npm --workspace @portfolio-delivery-ops/shared run build
```

## Checks

```bash
npm run check          # 9 checks: no-localhost, product-agnostic, mcp, compile, api-data, prompt-sync, rendered-output, smoke-harness, d26
npm run check:compile  # focused — shared + mcp/lighthouse + mcp/loom + client eslint + server canary + hardcoding + team-config guards
npm run check:no-localhost
npm run check:hardcoding
```

See also [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md) §8–10 for workflows, config reference, and troubleshooting.
