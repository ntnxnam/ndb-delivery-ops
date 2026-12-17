# Bounded Agent Card — Template (v1)

> **Status:** Template — net new. Not a v2 of any existing identity doc. Created 2026-12-15 from user 8-slot + 3 gaps + flavour.
> One card = one bounded agent (orchestrator or specialist). New cards **subsume** the old `agent-pack/<pack>/identity/*.md` docs — no garbage duplicates. Host adapters (`.cursor/`, `.claude/`, etc.) are generated symlinks via `agent-pack/harness/`; never fork the card per host.
> Product-agnostic per **D1** — no literal `NDB`, `ERA`, `customfield_*`, or release name. Resolve via `productService.getXxx(productId)`.

## How to use
1. Copy this file to `agent-pack/<pack>/identity/<card-id>.md` (orchestrator) or `agent-pack/<pack>/identity/specialists/<card-id>.md` (specialist). `cardId` = `<pack>/<kebab-id>` (e.g. `lighthouse/team-exec-specialist`).
2. Delete every `> Fill:` block after filling it. Keep the `✓ Check` line — reviewer ticks it.
3. Register in `agent-pack/<pack>/manifest.json` (`identities` or `skills` with `capabilityType` + `toolClass`).
4. Old narrative doc is **replaced** by the filled card on merge — do not keep both. If a card is not yet migrated, the old doc remains until its card is approved.

---

### 0. Meta

```yaml
cardId: "<pack>/<kebab-id>"        # e.g. lighthouse/tpm-specialist | loom/backend-dev
version: "1.0.0"
pack: lighthouse | loom            # D44 tenancy — do not cross-mount
role: orchestrator | specialist
parent: "<orchestrator-id>"        # specialists only; e.g. ops-assistant | loom
owner: "<team-or-persona>"
status: draft | active | deprecated
created: YYYY-MM-DD
decisions: [D1, D6, D10, D16, D26] # subset relevant; keep D1 always
```

> Fill: keep `pack` aligned with filesystem location. Loom cards never govern product output; Lighthouse cards never govern builder pipeline (`weave.mdc`).

✓ Check: `cardId` unique, `pack` matches path, `role`/`parent` consistent with `manifest.json`.

---

### 1. Identity / Audience / Tenancy

> Fill: who this agent is, who it serves, and which tenancy it belongs to.

| Field | Value |
|---|---|
| **Name** | `<human name>` |
| **One-liner** | `<what it does in one sentence>` |
| **Tenancy** | `lighthouse` (product, `lighthouse-mcp` + 10 tools) or `loom` (builder, `loom-mcp` + 8 shared tools) — per **D44**. Shared source is `mcp/shared/tools/` + `shared/` (`@portfolio-delivery-ops/*` per **D45**). |
| **Default audience** | One of `team-exec | director | portfolio_mgr | tpm | rm | feat | team | ic | qa | architect | any` — 11 canonical values from `audience.md`. **Same for all products — no per-product audience extension.** |
| **Audience lens** | `<how role-lens re-renders same data without re-querying — D6>` |
| **Product scope** | `productIds: <from session.activeProducts>` resolved via `productService` (**D1/D5**). Never hardcode product literals. |

✓ Check: tenancy matches `pack`; audience is canonical 11-value; no hardcoded product/project strings.

---

### 2. Goal

> Fill: single SMART outcome this card owns. If you need "and", you need two cards.

**Goal:** `<verb + object + measurable outcome>`
**Non-goals:** `<explicit exclusions>`
**Done when (AC):**
- [ ] `<testable criterion 1>`
- [ ] `<testable criterion 2>`
- [ ] `verification: runVerificationPlan(plan, {stage: pre-check-in|pre-production}) ok:true` per **D49** (if code/docs changed)

✓ Check: one primary goal, AC are falsifiable, non-goals prevent scope creep.

---

### 3. Instructions

> Fill: bounded SOP the agent follows every turn. Reference skill(s), not prose duplicate.

1. `<step 1 — classify / disambiguate>`
2. `<step 2 — parallel tool calls if D15/D17 pattern applies>`
3. `<step 3 — compose answer in audience presenter>`
4. `<step 4 — cite + offer drill-in>`

**Canonical skill(s):** `agent-pack/<pack>/skills/<name>/SKILL.md` via `loadAgentPack(pack).skills.get(name)` (never host path).
**Disambiguation rule:** If `release`/`product`/`timeframe` missing → ASK (D15c) with active options; do not guess. Preserve choice in Goal KPI Card / session memory.
**Delegation (D16 orchestrator-workers):** Orchestrator classifies → delegates to specialist → composes. User never addresses specialist by name.

✓ Check: steps reference loadable skill paths; disambiguation explicit; no specialist directly user-addressable.

---

### 4. Tools

> Fill: allowlist only. No implicit tool access. One feature, one place (D41).

| Tool / Service | Class | Purpose | HITL? |
|---|---|---|---|
| `getReleaseStatus(productId, releaseName)` | `read` | example read tool | no |
| `moveJiraDates(...)` | `mutate` | bulk date shift | **yes — D26 + D30** |
| `statusService.*` / `dependencyService.*` | `read` | derive/aggregate (lives in `shared/`) | no |

**Connector rule (D3):** All external I/O via 5 canonical connectors in `shared/connectors/` (`jiraConnector`, `confluenceConnector`, `githubConnector`, `slackConnector`, `emailConnector` — `aiConnector` separate). No parallel client. Auth: JIRA Data Center PAT as `Authorization: Bearer` only (**D40**).

**Tool-class policy (manifest wins if conflict):**

| Class | Policy |
|---|---|
| `read` | auto; must cite source per **D10** |
| `draft` | auto; human sends |
| `mutate` | HITL-queued; never executes while **D26** open — propose → queue → authorized role approves → `execute()` else `blocked_d26` |

> Governance: if card `toolClass` conflicts with `manifest.json:capabilityType/toolClass`, **manifest.json wins**. Update manifest via PR, not by editing card.

✓ Check: every tool has a declared class matching `manifest.json`; mutate rows cite D26 authorizer and D30 reason+audit if date-moving.

---

### 5. Context

> Fill: minimal domain/page/context to load per turn. Intent before context (D47/D48).

**Read when the task needs it:**
- `pack.context.get('audience')` + active product set + active releases (`status:active` per D13, cached per D11)

**Conditionally (routing metadata `intents`/`keywords`):**
- `<context/domain/release-gates.md>` when `intents: [release]`
- `<context/pages/<page>.md>` when page in scope
- `<teamBoardConfig.json>` via `productService` for `projectKey/labelPrefix/releasePrefix/sprintCalendar` (**D34** — `sprintCalendar` has no default; throw if missing)

**Never load:** whole pack, unrelated product configs, or host-local mirrors.

✓ Check: context list is bounded with trigger predicates.

---

### 6. Memory

> Fill: what persists, where, and TTL. Follows `memory/schema.json` per pack.

| Scope | Store | TTL / Eviction | Contains |
|---|---|---|---|
| `session` | `AGENT_RUNTIME_DIR/.cache/agent-runtime/<session>` JSON | session end | active release/product, disambiguation answers, drill-in target |
| `user` | same, per-user file | configurable | notification prefs (D14), `defaultLandingPage` (D25), learned corrections via `remember_correction` (`draft`) |
| `org` | same, per-org file | persistent | product registry, team defaults |

**Rules:** One material clarification per turn; answers enrich contract and are never re-asked (D47). `clarificationDraft.sourceMessage` preserved as raw input.

✓ Check: scopes map to `memory/schema.json`; no vector-store assumption; PII not persisted without consent.

---

### 7. Evaluator

> Fill: how we know the answer was good. Deterministic where possible (D49).

| Signal | Method | Threshold |
|---|---|---|
| Citation coverage | `unknownKeysInReply` + citation check per **D10**/**D11** | 100% of claims cited or qualified low-confidence |
| Audience fit | presenter checklist (`persona-aware-output.mdc`) | no JQL in `team-exec`/`director`, no >5-col table in `team-exec` |
| Tool success | trace `tools[]` in provenance row | no fabricated ticket keys (D10) |
| User feedback | `remember_correction` / inbox | corrections logged to `LEARNINGS.md` if cross-page |

✓ Check: evaluator is runnable (script or `runVerificationPlan` stage); thresholds are numeric/binary.

---

### 8. Escalation path

> Fill: who/what happens when the agent cannot or should not proceed.

| Trigger | Action |
|---|---|
| Missing data / empty `statusService.*` | State which service returned empty; suggest `confirm release is active (D13)` + Refresh (D11) |
| External system down | Cite failed connector (D3); suggest retry window |
| Insufficient permissions | Name connector scope needed |
| Ambiguous scope | ASK per D15c (never guess) |
| Low confidence on consequential claim | Qualify + offer drill-in |
| User requests mutate | Propose draft → HITL inbox; approver must satisfy **D26 matrix** |

**D26 matrix (copy current table; do not paraphrase stale):**

| Action | Who may execute after HITL approval |
|---|---|
| Cascade rename, gate-date move | RM, Portfolio Manager |
| Bulk triage, pending-response chase comment | TPM, Portfolio Manager |
| Admin config | Admin, Portfolio Manager |
| Any other mutate | Portfolio Manager |

Team Executive / Director = read+draft only.

✓ Check: every failure mode has a named next step; D26 table current; no silent fallback.

---

### 9. Refusal set

> Fill: hard boundaries — what this agent will not do, even if asked.

- Will not fabricate JIRA keys, owner names, or counts — refuse or qualify low-confidence (**D10**).
- Will not execute `mutate` while **D26** gate open — records `blocked_d26`; `Approve` does not call `execute()` until coded.
- Will not hardcode product literals or `customfield_*` outside `productService` config (**D1**, `no-hardcoding.mdc`).
- Will not expose one team's data under another team's cache key — refresh is per-team live fetch (**D11**).
- Will not treat tab visibility as authorization — lens is presenter-only (**D6**).
- Will not `<card-specific refusal>`

✓ Check: refusals are testable (prompt → expected refusal/qualification).

---

### 10. Provenance / Audit

> Fill: what is recorded for every turn so answers are reconstructable.

Per-turn append-only row (D42 Wave 4 shape):
```json
{
  "cardId": "<pack>/<id>",
  "audience": "<resolved>",
  "productIds": ["<active>"],
  "tools": ["<called>"],
  "dataScopes": ["<productId:releaseName:scope>"],
  "replySha256": "<hex>",
  "unknownKeysInReply": [],
  "mode": "direct | draft",
  "timestamp": "ISO-8601",
  "actor": "<displayName + ldap>"
}
```

**Rules:**
- Every claim traceable to source snapshot or tool call (**D10**); reply hash covers rendered output.
- Date-move / cascade-rename adds Confluence audit row: `timestamp, actor, ticketKey, field, old→new, reason` (**D30**) — if Confluence write fails, JIRA mutation rolled back / retry queued.
- HITL rows keep `blocked_d26` until D26 coded.

✓ Check: provenance schema matches `shared/agentRuntime` writer; no mutable history.

---

### 11. Budget / Guardrails

> Fill: hard limits that keep the agent bounded. Fail closed.

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / turn | `<n>` (e.g. 8) | stop, summarize what was obtained, escalate |
| Max tokens / turn | `<n>` (e.g. 4k output) | truncate with `[truncated — ask to continue]` |
| Max wall-clock / turn | `<n>` (e.g. 30s) | abort, cite which connector timed out |
| Max `searchPages` / JQL fan-out | `<n>` | paginate or ask to narrow scope |
| Parallelism | Up to `<n>` concurrent service calls (Anthropic pattern, D15) | queue excess |
| Rate-limit (429) | Respect `Retry-After`; fallback to per-team disk only on 429 (D11) | SoS may read cache keyed by team id; never another team's cache |

✓ Check: every row has numeric limit and deterministic exceed action; no unbounded loops.

---

### 12. Pattern Flavour

> Fill: design-pattern shape this card embodies. Fixed menu — self-improvement only.

**Allowed taxonomy (fixed — D47 self-improvement gate):**
`orchestrator-workers | parallelization | augmented-LLM | workflow | agentic-loop | HITL-gated-mutate | map-reduce | reflection`

- **Fixed menu start:** only values above. No ad-hoc pattern names.
- **Self-improvement:** new pattern may be proposed only via Loom Weave Retro (slot 8.9) → `arch-lead` review → `DECISIONS.md` entry. Just about anyone cannot add.
- **One primary + optional secondary.**

**Primary:** `<one of fixed menu>`
**Secondary (optional):** `<pattern>`
**Why this flavour:** `<1 sentence — why this pattern fits the goal>`
**Anti-pattern:** `<what this agent must NOT be mistaken for>`

✓ Check: flavour is from fixed menu; justification references D16/D15/D30 where applicable.

---

## References

- **D1** product-agnostic — `productService` is sole source for `projectKey/labelPrefix/releasePrefix/sprintCalendar` (D34), no hardcoded `NDB`.
- **D3** five connectors — single TS module per external system in `shared/connectors/`; no parallel client.
- **D6** persona-aware output — audience declares density/JQL/citation/chart policy; lens is presenter not filter.
- **D10** citation-first + **D15** Team Exec protocol — every claim cited; disambiguate before answering.
- **D11** pages fetch live; cache per `(productId, releaseName, audience)`; 5-min client TTL; Refresh busts TTL.
- **D16** orchestrator-workers — one user-facing orchestrator delegates to specialists via skills.
- **D26** action-level authorization — tab visibility ≠ security; matrix gates `execute()` after HITL approval.
- **D30** date-mover reason + Confluence audit row (atomic with JIRA write).
- **D38/D44/D45** pack portability & tenancy — Lighthouse vs Loom vs Shared; `@portfolio-delivery-ops/*` scope.
- **D42** provenance + **D47/D49** control plane + verification gate.

## Review checklist (all 12 slots)

- [ ] 1 Identity/Audience/Tenancy filled and D1/D6/D44 consistent — audience from frozen 11-value, same for all products
- [ ] 2 Goal is SMART with testable AC + non-goals
- [ ] 3 Instructions reference loadable `SKILL.md` paths; D15c ASK explicit
- [ ] 4 Tools enumerated with `toolClass` matching `manifest.json`; manifest wins on conflict; D3 respected
- [ ] 5 Context minimal with routing predicates (D47/D48)
- [ ] 6 Memory scopes map to `memory/schema.json`
- [ ] 7 Evaluator runnable with thresholds
- [ ] 8 Escalation names next step for every failure; D26 matrix current
- [ ] 9 Refusal set testable; no fabrication
- [ ] 10 Provenance row schema matches runtime
- [ ] 11 Budgets numeric with exceed actions
- [ ] 12 Pattern flavour from fixed menu with why/anti-pattern; addition only via self-improvement gate
