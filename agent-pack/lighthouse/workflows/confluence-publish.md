---
name: "confluence-publish"
description: "Deterministic workflow that publishes structured payloads to Confluence: template + data → storage XML → width-cleanup → upsert. No LLM judgement."
whenToUse: "Use when any agent needs to create or update a Confluence page — weekly status as page, release plan bulk pages, dependency-tracking page, Team Executive report page, or any Publish to Confluence button click. The calling agent composes the payload; this workflow publishes it."
audience: "any"
pack: lighthouse
version: "1.0.0"
owner: "confluence-publish"
status: active
decisions: [D1, D3, D44, D45]
---

# Workflow: confluence-publish — Deterministic Confluence Publish

> Replaces `confluence-publisher-specialist` agent (2026-12-15). That specialist wore agent costume for a deterministic transform. This workflow is the transform: template + data → storage XML → `confluence-width-cleanup` → `confluenceConnector.upsertPage`. No LLM judgement on what to write — agents compose the payload, this workflow publishes it. See `agent-pack/lighthouse/identity/specialists/confluence-publisher-specialist.md` (archived) for legacy context and `agent-pack/lighthouse/skills/confluence-width-cleanup/SKILL.md` for the always-run cleanup contract.

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Confluence Publish |
| **One-liner** | Publish a structured payload to Confluence so that every page lands with valid storage XML, citations, and clean widths |
| **When to use** | Agent calls `confluence-publish` with `{ templateId, data, target }` — e.g. TPM weekly status → Confluence page, RM Team Executive report → page, bulk release plan pages (D20), dependency-tracking page, or any Publish to Confluence button click |
| **When NOT to use** | For reading Confluence pages only (use `confluenceConnector.getPage` directly), for email delivery (use `emailConnector`), or for drafting without publishing (return storage XML to caller without upsert — set `dryRun: true`) |
| **Pack / tenancy** | `lighthouse` (product) — shared source is `mcp/shared/tools/` + `shared/` (`@portfolio-delivery-ops/*`) — D44 |

✓ Check: trigger is testable — given `{ templateId, data, target }` this workflow fires; given no target it fail-closes.

---

### 2. Goal — one deterministic outcome, testable Inputs → Outputs

**Goal:** Render template + data to Confluence storage XML, run width-cleanup, and upsert to Confluence, returning the published page URL and audit row.

**Non-goals:** Does not choose template or data — the calling agent composes the payload. Does not invent page titles, space keys, or parent IDs. Does not send email or Slack notifications. Does not edit JIRA.

**Done when (acceptance criteria):**

- [ ] Inputs → Outputs contract passes — given example Inputs (templateId + data + target), produces example Outputs (pageId + pageUrl + version + citations) exactly
- [ ] Every output field has a source — pageId/URL from `confluenceConnector` response, citations from caller payload, timestamp from clock — no invented values
- [ ] `confluence-width-cleanup` ran on every write path — verified by `removedCount` in provenance or by asserting no `style="width` remains in pushed XML
- [ ] `verification: runVerificationPlan(plan, {stage: pre-check-in}) ok:true` (if code or docs changed)

✓ Check: one primary goal, AC are pass/fail, non-goals prevent scope creep.

---

### 3. Instructions — do A→B→C, no asking, no guessing, fail closed if input missing

Deterministic flow: **template + data → storage XML → width-cleanup → upsert**. Same order every run.

```
1. Validate Inputs against §6 schema — if missing/invalid → return FAIL_CLOSED with reason naming the missing field.
2. Load Context slice per §5 — resolve productId via productService.getTeamConfig(productId) to obtain spaceKey defaults and template registry; if productId unknown or templateId not in registry → FAIL_CLOSED citing which lookup was empty.
3. Render storage XML: load template by templateId, substitute data placeholders ({{releaseName}}, {{ragChip}}, {{rows}}, etc.) via shared template renderer; validate XML well-formedness (parseable, no <!DOCTYPE html> wrapper, no <html> wrapper) — if malformed → FAIL_CLOSED citing templateId + parse error.
4. ALWAYS run confluence-width-cleanup skill on storageXml before upsert — ALWAYS run confluence-width-cleanup on the rendered XML — remove style="width: …" on tables, delete <colgroup> sections, normalize fixed-width <div> wrappers; preserve all Confluence macros (<ac:*>, <ri:user>, <ac:task-list>), user references, task lists, and citation footer blocks. This step is an always-run guarantee — no page lands without it. Record removedCount in provenance.
5. Upsert to Confluence via confluenceConnector — resolve target:
   a. If target.pageId provided → getPage(pageId) → updatePage(pageId, cleanedXml, version+1)
   b. Else if target.parentId + target.title provided → findChildByTitle(parentId, title) → if found, updatePage; else createPage(spaceKey, parentId, title, cleanedXml)
   c. Else if bulk targets[] provided → for each target, repeat a/b in parallel with rate-limit awareness (use confluenceConnector retry logic); collect created/updated/failed with links
   d. Bulk: max fan-out 3 concurrent (see §7 Guardrails); queue excess.
6. Return Outputs per §6 mapping — pageId, pageUrl, version, citations, provenance (tools called, dataScope, timestamp, removedCount). No extra fields, no rewording by judgement.
```

**Rules:**

- No asking — all inputs come from the caller (orchestrator or originating agent). This workflow never prompts the user.
- No guessing — if `templateId`, `data`, `target` (or `targets[]`), or `productId` is absent/invalid, fail closed. The orchestrator handles disambiguation, not this workflow.
- Same order every run — step 4 (width-cleanup) always runs before step 5 (upsert); never skip or reorder.
- If any tool returns empty/error → fail closed with `reason` citing which tool + what was missing.
- Scheduled jobs (e.g. Monday weekly status) may skip per-push human confirmation only if pre-authorised in `productService.getAudienceOverrides()`; otherwise preview → confirm → upsert (D26 HITL queued while gate open, draft class).

✓ Check: steps are numbered, deterministic, and reference only tools in §4 and context in §5; fail-closed path explicit; width-cleanup always-run guarantee stated.

---

### 4. Tools — allowlist, nothing else reachable

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `confluenceConnector.getPage(pageId)` | `read` | Fetch current storage XML + version for read-modify-write | `shared/connectors/confluenceConnector` |
| `confluenceConnector.findChildByTitle(parentId, title)` | `read` | Resolve existing child page by title (CQL `parent = X AND title = "Y"`) | `shared/connectors/confluenceConnector` |
| `confluenceConnector.createPage({ spaceKey, parentId, title, bodyStorage })` | `draft` | Create new page under parent in space | `shared/connectors/confluenceConnector` |
| `confluenceConnector.updatePage({ pageId, title, bodyStorage, expectedVersion })` | `draft` | Replace page body, version = expectedVersion + 1 | `shared/connectors/confluenceConnector` |
| `confluenceConnector.upsertPage(...)` | `draft` | Convenience wrapper: findChildByTitle → createPage or updatePage (used by `confluencePublishService`) | `shared/connectors/confluenceConnector` via `shared/services/confluencePublishService` |
| `confluenceWidthCleanup(storageXml)` | `draft` | Remove width constraints (style="width", colgroup, fixed-width div wrappers) while preserving macros/citations — always-run guarantee before every push | `agent-pack/lighthouse/skills/confluence-width-cleanup/SKILL.md` via `shared/services/confluenceWidthCleanup` |
| `confluenceConnector.appendStructuredRow({ pageId, tableMarkerId, rowStorageFormat })` | `draft` | Append audit-log row to marker-anchored table (D30 date-change audit) — with version-conflict retry | `shared/connectors/confluenceConnector` |
| `productService.getTeamConfig(productId)` | `read` | Resolve spaceKey defaults, template registry, teamBoardConfig for product-agnostic tenancy | `shared/services/productService` |
| `productService.getAudienceOverrides(productId)` | `read` | Check pre-authorised scheduled-job bypass for HITL | `shared/services/productService` |

**Connector rule — one module per system:** All outside calls go through the 5 canonical connectors in `shared/connectors/` — `jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` (`aiConnector` separate for LLM). No parallel client, no direct `fetch` to Confluence. JIRA Data Center auth is `Authorization: Bearer <PAT>` only (D40). This workflow owns only Confluence writes; it never calls `jiraConnector` directly — the caller fetches JIRA data and passes `data` in.

**Derive rule — one feature, one place:** Calculations (signals, buckets, rates, page math) live in `shared/services/` or `shared/domain/` — not inside the workflow. This workflow calls `confluenceWidthCleanup` and `confluenceConnector`; it does not reimplement XML transforms. Template rendering lives in `shared/templates/confluence/` (Phase F) or `apps/tpm-confluence-tools/templates/` (today) — one place per D3.

**Tool-class policy (manifest wins if conflict):**

| Class | Policy |
|---|---|
| `read` | auto — must cite source afterward (see References: citation-first D10) |
| `draft` | auto — human sends (e.g. draft Confluence page preview); HITL queued while D26 open for mutate-class writes |
| `mutate` | human-gated — propose → queue → approved role executes `execute()`; never auto while gate open |

> If this card says `draft` but `manifest.json` says `mutate`, **manifest wins**. Fix via manifest PR (D44/D45).

✓ Check: every tool has a declared class matching `manifest.json`; no tool outside this table is reachable; connectors are the 5 canonical modules; width-cleanup always-run guarantee declared.

---

### 5. Context — what dataset slice it needs

> Product-agnostic — resolve product config via `productService`, never hardcode (D1).

**Always load:**

- `productService.getTeamConfig(productId)` → `spaceKey`, `defaultParentId`, `templateRegistry`, `sprintCalendar` (no default — throw if missing)
- Active release set (`status:active`) for the product when `data.release` references a release

**Dataset slice (pick one — check one):**

- [x] **Group 1 only** — committed scope for one release (e.g. `labels = "<release>-all"` minus long-term-funded). Use for: single-release status pages, gate check pages. Smaller, faster.
- [ ] **Groups 1+2+3** — committed + stretch + long-term / backlog for the release family. Use for: portfolio overview pages that show moved-out + long-term funded sections.

> Why Group 1 only by default: this workflow publishes whatever the caller composed — most callers (TPM weekly, RM readiness, Team Executive report) compose from Group 1. When a caller needs Groups 1+2+3 (e.g. portfolio overview page), it passes `data.includeBuckets: ["group1","group2","group3"]` and the workflow renders all three sections — but the workflow itself does not choose the slice; the caller does.

**Conditionally:**

- `context/domain/release-gates.md` when `data.gateDates` present
- `context/pages/<page>.md` when publishing to a specific page brief (e.g. `dependency-view.md`)
- `context/domain/cross-team-dependencies.md` when publishing dependency-tracking page
- `teamBoardConfig.json` via `productService` for spaceKey/parentId defaults

**Never load:** whole pack, unrelated product configs, or host-local mirrors.

**Product-agnostic rule:** Every product literal (project key like `NDB`, label prefix, release prefix, custom field ID, space key) comes from `productService` via `productId`. Same workflow runs for NDB, DataLens, or any future product with no code change (D1). Space keys like `ENG`, `NDB`, `DATA` are never hardcoded in workflow code.

✓ Check: dataset slice is checked (Group 1 default with reason); no hardcoded product strings; `productService` is the sole config source (D1).

---

### 6. Inputs/Outputs contract — typed JSON Schema with example (Inputs → Outputs)

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — confluence-publish",
  "type": "object",
  "required": ["productId", "templateId", "data", "target"],
  "properties": {
    "productId": { "type": "string", "description": "product id — resolved via productService for spaceKey/templateRegistry (D1)" },
    "templateId": { "type": "string", "description": "template registry key — e.g. weekly-status-v2, team-exec-report, release-plan, dependency-tracking" },
    "data": {
      "type": "object",
      "description": "structured payload the calling agent composed — release, teams, FEATs, gate dates, dependency graph, citations — no freeform prose without source",
      "required": ["body"],
      "properties": {
        "body": { "type": "object", "description": "arbitrary payload matching templateId placeholder schema" },
        "citations": { "type": "array", "items": { "type": "object" }, "description": "source citations the caller collected (JQL, jiraUrls, snapshot ids)" },
        "release": { "type": "string", "description": "release label if release-scoped — e.g. NDB-3.0" }
      },
      "additionalProperties": true
    },
    "target": {
      "type": "object",
      "description": "single-target upsert — one of pageId OR parentId+title",
      "properties": {
        "pageId": { "type": "string", "description": "existing page id for update path" },
        "parentId": { "type": "string", "description": "parent page id for create/findChildByTitle path" },
        "title": { "type": "string", "description": "page title — required for create/find path" },
        "spaceKey": { "type": "string", "description": "Confluence space key — defaults via productService if omitted (D1)" }
      },
      "additionalProperties": false
    },
    "targets": {
      "type": "array",
      "description": "bulk-target alternative — array of target objects for team-per-page fan-out (Phase D2 bulk creation)",
      "items": {
        "type": "object",
        "properties": {
          "pageId": { "type": "string" },
          "parentId": { "type": "string" },
          "title": { "type": "string" },
          "spaceKey": { "type": "string" }
        }
      }
    },
    "dryRun": { "type": "boolean", "default": false, "description": "if true, render + cleanup but do not upsert — return cleanedXml only" },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — confluence-publish",
  "type": "object",
  "required": ["verdict", "page", "provenance"],
  "properties": {
    "verdict": { "type": "string", "enum": ["PASS","FAIL","FAIL_CLOSED"], "description": "deterministic outcome — no judgement words" },
    "page": {
      "type": "object",
      "required": ["pageId", "pageUrl", "title", "version", "spaceKey"],
      "properties": {
        "pageId": { "type": "string", "description": "Confluence page id from connector response — never invented" },
        "pageUrl": { "type": "string", "format": "uri", "description": "full Confluence page URL — baseUrl + /wiki/spaces/<spaceKey>/pages/<pageId>" },
        "title": { "type": "string" },
        "version": { "type": "integer", "description": "new version number after upsert" },
        "spaceKey": { "type": "string" }
      }
    },
    "pages": {
      "type": "array",
      "description": "bulk results — one entry per targets[] element",
      "items": {
        "type": "object",
        "properties": {
          "pageId": { "type": "string" },
          "pageUrl": { "type": "string" },
          "title": { "type": "string" },
          "version": { "type": "integer" },
          "spaceKey": { "type": "string" },
          "status": { "type": "string", "enum": ["created","updated","failed"] },
          "error": { "type": "string" }
        }
      }
    },
    "provenance": {
      "type": "object",
      "required": ["tools","dataScope","timestamp","removedCount"],
      "properties": {
        "tools": { "type": "array", "items": { "type": "string" }, "description": "tools called in order — e.g. [\"confluenceWidthCleanup\",\"confluenceConnector.getPage\",\"confluenceConnector.updatePage\"]" },
        "dataScope": { "type": "string", "description": "e.g. ndb:NDB-3.0:template:weekly-status-v2" },
        "timestamp": { "type": "string", "format": "date-time" },
        "removedCount": { "type": "integer", "description": "number of width artifacts removed by confluence-width-cleanup — always present, even if 0 — proves always-run guarantee" },
        "cleanedXmlPreview": { "type": "string", "description": "first 500 chars of cleaned storage XML for audit (dryRun or on request)" }
      }
    },
    "reason": { "type": "string", "description": "present only when verdict is FAIL_CLOSED — names missing field or failing tool" }
  },
  "additionalProperties": false
}
```

**Example (Inputs → Outputs):**

```json
// Inputs
{
  "productId": "ndb",
  "templateId": "weekly-status-v2",
  "data": {
    "release": "NDB-3.0",
    "body": {
      "releaseName": "NDB-3.0",
      "ragChip": "AMBER",
      "teams": [{ "name": "storage", "delta": "+2 stories" }],
      "blockers": [{ "key": "FEAT-100", "reason": "blocked by ENG-200" }]
    },
    "citations": [
      { "kind": "jql", "jql": "fixVersion = \"NDB-3.0\"", "jiraUrl": "https://jira.example.com/issues/?jql=..." }
    ]
  },
  "target": { "parentId": "123456", "title": "Weekly Status — NDB-3.0 — 2026-W20", "spaceKey": "ENG" },
  "audience": "tpm"
}

// Outputs
{
  "verdict": "PASS",
  "page": {
    "pageId": "789012",
    "pageUrl": "https://confluence.example.com/wiki/spaces/ENG/pages/789012",
    "title": "Weekly Status — NDB-3.0 — 2026-W20",
    "version": 3,
    "spaceKey": "ENG"
  },
  "provenance": {
    "tools": ["confluenceWidthCleanup", "confluenceConnector.findChildByTitle", "confluenceConnector.updatePage"],
    "dataScope": "ndb:NDB-3.0:template:weekly-status-v2",
    "timestamp": "2026-12-15T10:00:00.000Z",
    "removedCount": 4
  }
}
```

✓ Check: schemas are valid JSON Schema, `required` lists match handler, example validates against schemas, no invented keys.

---

### 7. Evaluator + Guardrails

#### Evaluator — KPI VERDICT/SCORE, fail closed, no judgement

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 schema | no extra/missing fields |
| Verdict correct | Recompute verdict from tool outputs per rule table — `all tools succeeded → PASS`, `tool error or missing input → FAIL_CLOSED`, `Confluence 403/429 → FAIL_CLOSED with reason` | `verdict` matches recomputed rule |
| Page sourced | `page.pageId` equals `confluenceConnector` response `id` | id matches connector return, not invented |
| Width-cleanup always-run | Assert `provenance.removedCount` present and `provenance.tools` contains `confluenceWidthCleanup`; fetch pushed page body and assert no `style="width` remains | `removedCount` present + no width styles in landed page |
| Well-formed XML | Parse `cleanedXmlPreview`/landed body as XML | no parse error, no `<!DOCTYPE>` wrapper |
| Citation preserved | If `data.citations` provided, landed page footer contains citation block per `citation-first-output.mdc` | footer present with ≥1 citation |
| Bulk completeness | When `targets[]` provided, `pages.length === targets.length` and every entry has `pageId` or `error` | counts match, no silent drops |
| Fail-closed correct | Send Inputs missing `templateId` → workflow returns `FAIL_CLOSED` | `verdict: FAIL_CLOSED` + `reason` names missing field |

**Verdict values (fixed — no synonyms):**

| Verdict | Meaning | When |
|---|---|---|
| `PASS` | Publish succeeded | `confluenceConnector` returned pageId + version |
| `FAIL` | Publish attempted but Confluence error (auth, quota, malformed) | `confluenceConnector` threw with statusCode — `reason` cites statusCode + tool |
| `FAIL_CLOSED` | Workflow could not run | missing input, empty dataset, templateId not in registry — includes `reason` |

No judgement words (`risky`, `healthy`, `good`, `concerning`) — only `PASS`/`FAIL`/`FAIL_CLOSED`.

#### Guardrails — what to refuse + budget (fail closed, deterministic)

**Refuse (return `FAIL_CLOSED` with `reason`):**

- Missing or invalid Inputs per §6 schema — fail closed, do not guess or ask.
- `templateId` not found in template registry for `productId` — cite registry + missing key.
- `target` has neither `pageId` nor (`parentId` + `title`) — fail closed citing target shape.
- Empty `data.body` — fail closed citing "no payload to render".
- Request to do anything outside §4 Tools — not reachable, refuse.
- Request to bypass `productService` and use hardcoded `spaceKey` literals — refuse (product-agnostic rule D1).
- Request to skip `confluence-width-cleanup` — refuse; always-run guarantee is non-negotiable.
- Request to push without preview while D26 HITL gate is open and caller lacks pre-authorised override — queue as `draft`, do not auto-mutate.

**Budget — hard limits, fail closed on exceed:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run (single target) | `5` (getPage + findChildByTitle + widthCleanup + createPage/updatePage + optional appendRow) | stop, return `FAIL_CLOSED` with `reason: budget_exceeded` |
| Max tool calls / run (bulk) | `5 * targets.length` with global cap `50` | stop, return partial `pages` with `FAIL_CLOSED` + `reason: budget_exceeded` |
| Max fan-out (bulk upsert concurrency) | `3` concurrent | queue excess, never unbounded |
| Max wall-clock / run (single) | `30s` | abort, `FAIL_CLOSED` citing which connector timed out |
| Max wall-clock / run (bulk) | `120s` | abort remaining targets as `failed: timeout`, return partial `pages` |
| Max output items (bulk) | `100` pages per run | paginate or return `FAIL_CLOSED` asking caller to split batch |
| Determinism | Same Inputs → same Outputs (no randomness, no Memory/Escalation like agents) | if non-deterministic, bug — fix workflow |

**No Memory / No Escalation like agents:** Unlike bounded agent cards (12 slots with Memory, Escalation, Provenance, Pattern Flavour), this workflow has no memory, no escalation path, no pattern flavour. It is a pure function: Inputs → (storage XML → width-cleanup → upsert) → Outputs. The orchestrator owns memory and escalation.

✓ Check: evaluator is runnable (script or `runVerificationPlan` stage) with pass/fail thresholds; every guardrail has a numeric limit and deterministic exceed action; no judgement in verdict; width-cleanup always-run guarantee verified.

---

## References

- **Product-agnostic** — every product literal (`spaceKey`, `projectKey`, `labelPrefix`, `releasePrefix`) comes from `productService.getXxx(productId)` (`teamBoardConfig.json` + template registry) (D1). No hardcoded `NDB`, `ERA`, `ENG`, or `customfield_*` in workflow code. Same workflow runs for any product (D1).
- **One module per system** — 5 connectors in `shared/connectors/` (`jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` + `aiConnector` separate) (D3). No parallel client. JIRA Data Center auth is `Authorization: Bearer <PAT>` only.
- **Citation-first** — every Confluence page includes a metadata footer with sources (JQL, snapshot, tool name) per `citation-first-output.mdc` (D10). Never invent a ticket key, owner, count, or date. If no source, fail closed.
- **MCP tenancy** — `lighthouse-mcp` (10 tools: 8 shared + 2 product-only) vs `loom-mcp` (8 shared only) per D44/D45. This workflow is product-only (Confluence publish is product surface); builder pack never publishes to product Confluence.
- **Always-run width-cleanup** — `confluence-width-cleanup` is the portable SoT for width normalization. This workflow guarantees it runs on every write path (D3 deterministic publisher). See `agent-pack/lighthouse/skills/confluence-width-cleanup/SKILL.md`.
- **Anthropic blueprint** — frontmatter (`name`/`description`/`whenToUse`) + body (Instructions A→B→C + Inputs/Outputs + Tools allowlist + Constraints + Examples + Evaluator) per `SKILL.md` spec. Building Effective Agents (Dec 2024): Augmented LLM → Workflow → Agent; this workflow is the Workflow/SOP layer; orchestrator-workers sit above it.
- **Manifest wins** — if card `toolClass` conflicts with `manifest.json`, manifest is the source of truth. Update manifest via PR (Phase 5).

## Review checklist (all 7 slots)

- [ ] 1 Identity filled — SOP one-liner + whenToUse trigger testable
- [ ] 2 Goal is one deterministic outcome with testable Inputs→Outputs AC + non-goals
- [ ] 3 Instructions are A→B→C in fixed order (template→XML→width-cleanup→upsert), no asking, no guessing, fail closed if input missing, width-cleanup always-run guarantee
- [ ] 4 Tools enumerated with `toolClass` matching `manifest.json`; manifest wins on conflict; one-module-per-system respected (D3); width-cleanup in tool list
- [ ] 5 Context minimal — dataset slice checked (Group 1 default vs 1+2+3) with reason; productService is sole config source (D1)
- [ ] 6 Inputs/Outputs contract is typed JSON Schema with working example; Inputs → Outputs deterministic
- [ ] 7 Evaluator runnable with KPI VERDICT/SCORE + fail closed, no judgement; Guardrails have numeric budget + refusal set; truncated never silent N/A (publish has no truncation — graph workflow owns it)
