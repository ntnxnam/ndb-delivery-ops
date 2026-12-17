---
name: dependency-walk
description: Walk the JIRA dependency graph upstream or downstream from a ticket or release with link-type taxonomy, companion bundling, 3-bucket scoping, and live status. Use to answer what blocks this and to compute critical paths.
whenToUse: Use when user asks what's blocking a ticket/feature/release, the risk register needs upstream-risk context, the TPM needs cross-team dep callouts, crisis-triage needs root of a P0 chain, or computing critical path for landing prediction.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: dependency-specialist
status: active
decisions: [D1, D3, D10, D18, D36]
---

# Dependency Walk — Taxonomy + 3-Bucket + Live Status

### 0. Frontmatter

```yaml
---
name: dependency-walk
description: Walk the JIRA dependency graph upstream or downstream from a ticket or release with link-type taxonomy, companion bundling, 3-bucket scoping, and live status. Use to answer what blocks this and to compute critical paths.
whenToUse: Use when user asks what's blocking a ticket/feature/release, the risk register needs upstream-risk context, the TPM needs cross-team dep callouts, crisis-triage needs root of a P0 chain, or computing critical path for landing prediction.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: dependency-specialist
status: active
decisions: [D1, D3, D10, D18, D36]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Dependency Walk |
| **One-liner** | Walk JIRA links from a ticket or release to return every dependency with team, release, live status, link type, and companion-vs-Blocks lane. |
| **When to use** | "what's blocking X?", Team Executive risk register needs upstream risk, TPM cross-team callouts, crisis root-cause, critical path for landing |
| **When NOT to use** | For capacity bin-packing (`csv-to-binpacking`) — different skill; for JIRA history / previously linked edges unless caller asks for history |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `mcp/shared/tools/` + `shared/` |

✓ Check: trigger testable — given "what blocks NDB-12345?" skill fires; given "bin-pack my CSV" it does not.

### 2. Goal — one deterministic outcome

**Goal:** Return a directed DepGraph (nodes + edges) with live status, link-type lane, companion bundling, and teamGraph aggregation, covering all issue types across requested 3-bucket slices, with `truncated` never silent and every edge cited.

**Non-goals:** Does not auto-create JIRA links for inferred deps (suggest only per D18); does not treat previously linked / changelog-removed edges as live unless caller asks for history; does not invent dependency edges.

**Done when:**

- [ ] Walk covers all issue types — Epics, Stories, Tasks, Bugs, Improvements, orphans — not just feature-level
- [ ] `includeBuckets` controls 3 buckets; Group 2 edges carry `crossRelease:true` when source/target releases differ
- [ ] Link-type catalog correct: Blocks/is blocked by = Dependency lane; Relates/Cloners/Duplicate etc. = Informational lane via `jiraConnector.getIssueLinkTypes()`
- [ ] Companion bundles separated from true Blocks via heuristic (same fixVersion + same parent + paired team → companion bundle, two-lane UI)
- [ ] Misused Blocks flagged as "suggest Relates" with reason per §7 rules
- [ ] teamGraph real impl via `productService.getTeamForTicket` (component→team), ordered most-blocking / most-blocked
- [ ] Live status via `jiraConnector.getIssue` live fetch, `refreshedAt` present, not dataset snapshot
- [ ] `truncated:true` + warning + re-run offer whenever maxDepth hit — never silent
- [ ] Every edge has sourceLink or inferred phrase citation; every node has `key` from tool response — never invented
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC pass/fail, non-goals prevent scope creep.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `startKey` missing and `productId+release` missing → FAIL_CLOSED. Default `includeBuckets` to `['group1']`, `maxDepth` to 5, `linkTypeFilter` to undefined (all types). If `includeBuckets` contains group2/group3 and release not resolvable → FAIL_CLOSED citing missing release.
2. Load Context per §5:
   - Resolve product config via `productService.getTeamConfig(productId)` when productId available; otherwise infer from startKey prefix via `productService.getProductForTicketPrefix`.
   - Fetch link-type catalog via `jiraConnector.getIssueLinkTypes()` (GET /rest/api/2/issueLinkType; cache per process). Build allowlist: `Blocks/is blocked by` = Dependency lane; `Relates to`, `Cloners`, `Duplicate`, etc. = Informational lane. If fetch fails → fallback to hardcoded `jiraFieldsConfig.json` allowlist + warning.
   - Load domain context: `dependency_rule.md` (Dependency vs Partnership vs project type) + `cross-team-dependencies.md` (Q1–Q7 naming).
3. Determine start set:
   - If `startKey` provided (single ticket): `seedKeys = [startKey]` (any issue type — Feature, Initiative, X-FEAT/Capability, Epic, Story, Task, Bug, Improvement, orphan — not just Features).
   - If `productId + release` provided (release-scoped): build base JQL per bucket in `includeBuckets`:
     - `group1`: `payloadJqlService.buildReleasePayloadJql(release)` (6-bucket union) — all issue types present via bucket composition.
     - `group2`: `payloadJqlService.getMovedOutQuery(release)` — moved-out tickets; edges from Group 2 often cross-release → mark `crossRelease:true` when source and target fixVersions differ.
     - `group3`: `payloadJqlService.getLongTermProjectsQuery/Epics/Work` with `futureReleases[]` from `productService.listFutureReleases` — horizon release shown, not current.
     - Execute `jiraConnector.searchAll` per bucket (paginated, Bearer PAT) to collect seedKeys. Tag each seed with `bucket: group1|group2|group3`.
   - Apply `linkTypeFilter` if provided — only walk edges whose `type.name` matches filter.
4. BFS walk per §4 Tools (deterministic, no judgement):
   - Queue = seedKeys, visited = ∅, depth = 0.
   - For each key in queue level: `jiraConnector.getIssue(key, [issuelinks, parent, fixVersions, status, assignee, summary, issuetype, components])` — live fetch, not snapshot.
   - For each `issuelink` where `type.name` matches catalog:
     - If `type.name` in Blocks lane and direction matches (`is blocked by` for upstream, `blocks` for downstream, both for `both`) → candidate dependency edge.
     - If `type.name` in Informational lane → informational edge (Relates/Cloners lane), never counted as blocker, never contributes to critical path.
     - If `inferredPhrase` present (Confluence/Slack scan when `includeInferred=true`) → inferred edge, visually distinct, never auto-linked.
   - **Companion vs dependency heuristic (two-lane UI):** For each Blocks edge, if `same fixVersion AND same parent Feature/Initiative (via Portfolio Parent Key) AND paired team (via productService.getPairedTeams)` → companion bundle (co-development), not true Blocks edge. Collect into `companions[]` lane; do not count as dependency edge. See §7 rules for exact pairing table.
   - **Misused Blocks detector:** For each Blocks edge not classified as companion, if edge looks informational (criteria per §7: e.g. no wait semantics, cross-product doc reference, duplicate work already covered by hierarchy) → flag edge with `suggestion: { action: "suggest Relates", reason: "<why>" }` — suggest Relates with reason, never auto-retarget.
   - If target not in visited → enqueue for next depth. If already visited → cycle; record `cycles[]` with `cyclical:true`.
   - Cross-release flag: if source.fixVersions ≠ target.fixVersions → `crossRelease:true` (high signal for risk register).
   - Depth cap: if depth == maxDepth and queue non-empty → set `truncated:true`, emit warning `depth ${maxDepth} hit — N more edges truncated; re-run with maxDepth=X to expand`, and offer re-run with higher maxDepth in output. Never truncate silently.
5. Compute `teamGraph` (real impl, not stub):
   - For each node: `productService.getTeamForTicket(ticketKey)` → team (component→team mapping). Aggregate edges by team pair: `teamGraph.edges = { fromTeam, toTeam, blockerCount, blockedCount, edges[] }`.
   - Order teams by most-blocking (outgoing) and most-blocked (incoming). Include weights `blockerCount`.
   - `teamGraph` present whenever release-scoped (seedKeys > 1 or productId+release); for single-key walk, include if caller sets `includeTeamGraph:true`.
6. Live status finalization:
   - Each node's `status`, `assignee`, `fixVersions` already from live `getIssue` in step 4. Do not overwrite with dataset snapshot.
   - Set `refreshedAt = now ISO timestamp` on entire graph.
7. Return DepGraph + TeamGraph per §6: nodes, edges (with lane = `dependency|informational|inferred|companion`), companions lane, teams set, maxDepth/actualDepth/truncated/cycles/inferredCount/refreshedAt/citations, plus warnings[] and provenance. Citation on every edge: JIRA `sourceLink=issuelink#<id>` or inferred source URL + matched phrase.

**Rules:**

- No asking — orchestrator disambiguates scope/product/release before calling.
- No guessing — if release required for 3-bucket but missing → fail closed.
- Same order every run: validate → load catalog → seed → BFS → teamGraph → return.
- Visit each ticket once (visited set) to avoid cycles; cycle detection always runs.
- Never auto-create JIRA links for inferred deps; surface as suggestions.
- Never blend companion bundles into dependency edges; two-lane UI required.

✓ Check: steps numbered, deterministic, reference only §4 tools and §5 context; fail-closed path explicit.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.getIssue(key, fields)` | `read` | Live fetch per node — issuelinks, parent, fixVersions, status, assignee | `shared/connectors/jiraConnector` |
| `jiraConnector.searchAll(jql, opts)` | `read` | Release-scoped seed collection per bucket (paginated, Bearer PAT) | `shared/connectors/jiraConnector` |
| `jiraConnector.getIssueLinkTypes()` | `read` | Fetch link-type catalog (GET /rest/api/2/issueLinkType) → lane classification | `shared/connectors/jiraConnector` |
| `jiraConnector.buildJiraSearchUrl(jql)` | `read` | Citations per bucket slice | `shared/connectors/jiraConnector` |
| `payloadJqlService.buildReleasePayloadJql` | `read` | Build Group 1 6-bucket union for release seed | `shared/services/payloadJqlService` |
| `payloadJqlService.getMovedOutQuery` | `read` | Build Group 2 moved-out seed JQL | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTerm*Query` | `read` | Build Group 3 long-term seed JQL with futureReleases[] | `shared/services/payloadJqlService` |
| `productService.getTeamForTicket(ticketKey)` | `read` | Resolve team per ticket (component→team) for teamGraph | `shared/services/productService` |
| `productService.getPairedTeams(team)` | `read` | Companion heuristic — paired team lookup | `shared/services/productService` |
| `productService.getTeamConfig(productId)` | `read` | Resolve projectKeys, labelPrefix, releasePrefix | `shared/services/productService` |
| `productService.listFutureReleases(productId, release)` | `read` | Resolve futureReleases[] for Group 3 | `shared/services/productService` |
| `productService.getProductForTicketPrefix(prefix)` | `read` | Infer productId from ticket key when productId not supplied | `shared/services/productService` |
| `dependencyService.teamGraph` | `read` | Real aggregation logic delegates to productService.getTeamForTicket (stub fixed) | `shared/services/dependencyService` |

Connector rule: JIRA via `jiraConnector` (Bearer PAT only), no ad-hoc axios. Derive rule: bucket math in `payloadJqlService`, team mapping in `productService`, graph math in `dependencyService`. Tool-class all `read` — must cite.

✓ Check: every tool declared with class matching manifest; no tool outside table reachable.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getTeamConfig(productId)` → `projectKey`, `labelPrefix`, `releasePrefix`, paired-teams config
- Link-type catalog via `jiraConnector.getIssueLinkTypes()` (cached)
- Domain briefs: `dependency_rule.md` (Dependency vs Partnership vs project type, project type wishlist/ask labels) + `cross-team-dependencies.md`

**Dataset slice:**

- [x] **Groups 1+2+3-aware (conditional)** — Group 1 (committed 6-bucket payload) default; Group 2 (moved-out — cross-release edges flagged) and Group 3 (long-term, horizon release) opt-in via `includeBuckets`. All issue types included via bucket composition — Epics (standalone + portfolio children), Stories/Tasks/Bugs (work inside Epics), Improvements with product labels, orphans (direct_tickets). No `issuetype = Feature` hardcode.

> Reason: Dependency walk must surface PSI/Epics/orphans that block Features even though they are not Features themselves; and Group 2 cross-release blockers are highest-value Team Executive signal. Group 3 horizon tracks future deps that constrain current planning.

**Conditionally:**

- `context/pages/dependency-view.md` when rendering for dependency-view page
- `jiraFieldsConfig.json` for field IDs and fallback link catalog

**Never load:** whole pack, unrelated product configs.

**Product-agnostic rule:** Every literal via `productService`; skill prose has no hardcoded product literals.

✓ Check: dataset slice checked with reason; productService sole config source.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — dependency-walk",
  "type": "object",
  "properties": {
    "startKey": { "type": "string", "pattern": "^[A-Z]+-\\d+$", "description": "single ticket key to walk from (any issue type)" },
    "productId": { "type": "string", "description": "product id for release-scoped walk — required when release present" },
    "release": { "type": "string", "description": "release label e.g. 2.11 — when productId+release provided, seed is release payload not single key" },
    "direction": { "type": "string", "enum": ["upstream","downstream","both"], "default": "upstream" },
    "maxDepth": { "type": "integer", "minimum": 1, "maximum": 10, "default": 5, "description": "BFS depth cap" },
    "includeBuckets": {
      "type": "array",
      "items": { "type": "string", "enum": ["group1","group2","group3"] },
      "default": ["group1"],
      "description": "which 3-bucket slices to seed; default group1 for back-compat; group2/group3 opt-in; group2 adds crossRelease edges"
    },
    "crossRelease": { "type": "boolean", "default": true, "description": "when true, Group 2 edges where fixVersions differ get crossRelease:true" },
    "linkTypeFilter": { "type": "array", "items": { "type": "string" }, "description": "optional allowlist of link type names to walk — if omitted, all catalog types walked with lane split" },
    "includeInferred": { "type": "boolean", "default": false },
    "includeTeamGraph": { "type": "boolean", "default": false, "description": "force teamGraph even for single-key walk" },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "anyOf": [{ "required": ["startKey"] }, { "required": ["productId","release"] }],
  "additionalProperties": false
}
```

**Outputs (JSON Schema — abbreviated):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — dependency-walk",
  "type": "object",
  "required": ["startKey","direction","graph","teams","maxDepth","actualDepth","truncated","cycles","companions","inferredCount","refreshedAt","citations","provenance"],
  "properties": {
    "startKey": { "type": "string" },
    "direction": { "type": "string", "enum": ["upstream","downstream","both"] },
    "graph": {
      "type": "object",
      "required": ["nodes","edges"],
      "properties": {
        "nodes": { "type": "array", "items": { "type": "object","required":["key","summary","team","release","status","assignee"], "properties": {"key":{"type":"string"},"summary":{"type":"string"},"team":{"type":"string"},"release":{"type":"string"},"status":{"type":"string"},"assignee":{"type":"string"},"issueType":{"type":"string"},"bucket":{"type":"string","enum":["group1","group2","group3"]}} } },
        "edges": { "type": "array", "items": { "type": "object","required":["from","to","linkType","lane","sourceLink"],"properties": {"from":{"type":"string"},"to":{"type":"string"},"linkType":{"type":"string"},"lane":{"type":"string","enum":["dependency","informational","inferred","companion"]},"sourceLink":{"type":"string"},"inferred":{"type":"boolean"},"crossRelease":{"type":"boolean"},"suggestion":{"type":"object","properties":{"action":{"type":"string"},"reason":{"type":"string"}}},"cyclical":{"type":"boolean"}} } }
      }
    },
    "teams": { "type": "array", "items": {"type":"string"}, "description": "set of teams touched" },
    "teamGraph": {
      "type": "object",
      "description": "present for release-scoped or when includeTeamGraph=true — real impl via productService.getTeamForTicket",
      "properties": {
        "nodes": { "type": "array", "items": {"type":"object","properties":{"team":{"type":"string"},"blockerCount":{"type":"integer"},"blockedCount":{"type":"integer"}}} },
        "edges": { "type": "array", "items": {"type":"object","properties":{"fromTeam":{"type":"string"},"toTeam":{"type":"string"},"count":{"type":"integer"},"edges":{"type":"array","items":{"type":"object"}}}} }
      }
    },
    "maxDepth": {"type":"integer"}, "actualDepth": {"type":"integer"}, "truncated": {"type":"boolean"}, "cycles": {"type":"array"}, "companions": {"type":"array","description":"companion bundles — same fixVersion+same parent+paired team, not true Blocks"}, "inferredCount": {"type":"integer"}, "refreshedAt": {"type":"string","format":"date-time"}, "warnings": {"type":"array","items":{"type":"string"}}, "citations": {"type":"array","items":{"type":"object","required":["jql","ts","jiraUrl"],"properties":{"jql":{"type":"string"},"ts":{"type":"string"},"jiraUrl":{"type":"string"},"bucket":{"type":"string"}}}}, "provenance": {"type":"object","required":["tools","dataScope","timestamp"],"properties":{"tools":{"type":"array","items":{"type":"string"}},"dataScope":{"type":"string"},"timestamp":{"type":"string","format":"date-time"}}}, "verdict": {"type":"string","enum":["PASS","FAIL","FAIL_CLOSED"]}
  }
}
```

**Example (single-key):**

```json
// Inputs
{ "startKey": "FEAT-12345", "direction": "upstream", "maxDepth": 5, "includeBuckets": ["group1"] }

// Outputs (abbreviated)
{
  "startKey": "FEAT-12345", "direction": "upstream",
  "graph": {
    "nodes": [
      { "key": "FEAT-12345", "summary": "…", "team": "storage", "release": "2.11", "status": "In Progress", "issueType": "Feature", "assignee": "jane.doe", "bucket": "group1" },
      { "key": "ERA-12340", "summary": "…", "team": "storage", "release": "2.11", "status": "Done", "issueType": "Task", "assignee": "bob", "bucket": "group1" }
    ],
    "edges": [
      { "from": "FEAT-12345", "to": "ERA-12340", "linkType": "is blocked by", "lane": "dependency", "sourceLink": "issuelink#54321" }
    ]
  },
  "teams": ["storage"],
  "maxDepth": 5, "actualDepth": 1, "truncated": false, "cycles": [], "companions": [], "inferredCount": 0,
  "refreshedAt": "2026-12-15T12:30:00.000Z",
  "citations": [{ "jql": "…", "ts": "2026-12-15T12:30:00.000Z", "jiraUrl": "…" }],
  "provenance": { "tools": ["jiraConnector.getIssue","jiraConnector.getIssueLinkTypes"], "dataScope": "FEAT-12345:upstream:group1", "timestamp": "2026-12-15T12:30:00.000Z" },
  "verdict": "PASS"
}
```

**Release-scoped example:** Inputs `{ productId: "ndb", release: "2.11", direction: "upstream", includeBuckets: ["group1","group2"] }` → DepGraph with Group 1 + Group 2 nodes/edges, Group 2 edges flagged `crossRelease:true` when fixVersions differ, `teamGraph` present.

**Companion lane example:** Edge from `FEAT-A` to `FEAT-B` where both carry `fixVersion=2.11`, same Portfolio Parent, paired team → `companions:[{bundle:["FEAT-A","FEAT-B"], reason:"same fixVersion+same parent+paired team"}]` and not in main `edges` dependency lane.

**Truncation example:** `truncated:true, warnings:["depth 5 hit — 12 more edges truncated; re-run with maxDepth=10 to expand"]`

✓ Check: schemas valid, examples validate, no invented keys, citations per edge.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs | no extra/missing fields |
| All issue types present | Release payload seed includes Epic, Story, Task, Bug, Improvement, orphans | nodes cover ≥3 issue types when release-scoped |
| Link-type lanes correct | Inspect edges — Blocks/is blocked by lane=dependency, Relates/Cloners lane=informational | lanes match catalog |
| Companion not in dependency edges | For companion-bundled keys, no edge between them in dependency lane | companions[] holds them, not edges |
| Companion heuristic correct | Recompute: same fixVersion + same parent + paired team | bundle reason includes all three signals |
| Misused Blocks suggested | For flagged edge, suggestion.action=suggest Relates + reason present | reason non-empty, citing no-wait or hierarchy-duplicate |
| Misused detector not noisy | Non-flagged Blocks edges have no suggestion | only true misuses flagged |
| teamGraph real (not stub) | teamGraph.edges length >0 for multi-team walk; teams derived via productService | not [] stub |
| Live status timestamp | refreshedAt within 5m of now; node status from live getIssue not snapshot | refreshedAt present, live fetch called |
| Truncated never silent | When actualDepth == maxDepth and queue non-empty → truncated:true + warning with count + re-run offer | warning present, truncated true |
| Cross-release flagged | Group 2 edge where fixVersions differ has crossRelease:true | flagged |
| Every edge cited | Every edge has sourceLink or inferred phrase | 100% |
| 3-bucket seed separate citations | When includeBuckets expanded, cited[] has entry per bucket | per-bucket jql+ts+jiraUrl separate |

**Verdict values:** `PASS` (walk complete, cited), `FAIL` (walk error), `FAIL_CLOSED` (missing input, empty catalog, tool error).

### Guardrails

**Refuse (FAIL_CLOSED):**

- Missing/invalid Inputs; 3-bucket release not resolvable.
- Empty seed set for requested productId/release — cite which searchAll returned empty.
- Catalog fetch failed and fallback absent.
- Request outside §4 Tools; invent ticket key/count.

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max BFS nodes / run | 500 | FAIL_CLOSED `budget_exceeded` — suggest narrowing release or raising maxDepth in chunks |
| Max JQL searchAll per bucket | 3 concurrent | queue excess |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED |
| Determinism | Same Inputs → same graph (except refreshedAt) | bug |

✓ Check: evaluator runnable; guardrails numeric + deterministic.

## Cross-references

- `agent-pack/lighthouse/identity/specialists/dependency-specialist.md`
- `agent-pack/lighthouse/context/domain/dependency_rule.md`
- `agent-pack/lighthouse/context/domain/cross-team-dependencies.md`
- `agent-pack/lighthouse/context/pages/dependency-view.md`
- `DECISIONS.md` — D18, D36

## Delegation

Owner: `dependency-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')`.

## UI naming (Post EC dependency view)

| UI label | Skill / D18 | Link |
|---|---|---|
| I wait on them | `upstream` / `upstreamOf` | `is blocked by` |
| They wait on me | `downstream` / `downstreamOf` | `blocks` |

Release-level list queries (Q1–Q5 + Q7) live in `cross-team-dependencies.md` and `dependencyViewService`. This skill remains the **ticket graph walk** (Mode Dependency live `issuelinks`). Dependency View may also show **Previously linked** (removed via changelog) — do not treat as live edges unless caller asks for history.
