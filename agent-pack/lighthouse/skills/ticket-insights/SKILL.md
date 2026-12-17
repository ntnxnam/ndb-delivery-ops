---
name: ticket-insights
description: Fetch and break down all tickets for a release or feature with 6-group issue-type breakdown, Dev vs QA split, and per-group status — now 3-bucket-aware via optional Release Payload filter.
whenToUse: Use when any project key or release needs ticket data with breakdown and traceability — breakdown for a release, show feature tickets, X of Y done, outstanding-work reports, Team Executive summaries, or chatbot ticket lists.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D17, D36]
---

# Ticket Insights — Unified Fetch + Breakdown (D17, D36)

Single skill for **all** ticket fetch + breakdown needs. Merged from `fetch-project-tickets` (8-clause JQL primitive) + `issue-type-breakdown` (6-group + Dev/QA + status). Every ticket query goes through this skill — no inline JQL.

### 0. Frontmatter

```yaml
---
name: ticket-insights
description: Fetch and break down all tickets for a release or feature with 6-group issue-type breakdown, Dev vs QA split, and per-group status — now 3-bucket-aware via optional Release Payload filter.
whenToUse: Use when any project key or release needs ticket data with breakdown and traceability — breakdown for a release, show feature tickets, X of Y done, outstanding-work reports, Team Executive summaries, or chatbot ticket lists.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D17, D36]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Ticket Insights |
| **One-liner** | Fetch tickets for a release or feature across all teams and return clickable 6-group + Dev/QA + status breakdown with optional per-bucket split. |
| **When to use** | "breakdown for release X", "show feature X tickets", "X of Y done", outstanding-work reports, Team Executive summaries, chatbot lists, weekly per-release/per-feature counts |
| **When NOT to use** | To sync full release dataset with cache (`release-dataset-sync` — full sync pipeline); to mutate tickets (`backlog-triage`) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `mcp/shared/tools/` + `shared/` |

✓ Check: trigger testable — given "breakdown for 2.11" skill fires; given "sync the dataset" it does not.

### 2. Goal — one deterministic outcome

**Goal:** Return 6-group issue-type + Dev/QA + per-group status breakdown for the target (release or feature key), with every metric clickable via JQL-matching JIRA link, product-agnostic project scoping, and optional per-bucket breakdown when `includeBuckets` expanded.

**Non-goals:** Does not sync/cache the 56-column derived dataset (use `release-dataset-sync`); does not propose owner/priority changes (use `backlog-triage`); does not render charts (use `kpi-pulse-analytics`).

**Done when:**

- [ ] Target routed correctly (release → 5-component/6-bucket payload; feature → 8-clause expansion)
- [ ] All 6 groups present including zero-count rows; percentages sum ~100%
- [ ] Every metric has clickable JIRA link with matching JQL; source traceability present
- [ ] When `includeBuckets` expanded and release-scoped, payload JQL ANDs Release Payload filter (6-bucket union via `payloadJqlService.buildReleasePayloadJql`), and output has per-bucket breakdown section
- [ ] Product-agnostic — no hardcoded project filter (`project = ERA` never appears); projects via `productService`
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC pass/fail, non-goals prevent scope creep.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `target` missing or `productId` unknown → FAIL_CLOSED. Default `includeBuckets` to `['group1']`, `includeStatusBreakdown` true, `includeDevQaSplit` true. Validate project key format `/^[A-Z]+-\d+$/` when target looks like a feature key.
2. Load Context per §5:
   - Resolve `productId` → `productService.getJiraProjects(productId)` → project list; `getCustomFields` for any field-tagged filters.
   - If release target + `includeBuckets` contains group2/group3, also resolve `payloadJqlService.buildReleasePayloadJql` base and `futureReleases[]` via `productService.listFutureReleases` for Group 3.
3. Route by target and build base JQL:
   - If target matches `/^[A-Z]+-\d+$/` → **Feature target (8-clause expansion):** build `(key = <featureKey> OR "FEAT ID" ~ <featureKey> OR issueFunction in portfolioChildrenOf("key = <featureKey>") OR issueFunction in issuesInEpics("issueFunction in portfolioChildrenOf(\"key = <featureKey>\")") OR <remaining canonical 8-clause pattern>)`. Single feature → `key = … OR …` form; multiple features → bulk `key IN (...) OR …` form (93% faster). Fall back to OR-conditions if IN fails.
   - Else → **Release target (5-component / 6-bucket payload):** build release payload base:
     - Default (`includeBuckets=['group1']`): `payloadJqlService.buildReleasePayloadJql(target)` — 6-bucket union, no project filter (cross-team Release Payload including docs + features + dev). **Do not add `project = ERA` scoping.**
     - When `includeBuckets` expanded: AND base release payload with bucket filter per §5 — Group 1 = `payloadJql`; Group 2 = `getMovedOutQuery(target)`; Group 3 = `getLongTermProjectsQuery/Epics/Work` with `futureReleases[]`. For expanded, overall base for totals is `group1` union; per-bucket breakdown computed separately.
   - Product-agnostic: `projectIds` via `productService`, never hardcoded.
4. Execute fetch per §4 Tools:
   - Base `jiraConnector.searchAll(basePayloadJql)` to get total set.
   - For each of 6 groups, execute `(<basePayloadJql>) AND (<groupFilter>)` group slice — always all 6 rows even if zero.
   - For Dev vs QA: `Dev: (<basePayloadJql>) AND issueType != Test` ; `QA: (<basePayloadJql>) AND issueType = Test` ; QA verification `closed Bug+Improvement *0.33`.
   - For per-group status: `(<basePayloadJql>) AND (<groupFilter>) AND status = "<statusName>"` stable order Open, In Progress, Done, Closed, Cancelled.
   - When `includeBuckets` expanded and release-scoped: repeat group/DevQA/status slices per bucket — each bucket's JQL is `(<bucketPayloadJql>) AND (<groupFilter/status>)` — and record `bucketBreakdown[]` with per-bucket counts + citations.
5. Transform: compute counts, % of total per group, Dev/QA split, status per group, bucket breakdown when expanded. Preserve source traceability — show JQL or source tag next to each claim (D10).
6. Return Outputs per §6: 6-group table, Dev vs QA, status per group, `bucketBreakdown` when expanded, `citations[]` (every metric's `jql + ts + jiraUrl` — per bucket separate when expanded), provenance.

**Rules:**

- No asking — all inputs from caller.
- No guessing — missing productId/target → fail closed.
- Same order every run: validate → load → route+build JQL → fetch per group/status/bucket → transform → return.
- Every numeric metric clickable with JQL-matching `jiraUrl`; dual-click where UI has drill (count→panel, Open in JIRA→JQL).
- Preserve 6-group comparability — zero-count rows never dropped.

✓ Check: steps numbered, deterministic, reference only §4 tools; fail-closed explicit.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.searchAll(jql, opts)` | `read` | Fetch base payload + per-group/status/bucket slices (Bearer PAT) | `shared/connectors/jiraConnector` |
| `jiraConnector.buildJiraSearchUrl(jql)` | `read` | Build JIRA URL per metric/bucket for citation | `shared/connectors/jiraConnector` |
| `payloadJqlService.buildReleasePayloadJql(release)` | `read` | Build 6-bucket Release Payload base (Group 1) — ANDed when release-scoped + expanded | `shared/services/payloadJqlService` |
| `payloadJqlService.getMovedOutQuery(release)` | `read` | Build Group 2 bucket JQL for per-bucket breakdown | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTermProjectsQuery/Epics/Work` | `read` | Build Group 3 bucket JQL for per-bucket breakdown | `shared/services/payloadJqlService` |
| `productService.getJiraProjects(productId)` | `read` | Resolve project list for feature expansion project scoping | `shared/services/productService` |
| `productService.getCustomFields(productId)` | `read` | Resolve field IDs for any custom-field filters | `shared/services/productService` |
| `productService.listFutureReleases(productId, release)` | `read` | futureReleases[] for Group 3 — only when includeBuckets has group3 | `shared/services/productService` |

Connector rule: JIRA via `jiraConnector` (Bearer PAT), no direct fetch. Derive rule: bucket math in `payloadJqlService`; skill does not reimplement. Tool-class all `read`.

✓ Check: every tool declared with class matching manifest; no tool outside table.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getJiraProjects(productId)` → `projectKeys` (no default — throw if missing)
- `payloadJqlService` bucket builders — for release payload base
- `jiraFieldsConfig.json` for field IDs/label taxonomies where referenced (never hardcode `customfield_*`)

**Dataset slice:**

- [x] **Groups 1+2+3-aware (conditional)** — default Group 1 (committed 6-bucket payload) — ANDed as base filter when release-scoped + `includeBuckets` expanded; Group 2 (moved-out: `fixVersion was X AND not in X`) and Group 3 (long-term: `futureReleases[]`) as opt-in per-bucket breakdown. Bucket breakdown present only when `includeBuckets.length > 1`.

> Reason: Ticket insights must reflect the true release portfolio — a release's total is not Group 1 alone. When caller expands, per-bucket breakdown shows how many tickets are committed vs moved-out vs long-term funded. Default Group 1 preserves back-compat for callers not passing `includeBuckets`.

**Conditionally:**

- `futureReleases[]` when Group 3 requested
- `context/pages/release-brief.md` when release-brief page context

**Never load:** whole pack, unrelated product configs.

**Product-agnostic rule:** Every product literal via `productService`; same skill for any product.

✓ Check: dataset slice checked with reason; no hardcoded strings.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — ticket-insights",
  "type": "object",
  "required": ["target", "productId"],
  "properties": {
    "target": { "type": "string", "description": "release label (e.g. 2.11) OR feature key (e.g. FEAT-1234)" },
    "productId": { "type": "string", "description": "product id — resolved via productService" },
    "includeStatusBreakdown": { "type": "boolean", "default": true },
    "includeDevQaSplit": { "type": "boolean", "default": true },
    "includeBuckets": {
      "type": "array",
      "items": { "type": "string", "enum": ["group1","group2","group3"] },
      "default": ["group1"],
      "description": "when release-scoped, AND with Release Payload filter per bucket; default group1 for back-compat; expand for per-bucket breakdown"
    },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs (JSON Schema — abbreviated):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — ticket-insights",
  "type": "object",
  "required": ["target","scope","total","groups","citations","provenance"],
  "properties": {
    "target": {"type":"string"}, "scope": {"type":"string","enum":["release-payload","feature-expansion"]}, "total": {"type":"integer"},
    "groups": {
      "type": "array",
      "items": {
        "type":"object",
        "required":["group","count","percent","jql","jiraUrl"],
        "properties":{"group":{"type":"string"},"count":{"type":"integer"},"percent":{"type":"number"},"jql":{"type":"string"},"jiraUrl":{"type":"string"},"statusBreakdown":{"type":"array","items":{"type":"object","required":["status","count","jql","jiraUrl"],"properties":{"status":{"type":"string"},"count":{"type":"integer"},"jql":{"type":"string"},"jiraUrl":{"type":"string"}}}}}
      }
    },
    "devQa": { "type":"object","properties":{"dev":{"type":"object","required":["count","jql","jiraUrl"]},"qa":{"type":"object"},"qaVerification":{"type":"object","properties":{"closed":{"type":"integer"},"adjusted":{"type":"number"},"jql":{"type":"string"},"jiraUrl":{"type":"string"}}}} },
    "bucketBreakdown": {
      "type":"array",
      "description":"per-bucket 6-group breakdown — present only when includeBuckets.length > 1 and release-scoped",
      "items": {
        "type":"object",
        "required":["bucket","total","groups"],
        "properties":{"bucket":{"type":"string","enum":["group1","group2","group3"]},"total":{"type":"integer"},"groups":{"type":"array","items":{"type":"object"}}}
      }
    },
    "citations": {"type":"array","items":{"type":"object","required":["jql","ts","jiraUrl"],"properties":{"jql":{"type":"string"},"ts":{"type":"string","format":"date-time"},"jiraUrl":{"type":"string"},"bucket":{"type":"string","enum":["group1","group2","group3"]}}}},
    "provenance": {"type":"object","required":["tools","dataScope","timestamp"],"properties":{"tools":{"type":"array","items":{"type":"string"}},"dataScope":{"type":"string"},"timestamp":{"type":"string","format":"date-time"}}},
    "verdict": {"type":"string","enum":["PASS","FAIL","FAIL_CLOSED"]}
  }
}
```

**Example Inputs:**

```json
{
  "target": "2.11",
  "productId": "ndb",
  "includeBuckets": ["group1", "group2", "group3"]
}
```

**Output markdown shape (per-bucket section when expanded):**

```
Target: 2.11 | Scope: release-payload | Total: 660 [JIRA Link]
Per-bucket: Group1: 500 [link] · Group2 (moved-out): 80 [link] · Group3 (long-term): 80 [link]

### 1. Issue Type Group Breakdown (Group1 committed)
| Group             | Count | % | JIRA Link |
| Project Hierarchy | 120 | 18% | <url> |
| Bug               | 210 | 31% | <url> |

### 1b. Per-Bucket Breakdown (when expanded)
| Bucket | Total | Project Hierarchy | Bug | … |
| group1 (committed) | 500 | 120 | 165 | … |
| group2 (moved-out) | 80 | 5 | 20 | … |
| group3 (long-term) | 80 | 10 | 15 | … |

### 2. Dev vs QA Split
...

### 3. Status Breakdown per Group
...
Source: (<6-bucket union>) — Group1 ANDed per bucket when expanded
```

✓ Check: schemas valid, examples validate, no invented keys.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs | no extra/missing fields |
| 6 groups present | Inspect groups[] | exactly 6 rows incl zero-count |
| Dev/QA consistent | dev.count + qa.count == total (within rounding); QA verification *0.33 | holds |
| Every metric clickable | Every group/status/devQa has jql + jiraUrl | 100% |
| Traceability | Source jql/tag present on output footer | present |
| Release payload ANDed | When release-scoped + expanded, per-bucket jql contains 6-bucket union tokens | contains portfolioChildrenOf + issuesInEpics + Parent Link is EMPTY |
| Per-bucket breakdown when expanded | When includeBuckets.length>1 and release-scoped, bucketBreakdown[] present with per-bucket jql+ts+jiraUrl separate | present, per bucket distinct URL |
| Product-agnostic | No `project = ERA` scoping literal | absent |
| Verdict correct | Recompute | PASS/FAIL/FAIL_CLOSED correct |

**Verdict values:** `PASS` (breakdown complete, cited), `FAIL` (fetch error), `FAIL_CLOSED` (missing input, unknown product, empty dataset — includes `reason`).

### Guardrails

**Refuse (FAIL_CLOSED):**

- Missing/invalid target/productId per §6.
- Unknown productId — cite which productService lookup failed.
- Empty dataset — cite which service returned empty.
- Request outside §4 Tools; invent keys.

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max searchAll / run | 8 (base + 6 groups + status fan-out paginated) | FAIL_CLOSED `budget_exceeded` |
| Max fan-out (groups/status) | 3 concurrent | queue excess |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED |
| Determinism | Same Inputs → same Outputs (except ts) | bug |

✓ Check: evaluator runnable; guardrails numeric + deterministic.

## Delegation

Owner: `tpm-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')`.

## JQL Templates

**Base release payload (5-component D36 Release Payload — no project filter):**

```
project in (<projects from productService>) AND (
  (<top-level release payload clause>)
  OR (<portfolio-children clause>)
  OR (<issues-in-epics clause>)
  OR (<standalone-epics clause>)
  OR (<direct-release-tickets clause>)
)
```

Payload via `payloadJqlService.buildReleasePayloadJql(release)` — 6-bucket union.

**Base feature payload (8-clause expansion):**

```
(
  key = <featureKey>
  OR "FEAT ID" ~ <featureKey>
  OR issueFunction in portfolioChildrenOf("key = <featureKey>")
  OR issueFunction in issuesInEpics("issueFunction in portfolioChildrenOf(\"key = <featureKey>\")")
  OR <remaining clauses from canonical 8-clause pattern>
)
```

**Group/status filters:** `(<basePayloadJql>) AND (<groupFilter>)` ; `(<basePayloadJql>) AND (<groupFilter>) AND status = "<statusName>"`.

**Expanded 3-bucket pattern (release target with includeBuckets):**

```
Group1: (<buildReleasePayloadJql(release)>) AND (<groupFilter>)
Group2: (getMovedOutQuery(release)) AND (<groupFilter>)
Group3: (getLongTermProjectsQuery/Epics/Work with futureReleases[]) AND (<groupFilter>)
```

Each bucket slice cites its own `jql + ts + jiraUrl` separately.
