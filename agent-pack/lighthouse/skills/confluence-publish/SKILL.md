---
name: confluence-publish
description: Resolve appropriate Confluence place (spaceKey/parentId via productService) and create/update page via ConfluenceConnector. Lighthouse/shared publish for button clicks on /release-quality and other product pages.
audience: tpm, rm, portfolio_mgr, director, team-exec
---

# Skill: confluence-publish (Lighthouse · product publish)

> **Owner:** Lighthouse `ops-assistant` (product) — shared implementation `shared/src/connectors/confluenceConnector.ts` + workflow `workflows/confluence-publish.md`. Loom never publishes to product Confluence.

## When to use

- User clicks **Publish to Confluence** on `/release-quality` (Quality Loop), `/past-releases`, or any product page that renders Confluence storage
- Any Lighthouse session where agent must "find appropriate place and use Confluence API to create it" from current productId/release/period context
- **When NOT to use:** Loom ingest (use `confluence-inspire`), pure read (use `ConfluenceConnector.getPage`)

## Inputs

```json
{
  "productId": "ndb",
  "period": "month",
  "value": "2026-08",
  "release": null,
  "titleOverride": null,
  "parentIdOverride": null,
  "spaceKeyOverride": null,
  "audience": "tpm"
}
```

## Instructions — A→B→C, fail closed

1. **Validate:** need `productId` resolvable via `productService.getTeamConfig(productId)`; need `period/value` per Quality Loop rules (month/quarter only for publish, `overall/year` → `FAIL_CLOSED`). If missing → `reason` names field.
2. **Resolve place:** `productService.getTeamConfig(productId)` → `spaceKey = override || cfg.confluence.spaceKey` (e.g. `NE`), `parentId = override || cfg.confluence.parentPageId` (e.g. `586783938` for NDB Quality Loop). Never hard-code literal (D1); product-agnostic check must pass.
3. **Get data:** call `qualityLoopService.getQualityLoop({period,value,productId})` (+ `pastReleasesService.getPastReleases` if publishing Past Releases) to obtain `stages/scorecard/releases/byRelease`.
4. **Render storage:** `qualityLoopConfluence.buildConfluenceStorage(data)` (or Past Releases equivalent) → storage XHTML with color chips, window dates, highlights. Validate well-formed (no `<!DOCTYPE>`).
5. **Width-cleanup:** **always** run `confluence-width-cleanup` skill on storageXml before push; record `removedCount`.
6. **Upsert:** `ConfluenceConnector.findChildByTitle(parentId,title)` → if found `getPage(id) → updatePage({pageId,title,bodyStorage:cleaned,expectedVersion:cur.version})` else `createPage({spaceKey,parentId,title,bodyStorage:cleaned})`. Title via `titleForPeriod(period,value)` e.g. `Monthly Update - August 2026` or past-releases title.
7. **Return** `PASS` with `{pageId,title,url,version,updated,provenance}` or `FAIL_CLOSED` with `reason`.

## Tools (allowlist)

| Tool | Class | Purpose |
|---|---|---|
| `productService.getTeamConfig(productId)` | `read` | resolve spaceKey/parentId D1 |
| `qualityLoopService.getQualityLoop` | `read` | live JIRA counts for storage |
| `pastReleasesService.getPastReleases` | `read` | when publishing Past Releases |
| `qualityLoopConfluence.buildConfluenceStorage` | `read` | storage XHTML |
| `confluence-width-cleanup` | `draft` | always-run width guarantee |
| `ConfluenceConnector.findChildByTitle` | `read` | idempotent lookup |
| `ConfluenceConnector.getPage` | `read` | version for update |
| `ConfluenceConnector.createPage` | `draft` | create |
| `ConfluenceConnector.updatePage` | `draft` | update |

One connector per system (D3); `Authorization: Bearer PAT` (D40).

## Outputs

```json
{
  "verdict": "PASS | FAIL_CLOSED",
  "page": { "pageId": "123", "title": "Monthly Update - August 2026", "url": "https://confluence.../pages/viewpage.action?pageId=123", "version": 2, "updated": true },
  "provenance": { "tools": ["confluence-width-cleanup","ConfluenceConnector.findChildByTitle","ConfluenceConnector.updatePage"], "dataScope": "ndb:2026-08:confluence-publish", "timestamp": "…", "removedCount": 4 },
  "reason": "only on FAIL_CLOSED"
}
```

## Guardrails

- Product-agnostic (D1): `spaceKey/parentId` via `productService`, never literal `NE/ED` in code.
- Citation-first (D10): storage includes JQL sources; never invent.
- Width-cleanup always-run (D3): provenance must contain `removedCount`.
- Budget: 5 tool calls single, 30s wall-clock → `FAIL_CLOSED budget_exceeded`.
- `draft` while D26 open (queue); `mutate` needs approval.

## Related

- `shared/src/connectors/confluenceConnector.ts`
- `apps/delivery-ops/server/services/qualityLoopConfluence.js:publishPage`
- `apps/delivery-ops/server/routes/qualityLoop.js:POST /publish`
- `agent-pack/lighthouse/workflows/confluence-publish.md`
- `agent-pack/loom/skills/confluence-inspire/SKILL.md` (read side)
