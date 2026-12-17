---
name: release-gate-ops
description: Manage all release gate date mutations — JIRA FEAT ticket fields (Code Complete, Commit Gate, Promotion Gate with Confluence audit) and local release config (GA/CCM/CG/PG slip pattern with sprint extension). Also preview baseFilter/base_jql/release dates read-only; oncall/kpi/cfdcfi composable sections excluded. Use when any gate date needs to move or be previewed, whether on a ticket or in the release version config.
whenToUse: Use when user asks to move a gate date (CC/CG/PG/GA) or asks "what is NDB's baseFilter/base_jql/release date?" (read-only preview) — return preview without mutating; confirm before mutate.
audience: rm, tpm, portfolio_mgr
pack: lighthouse
version: "1.3.0"
owner: rm-specialist
status: active
decisions: [D1, D3, D10, D26, D30, D31, D41]
---

# Release Gate Ops — Unified Gate Date Management (D30, D31)

Single skill for **all** gate-date reads + mutations. Implements **D30** (mandatory reason + Confluence audit for JIRA) and the release-config slip pattern (Route C). HITL-audited per D26 (`hitl.ts` GATE_MOVE_ROLES).

### 0. Frontmatter

```yaml
---
name: release-gate-ops
description: Manage all release gate date mutations — JIRA FEAT ticket fields (Code Complete, Commit Gate, Promotion Gate with Confluence audit) and local release config (GA/CCM/CG/PG slip pattern with sprint extension). Also preview baseFilter/base_jql/release dates read-only; oncall/kpi/cfdcfi composable sections excluded. Use when any gate date needs to move or be previewed, whether on a ticket or in the release version config.
whenToUse: Use when user asks to move a gate date (CC/CG/PG/GA) or asks "what is NDB's baseFilter/base_jql/release date?" (read-only preview) — return preview without mutating; confirm before mutate.
audience: rm, tpm, portfolio_mgr
pack: lighthouse
version: "1.3.0"
owner: rm-specialist
status: active
decisions: [D1, D3, D10, D26, D30, D31, D41]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical; owner rm-specialist; whenToUse includes move + "what is NDB's baseFilter/base_jql/release date?" read-only preview

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Release Gate Ops |
| **One-liner** | Read or move any gate date (JIRA FEAT field or local release config) with reason, confirmation, and audit. |
| **When to use** | User says "move CC to ...", "push the commit gate", "slip the PG", "move GA to ..."; "update release date", "/update-release-date"; RM/TPM requests FEAT field change (`customfield_11067/35863/35864`) or `releaseVersionsEmailConfig.json` slip; **or** user asks "what is NDB's baseFilter/base_jql/release date?" (read-only preview) — return preview without mutating |
| **When NOT to use** | For KPI fetches (`tpm-phase-fetch`), report composition (`tpm-report`), or VP pulse (`kpi-pulse-analytics`); for Epic `duedate` (different audit path) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `shared/services/productService` + `dateMoverService` + `teamBoardConfig.json` |

✓ Check: trigger is testable — given `move PG to 2026-07-01`, fires; given "what is NDB's baseFilter?", fires read path; given "MTTR for 2Q", does not.

### 2. Goal — one deterministic outcome

**Goal:** Return confirmed gate move audited (Route J: JIRA+Confluence; Route C: local JSON slip + audit file) **or** return read-only preview `previousValue + preview newEntry {key,style:solid,reason} + auditPath (+ blocked_d26? if unauthorized preview)` without mutating.

**Non-goals:** Does not choose which gate to move beyond user target; does not mutate without reason+confirmation; does not invent dates/team filters.

**Done when (acceptance criteria):**

- [ ] Inputs → Outputs contract passes for chosen route (read preview vs mutate) — see §6 (read path `Inputs {release,gate} → Outputs {previousValue, preview, auditPath, blocked_d26?}` and mutate path)
- [ ] Read path returns `previousValue` + `preview` (next `key`, `style:solid`, `reason` placeholder) + `auditPath` without writing file; `toolClass: read` for preview, `mutate` for approve (extends Route C read branch)
- [ ] Mutate path respects reason mandatory + confirm + audit; Route J: Confluence audit transactional; Route C: slip pattern (solid→dotted + next solid) + sprintDates check
- [ ] Authorisation surfaced per §3 (RM via `allowedUsers.json:releaseSetupAllowedUsers|releaseConfigAllowedUsers`, Admin via `adminUsers` aligning with `hitl.ts:GATE_MOVE_ROLES`)
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC are pass/fail, non-goals prevent scope creep; read preview vs mutate outputs distinct.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `gate`/`release`/`ticketKey` missing for chosen route → ask for missing (one round) then `FAIL_CLOSED` if still absent. Resolve `productId` via `productService.getDefaultProductId()` or caller; never hardcode `NDB` (all team `baseFilter` via `productService.getBaseFilter(productId)` per D1).
2. Route by target (Step 0):
   | Signal | Route | Handler |
   |---|---|---|
   | Contains ticket key (`FEAT-123`) | **Route J: JIRA** | JIRA FEAT field + Confluence audit |
   | Contains release key (`NDB-2.11`) without ticket key | **Route C: Config** | Local JSON slip pattern or **read preview** |
   | User asks "what is … baseFilter/base_jql/release date/gate dates?" | **Route C-read: Preview** | Read-only preview — no write; `toolClass: read` |
   | Contains both | Ask which target, or do both sequentially | — |
   | Ambiguous ("move code complete to June 15") | Ask: "Is this for a ticket (FEAT-NNNN) or the release config (NDB-X.XX)?" | — |
   Gather **all** inputs before mutating. Ask for anything missing (one material question per round).
3. **Route C-read (preview)** — read-only, no mutate: read `apps/delivery-ops/server/config/releaseVersionsEmailConfig.json` + `productService.getBaseFilter(productId)` + `productService.getProduct(productId).baseFilter` for base_jql; return `previousValue` (current solid entry date) + `preview: newEntry {key: nextKey, style:solid, reason: (provided||"<pending>"), date: newDate preview}` + `auditPath: reports/audit/{release}-gate-config-{ts}.json` (planned, not yet written) + `blocked_d26?` if caller not in `allowedUsers.json:releaseSetupAllowedUsers|releaseConfigAllowedUsers` (RM) nor `adminUsers` (Admin) per `hitl.ts:GATE_MOVE_ROLES`. This is the admin preview companion — extends Route C read branch (`toolClass: read` for preview, `mutate` for approve). If `check:manifest` rejects mixed `read+mutate` on one skill, split preview into companion skill `admin-config-preview` (read-only, `owner:rm-specialist`, `path:skills/admin-config-preview/SKILL.md`) — prefer extending existing.
4. **Route J (JIRA)** — require `ticketKey`, `fieldId` (customfield_11067 CC, customfield_35863 CG, customfield_35864 PG), `newDate` YYYY-MM-DD, `reason` non-empty trimmed (`n/a` rejected). Confirm verbatim (target+field+old→new+reason) and wait for "yes". Then `POST /api/date-mover/move-gate-date` with Bearer PAT + `audit.confluencePageId` from `productService.getProduct(productId).confluenceDateChangeLogPageId` (never hardcode).
5. **Route C-mutate (config slip)** — require `release`, `gate` (GA/CCM/CG/PG), `newDate`, `reason`; confirm; enforce authorisation: RM via `allowedUsers.json:releaseSetupAllowedUsers|releaseConfigAllowedUsers` (RM) + `adminUsers` (Admin) aligning with `hitl.ts:GATE_MOVE_ROLES = rm,tpm,release_manager,tpm_owner,super_admin,portfolio_manager,portfolio_mgr`; surface 403 verbatim (or `blocked_d26` via HITL). Apply slip: find highest-numbered key for gate (`ga2`→`ga3`, `commitGate2`→`commitGate3`), set current `solid`→`dotted` (keep reason), add `nextKey` with `style:solid` + new date + reason. Check `sprintDates` — if new date beyond last entry, offer 21-day Wednesday-anchored extension per `sprint-system.mdc`. `StrReplace` single release entry only.
6. Derive Outputs per §6 (read preview vs mutate success/error). Return provenance (tools, `productId:release:gate`, timestamp, `blocked_d26?`).

**Rules:**

- No asking beyond one disambiguation round — all inputs from caller after that; orchestrator handles further.
- No guessing — if `release` unknown → ask; do not invent `NDB-2.12`.
- Same order every run: validate → route → (preview OR confirm→mutate→audit) → derive → return.
- Reason mandatory (D30) for mutate; preview may return `reason:"<pending>"` with `blocked_d26` hint.
- Product-agnostic: every `baseFilter`/`base_jql`/`projectKey` via `productService.getXxx(productId)` (D1) — never literal `project = ERA_DATA`.
- Authorisation aligns with `hitl.ts:GATE_MOVE_ROLES` — `releaseSetupAllowedUsers` (RM) + `adminUsers` (Admin) are the config surfaces; `hitl.ts` gates `move_jira_dates|moveGateDate|dateMoverService.moveGateDate` + `createConfluencePage` (CONFLUENCE_WRITE_ROLES).

✓ Check: steps are numbered, deterministic, and reference only tools in §4 and context in §5; read preview (`toolClass: read`) vs mutate (`mutate`) separation explicit; fail-closed path explicit; `productService` for all team literals; `allowedUsers.json` authorisation aligns with `hitl.ts:GATE_MOVE_ROLES`.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `dateMoverService.moveGateDate` / `POST /api/date-mover/move-gate-date` | `mutate` | Move JIRA FEAT field + Confluence audit (Route J) | `shared/services/dateMoverService` + `confluenceConnector.appendStructuredRow` |
| `jiraConnector.updateIssueField` | `mutate` | JIRA write for Route J (via dateMoverService) | `shared/connectors/jiraConnector` (Bearer PAT only) |
| `confluenceConnector.appendStructuredRow` | `mutate` | Audit row to Date Change Log (Route J) | `shared/connectors/confluenceConnector` |
| `productService.getBaseFilter(productId)` | `read` | Resolve `baseFilter`/`base_jql` for preview (D1) | `shared/services/productService` |
| `productService.getProduct(productId)` | `read` | Resolve team product config + confluencePageId | `shared/services/productService` |
| `releaseVersionsEmailConfig.json` read | `read` | Read current gate dates for preview/mutate | `apps/delivery-ops/server/config/releaseVersionsEmailConfig.json` |
| `releaseVersionsEmailConfig.json` write (StrReplace) | `mutate` | Slip pattern write (Route C-mutate) | `fs` via `dateMoverService` (HITL-queued per D26) |
| `reports/audit/{release}-gate-config-{ts}.json` write | `mutate` | Audit row for config slip (per D30) | `shared/src/agentRuntime/provenance.ts` |

**Connector rule:** One module per system — all JIRA via `jiraConnector` (Bearer PAT only), Confluence via `confluenceConnector`. **Derive rule:** Gate IDs via `productService.getCustomFields(productId)` (D34) not literals. **Tool-class policy:** Preview is `read` (auto, cites source); move is `mutate` (HITL-queued per D26/D42; `hitl.ts:GATE_MOVE_ROLES` RM+TPM for gate moves, `adminUsers` for Admin scope). Manifest `toolClass: mutate` wins if single-valued; if `check:manifest` fails from mixing, split preview to `admin-config-preview` (`toolClass: read`, `owner:rm-specialist`) — see note in §3 step 3.

✓ Check: every tool has declared class matching manifest (or split note); no tool outside table reachable; `allowedUsers.json` + `hitl.ts:GATE_MOVE_ROLES` alignment noted.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getProduct(productId)` → `baseFilter` (base_jql), `confluenceDateChangeLogPageId`, `releasePrefix`
- `apps/delivery-ops/server/config/releaseVersionsEmailConfig.json` → `releaseGateDates[release]` (GA/CCM/CG/PG + sprints)
- `apps/delivery-ops/server/config/allowedUsers.json` → `releaseSetupAllowedUsers` (RM), `releaseConfigAllowedUsers` (RM alt), `adminUsers` (Admin) for authorisation check

**Dataset slice:**

- [x] **Release-config-aware** — reads `releaseVersionsEmailConfig.json` + team `baseFilter` via `productService` (D1). Use for: "what is NDB's baseFilter/base_jql/release date?" preview + gate slip.

> Reason: Admin preview companion must return `previousValue` without mutating, with same `baseFilter` the page shows. RM/Admin gating aligns with D26 `hitl.ts:GATE_MOVE_ROLES` + `allowedUsers.json` (RM via `releaseSetupAllowedUsers`, Admin via `adminUsers`).

**Conditionally:**

- `context/domain/release-gates.md` for gate semantics (CC/CG/PG/GA)
- `jiraFieldsConfig.json` for `customfield_11067/35863/35864` IDs via `productService.getCustomFields(productId)` (Q1 B per-issue via productService D34)

**Never load:** whole pack, unrelated product configs, or host-local mirrors.

**Product-agnostic rule:** Every product literal via `productService.getXxx(productId)`. No hardcoded `NDB-` or `project=ERA_DATA`.

✓ Check: dataset slice checked with reason; no hardcoded product strings; `productService` + `allowedUsers.json` are sole config sources.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema) — Read preview (Route C-read):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — release-gate-ops (read preview)",
  "type": "object",
  "required": ["release", "gate"],
  "properties": {
    "release": { "type": "string", "description": "release key e.g. NDB-2.11 — resolves productId via productService.getLabelPrefix inverse or caller productId" },
    "gate": { "type": "string", "enum": ["GA","General Availability","CC","Code Complete","CCM","CG","Commit Gate","PG","Promotion Gate","ga","ccm","commitGate","promotionGate"], "description": "gate name — maps to key prefix ga|ccm|commitGate|promotionGate" },
    "newDate": { "type": ["string","null"], "description": "preview new date YYYY-MM-DD — optional for read-only 'what is' query; if absent preview shows current only" },
    "productId": { "type": "string" },
    "reason": { "type": ["string","null"], "description": "preview reason — optional, returns <pending> if absent" },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "rm" }
  },
  "additionalProperties": false
}
```

**Inputs (JSON Schema) — Mutate (Route J + Route C-mutate):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — release-gate-ops (mutate)",
  "type": "object",
  "required": ["newDate", "reason"],
  "properties": {
    "ticketKey": { "type": "string", "description": "FEAT-XXX for Route J — when present, Route J is used" },
    "fieldId": { "type": "string", "enum": ["customfield_11067","customfield_35863","customfield_35864"], "description": "Route J only: CC/CG/PG field" },
    "release": { "type": "string", "description": "Route C: NDB-2.11" },
    "gate": { "type": "string", "enum": ["GA","CC","CG","PG","General Availability","Code Complete","Commit Gate","Promotion Gate"] },
    "newDate": { "type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}$" },
    "reason": { "type": "string", "minLength": 1, "description": "mandatory, trimmed, n/a rejected (D30)" },
    "productId": { "type": "string" },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "rm" }
  },
  "anyOf": [{ "required": ["ticketKey","fieldId"] }, { "required": ["release","gate"] }],
  "additionalProperties": false
}
```

**Outputs (JSON Schema) — Read preview:**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — release-gate-ops (read preview)",
  "type": "object",
  "required": ["route","previousValue","preview","auditPath","cited","provenance"],
  "properties": {
    "route": { "type": "string", "enum": ["C-read"] },
    "toolClass": { "type": "string", "const": "read", "description": "preview is read — auto, cites source; mutate companion is toolClass:mutate" },
    "release": { "type": "string" },
    "gate": { "type": "string" },
    "previousValue": { "type": ["string","null"], "description": "current solid entry date (e.g. 2026-06-15) + key (ga2) + reason" },
    "preview": {
      "type": "object",
      "required": ["newEntry","auditPath"],
      "properties": {
        "newEntry": { "type": "object", "required": ["key","style","date","reason"], "properties": { "key": {"type":"string","description":"next numbered key e.g. ga3"}, "style": {"type":"string","const":"solid"}, "date": {"type":"string"}, "reason": {"type":"string"}, "label": {"type":"string"}, "color": {"type":"string"} } },
        "dottedPrev": { "type": "object", "properties": { "key": {"type":"string"}, "style": {"type":"string","const":"dotted"}, "date": {"type":"string"}, "reason": {"type":"string"} } },
        "auditPath": { "type": "string", "description": "planned audit file reports/audit/{release}-gate-config-{ts}.json" }
      }
    },
    "auditPath": { "type": "string" },
    "blocked_d26": { "type": ["boolean","null"], "description": "true if caller not in allowedUsers.json releaseSetupAllowedUsers|releaseConfigAllowedUsers nor adminUsers (hitl.ts GATE_MOVE_ROLES would block approve)" },
    "cited": { "type": "array", "items": { "type":"object","required":["source","ts"],"properties":{"source":{"type":"string","description":"productService.getBaseFilter(productId) + releaseVersionsEmailConfig.json path"},"ts":{"type":"string","format":"date-time"},"jiraUrl":{"type":"string"}} } },
    "provenance": { "type": "object","required":["tools","dataScope","timestamp"],"properties":{"tools":{"type":"array","items":{"type":"string"}},"dataScope":{"type":"string"},"timestamp":{"type":"string","format":"date-time"}} },
    "verdict": { "type": "string","enum":["PASS","FAIL","FAIL_CLOSED"] },
    "note": { "type": "string", "description": "if mixed read+mutate would fail check:manifest, note companion skill admin-config-preview (read-only) owns preview; prefer extending existing" }
  },
  "additionalProperties": true
}
```

**Outputs (JSON Schema) — Mutate success (both routes):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — release-gate-ops (mutate success)",
  "type": "object",
  "required": ["route","previousValue","newValue","audit","provenance"],
  "properties": {
    "route": { "type": "string", "enum": ["J","C"] },
    "toolClass": { "type": "string", "const": "mutate" },
    "ticketKey": { "type": "string" },
    "fieldId": { "type": "string" },
    "fieldLabel": { "type": "string" },
    "release": { "type": "string" },
    "gate": { "type": "string" },
    "previousValue": { "type": "string" },
    "newValue": { "type": "string" },
    "audit": { "type": "object", "properties": { "pageId": {"type":"string"}, "confluenceVersion": {"type":"integer"}, "auditPath": {"type":"string"} } },
    "blocked_d26": { "type": ["boolean","null"] },
    "provenance": { "type": "object","required":["tools","dataScope","timestamp"],"properties":{"tools":{"type":"array","items":{"type":"string"}},"dataScope":{"type":"string"},"timestamp":{"type":"string","format":"date-time"}} },
    "verdict": { "type": "string","enum":["PASS","FAIL","FAIL_CLOSED"] }
  },
  "additionalProperties": true
}
```

**Example — Read preview (Inputs → Outputs):**

```json
// Inputs
{
  "release": "NDB-2.11",
  "gate": "GA",
  "productId": "ndb"
}

// Outputs (read — no mutate, toolClass: read for preview, mutate for approve)
{
  "route": "C-read",
  "toolClass": "read",
  "release": "NDB-2.11",
  "gate": "GA",
  "previousValue": { "key": "ga2", "date": "2026-06-15", "style": "solid", "label": "General Availability 2", "color": "#28a745", "reason": "Customer X extension" },
  "preview": {
    "newEntry": { "key": "ga3", "style": "solid", "date": "2026-07-14", "label": "GA 3", "color": "#28a745", "reason": "<pending — provide reason to approve>" },
    "dottedPrev": { "key": "ga2", "style": "dotted", "date": "2026-06-15", "reason": "Customer X extension" },
    "auditPath": "reports/audit/NDB-2.11-gate-config-2026-12-15T10:00:00.000Z.json"
  },
  "auditPath": "reports/audit/NDB-2.11-gate-config-2026-12-15T10:00:00.000Z.json",
  "blocked_d26": false,
  "cited": [{ "source": "productService.getBaseFilter(ndb) + apps/delivery-ops/server/config/releaseVersionsEmailConfig.json:NDB-2.11", "ts": "2026-12-15T10:00:00.000Z", "jiraUrl": "https://jira.example" }],
  "provenance": { "tools": ["productService.getBaseFilter","releaseVersionsEmailConfig.json read"], "dataScope": "ndb:NDB-2.11:GA", "timestamp": "2026-12-15T10:00:00.000Z" },
  "verdict": "PASS",
  "note": "Preview is toolClass: read (no write). Approve is toolClass: mutate (HITL via hitl.ts:GATE_MOVE_ROLES). If check:manifest rejects mixed, companion skill admin-config-preview (read-only, owner:rm-specialist, path:skills/admin-config-preview/SKILL.md) owns preview."
}
```

> Read path `Inputs {release,gate} → Outputs {previousValue, preview:newEntry {key,style:solid,reason}, auditPath, blocked_d26?}` — admin preview companion, extends Route C read branch (`toolClass: read` for preview, `mutate` for approve). If `check:manifest` enforces single `toolClass`, split preview to `admin-config-preview` (`toolClass: read`, `owner:rm-specialist`, `path:skills/admin-config-preview/SKILL.md`).

✓ Check: schemas are valid JSON Schema, required lists match handler, example validates, no invented keys; read preview Inputs {release,gate} → Outputs {previousValue, preview:{key,style:solid,reason}, auditPath, blocked_d26?} present with toolClass read/mutate note.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 schema (read vs mutate) | no extra/missing fields |
| Read preview has no write | Inspect filesystem after read call | `releaseVersionsEmailConfig.json` unchanged; `auditPath` not yet written |
| Preview correct | Re-read config + productService.getBaseFilter | `previousValue` equals current solid entry; `preview.newEntry.key` is next number with `style:solid` |
| Mutate slip pattern | Inspect file after approve | previous solid→dotted (kept reason), new entry next number solid+reason; StrReplace single entry |
| SprintDates checked | After mutate, if new date beyond last sprintDates | offer 21-day Wednesday-anchored extension |
| Authorisation surfaced | Inspect `blocked_d26` + provenance | true iff caller not in `allowedUsers.json:releaseSetupAllowedUsers|releaseConfigAllowedUsers` (RM) nor `adminUsers` (Admin) per `hitl.ts:GATE_MOVE_ROLES`; 403 surfaced verbatim |
| Every claim cited | Inspect cited[] | `productService` + `releaseVersionsEmailConfig.json` source + ts |
| Verdict correct | Recompute from tool outputs | PASS/FAIL/FAIL_CLOSED matches rule |
| No invented dates/keys | Every date from tool response | all dates found in source |

**Verdict values:** `PASS` (preview returned or move audited), `FAIL` (JIRA/Confluence error with code), `FAIL_CLOSED` (missing Inputs, empty reason, unauthorized without preview path).

### Guardrails

**Refuse (return FAIL_CLOSED with reason):**

- Missing/invalid Inputs per §6 schema — fail closed, do not guess release/gate.
- Mutate without non-empty trimmed reason (`n/a`/empty → FAIL_CLOSED "empty_reason").
- Mutate without confirmation — fail closed, return preview instead.
- Request outside §4 Tools — not reachable, refuse.
- Request to invent date/gate/team literal — never invent; FAIL_CLOSED citing "no source".
- Bypass `productService` with hardcoded `project=` literals — refuse (D1 product-agnostic).

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run | 4 (read config + productService + preview/approve + audit write) | stop, FAIL_CLOSED `budget_exceeded` |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED citing timeout |
| Max output entries | 1 release entry | paginate or FAIL_CLOSED |
| Determinism | Same Inputs → same Outputs (same config file) | bug — fix skill |

✓ Check: evaluator runnable with pass/fail thresholds; every guardrail has numeric limit + deterministic exceed action; no judgement in verdict; `allowedUsers.json:releaseSetupAllowedUsers` + `adminUsers` + `hitl.ts:GATE_MOVE_ROLES` authorisation explicit.

## References

- **Product-agnostic** — every `baseFilter`/`base_jql`/`projectKey`/`confluencePageId` via `productService.getXxx(productId)` (D1). No hard-coded `NDB-` beyond example.
- **One module per system** — `jiraConnector` for JIRA (Bearer PAT only per D40), `confluenceConnector` for audit, `productService` for config. No parallel client.
- **Citation-first** — every preview cites `productService.getBaseFilter` + `releaseVersionsEmailConfig.json` + ts; every mutate cites JIRA+Confluence links.
- **Manifest wins** — if `toolClass` mixing `read+mutate` fails `check:manifest`, split preview to companion skill `admin-config-preview` (`toolClass: read`, `owner:rm-specialist`, `path:skills/admin-config-preview/SKILL.md`); prefer extending `release-gate-ops` with dual `toolClass` note.

## Delegation

Owner: `rm-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')`. For "what is NDB's baseFilter/base_jql/release date?" returns read preview (`toolClass: read`) without mutating; approve path is `toolClass: mutate` HITL-queued per `hitl.ts:GATE_MOVE_ROLES` (`allowedUsers.json:releaseSetupAllowedUsers` RM + `adminUsers` Admin).

> **Note on capabilityType/toolClass:** This skill mixes `read` (preview) + `mutate` (approve) — Route C read branch is `toolClass: read`, approve is `mutate`. If `check:manifest` enforces single `toolClass` per skill, create companion skill `admin-config-preview` (read-only, `owner:rm-specialist`, `path:skills/admin-config-preview/SKILL.md`) to own the preview; keep mutate in `release-gate-ops`. Current design prefers extending existing with dual-class note per task.
