---
name: tpm-report
description: Compose TPM report from 1-4 phase fetches per mode; optionally send via emailConnector (D26, deferral-after-PG). Supports oncall/kpi/cfdcfi composable sections via kpi-pulse-analytics for VP dashboard rollups.
whenToUse: Use when TPM asks for release/execution/postRelease/overall KPIs, oncall/kpi/cfdcfi rollup (MTTR/throughput/aged-share), or tpm-report fans out to phase fetches / pulse analytics.
audience: tpm, portfolio_mgr, rm, ic, director
pack: lighthouse
version: "1.2.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D13, D26, D41]
---

# TPM Report — Composed Phases + VP Dash Rollup

Compose deterministic TPM reports from phase fetches + VP dashboard pulse sections; optionally send via `emailConnector` (D26).

### 0. Frontmatter

```yaml
---
name: tpm-report
description: Compose TPM report from 1-4 phase fetches per mode; optionally send via emailConnector (D26, deferral-after-PG). Supports oncall/kpi/cfdcfi composable sections via kpi-pulse-analytics for VP dashboard rollups.
whenToUse: Use when TPM asks for release/execution/postRelease/overall KPIs, oncall/kpi/cfdcfi rollup (MTTR/throughput/aged-share), or tpm-report fans out to phase fetches / pulse analytics.
audience: tpm, portfolio_mgr, rm, ic, director
pack: lighthouse
version: "1.2.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D13, D26, D41]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; description mentions oncall/kpi/cfdcfi composable sections; audience canonical; owner tpm-specialist

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | TPM Report |
| **One-liner** | Compose 1-4 phase fetches (or VP pulse sections) into one cited report with optional email send. |
| **When to use** | User asks "my focus" / "release status" / "daily digest" / "rollup" / "MTTR for 2Q" / "CFD throughput" / oncall-pulse/kpi-pulse rollup; scheduled `tpm-report` tick fires; UI report page requests composed data |
| **When NOT to use** | For single-phase fetch (`tpm-phase-fetch` directly), single gate-date mutation (`release-gate-ops`), or pure pulse answer (`kpi-pulse-analytics` alone) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `shared/services/tpmReportService` + `kpiPulseService` |

✓ Check: trigger is testable — given `mode=release + scope=release`, this skill fires; given a gate-move, it does not.

### 2. Goal — one deterministic outcome

**Goal:** Return `TpmReport {mode, scope, sections: TpmFetchResult[], gateDeadlines?, deferrals?, pulseSections?, emailPreview?}` with every number citing `jql+ts+jiraUrl`, stitched from parallel phase fetches or pulse analytics, respecting deferral-after-PG.

**Non-goals:** Does not invent JQL; does not mutate JIRA/Confluence except optional email send via `emailConnector` (D26 draft → HITL); does not choose KPI set beyond `lifecyclePhase` tag + composable pulse mode.

**Done when (acceptance criteria):**

- [ ] Inputs → Outputs contract passes — given `mode + scope`, produces `sections[]` with cited totals
- [ ] Default modes fan out to `tpm-phase-fetch` in parallel for `execution, release, postRelease, overall` via contract input `{scope, jqlExtra}` — never invent JQL
- [ ] Rollup mode `oncall-pulse` / `kpi-pulse` / `cfdcfi-pulse` fans out to `kpi-pulse-analytics` (VP dashboards) instead of `tpm-phase-fetch`, returning `heroes {mttrMedian,p90,net,throughput,agedShare}+pulse+series+cited+jiraBaseUrl`
- [ ] Stitch aggregates totals, byAssignee, trend, cited JQLs; Digest adds gate deadlines (next 7d)
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC are pass/fail, non-goals prevent scope creep; oncall/kpi/cfdcfi fan-out to kpi-pulse-analytics explicit.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `mode`/`scope` missing or `mode->scopeKind` mismatch per `tpm-report.json` contract (`my-focus->me`, `release->release`, `digest->team`, `rollup->org`, `oncall-pulse->team|release`) → `FAIL_CLOSED` with reason. Resolve `productId` via caller or session `activeProducts`.
2. Fan out in parallel per `mode`:
   - **Default modes** (`my-focus`, `release`, `digest`, `rollup`): fan out to `tpm-phase-fetch` for phases `execution`, `release`, `postRelease`, `overall` via contract input `{scope, jqlExtra}` — never invent JQL. Public phase IDs remain valid aliases (`tpm-execution` etc.). Collect `TpmFetchResult[]`.
   - **Rollup modes** (`oncall-pulse`, `kpi-pulse`, `cfdcfi-pulse`): fan out to `kpi-pulse-analytics` instead of `tpm-phase-fetch` — call `shared/src/services/oncallJqlService|kpiJqlService|cfdcfiJqlService` helpers + `jiraConnector.searchAll` + `buildPulse windowOverride` from `oncallJqlService.computePulseWindow(timeframe)` per that skill's §3. Collect `pulseSections[]` with `heroes+pulse+series+cited+jiraBaseUrl` and provenance `oncallDashboardV2.getDashboard|cfdcfiDashboardV2.getDashboard`.
   - For mixed rollup (e.g. `mode=rollup+oncall-pulse`), run both fan-outs and merge.
3. Stitch results: aggregate totals, byAssignee, trend, cited JQLs. Digest adds gate deadlines (next 7d from `releaseGateDates`). Deferral tagging: only tickets moved after Promotion Gate of live release need deferral tag; pending included in digest. For pulse rollup, stitch `health {mttrMedian,p90,net,throughput,agedShare}` from pulse sections.
4. If `send=true`: D26 auth check (`hitl.ts` GATE_MOVE_ROLES/CONFLUENCE? actually email send is `emailConnector` draft → `allowedUsers.json` check), To=assignee-or-qa CC=manager, preview-flagged in demo, rate-limited. `blocked_d26` → return preview only with `auditPath`.
5. Cite every claim (D10). Product-agnostic (D1 via `productService`).

**Rules:**

- No asking — all inputs from caller. Orchestrator handles disambiguation.
- No guessing — if `mode` unknown → fail closed, do not infer `oncall-pulse`.
- Same order every run: validate → fan-out (phase-fetch OR pulse-analytics per mode) → stitch → tag deferrals → optional send → return.
- Bind to contracts, not live fetch code — invoke phase skills by contract; pulse rollup via `kpi-pulse-analytics` skill, not direct JIRA.
- If any fan-out returns error → that section carries warning; other sections still return.

✓ Check: steps are numbered, deterministic, and reference only tools in §4 and context in §5; oncall/kpi/cfdcfi rollup fans to `kpi-pulse-analytics` not `tpm-phase-fetch`; fail-closed path explicit.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `tpm-phase-fetch` (skill) | `read` | Fetch `execution, release, postRelease, overall` KPIs cited | `shared/services/tpmKpiService` + `payloadJqlService` |
| `kpi-pulse-analytics` (skill) | `read` | Fetch VP dashboards heroes+pulse+series cited (`oncallJqlService|kpiJqlService|cfdcfiJqlService` + `jiraConnector.searchAll` + `buildPulse windowOverride`) | `shared/src/services/oncallJqlService.ts` etc. |
| `jiraConnector.searchAll` | `read` | Via phase-fetch/pulse-analytics (not directly) | `shared/connectors/jiraConnector` |
| `productService.getBaseFilter` | `read` | Resolve team filter per productId (D1) | `shared/services/productService` |
| `emailConnector.send` | `draft` | Optional send (D26 HITL, preview-flagged in demo) | `shared/connectors/emailConnector` |
| `tpmReportService.stitch` | `read` | Aggregate totals/byAssignee/trend/cited | `shared/src/services/tpmReportService.ts` |

**Connector rule:** One module per system — all JIRA via `jiraConnector` through phase-fetch/pulse skills (Bearer PAT only). **Tool-class policy:** All `read` except optional email `draft` → HITL queued per D26/D42.

✓ Check: every tool has declared class matching manifest; no tool outside table reachable; `kpi-pulse-analytics` fan-out for oncall/kpi/cfdcfi present.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getTeamConfig(productId)` → projectKey, labelPrefix, releasePrefix
- `kpiConfig.json` filtered by phase or `kpiName~oncall|cfd|cfi` for pulse rollup
- Active release set (`status:active`) for `scope:release` and gate deadlines

**Dataset slice:**

- [x] **Groups 1+2+3-aware (conditional)** — default Group 1 via `payloadJqlService.buildReleasePayloadJql`; `includeBuckets` expands to Group 2/3 when requested. Pulse rollup uses same baseScopeJql clubbing (D41) — oncall-pulse via `ONCALL` + ownership clause, CFD/CFI via clubbed OR + teamBaseFilter.

> Reason: Report must stitch correct bucket slice per mode; pulse rollup must match page's exact JQL via shared `*JqlService`.

**Conditionally:**

- `context/domain/release-gates.md` for gate deadlines (next 7d)
- `context/domain/deferral-tracking.md` for deferral-after-PG tagging
- `context/pages/oncalls.md` / `cfdcfi.md` for pulse rollup framing

**Never load:** whole pack, unrelated product configs, or host-local mirrors.

**Product-agnostic rule:** Every product literal via `productService.getXxx(productId)`.

✓ Check: dataset slice checked with reason; no hardcoded product strings.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — tpm-report",
  "type": "object",
  "required": ["mode", "scope"],
  "properties": {
    "mode": { "type": "string", "enum": ["my-focus","release","digest","rollup","oncall-pulse","kpi-pulse","cfdcfi-pulse"], "description": "report mode — default modes fan out to tpm-phase-fetch; oncall/kpi/cfdcfi fan out to kpi-pulse-analytics" },
    "scope": { "type": "object", "required": ["kind"], "properties": { "kind": {"type":"string","enum":["me","release","team","org"]}, "releaseVersion": {"type":"string"}, "teamId": {"type":"string"}, "teamIds": {"type":"array","items":{"type":"string"}}, "orgId": {"type":"string"}, "principal": {"type":"string"} }, "additionalProperties": true },
    "productId": { "type": "string" },
    "timeframe": { "type": "string", "enum": ["7d","15d","1M","1Q","2Q","1Y","18M","Overall"], "default": "7d", "description": "for oncall/kpi/cfdcfi pulse sections — forwarded to kpi-pulse-analytics" },
    "jqlExtra": { "type": ["string","null"] },
    "includeBuckets": { "type": "array", "items": {"type":"string","enum":["group1","group2","group3"]}, "default": ["group1"] },
    "send": { "type": "boolean", "default": false },
    "recipients": { "type": "array", "items": {"type":"string"} },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — tpm-report",
  "type": "object",
  "required": ["mode","scope","sections","cited","provenance"],
  "properties": {
    "mode": {"type":"string"},
    "scope": {"type":"object"},
    "sections": { "type":"array", "description":"from tpm-phase-fetch — per-phase totals+breakdown", "items":{"type":"object"} },
    "pulseSections": { "type":"array", "description":"from kpi-pulse-analytics when mode=oncall-pulse/kpi-pulse — heroes+ pulse+series+cited+jiraBaseUrl", "items":{"type":"object","required":["heroes","pulse","cited","jiraBaseUrl"],"properties":{"heroes":{"type":"object"},"pulse":{"type":"object"},"series":{"type":"array"},"cited":{"type":"array"},"jiraBaseUrl":{"type":"string"}} } },
    "gateDeadlines": {"type":"array","items":{"type":"object"}},
    "deferrals": {"type":"array","items":{"type":"object"}},
    "emailPreview": {"type":"object"},
    "cited": {"type":"array","items":{"type":"object","required":["jql","ts","jiraUrl"],"properties":{"jql":{"type":"string"},"ts":{"type":"string","format":"date-time"},"jiraUrl":{"type":"string"}}} },
    "provenance": {"type":"object","required":["tools","dataScope","timestamp"],"properties":{"tools":{"type":"array","items":{"type":"string"}},"dataScope":{"type":"string"},"timestamp":{"type":"string","format":"date-time"}} },
    "verdict": {"type":"string","enum":["PASS","FAIL","FAIL_CLOSED"]}
  },
  "additionalProperties": true
}
```

**Example (Inputs → Outputs):**

```json
// Inputs — oncall-pulse rollup
{
  "mode": "oncall-pulse",
  "scope": { "kind": "team", "teamId": "ndb" },
  "productId": "ndb",
  "timeframe": "2Q"
}

// Outputs (abbreviated)
{
  "mode": "oncall-pulse",
  "scope": { "kind": "team", "teamId": "ndb" },
  "sections": [],
  "pulseSections": [
    { "heroes": { "mttrMedian": 4.2, "p90": 18, "net": -3, "throughput": 42, "agedShare": 12 }, "pulse": { "window": { "start": "2026-06-15", "end": "2026-12-15" }, "story": "Catching up" }, "series": [], "cited": [{ "jql": "...", "ts": "2026-12-15T10:00:00.000Z", "jiraUrl": "..." }], "jiraBaseUrl": "https://jira.example" }
  ],
  "cited": [{ "jql": "...", "ts": "2026-12-15T10:00:00.000Z", "jiraUrl": "..." }],
  "provenance": { "tools": ["kpi-pulse-analytics","jiraConnector.searchAll"], "dataScope": "ndb:ndb:2Q", "timestamp": "2026-12-15T10:00:00.000Z" },
  "verdict": "PASS"
}
```

✓ Check: schemas are valid JSON Schema, required lists match handler, example validates, no invented keys; oncall/kpi/cfdcfi pulseSections present.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 | no extra/missing fields |
| Every section has jql+ts+jiraUrl | Inspect sections + pulseSections[].cited | every number has citation |
| Fan-out correct | Inspect provenance.tools | default mode → tpm-phase-fetch; oncall/kpi/cfdcfi → kpi-pulse-analytics |
| Stitch correct | Recompute totals from sections | aggregates match |
| Gate deadlines present for digest | Request mode=digest | gateDeadlines has next 7d |
| No invented JQL | Every cited JQL from tool | all found in source |
| Verdict correct | Recompute verdict | PASS/FAIL/FAIL_CLOSED matches rule |

**Verdict values:** `PASS` (composed, all sections or partial with warnings), `FAIL` (JQL error), `FAIL_CLOSED` (missing mode/scope).

### Guardrails

**Refuse (return FAIL_CLOSED with reason):**

- Missing/invalid Inputs per §6 schema — fail closed, do not guess.
- `send=true` but no recipients or `blocked_d26` → fail closed with auditPath, do not send.
- Request to invent JQL/count/date — never invent.

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max fan-out | 4 phase fetches + 3 pulse sections in parallel | queue excess |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED |
| Determinism | Same Inputs → same Outputs | bug — fix skill |

✓ Check: evaluator runnable with pass/fail thresholds; every guardrail has numeric limit + deterministic exceed action.

## References

- **Product-agnostic** — every literal via `productService.getXxx(productId)`.
- **One module per system** — phase fetches via `tpm-phase-fetch`; pulse via `kpi-pulse-analytics` (shared `*JqlService` + `jiraConnector`).
- **Citation-first** — every number cites `jql+ts+jiraUrl`.
- **Manifest wins** — if `toolClass` conflicts, manifest is truth.

## Delegation

Owner: `tpm-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')` and by scheduled `tpm-report` tick. Composes `tpm-phase-fetch` + `kpi-pulse-analytics` per mode.
