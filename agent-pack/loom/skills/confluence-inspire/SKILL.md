---
name: confluence-inspire
description: Read Confluence page(s) via ConfluenceConnector, parse storage XHTML (tables/JQL/code macros), and propose app changes with citations. Loom-only ingest for pasted links + instruction; asks one clarifying question per round if ambiguous.
audience: tpm, rm, portfolio_mgr, director, team-exec
---

# Skill: confluence-inspire (Loom · read → draft)

> **Owner:** Loom orchestrator (builder) — this skill is Loom-only. User pastes link(s) here + tells what they need. If instruction missing/ambiguous, ask one material question per round (D47). Lighthouse never auto-ingests links.

## When to use

- User pastes `https://confluence...` link(s) in this session + says what to do ("get inspired", "understand JQL", "propose Past Releases filter", etc.)
- Any Loom weave where Confluence is source of truth for feature intent (SoS page, gate checklist, TPM report spec)
- **When NOT to use:** Lighthouse product run (use `confluence-publish` workflow), or when no link/instruction given → ask clarifying question, don't guess.

## Inputs

```json
{
  "confluenceUrls": ["https://confluence.eng.nutanix.com:8443/display/ED/..."],
  "instruction": "what to do with these pages — e.g. understand JQL and propose Past Releases filter",
  "productId": "ndb",
  "audience": "tpm"
}
```

## Instructions — A→B→C, fail closed

1. **Validate:** need `confluenceUrls[]` (1..5) + non-empty `instruction`. If missing → return `FAIL_CLOSED` with `reason` naming missing field, and ask one clarifying question (D47).
2. **Fetch:** for each URL extract `pageId` (from `/pages/viewpage.action?pageId=ID` or `/display/SPACE/TITLE`), call `ConfluenceConnector.getPage(pageId)` (or `findChildByTitle` if title-only). Record `pageId, title, version, bodyStorage, spaceKey, url`. If fetch fails → `FAIL_CLOSED` with `pageId + statusCode`.
3. **Parse:** extract from `bodyStorage`:
   - Tables → rows/cols (Confluence storage `<table>`), preserve `<ac:*>` macros verbatim
   - JQL blocks → `ac:structured-macro ac:name="jira"` + `ac:parameter ac:name="jql"` + plain `fixVersion = "..."` strings; capture literal JQL
   - Code blocks → `ac:structured-macro ac:name="code"` + `<ac:plain-text-body>`
   - Checklists/gates → `ac:task-list` / gate dates
   Build `signals: {tables[], jqlBlocks[], codeBlocks[], checklists[]}`.
4. **Understand:** produce `understanding` = grounded summary of what page is asking for, citing `pageId:version` + `bodyStorage` excerpt hash per claim (citation-first D10). Map to app surface via `productService.getTeamConfig(productId)` + `agent-pack/lighthouse/context/domain/*` (D1 product-agnostic, no hard-coded `NDB/ERA/NE`).
5. **Propose:** if `instruction` asks for change → produce `proposal: {surface, filePaths[], jqlDiff, storageDiff, acceptance}` referencing `shared/` services (one feature one place, D41). Never invent ticket key/count/date; if source missing → `FAIL_CLOSED` or ask clarifying.
6. **Clarify if needed:** if `instruction` ambiguous (e.g. "get inspired" without target surface) → return one question + keep `confluenceUrls` in `clarificationDraft.sourceMessage`; next round reuses raw `input.message + answers` (per control-plane fix 2026-12-14).
7. **Return** `verdict PASS` with `understanding + proposal + provenance {tools:[getPage], dataScope, timestamp, pageIds}` or `FAIL_CLOSED` with `reason`.

## Tools (allowlist)

| Tool | Class | Purpose |
|---|---|---|
| `ConfluenceConnector.getPage(pageId)` | `read` | fetch storage XHTML + version |
| `ConfluenceConnector.getPageMeta(pageId)` | `read` | lightweight version check |
| `ConfluenceConnector.findChildByTitle(parentId,title)` | `read` | resolve by title |
| `productService.getTeamConfig(productId)` | `read` | product-agnostic space/label/prefix |
| `aiConnector.chat(prompt)` | `read` | optional synthesis of understanding (never invent) |

All via `shared/connectors/*`; no direct `fetch` to Confluence; JIRA auth `Bearer PAT` only (D40).

## Outputs

```json
{
  "verdict": "PASS | FAIL_CLOSED",
  "understanding": "…cited summary…",
  "proposal": { "surface": "/release-quality", "filePaths": ["apps/delivery-ops/server/services/pastReleasesService.js"], "jqlDiff": "…", "acceptance": "…" },
  "provenance": { "tools": ["ConfluenceConnector.getPage"], "pageIds": ["123"], "timestamp": "…" },
  "reason": "only on FAIL_CLOSED"
}
```

## Guardrails

- Citation-first (D10): every claim → `pageId:version` + excerpt; no invented JQL/key/date.
- Product-agnostic (D1): `projectKey/labelPrefix/releasePrefix/spaceKey` via `productService`, never literal.
- One feature one place (D41): domain derives in `shared/`, not in skill.
- Max 5 URLs, 10 tool calls, 30s wall-clock per run → `FAIL_CLOSED budget_exceeded`.
- `draft` only; `mutate` needs D26 approval → queue.

## Related

- `shared/src/connectors/confluenceConnector.ts`
- `agent-pack/lighthouse/skills/confluence-width-cleanup/SKILL.md`
- `agent-pack/lighthouse/workflows/confluence-publish.md` (the write side)
