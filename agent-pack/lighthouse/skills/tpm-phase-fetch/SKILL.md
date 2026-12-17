---
name: tpm-phase-fetch
description: Fetch every KPI tagged lifecyclePhase execution, release, postRelease, or overall for the caller's scope with optional 3-bucket breakdown. Use for TPM execution health, release-time readiness, post-release KPIs, overall SLA/CVE/deferral health, or a scheduled phase tick. Also maps oncall-pulse/kpi-pulse to overall + jqlExtra (VP dash parity).
whenToUse: Use when TPM asks for execution/at-release/post-release/overall KPIs for a release, team, or org — or when tpm-report fans out to phases, or a scheduled TPM phase tick fires. Also use when user asks oncall-pulse/kpi-pulse (MTTR/throughput/aged-share) — map to lifecyclePhase=overall + jqlExtra='priority in ("Blocker - P0","Critical - P1")' via shared kpiJqlService (reuse overall, do not create new phase enum).
audience: tpm
pack: lighthouse
version: "1.2.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D13, D36, D41]
---

# TPM Phase Fetch — Generic Lifecycle-Phase KPI Fetch

One SOP for all four TPM phase fetches. The public skill IDs remain valid aliases so schedules, routes, and saved configurations do not break.

### 0. Frontmatter

```yaml
---
name: tpm-phase-fetch
description: Fetch every KPI tagged lifecyclePhase execution, release, postRelease, or overall for the caller's scope with optional 3-bucket breakdown. Use for TPM execution health, release-time readiness, post-release KPIs, overall SLA/CVE/deferral health, or a scheduled phase tick. Also maps oncall-pulse/kpi-pulse to overall + jqlExtra (VP dash parity).
whenToUse: Use when TPM asks for execution/at-release/post-release/overall KPIs for a release, team, or org — or when tpm-report fans out to phases, or a scheduled TPM phase tick fires. Also use when user asks oncall-pulse/kpi-pulse (MTTR/throughput/aged-share) — map to lifecyclePhase=overall + jqlExtra='priority in ("Blocker - P0","Critical - P1")' via shared kpiJqlService (reuse overall, do not create new phase enum).
audience: tpm
pack: lighthouse
version: "1.2.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D13, D36, D41]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | TPM Phase Fetch |
| **One-liner** | Fetch lifecyclePhase-tagged KPIs for a scope and return cited totals with optional per-bucket breakdown. |
| **When to use** | `tpm-execution` / `tpm-at-release` / `tpm-post-release` / `tpm-overall` alias invoked, `tpm-report` fans out, or scheduled phase tick fires; also `oncall-pulse`/`kpi-pulse` (VP dashboard) → `lifecyclePhase=overall` + `jqlExtra='priority in ("Blocker - P0","Critical - P1")'` (no new phase enum) |
| **When NOT to use** | For release-gate date mutation (`release-gate-ops`), full dataset sync (`release-dataset-sync`), or report composition (`tpm-report`) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `mcp/shared/tools/` + `shared/` (`@portfolio-delivery-ops/*`) |

Public aliases resolve here:

| Public alias | `lifecyclePhase` | Service entry point | Phase contract | Notes |
|---|---|---|---|---|
| `tpm-execution` | `execution` | `fetchExecutionKpis` / `fetchKpisForPhase` | `tpm-contracts/contracts/tpm-execution.json` | — |
| `tpm-at-release` | `release` | `fetchAtRelease` | `tpm-contracts/contracts/tpm-at-release.json` | — |
| `tpm-post-release` | `postRelease` | `fetchPostReleaseKpis` / `fetchPhaseKpis` | `tpm-contracts/contracts/tpm-post-release.json` | — |
| `tpm-overall` | `overall` | `getOverallKpis` / `fetchKpisForPhase` | `tpm-contracts/contracts/tpm-overall.json` | — |
| `oncall-pulse` | `overall` + `jqlExtra=priority in (Blocker…)` | `fetchKpisForPhase` with `jqlExtra` | `tpm-contracts/contracts/tpm-overall.json` | Reuse `overall` + KPI filter; no new `lifecyclePhase` enum (D41) |
| `kpi-pulse` | `overall` + `jqlExtra=priority in (Blocker…)` | `fetchKpisForPhase` with `jqlExtra` | `tpm-contracts/contracts/tpm-overall.json` | Same — VP pulse via overall SLA/CVE filter |

✓ Check: trigger is testable — given `phase=execution` + `scope=release`, this skill fires; given a gate-move request, it does not.

### 2. Goal — one deterministic outcome

**Goal:** Return totals and kpiBreakdown for every KPI whose `lifecyclePhase` matches the requested phase, with each number carrying `jql + ts + jiraUrl`, and optional per-bucket breakdown when `includeBuckets` is expanded.

**Non-goals:** Does not mutate JIRA/Confluence/schedules; does not compose multi-phase reports (use `tpm-report`); does not choose which KPIs to include beyond the `lifecyclePhase` tag.

**Done when (acceptance criteria):**

- [ ] Inputs → Outputs contract passes — given example Inputs, produces example Outputs exactly (including bucketBreakdown when expanded)
- [ ] Every output total and bucket slice has `jql + ts + jiraUrl` and live `searchCount` reproduces count within tolerance
- [ ] `scope:release` uses Release Payload filter (6-bucket union via `payloadJqlService.buildReleasePayloadJql`), not Group 1 only
- [ ] `scope:team|org` fan-out is payload-derived when release in context (releaseVersion required when 3-bucket requested)
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC are pass/fail, non-goals prevent scope creep.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `phase`/`scope` missing or invalid → return `FAIL_CLOSED` with reason. If `includeBuckets` contains `group2` or `group3` and `scope` is release/team/org but `releaseVersion` is absent → `FAIL_CLOSED` ("releaseVersion required when 3-bucket requested").
2. Load Context per §5: `kpiConfig.json` filtered by `kpi.lifecyclePhase === phase`; resolve product config via `productService` (project keys, label prefix for any label-anchored KPI). Load active release set if `scope:release` and releaseVersion not explicitly provided.
3. Build bucket filter `payloadJql` when `releaseVersion` is present:
   - Call `payloadJqlService.buildReleasePayloadJql(releaseVersion, {})` to obtain the 6-bucket union (top_level_projects, epics_of_projects, work_toward_project, standalone_epics, work_toward_standalone_epic, direct_tickets).
   - For `scope:release` — AND each KPI's `baseQuery` with `payloadJql` (wrapped as `(<payloadJql>) AND (<kpiBaseQuery>)`). This is the 6-bucket Release Payload filter, not Group 1 only.
   - For `scope:team|org` with release in context — each team's slice is payload-derived: wrap team base filter + payload filter + KPI baseQuery: `(<teamBaseFilter>) AND (<payloadJql>) AND (<kpiBaseQuery>)`. Fan out across `teamIds` and merge.
   - For `scope:team|org` without release in context — use team base filter + KPI baseQuery only (no payload filter).
   - If `jqlExtra` provided, AND it to each KPI JQL as final clause: `(<prior>) AND (<jqlExtra>)`.
4. For each expanded bucket in `includeBuckets` (default `['group1']`), execute per-bucket JQL slice:
   - `group1`: the payload-derived JQL from step 3 (committed scope — current 6-bucket union).
   - `group2`: moved-out — `payloadJqlService.getMovedOutQuery(releaseVersion)` AND KPI baseQuery. Represents tickets that `fixVersion was <release> AND fixVersion not in (<release>)`.
   - `group3`: long-term funded — `payloadJqlService.getLongTermProjectsQuery(getLongTermEpicsQuery/getLongTermWorkQuery` with `futureReleases[]` from `productService.listFutureReleases(productId, releaseVersion)`) AND KPI baseQuery. Represents work on future releases tracked during current release.
   - Execute each bucket slice via `jiraConnector.searchAll` (paginated, Bearer PAT only). Record `jql`, `ts` (capture time), `searchCount`, and `jiraUrl` per slice separately — never collapse Group 2/3 citations into Group 1's URL.
5. Derive Outputs per §6: `totals` (default group1), `kpiBreakdown` with per-KPI totals, `bucketBreakdown` (when `includeBuckets.length > 1` — per-bucket totals + per-KPI-per-bucket breakdown), `links` (combinedJql + jiraSearchUrl for each bucket), `cited[]` (array of `{jql, ts, jiraUrl, bucket}`), `warnings[]` (empty phase, per-KPI failure, missing bucket data).
6. Return Outputs + provenance row (tools called, dataScope including `includeBuckets`, timestamp). Partial success: failed KPI JQL returns error on that entry while other KPIs still return; empty phase returns zero totals + warning, not fabricated counts.

**Rules:**

- No asking — all inputs come from caller (orchestrator or API). Orchestrator handles disambiguation.
- No guessing — if `releaseVersion` required for 3-bucket but absent → fail closed.
- Same order every run: validate → load → build filter → execute per-bucket → derive → return.
- If any tool returns empty/error → that KPI entry carries error; if entire dataset empty → FAIL_CLOSED with reason naming which service returned empty.
- Preserve `kpiConfig` `order` field in results.

✓ Check: steps are numbered, deterministic, and reference only tools in §4 and context in §5; fail-closed path explicit.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.searchAll(jql, opts)` | `read` | Execute each KPI bucket-slice JQL (paginated, Bearer PAT) | `shared/connectors/jiraConnector` |
| `jiraConnector.buildJiraSearchUrl(jql)` | `read` | Build `jiraUrl` for each bucket slice citation | `shared/connectors/jiraConnector` |
| `payloadJqlService.buildReleasePayloadJql(release, opts)` | `read` | Build 6-bucket union for Group 1 payload filter | `shared/services/payloadJqlService` |
| `payloadJqlService.getMovedOutQuery(release)` | `read` | Build Group 2 moved-out JQL (`fixVersion was X AND not in X`) | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTermProjectsQuery/Epics/Work` | `read` | Build Group 3 long-term funded JQL per `futureReleases[]` | `shared/services/payloadJqlService` |
| `productService.getTeamConfig(productId)` | `read` | Resolve projectKey, labelPrefix, releasePrefix, futureReleases | `shared/services/productService` |
| `productService.listActiveReleases(productIds)` | `read` | Resolve active releases when releaseVersion not explicit | `shared/services/productService` |
| `productService.listFutureReleases(productId, release)` | `read` | Resolve `futureReleases[]` for Group 3 queries | `shared/services/productService` |
| `tpmKpiService.fetchKpisForPhase` | `read` | Generic phase fetch entry point (wraps JQL build + searchAll) | `shared/services/tpmKpiService` |

**Connector rule:** One module per system — all JIRA via `jiraConnector` (Bearer PAT only), no ad-hoc axios. **Derive rule:** Bucket math lives in `payloadJqlService`; KPI config in `kpiConfig.json` — skill does not reimplement. **Tool-class policy:** All `read` — auto, must cite source afterward; manifest `toolClass: read` wins if conflict.

✓ Check: every tool has declared class matching manifest; no tool outside table reachable.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getTeamConfig(productId)` → `projectKey`, `labelPrefix`, `releasePrefix`, `futureReleases` (no default — throw if missing)
- `kpiConfig.json` filtered by `kpi.lifecyclePhase === phase`
- Active release set (`status:active`) for the product when releaseVersion not supplied

**Dataset slice:**

- [x] **Groups 1+2+3-aware (conditional)** — default is Group 1 only (committed 6-bucket Release Payload) when `includeBuckets=['group1']`. When `includeBuckets` includes `group2`/`group3`, the same 6-bucket base is AND-ed per-bucket with the moved-out or long-term JQL so counts reflect the full 3-bucket portfolio view. Use for: TPM phase KPIs when release context is known; release health verdict with moved-out/long-term signal.

> Reason: `tpm-phase-fetch` must not assume Group 1 only. A TPM asking "execution health for next release" misses moved-out and long-term contributions if the skill filters only Group 1. The 6-bucket union (`payloadJqlService.buildReleasePayloadJql`) is the base; Group 2/3 are opt-in slices on top. Default `group1` preserves back-compat for callers that do not pass `includeBuckets`.

**Conditionally:**

- `context/domain/release-gates.md` when gate-related KPIs in scope
- `jiraFieldsConfig.json` for field IDs (never hardcode `customfield_*`)

**Never load:** whole pack, unrelated product configs, or host-local mirrors.

**Product-agnostic rule:** Every product literal comes from `productService via productId`. Same skill runs for any product with no code change.

✓ Check: dataset slice checked with reason; no hardcoded product strings; `productService` is sole config source.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — tpm-phase-fetch",
  "type": "object",
  "required": ["phase", "scope"],
  "properties": {
    "phase": { "type": "string", "enum": ["execution", "release", "postRelease", "overall"], "description": "lifecyclePhase tag to filter kpiConfig" },
    "scope": {
      "type": "object",
      "required": ["kind"],
      "properties": {
        "kind": { "type": "string", "enum": ["me", "release", "team", "org"] },
        "releaseVersion": { "type": "string", "description": "release label e.g. 2.11 — required when includeBuckets contains group2/group3" },
        "teamId": { "type": "string" },
        "teamIds": { "type": "array", "items": { "type": "string" } },
        "orgId": { "type": "string" },
        "principal": { "type": "string", "description": "assignee for scope:me" }
      },
      "additionalProperties": true
    },
    "productId": { "type": "string", "description": "product id — resolved via productService; defaults from session activeProducts" },
    "jqlExtra": { "type": ["string", "null"], "description": "optional extra JQL AND-ed to each KPI" },
    "includeBuckets": {
      "type": "array",
      "items": { "type": "string", "enum": ["group1", "group2", "group3"] },
      "default": ["group1"],
      "description": "which 3-bucket slices to fetch; default group1 for back-compat; expand to [group1,group2,group3] for full release view"
    },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — tpm-phase-fetch",
  "type": "object",
  "required": ["skill", "scope", "totals", "kpiBreakdown", "links", "cited", "provenance"],
  "properties": {
    "skill": { "type": "string" },
    "scope": { "type": "object" },
    "totals": { "type": "object", "required": ["total","open","done"], "properties": { "total": {"type":"integer"}, "open": {"type":"integer"}, "done": {"type":"integer"} } },
    "kpiBreakdown": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["kpiId","kpiName","total","open","done","jql","jiraUrl","capturedAt"],
        "properties": {
          "kpiId": {"type":"string"}, "kpiName": {"type":"string"}, "total": {"type":"integer"}, "open": {"type":"integer"}, "done": {"type":"integer"},
          "jql": {"type":"string"}, "jiraUrl": {"type":"string"}, "capturedAt": {"type":"string","format":"date-time"}
        }
      }
    },
    "bucketBreakdown": {
      "type": "array",
      "description": "per-bucket totals + per-KPI-per-bucket breakdown; present only when includeBuckets.length > 1",
      "items": {
        "type": "object",
        "required": ["bucket","totals","kpiBreakdown"],
        "properties": {
          "bucket": {"type":"string","enum":["group1","group2","group3"]},
          "totals": {"type":"object","required":["total","open","done"],"properties":{"total":{"type":"integer"},"open":{"type":"integer"},"done":{"type":"integer"}}},
          "kpiBreakdown": {"type":"array","items":{"type":"object"}}
        }
      }
    },
    "links": { "type": "object", "properties": { "combinedJql": {"type":"string"}, "jiraSearchUrl": {"type":"string"}, "bucketLinks": {"type":"array","items":{"type":"object","required":["bucket","jql","jiraUrl"],"properties":{"bucket":{"type":"string"},"jql":{"type":"string"},"jiraUrl":{"type":"string"}}}} } },
    "cited": { "type": "array", "items": { "type":"object","required":["jql","ts","jiraUrl"],"properties":{"jql":{"type":"string"},"ts":{"type":"string","format":"date-time"},"jiraUrl":{"type":"string"},"bucket":{"type":"string","enum":["group1","group2","group3"]}}} },
    "warnings": { "type": "array", "items": {"type":"string"} },
    "provenance": { "type": "object","required":["tools","dataScope","timestamp"],"properties":{"tools":{"type":"array","items":{"type":"string"}},"dataScope":{"type":"string"},"timestamp":{"type":"string","format":"date-time"}} },
    "verdict": { "type": "string","enum":["PASS","FAIL","FAIL_CLOSED"] }
  },
  "additionalProperties": true
}
```

**Example (Inputs → Outputs):**

```json
// Inputs
{
  "phase": "execution",
  "scope": { "kind": "release", "releaseVersion": "2.11" },
  "productId": "ndb",
  "includeBuckets": ["group1", "group2", "group3"]
}

// Outputs (abbreviated)
{
  "skill": "tpm-execution",
  "scope": { "kind": "release", "releaseVersion": "2.11" },
  "totals": { "total": 42, "open": 12, "done": 30 },
  "kpiBreakdown": [
    { "kpiId": "p0-open", "kpiName": "P0 open", "total": 3, "open": 1, "done": 2, "jql": "((top_level_projects OR ...) ) AND priority = P0", "jiraUrl": "https://jira.example/rest/...", "capturedAt": "2026-12-15T10:00:00.000Z" }
  ],
  "bucketBreakdown": [
    { "bucket": "group1", "totals": { "total": 42, "open": 12, "done": 30 }, "kpiBreakdown": [{ "kpiId": "p0-open", "total": 2, "open": 1, "done": 1, "jql": "...", "jiraUrl": "...", "capturedAt": "..." }] },
    { "bucket": "group2", "totals": { "total": 5, "open": 2, "done": 3 }, "kpiBreakdown": [{ "kpiId": "p0-open", "total": 1, "open": 0, "done": 1, "jql": "...", "jiraUrl": "...", "capturedAt": "..." }] },
    { "bucket": "group3", "totals": { "total": 8, "open": 8, "done": 0 }, "kpiBreakdown": [] }
  ],
  "links": { "combinedJql": "...", "jiraSearchUrl": "...", "bucketLinks": [{ "bucket": "group1", "jql": "...", "jiraUrl": "..." }] },
  "cited": [
    { "jql": "...group1 jql...", "ts": "2026-12-15T10:00:00.000Z", "jiraUrl": "...", "bucket": "group1" },
    { "jql": "...group2 jql...", "ts": "2026-12-15T10:00:00.000Z", "jiraUrl": "...", "bucket": "group2" }
  ],
  "provenance": { "tools": ["payloadJqlService.buildReleasePayloadJql","jiraConnector.searchAll"], "dataScope": "ndb:2.11:group1+group2+group3", "timestamp": "2026-12-15T10:00:00.000Z" },
  "verdict": "PASS"
}
```

> Every bucket slice cites `jql + ts + jiraUrl` separately — never collapse Group 2/3 citations into Group 1's URL. `bucketBreakdown` present only when `includeBuckets.length > 1`.

✓ Check: schemas are valid JSON Schema, required lists match handler, example validates, no invented keys.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 schema | no extra/missing fields |
| Every total has jql+ts+jiraUrl | Inspect kpiBreakdown + bucketBreakdown[].kpiBreakdown | every row has jql, ts, jiraUrl |
| Per-bucket citations separate | Inspect cited[] | one entry per requested bucket, each with distinct jql and jiraUrl |
| Release scope uses payload filter | Recompute JQL — must contain 6-bucket union tokens (`top_level_projects` etc.) | JQL contains `portfolioChildrenOf` + `issuesInEpics` + `Parent Link is EMPTY` |
| Team/org fan-out payload-derived | When releaseVersion present, each fan-out JQL contains payload filter | fan-out JQL ANDs payload union |
| 3-bucket missing releaseVersion | Send includeBuckets=[group1,group2] without releaseVersion | FAIL_CLOSED with reason naming missing field |
| Live searchCount within tolerance | Re-run JQL via jiraConnector | count equals or within documented tolerance |
| Verdict correct | Recompute from tool outputs | PASS/FAIL/FAIL_CLOSED matches rule |
| No invented tickets | Every kpiBreakdown key from tool response | all keys found in source |

**Verdict values:** `PASS` (fetch succeeded, all KPIs returned or partial with warnings), `FAIL` (phase filter produced error — e.g. invalid JQL), `FAIL_CLOSED` (missing input, empty dataset, tool error — includes `reason`).

### Guardrails

**Refuse (return FAIL_CLOSED with reason):**

- Missing/invalid Inputs per §6 schema — fail closed, do not guess.
- `includeBuckets` contains group2/group3 but `releaseVersion` absent — fail closed citing missing releaseVersion.
- Empty dataset for requested productId/releaseName — cite which service returned empty.
- Request outside §4 Tools — not reachable, refuse.
- Request to invent ticket key/count/date — never invent; FAIL_CLOSED citing "no source".
- Bypass productService with hardcoded literals — refuse (product-agnostic rule).

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run | 8 | stop, FAIL_CLOSED `budget_exceeded` |
| Max fan-out (team/org) | 3 concurrent JQL | queue excess |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED citing connector timeout |
| Max output kpiBreakdown | 200 | paginate or FAIL_CLOSED asking to narrow scope |
| Determinism | Same Inputs → same Outputs | bug — fix skill |

✓ Check: evaluator runnable with pass/fail thresholds; every guardrail has numeric limit + deterministic exceed action; no judgement in verdict.

## References

- **Product-agnostic** — every literal via `productService.getXxx(productId)`. No hardcoded project keys or labels in skill code.
- **One module per system** — `jiraConnector` for JIRA (Bearer PAT only), `payloadJqlService` for bucket JQL, `productService` for config. No parallel client.
- **Citation-first** — every number cites `jql + ts + jiraUrl`; every bucket slice cites separately.
- **Manifest wins** — if card `toolClass` conflicts with manifest, manifest is truth. Update via PR.

## Delegation

Owner: `tpm-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')` and by `tpm-report` fan-out. Public phase IDs resolve via manifest aliases.
