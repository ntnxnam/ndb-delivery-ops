---
name: feature-exec-summary
description: "Produce 3-mode AI summary: one-feature tree, all-features+PSI/Epics/tickets, or release+3 buckets Groups 1/2/3"
whenToUse: "When ops-assistant routes to ai-summary based on page context (Release Brief/Dashboard → Mode 2, feature drill → Mode 1, Groups 1/2/3 dashboard → Mode 3)"
audience: portfolio_mgr
pack: lighthouse
version: 1.0.0
owner: ai-summary-specialist
status: active
decisions: [D1, D3, D10, D38, D44]
---

# Feature Exec Summary — Bounded Skill Card (v1 — net new per §9 Phase 3)

> **Net new per §4.3 + §7 of `docs/plans/lighthouse-rearchitect-plan.md`.** Template: `agent-pack/shared/BOUNDED_SKILL_CARD_TEMPLATE.md` v1 (7-slot). No legacy skill replaced — `team-exec-briefing:briefing` (RAG+blockers+7-day, executive audience) stays separate; this skill serves Release Brief/Dashboard/Groups 1/2/3 surfaces with PSI/Epics/ticket payload.

### 0. Frontmatter

```yaml
---
name: "feature-exec-summary"
description: "Produce 3-mode AI summary: one-feature tree, all-features+PSI/Epics/tickets, or release+3 buckets Groups 1/2/3"
whenToUse: "When ops-assistant routes to ai-summary based on page context (Release Brief/Dashboard → Mode 2, feature drill → Mode 1, Groups 1/2/3 dashboard → Mode 3)"
audience: "portfolio_mgr"
pack: lighthouse
version: "1.0.0"
owner: "ai-summary-specialist"
status: active
decisions: [D1, D3, D10, D38, D44]
---
```

✓ Check: frontmatter has `name`, `description`, `whenToUse`; `name` matches folder `feature-exec-summary`; `audience` is from frozen 11 (`portfolio_mgr`).

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Feature Exec Summary |
| **One-liner** | Produce a cited feature/release/3-bucket summary — one-feature tree, all-features + PSI/Epics/tickets, or release + Groups 1/2/3 — so the Release Brief/Dashboard/Groups dashboard page can render the Release Payload. |
| **When to use** | Page-context routing table per §7.1: one-feature drill (user clicked feature row or asked "summary for FEAT-123") → Mode 1; Release Brief/Dashboard whole-release view (user asks "summary for NDB-3.0" or `ops-assistant` sees `release + productId` with no `featureKey`) → Mode 2; Groups 1/2/3 dashboard ("what's in NDB-3.0 including moved-out and long-term" or `futureReleases[]` present) → Mode 3. If page context ambiguous, caller ASKS — this skill never prompts. |
| **When NOT to use** | For Team Executive RAG + risk register (use `team-exec-briefing`), for TPM phase/KPI fetches (`tpm-phase-fetch`), for weekly status email (`weekly-status-email`), for dependency-only walks (`dependency-walk`), or for gate-date mutation (`release-gate-ops`). |
| **Pack / tenancy** | `lighthouse` — product (10 tools: 8 shared `mcp/shared/tools/` + 2 product-only `mcp/lighthouse/src/tools/`); shared source `mcp/shared/tools/` + `shared/` `@portfolio-delivery-ops/*` per **D44/D45** |

✓ Check: trigger is testable — given Inputs `mode:1 + featureKey` this skill fires Mode 1; given `mode:2 + productId+release` it fires Mode 2; given `mode:3 + productId+release+futureReleases[]` it fires Mode 3; no other input shape matches.

---

### 2. Goal — one deterministic outcome, testable Inputs→Outputs

**Goal:** For the caller-provided `mode` (1, 2, or 3), fetch the corresponding payload via canonical `payloadJqlService` + `releaseDatasetService` + `jiraConnector` + `dependency-graph` workflow, then return `{ mode, payload, citations, refreshedAt, bucketCounts? }` with deterministic shape — same Inputs → same Outputs.

**Non-goals:**
- Does not decide mode — `ops-assistant` (via `ai-summary-specialist`) classifies from page context per §7.1 routing table; this skill executes the mode it is given.
- Does not mutate JIRA, Confluence, or schedules — read-only fetch + derive + return (**D26** never triggered).
- Does not publish email or Confluence page — `tpm-report` / `weekly-status-email` / `confluence-publish` workflow own publish paths.
- Does not re-derive gate math or risk register — delegates narrative composition to `aiConnector.chatCompletion` via the `feature-exec-summary` prompt only when called by `ai-summary-specialist` (this skill's deterministic path returns structured payload + citations; generative composition is the card's §3 step 4, not this SOP's core).

**Done when (acceptance criteria):**
- [ ] Inputs → Outputs contract passes per §6 — given example Inputs for each mode, produces example Outputs exactly (mode, payload shape, citations with `jql + ts + jiraUrl` or `issuelink# @ ts`, `refreshedAt` ISO-8601, `bucketCounts` bucket-labelled when Mode 3).
- [ ] Every output `payload` key/citation count is sourced from a tool response (`jiraConnector.getIssue`/`searchAll`, `payloadJqlService.*`, `releaseDatasetService.fetchReleaseData`, `dependency-graph` workflow, `productService.getXxx`) — no invented ticket keys, PSI names, counts, or dates (`unknownKeysInReply: []`).
- [ ] Mode 3 never shows Group 1 count as "release total" — Groups 1/2/3 labelled with per-bucket counts + Group 2 `was → now` + Group 3 horizon releases from `futureReleases[]`.
- [ ] `verification: runVerificationPlan(plan, {stage: pre-check-in}) ok:true` (per-mode fixture included).

✓ Check: one primary goal (deterministic fetch+compose per mode), AC pass/fail, non-goals prevent scope creep (no mode decision, no mutate, no publish, no invented keys).

---

### 3. Instructions — do A→B→C, no asking, no guessing, fail closed if input missing

```
1. Validate Inputs against §6 schema — if mode missing/invalid or required field for that mode absent (Mode 1: featureKey; Mode 2: productId+release; Mode 3: productId+release — futureReleases[] may be empty) → return FAIL_CLOSED with reason naming the missing field; do not guess, do not prompt.
2. Load Context slice per §5 — resolve productService.getTeamConfig(productId) → projectKey/labelPrefix/releasePrefix/sprintCalendar (throw if sprintCalendar missing per D34) + active releases for validation; load releaseDatasetService dataset slice: Groups 1+2+3 when Mode 3, else Group 1; conditionally load release-gates when gate dates appear in tree/payload, dependency_rule when deps appear. If productService returns empty for productId → FAIL_CLOSED citing which lookup failed.
3. Call Tools per §4 in listed per-mode order — same calls every run for that mode; parallel only where marked parallel:
   Mode 1: jiraConnector.getIssue(featureKey) → BFS via jiraConnector.getIssue/searchAll (chunked Parent Link / Epic Link via chunkKeys) for children → dependency-graph workflow for upstream Blocks (lane split per dependency_rule) — BFS capped maxDepth 5.
   Mode 2: payloadJqlService.buildReleasePayloadJql(productId, release) (6-bucket union) → releaseDatasetService.fetchReleaseData (56-col derived + deriveSignals) → group by PSI → Epics under PSI → orphans — single fetch path, no Group 2/3.
   Mode 3: Mode 2 (Group 1) + payloadJqlService.getMovedOutQuery(release) → fetch + was→now derivation from live fixVersions[] + payloadJqlService.getLongTermProjectsQuery({futureReleases}) / getLongTermEpicsQuery({futureReleases}) / getLongTermWorkQuery({futureReleases}) → 3 Group 3 buckets (skip any query returning '' when futureReleases empty; dedupe within releaseKey for sidecars) — Group 1/2/3 fetches may run parallel up to 3 concurrent.
4. Derive Outputs per §6 mapping — no extra fields, no rewording by judgement: assemble payload tree (Mode 1) or grouped PSI/Epics/orphans (Mode 2) or 3-section current/moved-out/long-term with per-bucket counts+reasons+horizons (Mode 3); collect citations (jql+ts+jiraUrl per bucket + issuelink# @ ts per dep edge) + refreshedAt (ISO-8601 from live fetch) + bucketCounts (Mode 3; Mode 2 has Group 1 bucket breakdown).
5. Return Outputs + provenance row (tools called, dataScope productId:releaseName:Group slice, timestamp ISO-8601, mode) — every claim traceable to tool output; replySha256 covers rendered payload; unknownKeysInReply empty.
```

**Rules:**
- No asking — all Inputs come from the caller (`ops-assistant` via `ai-summary-specialist`). This skill never prompts the user. Disambiguation is the card's §3 step 1.
- No guessing — if `release`, `productId`, `featureKey` (Mode 1), or any required field is absent/invalid, fail closed with `FAIL_CLOSED` + `reason` citing the missing field. The orchestrator handles ASK (active releases/products), not this skill.
- Same order every run for that mode — step 2 always before step 3, step 3 always before step 4; per-mode tool order fixed per table in §4.
- If any tool returns empty/error → fail closed with `reason` citing which tool + what was missing (e.g. `releaseDatasetService.fetchReleaseData returned 0 items for productId=ndb release=NDB-3.0 — verify active release per D13`); partial success not allowed for this skill (contrast `tpm-phase-fetch` which tolerates per-KPI failure).

✓ Check: steps numbered, deterministic, reference only tools in §4 and context in §5; fail-closed path explicit for every missing-input and empty-dataset case; per-mode tool tables present.

---

### 4. Tools — allowlist, nothing else reachable

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.getIssue(key, fields)` | `read` | Mode 1: fetch feature/Epic/work item by key with `summary, status, fixVersions, issuelinks, parent, components, labels, description` — live status via `status`/`statusCategory` expanded fields | `shared/connectors/jiraConnector` |
| `jiraConnector.searchAll(jql, { maxIssues, pageSize, perPageDelayMs })` | `read` | Mode 1 BFS child expansion (chunked `Parent Link IN (...)` / `Epic Link IN (...)` via `payloadJqlService.chunkKeys`) + Mode 3 Group 2/3 fetches where JQL returns issue sets | `shared/connectors/jiraConnector` |
| `payloadJqlService.buildReleasePayloadJql(release, options?)` | `read` | Mode 2 + Mode 3 Group 1: 6-bucket union — `top_level_projects` (fixVersion=in release AND issueType in Feature/Initiative) + `epics_of_projects` (portfolioChildrenOf 1A) + `work_toward_project` (issuesInEpics of 1A Epics) + `standalone_epics` (fixVersion=in release AND Parent Link empty) + `work_toward_standalone_epic` (issuesInEpics of standalone Epics) + `direct_tickets` (fixVersion/arelease AND Epic Link empty) — order is dedup priority (parents before children) | `shared/services/payloadJqlService` |
| `payloadJqlService.getMovedOutQuery(release)` | `read` | Mode 3 Group 2: `fixVersion was X AND fixVersion not in (X) AND status not in (Cancelled)` — single broad query; bucket classification (1A/1B/2/3/4/5) derived in-memory from `issuetype` + `Portfolio Parent Key`/`Epic Link Key` hierarchy fields; hygienic vs needs-cleanup from parent fixVersion match | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTermProjectsQuery({ futureReleases })` | `read` | Mode 3 Group 3 bucket 1: `issueType in (Feature, Initiative) AND fixVersion in (futureReleases) AND status not in (Cancelled)` — returns `''` when `futureReleases` empty (caller skips fetch) | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTermEpicsQuery({ futureReleases })` | `read` | Mode 3 Group 3 bucket 2: `portfolioChildrenOf("issueType in (Feature, Initiative) AND fixVersion in (futureReleases)") AND issueType=Epic AND fixVersion in (futureReleases)` — click-through JQL; fetch via `jqlEpicsByParentKeys` | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTermWorkQuery({ futureReleases })` | `read` | Mode 3 Group 3 bucket 3: `issuesInEpics("portfolioChildrenOf(issueType in (Feature, Initiative) AND fixVersion in (futureReleases)) AND issueType=Epic")` — click-through JQL; fetch via `jqlWorkByEpicKeys`; returns `''` when `futureReleases` empty | `shared/services/payloadJqlService` |
| `releaseDatasetService.fetchReleaseData(jql, { includeDerived, projectKey?, labelPrefix })` | `read` | Mode 2 + Mode 3 Group 1: fetch + assemble 56-col `ProcessedTicketWithDerived` + `deriveSignals` — project-agnostic (D36: no `project = ERA` filter; buckets sufficient); sidecars (wishlist/deferred/extension) intersect but not in union | `shared/services/releaseDatasetService` |
| `dependencyService.upstreamOf/downstreamOf` via `dependency-graph` workflow | `read` | Mode 1 linked deps — BFS walk with `visited` + cycle detection + `truncated` flag; lane split Blocks vs Relates/Cloners vs companion bundle (same `fixVersion+parent+paired team` → bundle per `domain/dependency_rule.md`); misused-Blocks → suggest Relates flag | `shared/services/dependencyService` + `agent-pack/lighthouse/workflows/dependency-graph.md` |
| `productService.getTeamConfig(productId)` / `productService.listActiveReleases(productId)` / `productService.getTeamForTicket(productId, ticket)` | `read` | Resolve `projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar` (D34 — throw if missing) + validate `release` is `status:active` + team attribution via `components → team` mapping (D1/D43) — sole config source | `shared/services/productService` |

**Connector rule — one module per system:** All outside calls go through the 5 canonical connectors in `shared/connectors/` — `jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` (`aiConnector` separate for LLM). No parallel client, no direct `fetch` to JIRA/Confluence/GitHub/Slack/email. JIRA Data Center auth is `Authorization: Bearer <PAT>` only (**D40**).

**Derive rule — one feature, one place:** Calculations (6-bucket dedup, `deriveSignals`, PSI grouping, `was → now` derivation, `futureReleases[]` horizon mapping, sprint rates, bundle-first page math) live in `shared/services/` or `shared/domain/` — not inside the skill. The skill calls the service; it does not reimplement it. (**D41**)

**Tool-class policy (manifest wins if conflict):**

| Class | Policy |
|---|---|
| `read` | auto — must cite source afterward (`jql + ts + jiraUrl` or `issuelink# @ ts` or `fetchReleaseData @ ts` with `refreshedAt`) |
| `draft` | auto — human sends (e.g. draft email, draft Confluence page — not used by this skill) |
| `mutate` | human-gated — propose → queue → approved role executes `execute()`; never auto while gate open (not used by this skill) |

> If this card says `read` but `manifest.json` says `mutate`, **manifest wins**. Fix via manifest PR.

✓ Check: every tool has a declared class matching `manifest.json`; no tool outside this table is reachable; connectors are the 5 canonical modules + `shared/services` domain derives; all `payloadJqlService` methods named correctly (`buildReleasePayloadJql`, `getMovedOutQuery`, `getLongTermProjectsQuery`, `getLongTermEpicsQuery`, `getLongTermWorkQuery`).

---

### 5. Context — what dataset slice it needs

**Read when the task needs it:**
- `productService.getTeamConfig(productId)` → `projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar` (no default — throw if missing per **D34**)
- Active release set (`status:active` per **D13**) for the product via `productService.listActiveReleases(productId)` — validates `release` input; source of ASK options for orchestrator
- `jiraFieldsConfig.json` field IDs (never hardcode `customfield_*`) — consumed via `productService` + `releaseDatasetService.RELEASE_DATASET_FIELDS`

**Dataset slice (pick one — check one per mode; skill loads the slice its Inputs request):**
- [x] **Group 1 only** — committed scope for one release via `payloadJqlService.buildReleasePayloadJql(productId, release)` → `releaseDatasetService.fetchReleaseData` (6 buckets: `top_level_projects` / `epics_of_projects` / `work_toward_project` / `standalone_epics` / `work_toward_standalone_epic` / `direct_tickets`). Use for: **Mode 1** (feature subtree still rooted in Group 1 hierarchy) and **Mode 2** (all-features + PSI/Epics/tickets = Group 1 grouped payload). Smaller, faster; labelled "Group 1 (committed)" or "Release Payload (Group 1, 6 buckets)".
- [x] **Groups 1+2+3** — committed + stretch + long-term / backlog for the release family via Mode 2 + `getMovedOutQuery(release)` (Group 2: `fixVersion was X AND fixVersion not in (X)`) + `getLongTermProjectsQuery/getLongTermEpicsQuery/getLongTermWorkQuery({ futureReleases })` (Group 3: 3 buckets, each deduped within `releaseKey` for sidecars). Use for: **Mode 3** (release + 3 buckets dashboard — current + moved-out + long-term funded). Larger, full picture; labelled `Group 1 (committed)` / `Group 2 (moved out — was X → now Y)` / `Group 3 (long-term funded across futureReleases[])` with per-bucket counts — never show Group 1 as "release total".

> Why this split: Group 1 is the release commitment — what `fixVersion = X` currently contains (6 buckets, dedup parents-first). Group 2 (moved-out) is changelog-derived ("was X, not now X") — single broad JQL, bucket classification in-memory; Group 3 (long-term funded) is `futureReleases[]` → 3 buckets — each query returns `''` when `futureReleases` empty so callers skip fetch. Mode 1/2 need Group 1 only (feature or current-release view); Mode 3 needs all three to answer "including moved-out and long-term".

**Conditionally:**
- `context/domain/release-gates.md` when gate dates appear in tree/payload (CC/CG/PG/EC/RTM, `latestPassedMarker`, `markers.commitGate.label` — for  `__`-style callouts folded into PSI/bucket rows)
- `context/pages/release-brief.md` when Release Brief page is the consumer (Mode 2 PSI hierarchy rendering)
- `context/pages/feature-dashboard.md` + `context/pages/project-status.md` when feature drill page is the consumer (Mode 1 tree rendering)
- `context/domain/dependency_rule.md` + `context/domain/cross-team-dependencies.md` when deps appear in tree (Mode 1 Blocks lane + companion bundle split per §6)

**Never load:** whole pack, unrelated product configs (scope by `productId`), host-local mirrors (`.cursor/context/` is symlink via harness).

**Product-agnostic rule:** Every product literal (`projectKey` like `NDB`, `ERA`, `labelPrefix`, `releasePrefix`, `customfield_*`, release names like `NDB-3.0`) comes from `productService` via `productId`. The same skill runs for NDB, DataLens, or any future product with no code change. (**D1**, `no-hardcoding.mdc`, `product-agnostic.mdc`)

✓ Check: dataset slice is checked per mode (Group 1 vs Groups 1+2+3) with reason; no hardcoded product strings; `productService` is the sole config source; `sprintCalendar` missing throws per **D34**.

---

### 6. Inputs/Outputs contract — typed JSON Schema with example (Inputs → Outputs)

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — feature-exec-summary",
  "type": "object",
  "required": ["mode", "productId"],
  "properties": {
    "mode": { "type": "integer", "enum": [1, 2, 3], "description": "1 = one-feature tree, 2 = all-features+PSI/Epics/tickets, 3 = release+3 buckets Groups 1/2/3" },
    "featureKey": { "type": "string", "pattern": "^[A-Z]+-\\d+$", "description": "Mode 1 only: Feature/Initiative/X-FEAT/Capability key (e.g. FEAT-123). Required when mode=1." },
    "productId": { "type": "string", "minLength": 1, "description": "product id — resolved via productService (e.g. ndb, datalens); tenant that owns release" },
    "release": { "type": "string", "minLength": 1, "description": "Mode 2+3: release label (e.g. NDB-3.0) — must be status:active via productService.listActiveReleases(productId) unless caller explicitly allows planning/shipped. Mode 1: optional — filters tree to that release's fixVersion." },
    "futureReleases": { "type": "array", "items": { "type": "string", "minLength": 1 }, "description": "Mode 3 only: unreleased future versions for Group 3 horizons (e.g. [NDB-3.1, NDB-3.2]) from releaseVersionsEmailConfig.json or page multi-select. May be empty — then Group 3 empty with label 'no long-term horizon selected'." }
  },
  "additionalProperties": false,
  "allOf": [
    { "if": { "properties": { "mode": { "const": 1 } } }, "then": { "required": ["featureKey"] } },
    { "if": { "properties": { "mode": { "const": 2 } } }, "then": { "required": ["release"] } },
    { "if": { "properties": { "mode": { "const": 3 } } }, "then": { "required": ["release"] } }
  ]
}
```

**Outputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — feature-exec-summary",
  "type": "object",
  "required": ["mode", "payload", "citations", "refreshedAt"],
  "properties": {
    "mode": { "type": "integer", "enum": [1, 2, 3] },
    "payload": {
      "type": "object",
      "description": "Mode 1: tree { root, epics[], workItems[], linkedDeps { companions, dependencies, informational }, depth, truncated }. Mode 2: grouped { release, groups: [{ psi, features[], epics[], orphanTickets[] }], orphans, totals }. Mode 3: { group1: Mode2-payload, group2: { movedOut: [{ key, summary, wasRelease, nowRelease, status, team, reason }] }, group3: { horizons: [{ release, buckets: { longTermProjects, longTermEpics, longTermWork } }] } }",
      "required": ["kind"],
      "properties": {
        "kind": { "type": "string", "enum": ["one-feature-tree", "release-psi-grouped", "release-3-buckets"] }
      },
      "additionalProperties": true
    },
    "citations": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["source", "ts"],
        "properties": {
          "source": { "type": "string", "description": "jql string or issuelink#<id> or fetchReleaseData @ jql" },
          "ts": { "type": "string", "format": "date-time" },
          "jiraUrl": { "type": "string", "format": "uri", "description": "JIRA search URL that reproduces the count" },
          "bucket": { "type": "string", "description": "which bucket/bunch this citation covers (e.g. top_level_projects, moved_out, long_term_projects)" }
        }
      },
      "minItems": 1,
      "description": "Every claim traceable to a jql+ts+jiraUrl or issuelink#@ts — 100% coverage"
    },
    "refreshedAt": { "type": "string", "format": "date-time", "description": "ISO-8601 timestamp of the live fetch (not dataset cache staleness)" },
    "bucketCounts": {
      "type": "object",
      "description": "Mode 3 only: per-bucket counts with labels — never collapse Group 1 as total. Mode 2 has counts inside payload.totals.",
      "properties": {
        "group1": { "type": "object", "properties": { "label": { "type": "string" }, "total": { "type": "integer" }, "byBucket": { "type": "object" } } },
        "group2": { "type": "object", "properties": { "label": { "type": "string" }, "total": { "type": "integer" } } },
        "group3": { "type": "object", "properties": { "label": { "type": "string" }, "total": { "type": "integer" }, "byBucket": { "type": "object" }, "byHorizon": { "type": "object" } } }
      }
    },
    "provenance": {
      "type": "object",
      "required": ["tools", "dataScope", "timestamp"],
      "properties": {
        "tools": { "type": "array", "items": { "type": "string" }, "description": "tools called in order (e.g. jiraConnector.getIssue, payloadJqlService.buildReleasePayloadJql, releaseDatasetService.fetchReleaseData, dependencyService.upstreamOf)" },
        "dataScope": { "type": "string", "description": "e.g. productId:releaseName:Group1 or productId:releaseName:Groups1+2+3 or featureKey:tree" },
        "timestamp": { "type": "string", "format": "date-time" }
      }
    },
    "verdict": { "type": "string", "enum": ["PASS", "FAIL", "FAIL_CLOSED"], "description": "PASS = payload complete + cited, FAIL = payload incomplete but returned (e.g. truncated), FAIL_CLOSED = could not run (missing input / empty dataset / tool error) — includes reason" },
    "reason": { "type": "string", "description": "Present when verdict is FAIL or FAIL_CLOSED — names the missing field / empty service / failed tool" }
  },
  "additionalProperties": false
}
```

**Example (Inputs → Outputs):**

```json
// Inputs — Mode 2 (Release Brief / Dashboard)
{
  "mode": 2,
  "productId": "ndb",
  "release": "NDB-3.0"
}

// Outputs — Mode 2 (truncated for readability — full fixture in shared/tests/fixtures/aiSummaryMode2.json)
{
  "mode": 2,
  "payload": {
    "kind": "release-psi-grouped",
    "release": "NDB-3.0",
    "productId": "ndb",
    "groups": [
      {
        "psi": "control-plane",
        "features": [{ "key": "FEAT-100", "summary": "HA controller", "status": "In Progress", "label": "Group 1 — top_level_projects" }],
        "epics": [{ "key": "ERA-200", "summary": "HA leader election", "status": "In Progress", "parentKey": "FEAT-100" }],
        "workItems": [{ "key": "ERA-789", "summary": "leader election", "status": "Done" }],
        "counts": { "features": 3, "epics": 5, "work": 24 }
      }
    ],
    "orphans": [{ "key": "ERA-999", "summary": "loose bug — no Epic Link", "status": "To Do", "bucket": "direct_tickets" }],
    "totals": { "total": 87, "byBucket": { "top_level_projects": 12, "epics_of_projects": 8, "work_toward_project": 35, "standalone_epics": 4, "work_toward_standalone_epic": 13, "direct_tickets": 15 } }
  },
  "citations": [
    { "source": "(fixVersion = NDB-3.0 AND status not in (Cancelled, Backlog) AND issueType in (Feature, Initiative)) OR (issueFunction in portfolioChildrenOf(\"fixVersion = NDB-3.0 ...\")) OR ...", "ts": "2026-12-15T12:30:00.000Z", "jiraUrl": "https://jira.example/rest/api/2/search?jql=...", "bucket": "Group1-6-buckets" }
  ],
  "refreshedAt": "2026-12-15T12:30:00.000Z",
  "provenance": {
    "tools": ["payloadJqlService.buildReleasePayloadJql", "releaseDatasetService.fetchReleaseData", "productService.getTeamConfig"],
    "dataScope": "ndb:NDB-3.0:Group1:6-buckets",
    "timestamp": "2026-12-15T12:30:00.000Z"
  },
  "verdict": "PASS"
}
```

```json
// Inputs — Mode 3 (Groups 1/2/3 dashboard)
{
  "mode": 3,
  "productId": "ndb",
  "release": "NDB-3.0",
  "futureReleases": ["NDB-3.1", "NDB-3.2"]
}

// Outputs — Mode 3 bucketCounts (payload abbreviated — full fixture in aiSummaryMode3.json)
{
  "mode": 3,
  "bucketCounts": {
    "group1": { "label": "Group 1 — Committed to NDB-3.0 (6 buckets)", "total": 87, "byBucket": { "top_level_projects": 12, "epics_of_projects": 8, "work_toward_project": 35, "standalone_epics": 4, "work_toward_standalone_epic": 13, "direct_tickets": 15 } },
    "group2": { "label": "Group 2 — Moved out of NDB-3.0", "total": 12 },
    "group3": { "label": "Group 3 — Long-term funded (NDB-3.1, NDB-3.2)", "total": 18, "byBucket": { "long_term_projects": 8, "long_term_epics": 6, "long_term_work": 4 }, "byHorizon": { "NDB-3.1": 10, "NDB-3.2": 8 } }
  },
  "verdict": "PASS"
}
```

> Fill: replace example keys/values with your SOP's real fields. Every output ticket key must come from a tool response — never invented.

✓ Check: schemas are valid JSON Schema Draft-07, `required` lists match handler, examples validate against schemas, no invented keys (every `FEAT-*`/`ERA-*` in example appears in `citations[].source` or prior fetch result), `futureReleases` empty handled as skip-not-fail.

---

### 7. Evaluator + Guardrails

#### Evaluator — KPI VERDICT/SCORE, fail closed, no judgement

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 JSON Schema via `ajv` (Inputs) + Outputs schema — `required` lists enforced, `additionalProperties: false` respected | no extra/missing fields; `mode` matches `payload.kind` (`1→one-feature-tree`, `2→release-psi-grouped`, `3→release-3-buckets`) |
| Per-mode fixture | Hand-written small fixtures (5–10 tickets per PSI) in `shared/tests/fixtures/aiSummaryMode{1,2,3}.json` — run skill with fixture Inputs, compare Outputs to expected: Mode 1 tree depth + node keys, Mode 2 PSI grouping (PSI sections → Epics → orphans) counts, Mode 3 bucket counts (6+1+3 = 10 logical buckets) | `verdict: PASS` + `score` (metChecks/totalChecks) = `1.0` — every check green |
| Correct payload per mode | Recompute payload from fixture tool outputs: Mode 1 tree from `jiraConnector.getIssue` + `issuelinks`; Mode 2 PSI grouping from `releaseDatasetService.fetchReleaseData` (6-bucket derived + `deriveSignals`); Mode 3 bucket counts from `payloadJqlService` 6 buckets + `getMovedOutQuery` (was→now per live `fixVersions[]`) + `getLongTermProjectsQuery/getLongTermEpicsQuery/getLongTermWorkQuery({futureReleases})` with sidecar dedupe | `payload` counts/assignments match recomputed — no missing node, no mis-bucketed ticket |
| No invented tickets | Every `payload[].key` / `payload.groups[].features[].key` / `payload.groups[].workItems[].key` / TLDR/Situation/Asks keys (when generative layer present) appears in tool response (`jiraConnector.getIssue`/`searchAll`/`fetchReleaseData`/`dependencyService`) — check via `unknownKeysInReply` (regex `^[A-Z]+-\d+$` + JIRA verify per `ticketKeyValidator.ts` if present) | all keys found in source — `unknownKeysInReply: []` |
| Bucket labels present | Mode 2 has `Group 1 (committed)` or `Release Payload (Group 1, 6 buckets)` label with `byBucket` breakdown; Mode 3 has all three `Group 1` / `Group 2 (moved out)` / `Group 3 (long-term funded)` labels with per-bucket counts + horizons + Group 2 `was → now` + Group 3 `futureReleases[]` horizons; Group 1 never shown as "release total" | 100% — all required labels present with correct `label` strings |
| Citation coverage | Every claim (tree node, PSI count, bucket count, dep edge, gate callout) has `citations[]` entry with `jql/ts/jiraUrl` or `issuelink#@ts` + `refreshedAt` timestamp; no claim uncited | 100% cited or `FAIL_CLOSED` with `reason` citing which source was missing |
| Fail-closed correct | Send Inputs missing required field (e.g. `mode:1` without `featureKey`, `mode:2` without `release`, `mode:3` without `release`, `productId` missing for any mode) → skill returns `FAIL_CLOSED` | `verdict: FAIL_CLOSED` + `reason` names missing/invalid field (e.g. "mode 1 requires featureKey") |
| No mixing modes | Given `mode:1` skill returns only `one-feature-tree` — never PSI grouping; given `mode:2` never Group 2/3; given `mode:3` never collapses Groups into one total — each mode's `payload.kind` matches `Inputs.mode` | `payload.kind` matches `mode`; Group 1 not shown as total in Mode 3 |

**Verdict values (fixed — no synonyms):**

| Verdict | Meaning | When |
|---|---|---|
| `PASS` | SOP checks passed | payload complete + bucket labels present + all keys sourced + 100% cited |
| `FAIL` | SOP checks did not pass | payload returned but truncated / mis-bucketed / missing label (e.g. `maxDepth` truncated without warning) |
| `FAIL_CLOSED` | SOP could not run | missing/invalid Input per §6, empty dataset (`fetchReleaseData` 0 items / `getIssue` 404), tool error (JIRA 403/429/5xx) — includes `reason` citing which field/service failed |

No judgement words (`risky`, `healthy`, `good`, `concerning`) — only `PASS`/`FAIL`/`FAIL_CLOSED` + per-bucket counts.

#### Guardrails — what to refuse + budget (fail closed, deterministic)

**Refuse (return `FAIL_CLOSED` with `reason`):**
- Missing or invalid Inputs per §6 schema — fail closed, do not guess or ask (orchestrator ASKS, not this skill).
- Empty dataset for the requested `productId`/`release`/`featureKey` — cite which service returned empty (`jiraConnector.getIssue(featureKey) 404` / `releaseDatasetService.fetchReleaseData 0 items for ndb:NDB-3.0:Group1` / `getMovedOutQuery 0 items` etc.).
- Request to do anything outside §4 Tools — not reachable, refuse (e.g. move gate date, create JIRA link, publish Confluence page, send email — those belong to `release-gate-ops` / `confluence-publish` / `weekly-status-email`).
- Request to invent a ticket key, PSI name, owner name, count, or date — never invent; return `FAIL_CLOSED` citing "no source" (per **D10** citation-first).
- Request to bypass `productService` and use hardcoded product literals (`project = ERA`, `labels = ndb-*`) — refuse (product-agnostic per **D1/D38/D44**).
- Request to show Group 1 as "release total" in Mode 3 — refuse; must label buckets separately.
- Request to mix modes in one response (e.g. Mode 1 tree + Mode 3 buckets) — refuse; one mode per invocation.

**Budget — hard limits, fail closed on exceed:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run | `8` — see §4 (1 `getIssue` + 1–2 `searchAll` for BFS + 1 `buildReleasePayloadJql` + 1 `fetchReleaseData` + 1 `getMovedOutQuery` (Group 2 fetch) + up to 3 `getLongTerm*Query` fetches (Group 3) — but total ≤ 8; if `futureReleases` empty then ≤ 5) | stop, return `FAIL_CLOSED` with `reason: budget_exceeded — X/8 calls used, Y remaining` + partial `citations` up to budget |
| Max fan-out (JQL / page search) | `3` concurrent — Group 1/2/3 fetches may run parallel up to 3; BFS chunked `Parent Link IN (...)` batches queued beyond 3 | queue excess, never unbounded — `perPageDelayMs` on `searchAll` respected |
| Max wall-clock / run | `30s` | abort, `FAIL_CLOSED` citing which connector timed out (`jiraConnector` or `releaseDatasetService` via `jiraConnector`) |
| Max output items | `200` — `payload.totals.total` + `payload.groups[].counts` may exceed but individual `payload.workItems[]` arrays paginated if `>200` (return first 200 + `truncated: true` + `reason: "200-item cap — narrow by PSI or team"`) | paginate or return `FAIL_CLOSED` asking caller to narrow scope (e.g. by PSI) |
| Max depth (Mode 1 BFS) | `5` — issue hierarchy rarely exceeds 3 (`Feature → Epic → Task/Bug`) but guard against pathological link graphs | set `payload.truncated: true` + `reason: "depth 5 hit — N more edges truncated; re-run with higher maxDepth"` — not silent |
| Determinism | Same Inputs → same Outputs (no randomness, no Memory/Escalation like agents) | if non-deterministic, bug — fix skill |

**No Memory / No Escalation like agents:** Unlike bounded agent cards (12 slots with Memory, Escalation, Provenance, Pattern Flavour), this skill has no memory, no escalation path, no pattern flavour. It is a pure function: Inputs → Outputs. The orchestrator (`ops-assistant` + `ai-summary-specialist`) owns memory and escalation.

✓ Check: evaluator is runnable (per-mode fixtures + schema validation + citation/bucket-label checks) with pass/fail thresholds; every guardrail has a numeric limit and deterministic exceed action; no judgement in verdict; `futureReleases[]` empty handled as skip-not-fail.

---

## References

- **Product-agnostic** — every product literal comes from `productService.getXxx(productId)` (`projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar`). No hardcoded `NDB`, `ERA`, or `customfield_*` in skill code. Same skill runs for any product. (**D1/D38/D44**)
- **One module per system** — 5 connectors in `shared/connectors/` (`jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` + `aiConnector` separate). No parallel client. JIRA Data Center auth is `Authorization: Bearer <PAT>` only. (**D3/D40** — **D40** enforced by connector, not reimplemented here)
- **Citation-first** — every claim cites its source (ticket key, JQL + ts + jiraUrl, `fetchReleaseData @ ts`, or `issuelink# @ ts`). Never invent a ticket key, owner, count, or date. If no source, fail closed. (**D10**)
- **Anthropic blueprint** — frontmatter (`name`/`description`/`whenToUse`) + body (Instructions A→B→C + Inputs/Outputs + Tools allowlist + Constraints + Examples + Evaluator) per `SKILL.md` spec. Building Effective Agents (Dec 2024): Augmented LLM (agent) → Workflow → Skill; this skill is the deterministic SOP layer; `ai-summary-specialist` is the augmented-LLM agent above it that adds generative composition.
- **Manifest wins** — if card `toolClass` conflicts with `manifest.json`, manifest is the source of truth. Update manifest via PR.
- **Release Payload model** — `payloadJqlService.buildReleasePayloadJql` (6-bucket union), `getMovedOutQuery` (Group 2 single broad `fixVersion was`), `getLongTermProjectsQuery/getLongTermEpicsQuery/getLongTermWorkQuery({ futureReleases })` (Group 3, 3 buckets) per §6 + §7 of plan; `releaseDatasetService.fetchReleaseData` (56-col derived + `deriveSignals`) is the assembler.

## Review checklist (all 7 slots)

- [x] 1 Identity — Feature Exec Summary one-liner + whenToUse page-context routing table testable (Mode 1 feature drill / Mode 2 Release Brief+Dashboard / Mode 3 Groups 1/2/3)
- [x] 2 Goal — one deterministic outcome (per-mode fetch+compose) with testable Inputs→Outputs AC + non-goals (no mode decision, no mutate, no publish, no invented keys)
- [x] 3 Instructions — validate → load → call (per-mode table §4.3) → derive → return + provenance; fail closed if input missing; no asking/guessing
- [x] 4 Tools — `jiraConnector.getIssue`/`searchAll`, `payloadJqlService.buildReleasePayloadJql`/`getMovedOutQuery`/`getLongTermProjectsQuery`/`getLongTermEpicsQuery`/`getLongTermWorkQuery`, `releaseDatasetService.fetchReleaseData`, `dependency-graph` workflow (`dependencyService`), `productService.getXxx` — all `read`; manifest wins; one-module-per-system; D3/D41 respected
- [x] 5 Context — always `productService teamBoardConfig + active releases` (sprintCalendar throw per D34); dataset slice Groups 1+2+3 when Mode 3 else Group 1 with reason; conditionally `release-gates` when gate dates in tree, `dependency_rule` when deps; no hardcoded product strings
- [x] 6 Inputs/Outputs — typed JSON Schema (Draft-07) with `required` + `allOf` per-mode constraints; example validates; deterministic Inputs→Outputs; `futureReleases[]` empty = skip Groups; `bucketCounts` labelled never collapsed
- [x] 7 Evaluator — per-mode fixture (hand-written small payloads), no invented keys (`unknownKeysInReply: []`), bucket labels present, citations 100% (`jql+ts+jiraUrl` / `issuelink#@ts`), `PASS`/`FAIL`/`FAIL_CLOSED` no judgement, Guardrails budgets numeric (8 / 3 / 30s / 200 / depth 5)
