---
name: backlog-triage
description: Triage backlog health — new defects, stale idle tickets, and pending unreplied asks — propose owner/priority/component/severity, fix-or-defer/close/reassign, and chase actions with confidence per proposal.
whenToUse: Use when user says triage new bugs, what's stale, what's stuck waiting for response, any backlog health question, weekly scheduled hygiene pass, or asks that previously went to bug-triage, stale-ticket-sweep, or pending-response-chase.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: triage-specialist
status: active
decisions: [D1, D10, D19, D24, D36]
---

# Backlog Triage — Unified Backlog Health (D19, D24)

Single skill for **all** non-crisis backlog triage. Merged from `bug-triage` (new defects) + `stale-ticket-sweep` (idle N weeks) + `pending-response-chase` (unreplied JIRA comments D24). Every backlog hygiene query goes through this skill — routing by mode. P0 fires stay in `crisis-triage`.

### 0. Frontmatter

```yaml
---
name: backlog-triage
description: Triage backlog health — new defects, stale idle tickets, and pending unreplied asks — propose owner/priority/component/severity, fix-or-defer/close/reassign, and chase actions with confidence per proposal.
whenToUse: Use when user says triage new bugs, what's stale, what's stuck waiting for response, any backlog health question, weekly scheduled hygiene pass, or asks that previously went to bug-triage, stale-ticket-sweep, or pending-response-chase.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: triage-specialist
status: active
decisions: [D1, D10, D19, D24, D36]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Backlog Triage |
| **One-liner** | Classify new/stale/pending tickets and propose owner/priority/component/severity or reassign/close/chase actions with confidence, never auto-applying. |
| **When to use** | "triage new bugs", "what's stale?", "what's stuck waiting?", weekly hygiene pass (new+stale+pending sweep), before release boundary, after team change — any backlog health question; previously `bug-triage`/`stale-ticket-sweep`/`pending-response-chase` |
| **When NOT to use** | For P0/sev1 customer-escalated fires — use `crisis-triage` (immediate ownership + response plan + broadcast) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `mcp/shared/tools/` + `shared/` |

✓ Check: trigger testable — given "what's stale?" skill fires; given "P0 outage" it does not (routes to crisis-triage).

### 2. Goal — one deterministic outcome

**Goal:** Return a proposal table per requested mode where every row has rule citation + confidence (high|medium|low) derived from rule match strength, with no ticket auto-updated/closed/chased without explicit approval and audit log on apply. Stale sweep respects 3-bucket parking (planning-release and Group 3 long-term-funded excluded by default).

**Non-goals:** Does not auto-apply any proposal; does not auto-close tickets; does not handle P0/sev1 fix-or-defer (escalates to `crisis-triage`); does not double-chase within N days.

**Done when:**

- [ ] Every proposal has rule citation + data source + confidence high|medium|low; evaluator checks every row has confidence
- [ ] Confidence rendered as column/chip in proposal table
- [ ] Stale sweep excludes planning-release tickets by default; Group 3 long-term-funded tickets not marked stale (intentionally parked) — when `includeBuckets` not expanded; when expanded, Group 3 stale shown FYI only
- [ ] P0/sev1 from mode=new escalated to `crisis-triage` (not handled here)
- [ ] No ticket updated/closed/chased without explicit approval; audit log written after apply
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC pass/fail, non-goals prevent scope creep.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `productId` missing or `mode` invalid → FAIL_CLOSED. Default `mode` to `all`, `audience` to `tpm`, `staleThresholdDays` 21, `pendingThresholdDays` 5, `includeBuckets` to `['group1']` if absent.
2. Load Context per §5:
   - Resolve `productId` → `productService.getTeamConfig` (project keys, component→owner mapping, team roster for departed-owner detection).
   - If `includeBuckets` contains group3 or scope includes future work, resolve `futureReleases[]` via `productService.listFutureReleases`.
   - Load release status for 3-bucket stale exclusion: which releases are `planning` (future/unreleased not active) vs `active` vs `shipped`.
3. Route by mode (sequential for `all` — new → stale → pending, 3-section output):
   - **mode=new → classify new defects (R1–R7):**
     - Fetch tickets via `jiraConnector.searchAll` with `query` (or `ticketKeys` expansion via ticket-insights 8-clause when ticketKeys supplied).
     - For each ticket, apply R1–R7 rules to derive severity (reporter + symptoms), priority (severity + release proximity), owner (component → productService.getOwnerForComponent; if no component → propose component from keywords), fix-vs-defer (R7), and **confidence** per proposal:
       - `high` — customer-reported + Severity=High / explicit SLA breach / exact component→owner mapping hit.
       - `medium` — severity inferred from wording (e.g. "500 error" → sev2) / component guessed from keywords with >1 strong hit.
       - `low` — component guessed from single keyword / priority inferred from planning-release proximity / ambiguous reporter field.
     - If sev1 / P0 detected → do not propose fix-or-defer; mark `action: escalate` to `crisis-triage` with full context.
     - Every proposal carries `confidence` field and `rule` citation (e.g. "R3 Customer-reported + Severity=High → fix-this-release high").
   - **mode=stale → classify stale reason (5 types):**
     - Stale = no updates (comments, status changes, field changes) in `staleThresholdDays` days. Never use last-viewed/last-searched.
     - **3-bucket awareness:** Exclude tickets whose `fixVersion` is a planning release (not in activeReleases) by default — they are meant to be stale until planning kicks off. Exclude Group 3 long-term-funded tickets (`labels` contains long-term-funded or `fixVersion in futureReleases[]`) by default — intentionally parked, not stale. Only include planning / Group 3 tickets when scope explicitly includes them or `includeBuckets` contains `group3` — then show Group 3 stale as FYI only (separate subsection, confidence capped at medium, action always "parked — no action").
     - For remaining candidates, classify reason: stalled-owner / no-assignee / departed-owner / superseded / out-of-scope. Derive **confidence**:
       - `high` — departed-owner (assignee no longer on roster) / superseded with explicit duplicate link.
       - `medium` — stalled-owner with 2× threshold idle + recent other-owner activity.
       - `low` — keyword-only superseded guess / out-of-scope based on release drift without explicit label.
     - Propose re-prioritise/reassign/close/defer with confidence; never auto-close (close proposals require approval even at high confidence).
   - **mode=pending → detect stuck asks (D24):**
     - JIRA comments only — unreplied ask comment (no reply within `pendingThresholdDays`). Source: `jiraConnector.getComments(ticketKey)`.
     - Don't double-chase — skip if chased within last N days unless now urgent (P0/P1).
     - Derive **confidence**: `high` when @mentioned owner + age >2× threshold; `medium` when team inferred via productService; `low` when owner guessed from ask text.
     - Propose chase comment on same ticket; cite ask link + absence-of-reply age.
     - If P0/P1 ask stuck >2× threshold → propose escalation to manager.
4. Render proposal table per §6 Output Format — every row includes Ticket, Title, Curr→Proposed, Component, Owner, Fix vs Defer / Proposed action, **Confidence** (column + chip), Rationale (rule + source + confidence reason). For mode=all, 3-section report with summary counts and per-section totals by confidence.
5. Gate on user approval (bulk / per-section / per-ticket). Only on explicit approval gesture → execute via `jiraConnector` mutates (when D26 gate allows) and write audit log to `reports/audit/triage-<mode>-<timestamp>.json` with who/what/when/confidence. No ticket updated/closed/chased without approval.
6. Return Outputs + provenance (tools called, dataScope including includeBuckets, timestamp). Partial success per mode inside `all` — failed mode carries error, others still return.

**Rules:**

- No asking — caller supplies scope/product/ thresholds; orchestrator disambiguates.
- No guessing — missing scope/product → fail closed.
- Same order every run: validate → load → route by mode → render with confidence → gate → return.
- Every proposal has rule+source+confidence; evaluator fails if any row missing confidence.

✓ Check: steps numbered, deterministic, reference only §4 tools and §5 context; fail-closed path explicit.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.searchAll(jql, opts)` | `read` | Fetch tickets for new/stale/pending per mode (Bearer PAT) | `shared/connectors/jiraConnector` |
| `jiraConnector.getIssue(key, fields)` | `read` | Enrich stale tickets — status, assignee, fixVersions, components, labels | `shared/connectors/jiraConnector` |
| `jiraConnector.getComments(ticketKey)` | `read` | Pending mode — detect unreplied ask comments (D24) | `shared/connectors/jiraConnector` |
| `jiraConnector.updateIssue(key, fields)` | `mutate` | Apply approved proposals (priority/component/assignee/label) — HITL-gated while D26 open | `shared/connectors/jiraConnector` |
| `jiraConnector.addComment(ticketKey, body)` | `mutate` | Post approved chase comment — HITL-gated | `shared/connectors/jiraConnector` |
| `productService.getTeamConfig(productId)` | `read` | Resolve projectKeys, component→owner, roster for departed-owner, label taxonomies | `shared/services/productService` |
| `productService.getOwnerForComponent(productId, component)` | `read` | Owner from component (universal, not team-lead generic) | `shared/services/productService` |
| `productService.listActiveReleases(productIds)` | `read` | Active releases — to exclude planning-release tickets from stale sweep | `shared/services/productService` |
| `productService.listFutureReleases(productId, release)` | `read` | futureReleases[] — to identify Group 3 long-term-funded parked tickets | `shared/services/productService` |
| `payloadJqlService.buildReleasePayloadJql` | `read` | Build payload filter when release-scoped mode needs it | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTermProjectsQuery` etc. | `read` | Identify Group 3 tickets to exclude from stale sweep | `shared/services/payloadJqlService` |

Connector rule: JIRA via jiraConnector (Bearer PAT), no ad-hoc axios. Derive rule: stale classification + confidence scoring lives in shared/services/backlogTriageService — skill calls service, does not reimplement. Tool-class: `read` auto+cited; `mutate` HITL-queued while D26 open (never auto).

✓ Check: every tool declared with class matching manifest; no tool outside table reachable.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getTeamConfig(productId)` → `projectKeys`, component→owner, label taxonomies (deferred/mustfix/wishlist/longTermFunded), roster for departed-owner
- Active releases via `productService.listActiveReleases` — for planning vs active distinction in stale sweep
- `kpiConfig.json` + `jiraFieldsConfig.json` when field-level rules apply

**Dataset slice:**

- [x] **Groups 1+2+3-aware (conditional for stale mode)** — default Group 1 only (active-release tickets) for stale sweep; Group 3 long-term-funded intentionally parked — not stale, excluded unless scope explicitly includes planning/future releases or includeBuckets contains group3 (then FYI-only subsection).

> Reason: Planning-release and long-term-funded tickets are intentionally idle — treating them as stale creates noise. When caller expands to Group 3, show parked stale FYI, not actionable.

**Conditionally:**

- `futureReleases[]` via `productService.listFutureReleases` when Group 3 exclusion needs it
- `context/domain/jira-workflows-and-resolutions.md` for status workflow context
- `context/domain/deferral-tracking.md` for deferral signal exclusion

**Never load:** whole pack, unrelated product configs.

**Product-agnostic rule:** Every literal via productService; same skill for any product.

✓ Check: dataset slice checked with reason; productService sole config source.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — backlog-triage",
  "type": "object",
  "required": ["productId"],
  "properties": {
    "productId": { "type": "string", "description": "product id — resolved via productService" },
    "mode": { "type": "string", "enum": ["new","stale","pending","all"], "default": "all" },
    "query": { "type": "string", "description": "mode=new: JQL to fetch new defects; product-agnostic via productService" },
    "ticketKeys": { "type": "array", "items": {"type":"string","pattern":"^[A-Z]+-\\d+$"}, "description": "mode=new: explicit keys to classify" },
    "staleThresholdDays": { "type": "integer", "minimum": 1, "default": 21 },
    "scope": { "type": "string", "enum": ["all","active-release","team:<id>"], "description": "mode=stale: scope filter; excludes planning-release + Group3 by default" },
    "pendingThresholdDays": { "type": "integer", "minimum": 1, "default": 5 },
    "signal": { "type": "string", "enum": ["jira-comment"], "default": "jira-comment", "description": "mode=pending: only JIRA comments per D24" },
    "includeBuckets": {
      "type": "array",
      "items": { "type": "string", "enum": ["group1","group2","group3"] },
      "default": ["group1"],
      "description": "3-bucket control; group3 expansion shows parked Group3 stale as FYI only"
    },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs:**

Proposal shape (per row) — **confidence is required**:

```json
{
  "ticket": "FEAT-1234",
  "title": "Write throughput regression",
  "currPriority": "(none)",
  "proposedPriority": "P1",
  "component": "storage",
  "owner": "jane.doe",
  "action": "fix|defer|escalate|reassign|assign|close|chase",
  "confidence": "high|medium|low",
  "rule": "R3 Customer-reported + Severity=High",
  "rationale": "R3,R5,R7 — high: customer-reported + severity high with exact component mapping",
  "citations": [{"jql":"…","ts":"…","jiraUrl":"…"}]
}
```

Full envelope:

```json
{
  "productId": "ndb",
  "mode": "all",
  "includeBuckets": ["group1"],
  "sections": {
    "new": { "proposals": [ { "ticket":"…","confidence":"high|medium|low", … } ], "summary": {"total":3,"byConfidence":{"high":1,"medium":1,"low":1}} },
    "stale": { "proposals": [ { "ticket":"…","daysIdle":45,"reason":"Stalled-owner","proposedAction":"Reassign to bob","confidence":"medium", … } ], "group3FYI": [ … ] },
    "pending": { "proposals": [ { "ask":"…","asker":"alice","ownerNeeded":"storage lead","ticket":"…","age":"12d","proposedChase":"Comment on …","confidence":"high", … } ] }
  },
  "summary": "3 new (1 escalate), 5 stale (2 reassign, 1 assign), 2 pending chases.",
  "approvalGate": ["Approve all","Approve by section","Edit","Cancel"],
  "cited": [{"jql":"…","ts":"…","jiraUrl":"…"}],
  "provenance": {"tools":["jiraConnector.searchAll","productService.getTeamConfig"],"dataScope":"ndb:all:group1","timestamp":"…"},
  "verdict": "PASS|FAIL|FAIL_CLOSED"
}
```

**Render example — every proposal shows Confidence:**

```
| Ticket  | Title              | Curr Pri | → Proposed | Component | Owner    | Fix vs Defer | Confidence | Rationale |
|---------|--------------------|----------|-----------|-----------|----------|--------------|------------|-----------|
| FEAT-1234| Write throughput…  | (none)   | P1        | storage   | jane.doe | fix          | high       | R3,R5,R7  |
| FEAT-1235| Typo on UI login   | (none)   | P3        | ui        | bob      | defer        | medium     | R4 sev3   |
```

Stale example:

```
| Ticket  | Assignee   | Days idle | Reason         | Proposed action        | Confidence |
|---------|------------|-----------|----------------|------------------------|------------|
| FEAT-100| jane.doe   | 45        | Stalled-owner  | Reassign to bob        | medium     |
| FEAT-110| alice(gone)| 60        | Departed-owner | Reassign to charlie    | high       |
```

Group 3 FYI subsection when expanded (not actionable):

```
FYI — Long-term funded parked (intentionally idle, no action):
| Ticket | Release | Days idle | Note |
|--------|---------|-----------|------|
| FEAT-999| future-3.1| 90      | Parked long-term funded — not stale |
```

✓ Check: schemas valid, examples validate, every row has confidence, no invented keys.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs | no extra/missing fields |
| Every proposal has confidence | Inspect proposals[].confidence | every row has high|medium|low |
| Confidence column/chip rendered | Inspect markdown table | Confidence column present in every mode table |
| Rule citation present | Every proposal has rule + rationale | non-empty |
| 3-bucket stale exclusion | When includeBuckets=group1, no planning-release or Group3 ticket in stale proposals | zero planning/Group3 in actionable stale |
| Group3 FYI only | When includeBuckets includes group3, Group3 tickets only in FYI subsection, not actionable | FYI present, not in proposals |
| P0→crisis escalation | When ticket sev1/P0 in new mode, action=escalate not fix-or-defer | escalated |
| No double-chase | Pending proposals respect last-chase timestamp | no chase within N days unless urgent |
| No auto-apply | No mutate without approval gesture | audit log only after approval |
| Audit log present | After apply, file exists at reports/audit/triage-<mode>-<ts>.json with who/what/when/confidence | present |

**Verdict values:** `PASS` (proposals complete, cited, confidence present), `FAIL` (proposal error), `FAIL_CLOSED` (missing input, tool error, empty dataset).

### Guardrails

**Refuse (FAIL_CLOSED):**

- Missing/invalid Inputs; unknown productId.
- Request outside §4 Tools; invent key/count.
- Auto-close / auto-apply without approval.

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max searchAll per mode | 1 per mode (3 for mode=all sequential) | FAIL_CLOSED |
| Max proposals per mode | 200 | paginate or FAIL_CLOSED |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED |
| Determinism | Same Inputs → same proposals (except ts) | bug |

✓ Check: evaluator runnable; guardrails numeric + deterministic.

## Delegation

Owner: `triage-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')`.
