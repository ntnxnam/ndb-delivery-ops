# Bounded Skill Card — Template v1 (7 slots)

> **New skills use [`templates/skill/`](templates/skill/).** This card stays for skills that still follow it. [`templates/skill/README.md`](templates/skill/README.md) maps each of the 7 slots to its new location.

> **Status:** Template — deterministic SOP skill. Created 2026-12-15 from Anthropic Agent Skills `SKILL.md` blueprint (Building Effective Agents, Dec 2024: Augmented LLM vs Workflow vs Agent + orchestrator-workers). One card = one fixed-menu SOP. Not a generative agent.
> Product-agnostic — no literal product name, project key, or custom field ID. Resolve via `productService.getXxx(productId)`.
> Deterministic vs generative: this skill always does A→B→C in the same order, same tools, same output shape. It does not choose its own steps. A generative agent may choose steps; this skill may not.

## How to use

1. Copy to `agent-pack/<pack>/skills/<kebab-name>/SKILL.md` (e.g. `agent-pack/lighthouse/skills/release-gate-ops/SKILL.md`).
2. Fill every `> Fill:` block. Delete the `> Fill:` line after filling. Keep the `✓ Check` line — reviewer ticks it.
3. Register in `agent-pack/<pack>/manifest.json` (`skills[]` with `capabilityType: skill` + `toolClass`). **Manifest wins if card and manifest disagree** — update manifest via PR, never by editing card alone.
4. Same audience for all products — pick from the frozen 11-value list in `audience.md` (team-exec, director, portfolio_mgr, tpm, rm, feat, team, ic, qa, architect, any). Never invent a product-specific audience.

---

### 0. Frontmatter (Anthropic blueprint — required at top of every SKILL.md)

Every skill file starts with YAML frontmatter. The runtime reads this to decide when to load the skill.

```yaml
---
name: "<kebab-name>"                 # e.g. release-gate-ops — must match folder name
description: "<one sentence: what SOP this is + when to use it>"
whenToUse: "<trigger — user asks X / button Y clicked / schedule Z>"
audience: "<one of 11 canonical values from audience.md>"
pack: lighthouse | loom              # lighthouse = product (10 tools), loom = builder (8 shared tools)
version: "1.0.0"
owner: "<team-or-persona>"
status: draft | active | deprecated
decisions: [D1, D3, D10]             # keep D1 always; add others only if relevant
---
```

> Fill: `whenToUse` must be specific enough that the orchestrator can route to this skill without guessing. Example: "Use when RM asks to move a release gate date" — not "use for release stuff".

✓ Check: frontmatter has `name`, `description`, `whenToUse`; `name` matches folder; `audience` is from frozen 11.

**Fixed-menu note — deterministic vs generative:** The `name` is the fixed menu entry. Only names listed in `manifest.json` exist. New skills are added via proposal → review → `DECISIONS.md` — not ad-hoc by just about anyone. Deterministic skills (this template) list exact steps; generative agents choose steps at runtime.

---

### 1. Identity — what SOP, when to use

> Fill: one sentence each — what this SOP does, and the exact trigger.

| Field | Value |
|---|---|
| **SOP name** | `<human name — e.g. Move Gate Date>` |
| **One-liner** | `<does X so that Y — no "and" — if you need "and", you need two skills>` |
| **When to use** | `<user says "..." / UI button "..." clicked / cron "..." fires>` |
| **When NOT to use** | `<nearby skill that owns that case — e.g. "for bulk moves use csv-import, not this">` |
| **Pack / tenancy** | `lighthouse` (product) or `loom` (builder) — shared source is `mcp/shared/tools/` + `shared/` (`@portfolio-delivery-ops/*`) |

✓ Check: trigger is testable (given input X, this skill fires; given input Y, it does not).

---

### 2. Goal — one deterministic outcome, testable Inputs→Outputs

> Fill: single outcome this SOP always produces. If you need a second outcome, create a second card.

**Goal:** `<verb + object + measurable outcome — e.g. "Shift all tickets tagged NDB-2.11 from 2026-06-01 to 2026-06-15 and return audit rows">`

**Non-goals:** `<explicit exclusions — e.g. "Does not create tickets, does not notify Slack">`

**Done when (acceptance criteria):**

- [ ] `<Inputs → Outputs contract passes — given example Inputs, produces example Outputs exactly>`
- [ ] `<every output field has a source — no invented ticket keys, counts, or dates>`
- [ ] `verification: runVerificationPlan(plan, {stage: pre-check-in|pre-production}) ok:true` (if code or docs changed)

✓ Check: one primary goal, AC are pass/fail, non-goals prevent scope creep.

---

### 3. Instructions — do A→B→C, no asking, no guessing, fail closed if input missing

> Fill: numbered steps the skill follows every run, in the same order. No branching by judgement. If a required input is missing or a lookup returns empty, stop and return `fail_closed` — do not guess, ask, or invent.

```
1. Validate Inputs against §6 schema — if missing/invalid → return fail_closed (see §7).
2. Load Context slice per §5 (productService + dataset groups) — if empty → fail_closed.
3. Call Tools per §4 in listed order — same calls every run; parallel only if marked parallel.
4. Derive Outputs per §6 mapping — no extra fields, no rewording by judgement.
5. Return Outputs + provenance row (tools called, data scope, timestamp).
```

**Rules:**

- No asking — all inputs come from the caller (orchestrator or API). This skill never prompts the user.
- No guessing — if `release`, `productId`, or any required field is absent, fail closed. The orchestrator handles disambiguation (asks user with active options), not this skill.
- Same order every run — step 2 always before step 3, step 3 always before step 4.
- If any tool returns empty/error → fail closed with `reason` citing which tool + what was missing.

> Fill: replace the 5-step skeleton above with your actual steps, keeping the validate → load → call → derive → return shape.

✓ Check: steps are numbered, deterministic, and reference only tools in §4 and context in §5; fail-closed path explicit.

---

### 4. Tools — allowlist, nothing else reachable

> Fill: every external call this SOP may make. No implicit access. One system = one connector module.

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.searchJql(jql)` | `read` | example: fetch tickets by JQL | `shared/connectors/jiraConnector` |
| `releaseService.getGateDates(productId, release)` | `read` | example: read gate dates | `shared/services/releaseService` |
| `moveJiraDates(...)` | `mutate` | example: bulk shift dates | `shared/connectors/jiraConnector` via `shared/services/dateMoverService` |

**Connector rule — one module per system:** All outside calls go through the 5 canonical connectors in `shared/connectors/` — `jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` (`aiConnector` separate for LLM). No parallel client, no direct `fetch` to JIRA/Confluence/GitHub/Slack/email. JIRA Data Center auth is `Authorization: Bearer <PAT>` only.

**Derive rule — one feature, one place:** Calculations (signals, buckets, rates, page math) live in `shared/services/` or `shared/domain/` — not inside the skill. The skill calls the service; it does not reimplement it.

**Tool-class policy (manifest wins if conflict):**

| Class | Policy |
|---|---|
| `read` | auto — must cite source afterward (see References: citation-first) |
| `draft` | auto — human sends (e.g. draft email, draft Confluence page) |
| `mutate` | human-gated — propose → queue → approved role executes `execute()`; never auto while gate open |

> If this card says `read` but `manifest.json` says `mutate`, **manifest wins**. Fix via manifest PR.

✓ Check: every tool has a declared class matching `manifest.json`; no tool outside this table is reachable; connectors are the 5 canonical modules.

---

### 5. Context — what dataset slice it needs

> Fill: minimal data this SOP needs. Product-agnostic — resolve product config via `productService`, never hardcode.

**Read when the task needs it:**

- `productService.getTeamConfig(productId)` → `projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar` (no default — throw if missing)
- Active release set (`status:active`) for the product

**Dataset slice (pick one — check one):**

- [ ] **Group 1 only** — committed scope for one release (e.g. `labels = "<release>-all"` minus long-term-funded). Use for: gate checks, release health verdict, committed-feature counts. Smaller, faster.
- [ ] **Groups 1+2+3** — committed + stretch + long-term / backlog for the release family. Use for: 3-bucket portfolio view, capacity vs backlog, say-vs-do. Larger, full picture.

> Explain why you picked: e.g. "Group 1 only — this SOP judges the release commitment, not the backlog. Groups 2+3 would inflate counts."

**Conditionally:**

- `<context/release-gates.md>` when gate dates in scope
- `<context/pages/<page>.md>` when page logic in scope

**Never load:** whole pack, unrelated product configs, or host-local mirrors.

**Product-agnostic rule:** Every product literal (project key like `NDB`, label prefix, release prefix, custom field ID) comes from `productService` via `productId`. The same skill runs for NDB, DataLens, or any future product with no code change.

✓ Check: dataset slice is checked (Group 1 vs 1+2+3) with reason; no hardcoded product strings; `productService` is the sole config source.

---

### 6. Inputs/Outputs contract — typed JSON Schema with example (Inputs → Outputs)

> Fill: exact shape the caller sends and the skill returns. Same Inputs always produce same Outputs shape (deterministic). Include one real example.

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — <skill-name>",
  "type": "object",
  "required": ["productId", "releaseName"],
  "properties": {
    "productId": { "type": "string", "description": "product id — resolved via productService" },
    "releaseName": { "type": "string", "description": "release label — e.g. from active releases" },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — <skill-name>",
  "type": "object",
  "required": ["verdict", "score", "items", "provenance"],
  "properties": {
    "verdict": { "type": "string", "enum": ["PASS","FAIL","FAIL_CLOSED"], "description": "deterministic outcome — no judgement words like 'risky' or 'good'" },
    "score": { "type": "number", "description": "0–100 or count — computed, not judged" },
    "items": { "type": "array", "items": { "type": "object" }, "description": "one row per ticket/bucket — keys copied from tool output, never invented" },
    "provenance": {
      "type": "object",
      "required": ["tools","dataScope","timestamp"],
      "properties": {
        "tools": { "type": "array", "items": { "type": "string" } },
        "dataScope": { "type": "string", "description": "e.g. productId:releaseName:Group1" },
        "timestamp": { "type": "string", "format": "date-time" }
      }
    }
  },
  "additionalProperties": false
}
```

**Example (Inputs → Outputs):**

```json
// Inputs
{
  "productId": "ndb",
  "releaseName": "2.11",
  "audience": "tpm"
}

// Outputs
{
  "verdict": "FAIL",
  "score": 67,
  "items": [
    { "key": "FEAT-1001", "gate": "CG", "slipDays": 14, "status": "At risk" }
  ],
  "provenance": {
    "tools": ["jiraConnector.searchJql","releaseService.getGateDates"],
    "dataScope": "ndb:2.11:Group1",
    "timestamp": "2026-12-15T10:00:00.000Z"
  }
}
```

> Fill: replace example keys/values with your SOP's real fields. Every output ticket key must come from a tool response — never invented.

✓ Check: schemas are valid JSON Schema, `required` lists match handler, example validates against schemas, no invented keys.

---

### 7. Evaluator + Guardrails

> Fill: how we know this deterministic SOP passed — no judgement, just checks. Plus what it must refuse and its budget.

#### Evaluator — KPI VERDICT/SCORE, fail closed, no judgement

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 schema | no extra/missing fields |
| Verdict correct | Recompute verdict from tool outputs per rule table | `verdict` matches rule (e.g. `slipDays>7 → FAIL`) |
| Score correct | Recompute score from tool outputs | `score` equals expected (e.g. `met/total*100`) |
| No invented tickets | Every `items[].key` appears in tool response | all keys found in source |
| Citation coverage | Every claim traceable to tool or snapshot | 100% cited or `FAIL_CLOSED` with reason |
| Fail-closed correct | Send Inputs missing required field → skill returns `FAIL_CLOSED` | `verdict: FAIL_CLOSED` + `reason` names missing field |

**Verdict values (fixed — no synonyms):**

| Verdict | Meaning | When |
|---|---|---|
| `PASS` | SOP checks passed | all rules satisfied |
| `FAIL` | SOP checks did not pass | rule threshold not met (e.g. gate slipped) |
| `FAIL_CLOSED` | SOP could not run | missing input, empty dataset, tool error — includes `reason` |

No judgement words (`risky`, `healthy`, `good`, `concerning`) — only `PASS`/`FAIL`/`FAIL_CLOSED` + numeric `score`.

#### Guardrails — what to refuse + budget (fail closed, deterministic)

**Refuse (return `FAIL_CLOSED` with `reason`):**

- Missing or invalid Inputs per §6 schema — fail closed, do not guess or ask.
- Empty dataset for the requested `productId`/`releaseName` — cite which service returned empty.
- Request to do anything outside §4 Tools — not reachable, refuse.
- Request to invent a ticket key, owner name, count, or date — never invent; return `FAIL_CLOSED` citing "no source".
- Request to bypass productService and use hardcoded product literals — refuse (product-agnostic rule).

**Budget — hard limits, fail closed on exceed:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run | `8` (set per skill — e.g. 4 for simple, 8 for portfolio) | stop, return `FAIL_CLOSED` with `reason: budget_exceeded` |
| Max fan-out (JQL / page search) | `3` concurrent | queue excess, never unbounded |
| Max wall-clock / run | `30s` | abort, `FAIL_CLOSED` citing which connector timed out |
| Max output items | `200` | paginate or return `FAIL_CLOSED` asking caller to narrow scope |
| Determinism | Same Inputs → same Outputs (no randomness, no Memory/Escalation like agents) | if non-deterministic, bug — fix skill |

**No Memory / No Escalation like agents:** Unlike bounded agent cards (12 slots with Memory, Escalation, Provenance, Pattern Flavour), this skill has no memory, no escalation path, no pattern flavour. It is a pure function: Inputs → Outputs. The orchestrator owns memory and escalation.

✓ Check: evaluator is runnable (script or `runVerificationPlan` stage) with pass/fail thresholds; every guardrail has a numeric limit and deterministic exceed action; no judgement in verdict.

---

## References

- **Product-agnostic** — every product literal comes from `productService.getXxx(productId)` (`projectKey`, `labelPrefix`, `releasePrefix`, `sprintCalendar`). No hardcoded `NDB`, `ERA`, or `customfield_*` in skill code. Same skill runs for any product.
- **One module per system** — 5 connectors in `shared/connectors/` (`jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` + `aiConnector` separate). No parallel client. JIRA Data Center auth is `Authorization: Bearer <PAT>` only.
- **Citation-first** — every claim cites its source (ticket key, JQL, snapshot, or tool name). Never invent a ticket key, owner, count, or date. If no source, fail closed.
- **Anthropic blueprint** — frontmatter (`name`/`description`/`whenToUse`) + body (Instructions A→B→C + Inputs/Outputs + Tools allowlist + Constraints + Examples + Evaluator) per `SKILL.md` spec. Building Effective Agents (Dec 2024): Augmented LLM → Workflow → Agent; this skill is the Workflow/SOP layer; orchestrator-workers sit above it.
- **Manifest wins** — if card `toolClass` conflicts with `manifest.json`, manifest is the source of truth. Update manifest via PR.

## Review checklist (all 7 slots)

- [ ] 1 Identity filled — SOP one-liner + whenToUse trigger testable
- [ ] 2 Goal is one deterministic outcome with testable Inputs→Outputs AC + non-goals
- [ ] 3 Instructions are A→B→C in fixed order, no asking, no guessing, fail closed if input missing
- [ ] 4 Tools enumerated with `toolClass` matching `manifest.json`; manifest wins on conflict; one-module-per-system respected
- [ ] 5 Context minimal — dataset slice checked (Group 1 vs Groups 1+2+3) with reason; productService is sole config source
- [ ] 6 Inputs/Outputs contract is typed JSON Schema with working example; Inputs → Outputs deterministic
- [ ] 7 Evaluator runnable with KPI VERDICT/SCORE + fail closed, no judgement; Guardrails have numeric budget + refusal set

