---
name: "dependency-graph"
description: "Deterministic workflow that computes the JIRA dependency graph: JQL + issuelinks BFS → DepGraph + TeamGraph + criticalPath + hygiene faults. Pure graph math, no LLM judgement."
whenToUse: "Use when any agent needs the dependency graph for a ticket or release — upstream/downstream walk, team-level blocker map, critical path, or cross-team dependency table for NDB-3.0-style questions (which team, which release, today's status)."
audience: "any"
pack: lighthouse
version: "1.0.0"
owner: "dependency-graph"
status: active
decisions: [D1, D3, D18, D44, D45]
---

# Workflow: dependency-graph — Deterministic Dependency Graph Math

> Pure BFS/teamGraph/cycle detection/truncation math from `shared/src/services/dependencyService.ts` + `shared/src/services/dependencyViewService.ts`. The `dependency` agent interprets the graph; this workflow computes it. Downgrade from agent costume per `docs/plans/lighthouse-rearchitect-plan.md` §2.2 — graph math is a deterministic transform, not LLM judgement. See `agent-pack/lighthouse/identity/specialists/dependency-tracker-specialist.md` (archived → `dependency-specialist.md` on merge) for legacy context and `agent-pack/lighthouse/context/domain/dependency_rule.md` for companion/taxonomy rules owned by the agent, not this workflow.

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Dependency Graph |
| **One-liner** | Compute the JIRA dependency graph so that every edge has team, release, live status, and citations |
| **When to use** | Agent asks "dependencies on NDB-3.0, which team, which release, today's status" or "what blocks FEAT-123" or "team blocker map for release X" — any upstreamOf/downstreamOf/teamGraph/criticalPath request; also TPM weekly cross-team section and RM readiness open-deps that delegate graph math here |
| **When NOT to use** | For interpreting the graph (companion vs Blocks lane, misused-Blocks → Relates suggestion, hygiene faults) — that is the `dependency` agent's judgement; for inferred deps from Confluence/Slack scan — this workflow returns only JIRA `issuelinks` (inferredCount always 0); use `untrackedSuggestions` service separately |
| **Pack / tenancy** | `lighthouse` (product) — JIRA-grounded, not file-grep (Loom file-grep fails by design per D18) — D44 |

✓ Check: trigger is testable — given `{ startKey, direction }` or `{ productId, release }` this workflow fires; given no startKey and no productId+release it fail-closes.

---

### 2. Goal — one deterministic outcome, testable Inputs → Outputs

**Goal:** From JQL + `issuelinks`, return the dependency graph `DepGraph { nodes, edges, teams, truncated, cycles, inferredCount, refreshedAt, citations }` and, when release-scoped, the aggregated `TeamGraph { nodes, edges }` — with BFS depth-capped, cycle detection, truncated never silent, and live status on every node.

**Non-goals:** Does not classify companion co-development bundles vs true Blocks (agent heuristic per `dependency_rule.md` §6.2). Does not detect misused Blocks → suggest Relates (agent per §6.3). Does not scan Confluence/Slack for inferred edges — `inferredCount` is always 0 in this workflow. Does not rank risk or order the risk register — the calling agent does. Does not invent ticket keys.

**Done when (acceptance criteria):**

- [ ] Inputs → Outputs contract passes — given example Inputs (`startKey: NDB-12345, direction: upstream`), produces example Outputs (DepGraph with nodes/edges/truncated/cycles/citations) exactly as computed from `issuelinks` BFS
- [ ] Every output field has a source — every `nodes[].key` verified via `jiraConnector.getIssue`, every `edges[].sourceLink` is `issuelink#<id>`, `teams` from `productService.getTeamForTicket`, `refreshedAt` from clock, no invented keys
- [ ] `truncated` never silent — BFS hit `maxDepth` with frontier remaining → `truncated: true` + warning string in provenance + `actualDepth == maxDepth`; did not hit → `truncated: false`
- [ ] Cycle detection ran — `cycles` array present even if empty; any re-visited node during BFS pushed to `cycles`
- [ ] Live status — every node's `status` is from live `jiraConnector.getIssue` (fields: summary, status, issuelinks, components, fixVersions), not dataset snapshot; `refreshedAt` timestamp on every response
- [ ] `verification: runVerificationPlan(plan, {stage: pre-check-in}) ok:true` (if code or docs changed)

✓ Check: one primary goal, AC are pass/fail, non-goals prevent scope creep; truncated/cycles/live status each testable.

---

### 3. Instructions — do A→B→C, no asking, no guessing, fail closed if input missing

Deterministic flow: **JQL + issuelinks → BFS(teamGraph) + cycle detection + truncation → DepGraph + TeamGraph + citations**. Same order every run.

```
1. Validate Inputs against §6 schema — if missing/invalid → return FAIL_CLOSED with reason naming the missing field. Valid Inputs are either:
   a. Ticket-scoped: { startKey, direction, maxDepth?, maxNodes?, includeBuckets? }
   b. Release-scoped: { productId, release, direction?, maxDepth?, maxNodes?, includeBuckets? }
   Exactly one of (startKey) or (productId + release) must be present — if neither or both → FAIL_CLOSED.

2. Load Context slice per §5:
   a. Resolve productId via productService.getTeamConfig(productId) → teamBoardConfig (component → team mapping) for productService.getTeamForTicket. If productId unknown → FAIL_CLOSED citing which lookup empty (D1).
   b. If release-scoped: resolve Release Payload JQL via payloadJqlService.buildReleasePayloadJql(productId, release) for Group 1 (6 buckets); if includeBuckets includes group2, also payloadJqlService.getMovedOutQuery(release); if group3, also payloadJqlService.getLongTerm*Query(futureReleases). This is the seed set for teamGraph and for enumerating release members (D1).
   c. Fetch link-type catalog via jiraConnector.getIssueLinkTypes() (GET /rest/api/2/issueLinkType, cached per process per §5.1 #3). If fetch fails, fall back to hardcoded allowlist [Blocks/is blocked by, Relates to/relates to, Cloners/is cloned by, Duplicate/is duplicated by] with warning in provenance. Only Blocks/is blocked by are dependency edges; Relates/Cloners/Informational are informational lanes owned by the agent.

3. Compute DepGraph via BFS — deterministic, no judgement:
   a. If ticket-scoped: call dependencyService.upstreamOf(startKey, maxDepth) when direction=upstream, downstreamOf(startKey, maxDepth) when direction=downstream, or both sequentially and merge when direction=both.
   b. If release-scoped: fetch seed set via jiraConnector.searchAll(payloadJql, { maxIssues, pageSize, perPageDelayMs }) (cap 100k, page 100, delay 200ms), then for each seed ticket fan out issuelinks BFS — same core walk.
   c. Core walk (shared/src/services/dependencyService.ts:walk):
      - Frontier BFS from startKey, visited Set<string>, nodes Map<string, DepGraphNode>, edges DepGraphEdge[], cycles {from,to}[], teams Set<string>, actualDepth counter, maxNodes cap (see §7).
      - Per node: jiraConnector.getIssue(key, [summary, status, issuelinks, components, fixVersions]) — live status, not snapshot.
      - For each issuelink where (direction=upstream && inward === 'is blocked by') → nextKey = inwardIssue.key, linkType='is blocked by'; (direction=downstream && outward === 'blocks') → nextKey = outwardIssue.key, linkType='blocks'; push edge with sourceLink=issuelink#id, inferred=false.
      - If visited.has(nextKey) → cycles.push({from: currentKey, to: nextKey}) and do not re-enqueue.
      - If depth >= maxDepth → do not enqueue next level (depth-capped).
      - If visited.size >= maxNodes → stop walk, set truncated=true with reason maxNodes.
      - Track frontier across BFS levels; actualDepth = max depth visited.

4. Derive truncated never silent + cycle detection + live status guarantees:
   a. After BFS: truncated = (actualDepth >= maxDepth && frontier.length > 0) || (visited.size >= maxNodes). If truncated → provenance.warning = "depth {maxDepth} hit — N more edges truncated; re-run with higher maxDepth/maxNodes".
   b. cycles array always present — even if empty — so evaluator can assert cycle detection ran.
   c. refreshedAt = new Date().toISOString() after all getIssue calls complete — proves live fetch.
   d. inferredCount = 0 always in this workflow — inferred edges belong to untrackedSuggestions service (separate, agent-owned).

5. Compute TeamGraph when release-scoped (dependencyViewService / teamGraph):
   a. For each edge, resolve team via productService.getTeamForTicket(productId, ticket) using components → team mapping; aggregate edges by (fromTeam → toTeam) with weight = count of blocker edges between those teams.
   b. Return { nodes: team names, edges: {from,to,weight}[], citations } with citation to the underlying DepGraph + payloadJql.

6. Compute Critical path — longest chain (deterministic graph math owned by this workflow, not agent judgement):
   a. Agent only interprets; math lives here: `dependencyService.criticalPath(productId, release)` computes longest dependency chain (landing-blocking; any slip propagates to RTM, surfaced to `team-exec` risk register). Deterministic: longest path in DAG after BFS; cycles already detected in step 4.
   b. Return as `criticalPath: TicketNode[]` ordered by depth with `length` + `citations`; if cycle present, longest acyclic path excluding cycle edge. Included in release-scoped Outputs when requested (via `includeCriticalPath` or when `productId+release` present).

7. Return Outputs per §6 mapping — DepGraph { root, startKey, direction, nodes, edges, teams, maxDepth, actualDepth, truncated, cycles, inferredCount, refreshedAt, citations } + TeamGraph when release-scoped + criticalPath when release-scoped + provenance row (tools called, dataScope, timestamp, truncated warning). No extra fields, no rewording by judgement.

**Performance considerations (D11):** `maxDepth` 5 default (cap 20); cache walks per `(ticketKey,walkType,refreshTimestamp)` per D11; use `jiraConnector.bulkGetIssues(keys, fields)` batching for many tickets (pageSize 100, `perPageDelayMs` 200ms) instead of N×`getIssue` when frontier > 10. Respect 429 `Retry-After`. **Never mix lanes:** JIRA-link vs inferred edges visually distinct in rendered output — this workflow emits only JIRA edges (`inferred: false`, `inferredCount: 0`); inferred edges belong to `untrackedSuggestions` service and must be rendered dashed / `inferred: true` badge in separate section when merged by the agent.
```

**Rules:**

- No asking — all inputs come from the caller (orchestrator or `dependency` agent). This workflow never prompts the user.
- No guessing — if `startKey` and `productId+release` are both absent, or `direction` is invalid, fail closed. The orchestrator handles disambiguation (asks which ticket/release), not this workflow.
- Same order every run — step 3 (BFS) always before step 4 (truncated/cycles) before step 5 (teamGraph).
- If any tool returns empty/error → fail closed with `reason` citing which tool + what was missing. `getIssue` 404 → FAIL_CLOSED citing unknown key.
- Never invent ticket keys — every `nodes[].key` appears in `jiraConnector.getIssue` or `searchAll` result.
- Never truncate silently — `truncated:true` + warning string required whenever BFS hits `maxDepth` with frontier remaining or `maxNodes` cap.
- Live status only — `status` from `jiraConnector.getIssue` fields; never from cached dataset without `refreshedAt` stamp.

✓ Check: steps are numbered, deterministic, and reference only tools in §4 and context in §5; fail-closed path explicit; truncated/cycles/live status guarantees stated.

---

### 4. Tools — allowlist, nothing else reachable

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.getIssue(key, fields)` | `read` | Fetch live ticket (summary, status, issuelinks, components, fixVersions) — per-node BFS; live status guarantee | `shared/connectors/jiraConnector` |
| `jiraConnector.searchAll(jql, { maxIssues, pageSize, perPageDelayMs })` | `read` | Fetch seed set for release-scoped graph via payloadJqlService JQL (Group 1/2/3) | `shared/connectors/jiraConnector` |
| `jiraConnector.getIssueLinkTypes()` | `read` | Fetch full link-type catalog via GET /rest/api/2/issueLinkType (cached per process) — to classify Blocks vs Relates/Cloners/Informational | `shared/connectors/jiraConnector` |
| `dependencyService.upstreamOf(startKey, maxDepth)` | `read` | BFS upstream (is blocked by) via shared service — pure graph math | `shared/services/dependencyService` |
| `dependencyService.downstreamOf(startKey, maxDepth)` | `read` | BFS downstream (blocks) via shared service | `shared/services/dependencyService` |
| `dependencyService.teamGraph(productId, release)` | `read` | Team-aggregated graph (stub → real per Phase 2) — via dependencyViewService | `shared/services/dependencyService` + `shared/services/dependencyViewService` |
| `dependencyService.criticalPath(productId, release)` | `read` | Longest dependency chain — landing-blocking, any slip propagates to RTM; deterministic graph math owned by workflow (agent only surfaces to `team-exec` risk register) | `shared/services/dependencyService` |
| `jiraConnector.bulkGetIssues(keys, fields)` | `read` | Batch fetch for many tickets — preferred over N×`getIssue` when frontier > 10; `maxDepth` 5 default, cache per `(ticketKey,walkType,refreshTimestamp)` per D11 | `shared/connectors/jiraConnector` |
| `productService.getTeamForTicket(productId, ticket)` | `read` | Resolve team via components → team mapping (teamBoardConfig) — product-agnostic | `shared/services/productService` |
| `payloadJqlService.buildReleasePayloadJql(productId, release)` | `read` | Build Group 1 JQL (6-bucket union) for release seed set | `shared/services/payloadJqlService` |
| `payloadJqlService.getMovedOutQuery(release)` | `read` | Group 2 JQL (fixVersion was X AND not in X) when includeBuckets includes group2 | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTerm*Query(futureReleases)` | `read` | Group 3 JQL (longTermProjects/Epics/Work queries) when includeBuckets includes group3 | `shared/services/payloadJqlService` |

**Connector rule — one module per system:** All outside calls go through the 5 canonical connectors in `shared/connectors/` — `jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` (`aiConnector` separate for LLM) (D3). No parallel client, no direct `fetch` to JIRA. JIRA Data Center auth is `Authorization: Bearer <PAT>` only (D40).

**Derive rule — one feature, one place:** Calculations (BFS, teamGraph, cycle detection, truncation, criticalPath, untrackedSuggestions) live in `shared/services/dependencyService.ts` and `shared/services/dependencyViewService.ts` — not inside the workflow (D44/D45). The workflow calls the service; it does not reimplement BFS. Shared source deduplicated in `mcp/shared/tools/` + `shared/` per D45.

**Tool-class policy (manifest wins if conflict):**

| Class | Policy |
|---|---|
| `read` | auto — must cite source afterward (see References: citation-first D10) |
| `draft` | auto — human sends (not used in this read-only workflow) |
| `mutate` | human-gated — propose → queue → approved role executes `execute()`; never auto while gate open |

> This workflow is `read`-only — it never writes JIRA links or Confluence pages. `toolClass: read` in manifest. If manifest says `mutate`, manifest wins — fix via PR (D44/D45).

✓ Check: every tool has a declared class matching `manifest.json`; no tool outside this table is reachable; connectors are the 5 canonical modules; BFS/teamGraph/cycle detection delegated to shared services.

---

### 5. Context — what dataset slice it needs

> Product-agnostic — resolve product config via `productService`, never hardcode (D1).

**Read when the task needs it:**

- `productService.getTeamConfig(productId)` → `projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar`, `teamBoardConfig` (component → team mapping) — no default — throw if missing
- `jiraConnector.getIssueLinkTypes()` → link-type catalog (cached per process) — for classifying Blocks vs Relates/Cloners lanes
- `dependency_rule.md` (`agent-pack/lighthouse/context/domain/dependency_rule.md`) — link-type taxonomy reference (which types are dependency vs informational) — workflow reads it for lane classification only; companion heuristic is agent-owned

**Dataset slice (pick one — check one):**

- [x] **Group 1 only** — default — committed scope for one release (payloadJqlService 6-bucket union). Use for: "dependencies on NDB-3.0" default answer — committed dependencies are the release gate.
- [ ] **Groups 1+2+3** — when `includeBuckets` includes `group2`/`group3` — committed + moved-out (`fixVersion was X`) + long-term funded (`futureReleases[]` → 3 buckets). Use for: full portfolio dependency graph with cross-release edges flagged (`crossRelease:true`).

> Why Group 1 default: release readiness (gates, landing prediction) judges the committed scope. Groups 2/3 are opt-in because they expand `searchAll` fan-out and are high-signal only for full-portfolio views. `includeBuckets` controls this — same skill runs for any bucket mix with no code change.

**Conditionally:**

- `productService.getTeamConfig(productId).futureReleases` when `includeBuckets` includes `group3` (feeds `getLongTerm*Query`)
- `context/domain/cross-team-dependencies.md` when teamGraph requested (Q1–Q7 release-level queries)
- `context/pages/dependency-view.md` when rendering for Dependency View page (two-lane UI contract)

**Never load:** whole pack, unrelated product configs, or host-local mirrors. Never file-grep for dependencies — only `jiraConnector` issuelinks (Loom failure mode per plan §10).

**Product-agnostic rule:** Every product literal (project key like `NDB`, `ERA`, label prefix, release prefix, custom field ID, team names) comes from `productService` via `productId`. Same workflow runs for NDB, DataLens, or any future product with no code change (D1). Never hardcode `NDB-3.0`, `ERA`, or `customfield_*`.

✓ Check: dataset slice is checked (Group 1 default vs 1+2+3 opt-in) with reason; no hardcoded product strings; `productService` is the sole config source (D1); link-type catalog cached.

---

### 6. Inputs/Outputs contract — typed JSON Schema with example (Inputs → Outputs)

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — dependency-graph",
  "type": "object",
  "properties": {
    "startKey": { "type": "string", "pattern": "^[A-Z][A-Z0-9_]+-\\d+$", "description": "ticket key for ticket-scoped walk — e.g. FEAT-1001, ERA-67814" },
    "productId": { "type": "string", "description": "product id for release-scoped graph — resolved via productService (D1)" },
    "release": { "type": "string", "description": "release label — e.g. NDB-3.0, NDB-2.11 — required with productId" },
    "direction": { "type": "string", "enum": ["upstream","downstream","both"], "default": "upstream", "description": "upstream = is blocked by, downstream = blocks, both = union" },
    "maxDepth": { "type": "integer", "minimum": 1, "maximum": 20, "default": 5, "description": "BFS depth cap — default 5, must be explicit for deeper walks" },
    "maxNodes": { "type": "integer", "minimum": 1, "maximum": 1000, "default": 500, "description": "nodes-visited cap — fail with truncated:true when hit" },
    "includeBuckets": {
      "type": "array",
      "items": { "type": "string", "enum": ["group1","group2","group3"] },
      "default": ["group1"],
      "description": "which payload buckets to include when release-scoped — group1=committed, group2=moved-out, group3=long-term funded"
    },
    "maxNodes_legacy": { "type": "integer", "description": "deprecated alias for maxNodes — ignored if maxNodes present" },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "anyOf": [
    { "required": ["startKey"] },
    { "required": ["productId", "release"] }
  ],
  "additionalProperties": false
}
```

> Exactly one of `startKey` or (`productId` + `release`) must be present. Ticket-scoped walk uses `startKey`; release-scoped walk uses `productId` + `release` (and may accept `startKey` as an additional filter within the release — but the primary key is productId+release per plan §2.2).

**Output shapes (canonical — from retired `dependency-tracker-specialist.md` § Output shapes):**

```typescript
interface DepGraph {
  root: TicketNode;          // startKey node — always present; alias of startKey expanded via getIssue
  edges: Array<{
    from: string,            // ticket key
    to: string,
    linkType: 'blocks' | 'is blocked by' | 'depends on', // core D18 dependency types; workflow also emits informational lane types Relates to/Cloners/Duplicate in same field when catalog present (agent splits lanes)
    inferred: boolean        // always false in this workflow — true only in untrackedSuggestions overlay (Confluence/Slack scan)
    sourceLink?: string      // issuelink#<id> — every JIRA edge has this; inferred edges use confluencePage URL + phrase instead
  }>;
  teams: Set<string>;        // distinct teams touched — serialized as string[] in JSON (D1 via productService.getTeamForTicket)
  maxDepth: number;
  actualDepth: number;
  truncated: boolean;        // true iff maxDepth or maxNodes hit with frontier remaining → provenance.warning required
  cycles: Array<{from: string, to: string}>;
  inferredCount: number;     // always 0 here; inferred edges counted only in agent-owned untrackedSuggestions
  refreshedAt: string;       // ISO timestamp — proves live status per D11
}
```

> `teams` is `Set<string>` in TS service (`shared/src/services/dependencyService.ts`) and `string[]` in JSON wire. `edges.inferred: boolean` distinguishes JIRA-link (false) from inferred (true) — never mix lanes without visual distinction (dashed / badge). `truncated` always accompanied by `provenance.warning` when true. `root` is the `TicketNode` for `startKey` (or release label node for release-scoped). Performance: `maxDepth` 5 default per D11, cache per `(ticketKey,walkType,refreshTimestamp)`, `jiraConnector.bulkGetIssues` batching for many tickets (see §3 step 7 performance note).

**Outputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — dependency-graph",
  "type": "object",
  "required": ["verdict", "graph", "provenance"],
  "properties": {
    "verdict": { "type": "string", "enum": ["PASS","FAIL","FAIL_CLOSED"], "description": "deterministic outcome — PASS even if cycles/truncated (those are data, not failure)" },
    "graph": {
      "type": "object",
      "required": ["startKey","direction","nodes","edges","teams","maxDepth","actualDepth","truncated","cycles","inferredCount","refreshedAt","citations"],
      "properties": {
        "startKey": { "type": "string", "description": "root key for ticket-scoped; release label for release-scoped" },
        "direction": { "type": "string", "enum": ["upstream","downstream","both"] },
        "nodes": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["key","summary","status"],
            "properties": {
              "key": { "type": "string", "pattern": "^[A-Z][A-Z0-9_]+-\\d+$" },
              "summary": { "type": "string" },
              "status": { "type": "string", "description": "live JIRA status.name — e.g. In Progress, Done, To Do" },
              "team": { "type": "string", "description": "resolved via productService.getTeamForTicket — may be undefined if component unmapped" },
              "release": { "type": "string", "description": "fixVersions[0].name — may be undefined if no fixVersion" },
              "crossRelease": { "type": "boolean", "description": "true if node's release differs from requested release scope" }
            }
          }
        },
        "edges": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["from","to","linkType","inferred"],
            "properties": {
              "from": { "type": "string" },
              "to": { "type": "string" },
              "linkType": { "type": "string", "enum": ["blocks","is blocked by","Relates to","Cloners","Duplicate","depends on"], "description": "Blocks/is blocked by = dependency lane; others = informational lane" },
              "inferred": { "type": "boolean", "description": "always false in this workflow — inferred edges belong to untrackedSuggestions service" },
              "sourceLink": { "type": "string", "description": "issuelink#<id> — every JIRA edge must have this" },
              "crossRelease": { "type": "boolean" }
            }
          }
        },
        "teams": { "type": "array", "items": { "type": "string" }, "description": "distinct teams touched — from productService.getTeamForTicket (D1)" },
        "maxDepth": { "type": "integer" },
        "actualDepth": { "type": "integer", "description": "deepest BFS level visited" },
        "truncated": { "type": "boolean", "description": "true iff actualDepth >= maxDepth with frontier remaining or maxNodes hit — never silent" },
        "cycles": { "type": "array", "items": { "type": "object", "properties": { "from": { "type": "string" }, "to": { "type": "string" } } }, "description": "always present — empty if no cycles — proves cycle detection ran" },
        "inferredCount": { "type": "integer", "description": "always 0 in this workflow — inferred edges are agent-owned" },
        "refreshedAt": { "type": "string", "format": "date-time", "description": "ISO timestamp after all live getIssue calls — proves live status" },
        "citations": { "type": "array", "items": { "type": "object" }, "description": "every claim cited — jql+ts+jiraUrl for release-scoped, issuelink# per edge, data-source kind" }
      }
    },
    "teamGraph": {
      "type": "object",
      "description": "present only when release-scoped (productId+release) — team-aggregated blocker map",
      "properties": {
        "nodes": { "type": "array", "items": { "type": "string" }, "description": "team names" },
        "edges": { "type": "array", "items": { "type": "object", "required": ["from","to","weight"], "properties": { "from": { "type": "string" }, "to": { "type": "string" }, "weight": { "type": "integer", "description": "count of blocker edges between those teams" } } },
        "citations": { "type": "array", "items": { "type": "object" } }
      }
    },
    "provenance": {
      "type": "object",
      "required": ["tools","dataScope","timestamp"],
      "properties": {
        "tools": { "type": "array", "items": { "type": "string" }, "description": "e.g. [\"jiraConnector.getIssue\",\"jiraConnector.searchAll\",\"jiraConnector.getIssueLinkTypes\",\"productService.getTeamForTicket\",\"dependencyService.upstreamOf\",\"dependencyService.teamGraph\"]" },
        "dataScope": { "type": "string", "description": "e.g. ndb:NDB-3.0:upstream:maxDepth5 or FEAT-1001:upstream" },
        "timestamp": { "type": "string", "format": "date-time" },
        "warning": { "type": "string", "description": "present when truncated:true — e.g. depth 5 hit — N more edges truncated; re-run with higher maxDepth/maxNodes" },
        "linkTypeCatalog": { "type": "array", "items": { "type": "object" }, "description": "link-type catalog returned by getIssueLinkTypes or fallback allowlist + warning" }
      }
    },
    "reason": { "type": "string", "description": "present only when verdict is FAIL_CLOSED — names missing field or failing tool" }
  },
  "additionalProperties": false
}
```

**Example (Inputs → Outputs):**

```json
// Inputs — ticket-scoped upstream walk
{
  "startKey": "ERA-67814",
  "direction": "upstream",
  "maxDepth": 5,
  "maxNodes": 500,
  "audience": "tpm"
}

// Outputs
{
  "verdict": "PASS",
  "graph": {
    "startKey": "ERA-67814",
    "direction": "upstream",
    "nodes": [
      { "key": "ERA-67814", "summary": "HA failover", "status": "In Progress", "team": "storage", "release": "NDB-3.0" },
      { "key": "ENG-100", "summary": "Kronos HA", "status": "In Progress", "team": "eng", "release": "Kronos.1", "crossRelease": true }
    ],
    "edges": [
      { "from": "ERA-67814", "to": "ENG-100", "linkType": "is blocked by", "inferred": false, "sourceLink": "issuelink#54321", "crossRelease": true }
    ],
    "teams": ["storage", "eng"],
    "maxDepth": 5,
    "actualDepth": 1,
    "truncated": false,
    "cycles": [],
    "inferredCount": 0,
    "refreshedAt": "2026-12-15T12:30:00.000Z",
    "citations": [
      { "kind": "data-source", "label": "dependencyService.upstreamOf(ERA-67814)", "reference": "ERA-67814" },
      { "kind": "issuelink", "label": "issuelink#54321", "reference": "ERA-67814 → ENG-100" }
    ]
  },
  "provenance": {
    "tools": ["jiraConnector.getIssue", "jiraConnector.getIssueLinkTypes", "productService.getTeamForTicket", "dependencyService.upstreamOf"],
    "dataScope": "ERA-67814:upstream:maxDepth5",
    "timestamp": "2026-12-15T12:30:00.000Z"
  }
}

// Inputs — release-scoped teamGraph
{
  "productId": "ndb",
  "release": "NDB-3.0",
  "direction": "upstream",
  "maxDepth": 5,
  "includeBuckets": ["group1"],
  "maxNodes": 500,
  "audience": "tpm"
}

// Outputs — teamGraph present, crossRelease flagged
{
  "verdict": "PASS",
  "graph": {
    "startKey": "NDB-3.0",
    "direction": "upstream",
    "nodes": [ { "key": "ERA-67814", "summary": "HA failover", "status": "In Progress", "team": "storage", "release": "NDB-3.0" } ],
    "edges": [ { "from": "ERA-67814", "to": "ENG-100", "linkType": "is blocked by", "inferred": false, "sourceLink": "issuelink#54321", "crossRelease": true } ],
    "teams": ["storage", "eng"],
    "maxDepth": 5,
    "actualDepth": 1,
    "truncated": false,
    "cycles": [],
    "inferredCount": 0,
    "refreshedAt": "2026-12-15T12:30:00.000Z",
    "citations": [ { "kind": "jql", "jql": "fixVersion = \"NDB-3.0\" ...", "jiraUrl": "https://jira.example.com/issues/?jql=...", "timestamp": "2026-12-15T12:30:00.000Z" } ]
  },
  "teamGraph": {
    "nodes": ["storage", "eng"],
    "edges": [ { "from": "storage", "to": "eng", "weight": 1 } ],
    "citations": [ { "kind": "data-source", "label": "dependencyService.teamGraph(ndb, NDB-3.0)", "reference": "ndb:NDB-3.0" } ]
  },
  "provenance": {
    "tools": ["jiraConnector.searchAll", "jiraConnector.getIssue", "jiraConnector.getIssueLinkTypes", "productService.getTeamForTicket", "dependencyService.teamGraph"],
    "dataScope": "ndb:NDB-3.0:upstream:maxDepth5:group1",
    "timestamp": "2026-12-15T12:30:00.000Z"
  }
}
```

✓ Check: schemas are valid JSON Schema, `required` lists match handler, examples validate against schemas, no invented keys.

---

### 7. Evaluator + Guardrails

#### Evaluator — KPI VERDICT/SCORE, fail closed, no judgement

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 schema | no extra/missing fields |
| Verdict correct | Recompute verdict from tool outputs — `all tools succeeded → PASS`, `truncated still PASS (truncated is data, not failure)`, `missing input or tool error → FAIL_CLOSED` | `verdict` matches recomputed rule |
| No invented tickets | Every `graph.nodes[].key` appears in `jiraConnector.getIssue` or `searchAll` result | all keys found in source |
| Every edge cited | Every `graph.edges[].sourceLink` is `issuelink#<id>` from live `issuelinks` | all edges have sourceLink |
| Truncated never silent | If `actualDepth == maxDepth` and frontier had remaining edges, `truncated: true` and `provenance.warning` present | truncated flag correct + warning string present |
| Cycle detection ran | `graph.cycles` array present even if empty; if BFS revisits a node, `cycles` has entry | cycles field present; evaluator fixtures with known cycle return non-empty cycles |
| Team via productService | Every `nodes[].team` came from `productService.getTeamForTicket` via components → team mapping — no hardcoded team literals | spot-check team resolution against teamBoardConfig fixture |
| Live status | `graph.refreshedAt` present and ISO timestamp after all `getIssue` calls; `nodes[].status` equals live `status.name` from same call | refreshedAt present; status matches fixture live value, not stale snapshot |
| Release via fixVersions | Every `nodes[].release` equals `fixVersions[0].name` from live issue — denylist-filtered (master/ERA Future excluded per `dependency_rule.md` §5) | release matches live fixVersions |
| Cross-release flagged | Edges where `from` release ≠ `to` release have `crossRelease: true` | flag correct |
| Fail-closed correct | Send Inputs with neither `startKey` nor `productId+release` → workflow returns `FAIL_CLOSED` | `verdict: FAIL_CLOSED` + `reason` names missing field |
| Budget respected | `maxNodes`/`maxDepth` caps declared in provenance.dataScope | caps match requested inputs |

**Verdict values (fixed — no synonyms):**

| Verdict | Meaning | When |
|---|---|---|
| `PASS` | Graph computed | all tools succeeded — includes `truncated:true` and `cycles: non-empty` as valid PASS (they are data, not errors) |
| `FAIL` | Graph computation error (JIRA 403/429/500) | connector threw — `reason` cites statusCode + tool |
| `FAIL_CLOSED` | Workflow could not run | missing input, empty dataset (no seed tickets for release), unknown startKey (404), budget exceeded |

No judgement words (`risky`, `healthy`, `good`, `concerning`) — only `PASS`/`FAIL`/`FAIL_CLOSED` + numeric `weight` on teamGraph edges.

#### Guardrails — what to refuse + budget (fail closed, deterministic)

**Refuse (return `FAIL_CLOSED` with `reason`):**

- Missing or invalid Inputs per §6 schema — fail closed, do not guess or ask.
- Neither `startKey` nor (`productId` + `release`) present — fail closed citing which scope missing.
- `startKey` does not match ticket key pattern — fail closed citing `pattern: ^[A-Z][A-Z0-9_]+-\\d+$`.
- Empty dataset for the requested `productId`/`release` — `searchAll` returned 0 seed tickets — fail closed citing `payloadJqlService.buildReleasePayloadJql` + empty result.
- `jiraConnector.getIssue(startKey)` 404 — fail closed citing unknown key.
- Request to do anything outside §4 Tools — not reachable, refuse.
- Request to invent a ticket key, owner name, count, or date — never invent; return `FAIL_CLOSED` citing "no source".
- Request to bypass `productService` and use hardcoded product literals (`NDB`, `ERA`, `customfield_*`) — refuse (product-agnostic rule D1).
- Request to auto-create JIRA links for inferred deps — this workflow never writes links; queue as suggestion for `dependency` agent only (read-only propose phase, user confirm required per D18).
- Request to render JIRA-link and inferred edges without visual distinction — refuse; inferred edges must be dashed / `inferred: true` badge in separate "🔍 Untracked suggestions" section — never mix lanes.

**Budget — hard limits, fail closed on exceed:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run | `8` JIRA calls (1 getIssueLinkTypes + 1 searchAll for release-scoped + up to 6 fan-out getIssue for BFS frontier) + N bounded by `maxNodes` (see below); prefer `jiraConnector.bulkGetIssues` batching for many tickets (page 100, `perPageDelayMs` 200ms) per D11 | stop, return `FAIL_CLOSED` with `reason: budget_exceeded` |
| Max BFS `maxDepth` | `20` (default 5; higher requires explicit `maxDepth` — but must set `truncated:true` + warning when hit) — default 5 per D11, cache per `(ticketKey,walkType,refreshTimestamp)` | truncate with `truncated:true` + warning — never exceed maxDepth even by one |
| Max BFS `maxNodes` (nodes visited cap) | `1000` (default 500; configurable up to 1000) | stop walk, `truncated:true` + `provenance.warning: maxNodes N hit — M nodes truncated` |
| Max wall-clock / run (ticket-scoped) | `30s` | abort, `FAIL_CLOSED` citing which `getIssue` timed out |
| Max wall-clock / run (release-scoped) | `120s` | abort, `FAIL_CLOSED` or return partial graph with `truncated:true` if caller prefers partial — default FAIL_CLOSED |
| Max search `maxIssues` | `100000` (default cap for `searchAll`; pass perPageDelayMs 200ms to avoid DC throttling) | throw if exceeded; never unbounded pagination |
| Max fan-out (JQL / page search) | `3` concurrent `getIssue` in BFS frontier | queue excess, never unbounded |
| Max output nodes | `500` nodes per graph | if seed set implies more, return `FAIL_CLOSED` asking caller to narrow scope (smaller release or fewer buckets) |
| Determinism | Same Inputs → same Outputs (no randomness, no Memory/Escalation like agents) | if non-deterministic, bug — fix workflow |

**No Memory / No Escalation like agents:** Unlike bounded agent cards (12 slots with Memory, Escalation, Provenance, Pattern Flavour), this workflow has no memory, no escalation path, no pattern flavour. It is a pure function: Inputs → BFS/teamGraph/cycle detection → DepGraph/TeamGraph. The `dependency` agent owns memory, taxonomy interpretation, and hygiene suggestions.

✓ Check: evaluator is runnable (script or `runVerificationPlan` stage) with pass/fail thresholds; every guardrail has a numeric limit and deterministic exceed action; no judgement in verdict; truncated never silent + cycle detection + BFS depth-capped + live status all verified.

---

## References

- **Product-agnostic** — every product literal (`projectKey`, `labelPrefix`, `releasePrefix`, team mapping) comes from `productService.getXxx(productId)` — `teamBoardConfig.json` + `getTeamForTicket` component → team mapping (D1). No hardcoded `NDB`, `ERA`, or `customfield_*` in workflow code. Same workflow runs for any product (D1).
- **One module per system** — 5 connectors in `shared/connectors/` (`jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` + `aiConnector` separate) — no parallel client. JIRA Data Center auth is `Authorization: Bearer <PAT>` only (D40). This workflow owns only JIRA reads; Confluence writes belong to `confluence-publish` workflow (D3).
- **Citation-first** — every claim cites its source (ticket key, JQL+ts+jiraUrl, issuelink#) (D10). Never invent a ticket key. If no source, fail closed.
- **MCP tenancy** — `lighthouse-mcp` (10 tools: 8 shared + 2 product-only) vs `loom-mcp` (8 shared only) per D44/D45. Shared graph math lives in `mcp/shared/tools/` + `shared/services/dependencyService.ts` + `shared/services/dependencyViewService.ts` per D45. This workflow is product-only (JIRA-grounded graph); Loom file-grep must never answer dependency questions.
- **Dependency taxonomy owned by agent** — link-type catalog (Blocks vs Relates/Cloners/Informational), companion co-development heuristic (same fixVersion+parent+paired team → bundle), misused-Blocks → suggest Relates detector, and hygiene faults (wishlist/ask/Release Commit) are owned by the `dependency` agent per `dependency_rule.md` §6 — not by this workflow. Workflow classifies edges by catalog only; agent interprets lanes.
- **Anthropic blueprint** — frontmatter (`name`/`description`/`whenToUse`) + body (Instructions A→B→C + Inputs/Outputs + Tools allowlist + Constraints + Examples + Evaluator) per `SKILL.md` spec. Building Effective Agents (Dec 2024): Augmented LLM → Workflow → Agent; this workflow is the Workflow/SOP layer; `dependency` agent sits above it.
- **Manifest wins** — if card `toolClass` conflicts with `manifest.json`, manifest is the source of truth. Update manifest via PR (Phase 5).

## Review checklist (all 7 slots)

- [ ] 1 Identity filled — SOP one-liner + whenToUse trigger testable
- [ ] 2 Goal is one deterministic outcome with testable Inputs→Outputs AC + non-goals
- [ ] 3 Instructions are A→B→C in fixed order (JQL→BFS→teamGraph→citations), no asking, no guessing, fail closed if input missing, truncated never silent, cycle detection, BFS depth-capped, live status
- [ ] 4 Tools enumerated with `toolClass` matching `manifest.json`; manifest wins on conflict; one-module-per-system respected (D3); productService.getTeamForTicket present (D1)
- [ ] 5 Context minimal — dataset slice checked (Group 1 default vs 1+2+3) with reason; productService is sole config source (D1)
- [ ] 6 Inputs/Outputs contract is typed JSON Schema with working example; Inputs → Outputs deterministic; DepGraph + TeamGraph + truncated/cycles/citations all present
- [ ] 7 Evaluator runnable with KPI VERDICT/SCORE + fail closed, no judgement; Guardrails have numeric budget + refusal set; truncated never silent + cycle detection verified
