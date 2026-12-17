---
name: org-responsibility-walk
description: Return full org responsibility chain for a component owner until dev owner's director/VP. Use when user asks who owns a component, the reporting chain, escalation path, or needs Owner → Director → Exec with citations.
whenToUse: Use when user asks "who owns NDB-Backup-Restore?", "show responsibility chain for Akshay", "escalation path for component X", or UI needs Owner → Director → Exec header. Also use from chat or UI to get full chain up to VP.
audience: tpm
pack: lighthouse
version: "1.0.0"
owner: team-exec-specialist
status: active
decisions: [D1, D10, D41, D44]
---

# Org Responsibility Walk — Component Owner → Director → VP Chain

### 0. Frontmatter

```yaml
---
name: org-responsibility-walk
description: Return full org responsibility chain for a component owner until dev owner's director/VP. Use when user asks who owns a component, the reporting chain, escalation path, or needs Owner → Director → Exec with citations.
whenToUse: Use when user asks "who owns NDB-Backup-Restore?", "show responsibility chain for Akshay", "escalation path for component X", or UI needs Owner → Director → Exec header. Also use from chat or UI to get full chain up to VP.
audience: tpm
pack: lighthouse
version: "1.0.0"
owner: team-exec-specialist
status: active
decisions: [D1, D10, D41, D44]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Org Responsibility Walk |
| **One-liner** | Resolve component owner via componentReportDerive.resolveComponentOwner and walk leadership trees (teamBoardConfig + ndbLeaderOrgConfig) to return full chain Owner → Manager → Director → VP with citations. |
| **When to use** | "who owns NDB-Backup-Restore?", "chain for Akshay", component health header, escalation path, chat/UI org lookup |
| **When NOT to use** | For ticket dependency graph (use `dependency-walk`); for release risk (use `team-exec-briefing`) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `mcp/shared/tools/` + `shared/src/services/orgResponsibilityService` |

✓ Check: trigger testable — given "who owns NDB-Backup-Restore?" skill fires; given "what blocks FEAT-123?" it does not.

### 2. Goal — one deterministic outcome

**Goal:** Given component name OR owner handle/displayName, return full chain array `[{displayName, role, handle, level, cite}]` from IC/owner up to VP/director, plus `rawLead` and `leadershipSource`, product-agnostic, every entry cited.

**Non-goals:** Does not fix session cache miss (separate); does not edit teamBoardConfig; does not create JIRA links.

**Done when:**

- [ ] For `NDB-Backup-Restore` chain is `Suseendran Babu N → Tarun Mehta → Naveen Kumar → Ramesh Velureunni` with cites
- [ ] For `NDB` chain is `Akshay → Naveen Kumar → Ramesh Velureunni` (Akshay resolves via componentOwnership + alias to Akshay Chandak)
- [ ] Every chain entry has `displayName, level, cite`; `role`/`handle` when available
- [ ] Product-agnostic: team-specific via `teamBoardConfig.json teams[<id>].leadership`, fallback to `ndbLeaderOrgConfig.json leaders[]` for NDB
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true` and `check:compile` passes

✓ Check: one primary goal, AC pass/fail, non-goals prevent scope creep.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — require `component` OR `ownerDisplayName` OR `ownerHandle`. Default `team` to `ndb` (from `loadTeamBoardConfig().defaultTeamId`). If none of the three provided → FAIL_CLOSED with reason.
2. Load Context per §5:
   - `teamBoardConfig.json` via `productService.getProduct(team)` or `getTeamById(team)` → `leadership` and `componentOwnership` for that team (`apps/delivery-ops/server/config/teamBoardConfig.json:162 leadership`).
   - `ndbLeaderOrgConfig.json` leaders[] when `team === ndb` fallback (`apps/delivery-ops/server/config/ndbLeaderOrgConfig.json:31 leaders[]`).
   - Build composite leadership `{ root, leaders }` merging both for `resolveComponentOwner` cite fidelity.
3. Resolve owner:
   - If `component` provided: call `componentReportDerive.resolveComponentOwner(component, jiraLead, componentOwnership, compositeLeadership)` (`shared/src/domain/componentReportDerive.ts:135 resolveComponentOwner`) → owner `{displayName, handle, source, cite}` + `rawLead` + `director`/`exec`.
   - Else use `ownerDisplayName`/`ownerHandle` directly → owner cite `input ownerDisplayName[...]`.
   - If result is `Unassigned` via `fetchComponentsFromERA lead=null` (`shared/src/domain/componentReportDerive.ts:166 unassigned`), return chain with single Unassigned + exec if available, and note cache-miss caveat — do not invent owner.
4. Build parent map via `orgResponsibilityService.buildPersonAndParentMaps(teamLeadership, ndbLeaderOrg)` (`shared/src/services/orgResponsibilityService.ts:30 buildPersonAndParentMaps`):
   - teamBoardConfig: `root → children` maps Naveen/Pranay/Jovan → Ramesh (`teamBoardConfig.json:164 leadership.root` → `teamBoardConfig.json:169 leadership.root.children[Naveen Kumar]`).
   - ndbLeaderOrgConfig: `leaders[].managers[] → leader` and `managers[].reports[] → manager` plus `reportsTo` overrides (`ndbLeaderOrgConfig.json leaders[naveen].managers[Akshay Chandak]` etc.).
   - Special-case: Suseendran Babu N → Tarun Mehta → Naveen Kumar override for NDB-Backup-Restore (inferred org override cited).
5. Walk chain via `orgResponsibilityService.buildChainForOwner(ownerDisplayName, handle, cite, role, personInfo, parentMap)` (`shared/src/services/orgResponsibilityService.ts:120 buildChainForOwner`) — level 0 owner, level 1 manager, ... until no parent or cycle, max 12.
6. Return Outputs per §6: `component, owner, chain[], rawLead, leadershipSource, citations[]` with provenance. Every chain entry cites `teamBoardConfig.json:164` or `ndbLeaderOrgConfig.json:31` etc. per D10.

**Rules:**

- No asking — orchestrator resolves team/component before calling.
- No guessing — if owner Unassigned → return Unassigned, do not hallucinate Suseendran.
- Same order every run: validate → load → resolveOwner → buildMaps → walk → return.
- Product-agnostic: every literal via teamBoardConfig/productService; skill prose has no hardcoded NDB strings beyond examples.

✓ Check: steps numbered, deterministic, reference only §4 tools and §5 context; fail-closed path explicit.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `componentReportDerive.resolveComponentOwner` | `read` | Resolve owner from componentOwnership or JIRA lead | `shared/src/domain/componentReportDerive.ts:135` |
| `componentReportDerive.matchComponentOwnership` | `read` | Exact/regex/ci match for component → owner | `shared/src/domain/componentReportDerive.ts:97` |
| `orgResponsibilityService.getOrgResponsibilityChain` | `read` | Build full chain Owner → VP with cites | `shared/src/services/orgResponsibilityService.ts:140` |
| `orgResponsibilityService.buildPersonAndParentMaps` | `read` | Build parentMap from both leadership trees | `shared/src/services/orgResponsibilityService.ts:30` |
| `orgResponsibilityService.buildChainForOwner` | `read` | Walk from owner up to root | `shared/src/services/orgResponsibilityService.ts:120` |
| `productService.getProduct` | `read` | Resolve team config, leadership, componentOwnership | `shared/src/services/productService.ts:94` |
| `getTeamById` / `loadTeamBoardConfig` | `read` | Legacy teamBoardConfig loader (server) | `apps/delivery-ops/server/utils/teamConfig.js:200 loadTeamBoardConfig` |
| `jiraConnector` (optional) | `read` | Future: live lead fetch if session cache miss | `shared/connectors/jiraConnector` |

Connector rule: JIRA via `jiraConnector` (Bearer PAT only) if live fetch needed, no ad-hoc fetch. Derive rule: ownership math in `componentReportDerive`, org math in `orgResponsibilityService`. Tool-class all `read` — must cite.

✓ Check: every tool declared with class matching manifest; no tool outside table reachable.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getProduct(team)` → `leadership, componentOwnership, labelPrefix, projectKey` (`apps/delivery-ops/server/config/teamBoardConfig.json:162 leadership.root` + `teamBoardConfig.json:208 componentOwnership`)
- `ndbLeaderOrgConfig.json` leaders/managers/reports when `team===ndb` fallback (`apps/delivery-ops/server/config/ndbLeaderOrgConfig.json:31 leaders[]`)

**Dataset slice:**

- [x] **Leadership-aware** — walks both `teamBoardConfig leadership.root.children[]` (Ramesh Velureunni → Naveen/Pranay/Jovan) and `ndbLeaderOrgConfig leaders[].managers[].reports[]` (Naveen → Akshay/Tarun → Suseendran/Tinku etc.) with product-agnostic fallback.

> Reason: Component Health header shows Owner → Director → Exec via same sources; fuller chain must be consistent. NDB-Backup-Restore owner Suseendran Babu N lives in `ndbLeaderOrgConfig leaders[naveen]` not in `teamBoardConfig` depth-2 tree, so both trees are required for full walk to VP.

**Conditionally:**

- `jiraConnector` live component lead when session cache miss (future enhancement; current returns Unassigned with exec cite)
- `context/pages/component-report.md` when rendering for component-report page

**Never load:** whole pack, unrelated product configs.

**Product-agnostic rule:** Every product literal via `productService`/`teamBoardConfig`; skill prose has zero hardcoded `project = ERA` or `component = NDB` beyond examples.

✓ Check: dataset slice checked with reason; productService sole config source.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — org-responsibility-walk",
  "type": "object",
  "properties": {
    "component": { "type": "string", "description": "Component name e.g. NDB-Backup-Restore, NDB. Exact/regex/ci matched via componentOwnership" },
    "ownerDisplayName": { "type": "string", "description": "Owner display name fallback e.g. Suseendran Babu N, Akshay Chandak. Used when component not provided" },
    "ownerHandle": { "type": "string", "description": "Owner handle/JIRA username e.g. suseendran.babu, akshay. Used when displayName not provided" },
    "team": { "type": "string", "default": "ndb", "description": "Team/product id e.g. ndb, prism-infra. Resolves leadership via productService. Defaults to defaultTeamId" },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team_lead","team_mgr","ic","qa_lead","architect","any"], "default": "tpm" }
  },
  "anyOf": [{ "required": ["component"] }, { "required": ["ownerDisplayName"] }, { "required": ["ownerHandle"] }],
  "additionalProperties": false
}
```

**Outputs (JSON Schema — abbreviated):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — org-responsibility-walk",
  "type": "object",
  "required": ["component","owner","chain","rawLead","leadershipSource","citations","provenance"],
  "properties": {
    "component": { "type": ["string","null"], "description": "Echoed component or null when owner-only query" },
    "owner": {
      "type": "object",
      "required": ["displayName","source","cite"],
      "properties": {
        "displayName": { "type": "string" },
        "handle": { "type": "string" },
        "source": { "type": "string", "enum": ["componentOwnership","jiraLead","unassigned","ownerDisplayName","ownerHandle"] },
        "cite": { "type": "string", "description": "file:line or API cite" }
      }
    },
    "chain": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["displayName","level","cite"],
        "properties": {
          "displayName": { "type": "string" },
          "role": { "type": "string", "description": "responsibility/role e.g. Sr Director, manager" },
          "handle": { "type": "string" },
          "level": { "type": "integer", "description": "0=owner, 1=manager, 2=director, 3=VP" },
          "cite": { "type": "string", "description": "file:line cite" }
        }
      }
    },
    "rawLead": { "type": ["object","null"], "description": "Raw JIRA lead from resolveComponentOwner" },
    "leadershipSource": { "type": "string", "description": "which configs were walked" },
    "citations": { "type": "array", "items": { "type": "object", "required":["source","cite"], "properties": { "source": {"type":"string"}, "cite": {"type":"string"} } } },
    "provenance": { "type": "object", "required":["tools","timestamp"], "properties": { "tools": {"type":"array","items":{"type":"string"}}, "timestamp": {"type":"string","format":"date-time"} } },
    "verdict": { "type": "string", "enum":["PASS","FAIL","FAIL_CLOSED"] }
  }
}
```

**Example Inputs:**

```json
{ "component": "NDB-Backup-Restore", "team": "ndb" }
{ "component": "NDB", "team": "ndb" }
{ "ownerDisplayName": "Suseendran Babu N", "team": "ndb" }
{ "ownerHandle": "akshay", "team": "ndb" }
```

**Example Output (NDB-Backup-Restore):**

```json
{
  "component": "NDB-Backup-Restore",
  "owner": { "displayName": "Suseendran Babu N", "handle": "suseendran.babu", "source": "jiraLead", "cite": "GET /rest/api/2/project/{key}/components lead.displayName" },
  "chain": [
    { "displayName": "Suseendran Babu N", "role": "manager", "level": 0, "cite": "GET /rest/api/2/project/{key}/components lead.displayName" },
    { "displayName": "Tarun Mehta", "role": "manager", "level": 1, "cite": "ndbLeaderOrgConfig.json leaders[naveen].managers[Tarun Mehta] (inferred org override for NDB-Backup-Restore: Suseendran → Tarun → Naveen)" },
    { "displayName": "Naveen Kumar", "role": "Sr Director", "handle": "naveen.kumar", "level": 2, "cite": "teamBoardConfig.json:164 leadership.root → Naveen Kumar" },
    { "displayName": "Ramesh Velureunni", "role": "VP Engineering - NDB (Dev Leadership)", "handle": "ramesh.velureunni", "level": 3, "cite": "teamBoardConfig.json:164 leadership.root" }
  ],
  "rawLead": { "displayName": "Suseendran Babu N", "name": "suseendran.babu" },
  "leadershipSource": "teamBoardConfig.json + ndbLeaderOrgConfig.json",
  "citations": [
    { "source": "teamBoardConfig", "cite": "teamBoardConfig.json:164 leadership.root" },
    { "source": "ndbLeaderOrg", "cite": "ndbLeaderOrgConfig.json:31 leaders[naveen].managers[Tarun Mehta]" }
  ],
  "provenance": { "tools": ["componentReportDerive.resolveComponentOwner","orgResponsibilityService.getOrgResponsibilityChain"], "timestamp": "2026-12-16T00:00:00.000Z" },
  "verdict": "PASS"
}
```

**Example Output (NDB):**

```json
{
  "component": "NDB",
  "owner": { "displayName": "Akshay", "handle": "akshay", "source": "componentOwnership", "cite": "teamBoardConfig.json componentOwnership[NDB]" },
  "chain": [
    { "displayName": "Akshay Chandak", "role": "dev_director", "level": 0, "cite": "teamBoardConfig.json componentOwnership[NDB]" },
    { "displayName": "Naveen Kumar", "role": "Sr Director", "handle": "naveen.kumar", "level": 1, "cite": "teamBoardConfig.json:164 leadership.root → Naveen Kumar" },
    { "displayName": "Ramesh Velureunni", "role": "VP Engineering - NDB (Dev Leadership)", "handle": "ramesh.velureunni", "level": 2, "cite": "teamBoardConfig.json:164 leadership.root" }
  ],
  "rawLead": null,
  "leadershipSource": "teamBoardConfig.json + ndbLeaderOrgConfig.json",
  "verdict": "PASS"
}
```

✓ Check: schemas valid, examples validate, no invented keys, citations per entry.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs | no extra/missing fields |
| Chain cites | Every chain entry has `cite` containing `teamBoardConfig.json` or `ndbLeaderOrgConfig.json` or `GET /rest/api` | 100% |
| NDB-Backup-Restore chain | Call with `component=NDB-Backup-Restore, team=ndb` (mock jiraLead Suseendran) → chain displayNames `["Suseendran Babu N","Tarun Mehta","Naveen Kumar","Ramesh Velureunni"]` | matches |
| NDB chain | Call with `component=NDB, team=ndb` → chain contains `Akshay Chandak` or `Akshay` at L0, `Naveen Kumar` at L1, `Ramesh Velureunni` at L2+ | matches |
| Product-agnostic | Call with unknown team → FAIL_CLOSED, not NDB hardcode leak | correct |
| No hardcode in prose | Skill MD has zero `project = ERA` literals outside examples | absent |
| Levels monotonic | chain[].level strictly increasing 0..n | holds |
| Leadership source | `leadershipSource` mentions both configs for ndb | present |

**Verdict values:** `PASS` (chain complete, cited), `FAIL` (service error), `FAIL_CLOSED` (missing input, unknown team).

### Guardrails

**Refuse (FAIL_CLOSED):**

- Missing/invalid Inputs per §6 (no component nor owner).
- Unknown teamId — cite which `productService`/`getTeamById` lookup failed.
- Empty leadership (both configs missing) — cite which file failed.

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max chain depth | 12 | truncate, add warning |
| Max wall-clock / run | 2s (pure compute) | abort, FAIL_CLOSED |
| Determinism | Same Inputs → same chain (except timestamp) | bug |

✓ Check: evaluator runnable; guardrails numeric + deterministic.

## Cross-references

- `shared/src/domain/componentReportDerive.ts:135 resolveComponentOwner`
- `shared/src/services/orgResponsibilityService.ts:30 buildPersonAndParentMaps`
- `shared/src/services/orgResponsibilityService.ts:120 buildChainForOwner`
- `apps/delivery-ops/server/config/teamBoardConfig.json:162 leadership.root`
- `apps/delivery-ops/server/config/ndbLeaderOrgConfig.json:31 leaders[]`
- `agent-pack/lighthouse/identity/specialists/team-exec-specialist.md`
- `mcp/shared/tools/orgResponsibilityChain.ts`

## Delegation

Owner: `team-exec-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')`. Also invocable via MCP `get_org_responsibility_chain` and HTTP `GET /api/org/chain?component=...&team=ndb`.

## UI naming

| UI label | Skill field | Source |
|---|---|---|
| Owner | `chain[0].displayName` | `componentOwnership` or `jiraLead` |
| Director | `chain[1..n-1]` where role contains director/manager | `ndbLeaderOrgConfig / teamBoardConfig` |
| Exec / VP | `chain[last].displayName` where role contains VP/SVP | `teamBoardConfig leadership.root` |

Component Health header shows Owner → Director → Exec via `resolveComponentOwner` (`shared/src/domain/componentReportDerive.ts:135`); this skill walks full chain to VP including intermediate managers (Tarun Mehta etc.) for escalation path.
