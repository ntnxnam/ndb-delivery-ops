---
name: kpi-pulse-analytics
description: Add or wire the reusable KPI Pulse band (last 2 Nutanix Qs, created vs resolved with line/grouped-bars + cumulative/point-in-time toggles, MTTR, status dwell, product impact) onto any KPI-scoped page. Use when the user asks for KPI pulse, MTTR tiles, created vs resolved graphs, chart toggles, last-2-quarter analytics, or to reuse the pulse kit on OnCalls, System-Test, CFD/CFI, or a new KPI page.
whenToUse: Use when user asks MTTR/median wait/p90/throughput/aged-share/net burn/throughput for oncalls/kpis/cfdcfi — any hero/breakdown chip + weekly 2Q pulse.
audience: tpm, team-exec, director, qa_lead
pack: lighthouse
version: "1.2.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D41]
keywords: [kpi, pulse, mttr, oncall, throughput, component, health, aged-share, cfd, cfi, cfdcfi, oncall-pulse, kpi-pulse]
---

# KPI Pulse Analytics — Chat-Answerable VP Dashboards (D41 Exact Parity)

Reuses `shared/src/services/oncallJqlService|kpiJqlService|cfdcfiJqlService` builders so chat re-derives **identical JQL** as page route `apps/delivery-ops/server/services/oncallDashboardV2|kpiService|cfdcfiDashboardV2` and cites `jql+ts+jiraUrl`.

### 0. Frontmatter

```yaml
---
name: kpi-pulse-analytics
description: Add or wire the reusable KPI Pulse band (last 2 Nutanix Qs, created vs resolved with line/grouped-bars + cumulative/point-in-time toggles, MTTR, status dwell, product impact) onto any KPI-scoped page. Use when the user asks for KPI pulse, MTTR tiles, created vs resolved graphs, chart toggles, last-2-quarter analytics, or to reuse the pulse kit on OnCalls, System-Test, CFD/CFI, or a new KPI page.
whenToUse: Use when user asks MTTR/median wait/p90/throughput/aged-share/net burn/throughput for oncalls/kpis/cfdcfi — any hero/breakdown chip + weekly 2Q pulse.
audience: tpm, team-exec, director, qa_lead
pack: lighthouse
version: "1.2.0"
owner: tpm-specialist
status: active
decisions: [D1, D3, D10, D41]
keywords: [kpi, pulse, mttr, oncall, throughput, component, health, aged-share, cfd, cfi, cfdcfi, oncall-pulse, kpi-pulse]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; owner `tpm-specialist`; whenToUse contains MTTR/median wait/p90/throughput/aged-share/next burn + oncalls/kpis/cfdcfi + weekly 2Q pulse; keywords include oncall,throughput,component,health

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | KPI Pulse Analytics (VP Dashboards Chat Parity) |
| **One-liner** | Answer any hero/breakdown chip (MTTR, p90, throughput, aged-share, net burn, component/health) + weekly 2Q pulse with exact page parity `jql+ts+jiraUrl`. |
| **When to use** | User asks MTTR/median wait/p90/throughput/aged-share/net burn/throughput for oncalls/kpis/cfdcfi — any hero/breakdown chip + weekly 2Q pulse; wiring pulse onto OnCalls/System-Test/CFD-CFI; building new KPI page with same band |
| **When NOT to use** | For lifecycle-phase KPI fetch (`tpm-phase-fetch`), report composition (`tpm-report`), or gate-date mutation (`release-gate-ops`) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `shared/src/services/*JqlService` + `shared/connectors/jiraConnector` |

✓ Check: trigger is testable — given `teamId=NDB&timeframe=2Q`, this skill fires; given a gate-move, it does not.

### 2. Goal — one deterministic outcome

**Goal:** Return `heroes {mttrMedian,p90,net,throughput,agedShare}+pulse+series` with every number citing `jql+ts+jiraUrl` re-derived via shared builders identical to page route, plus `jiraBaseUrl`; weekly pulse window derived via `oncallJqlService.computePulseWindow(timeframe)` (Overall→default 2Q).

**Non-goals:** Does not invent JQL literals (all via `productService.getBaseFilter(productId)` + `shared/kpiJqlService|oncallJqlService|cfdcfiJqlService`); does not mutate JIRA/Confluence; does not fork chart per page.

**Done when (acceptance criteria):**

- [ ] Inputs → Outputs contract passes — given `teamId + timeframe + baseJql` produces heroes+pulse+series+cited+jiraBaseUrl exactly
- [ ] Every hero/series cell has `jql+ts+jiraUrl` and live `searchCount` reproduces count within tolerance
- [ ] `cited[].jql === page X-JQL header` (shared builder import proves parity: `shared/src/services/oncallJqlService.ts|kpiJqlService.ts|cfdcfiJqlService.ts` used by both page route `oncallDashboardV2.getDashboard|cfdcfiDashboardV2.getDashboard` and this skill)
- [ ] `windowOverride` from `oncallJqlService.computePulseWindow(timeframe)` (Overall→null→default 2Q via `buildPulse` fallback) matches `pulse.window`
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC are pass/fail, non-goals prevent scope creep.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `teamId`/`timeframe`/`baseJql` missing → `FAIL_CLOSED` with reason. Resolve `productId` via caller or `productService.getDefaultProductId()`; `productId` must exist.
2. Load Context per §5: `productService.getBaseFilter(productId)` + `kpiConfig.json` matched `kpiName~oncall|kpi|cfd|cfi` → resolve `baseJql` via `shared/src/services/kpiJqlService.resolveKpiJql` or `oncallJqlService.buildBaseScopeJql` / `cfdcfiJqlService.buildBaseScopeJql` (same helper page route uses — D41 one-feature-one-place). If caller supplied `baseJql`, verify it equals `buildXxxBaseScopeJql(...)` derived value; on mismatch use derived and warn.
3. Build hero/series JQL via shared builders (exact parity with page):
   - OnCalls: `oncallJqlService.buildTimeframeHeroQueries(cfg, timeframe)` + `oncallJqlService.timeframeClause(field, timeframe)` + `oncallJqlService.buildBaseScopeJql({productId, onCallsKpiBaseQuery, teamConfig, productService})`
   - KPIs: `kpiJqlService.buildKpiCombinedJql(productId, kpiBaseQuery, productService, filterClient)` / `buildReleaseKpiCombinedJql` / `buildReleaseKpiResolutionJql` with `kpiJqlService.resolveKpiJql` for `filter=` → JQL (no hardcoded `filter=14253*`)
   - CFD/CFI: `cfdcfiJqlService.buildTimeframeHeroQueries(cfg, timeframe)` + `buildBaseScopeJql({productId, matchedKpiBaseQueries, productService})` + `TOP_QUALIFIER_JQL` locked from `kpiConfig` (never `filter=142537`)
   - Do not re-implement JQL composition locally — import same `shared/src/services/*JqlService.ts` the page route imports.
4. Execute each JQL via `jiraConnector.searchAll` (Bearer PAT only, paginated) and `jiraConnector.buildJiraSearchUrl(jql)` for `jiraUrl`. Capture `ts = new Date().toISOString()` per call. Record `count` via `searchAll` or `searchCount` parity path. For pulse band: call `shared/src/services/kpiPulseService.ts` analogue via `buildPulse` builder helper `shared/src/services/oncallJqlService.computePulseWindow(timeframe)` for `windowOverride` (`{start,end,label}`) — `Overall→null→default 2Q` per `oncallDashboardV2.computePulseWindow` / `cfdcfiDashboardV2.computePulseWindow`. Then invoke `kpiPulseService.buildPulse({token, baseJql, window: windowOverride, optionalHeroes, agedOpenDays})` pattern (shared path when extracted) and attach as `pulse`.
5. Derive Outputs per §6: `heroes {mttrMedian (pulse.mttr.medianDays), p90 (pulse.mttr.p90Days), net (pulse.heroes.netBurn), throughput (pulse.heroes.resolvedWindow), agedShare (hero.agedOpen/hero.open*100)} + pulse window/series/heroes/mttr + cited[] {jql,ts,jiraUrl}+jiraBaseUrl` with provenance `oncallDashboardV2.getDashboard` / `cfdcfiDashboardV2.getDashboard` (page route parity source).
6. Return Outputs + provenance row (tools called, dataScope `productId:teamId:timeframe`, timestamp). Partial success: failed JQL returns error on that hero while others still cite; empty baseScopeJql → `FAIL_CLOSED` with reason.

**Rules:**

- No asking — all inputs from caller (orchestrator or API). Orchestrator handles disambiguation.
- No guessing — if `productService.getBaseFilter(productId)` throws → fail closed, do not invent `project=ONCALL`.
- Same order every run: validate → load → build via shared JQL builder → execute via jiraConnector.searchAll + cite jql+ts+jiraUrl → buildPulse windowOverride from `oncallJqlService.computePulseWindow(timeframe)` → derive → return.
- Preserve `kpiService` / `kpiPulseAnalytics.mdc` window semantics: default window = last **2** Nutanix fiscal quarters (Q1 01-Aug) when no `windowOverride`; `computePulseWindow(tf)` overrides with `start/end` per timeframe pills (7d→Overall, Overall→null→default 2Q).
- Every number cites `jql+ts+jiraUrl`; derived metrics (net change, status dwell medians) may have `jql:null` only if explicitly marked derived.

✓ Check: steps are numbered, deterministic, and reference only tools in §4 and context in §5; fail-closed path explicit; shared builder `shared/src/services/oncallJqlService|kpiJqlService|cfdcfiJqlService` + `jiraConnector.searchAll` + `buildPulse windowOverride` from `oncallJqlService.computePulseWindow(timeframe)` cited.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `jiraConnector.searchAll(jql, opts)` | `read` | Execute each hero/series cell JQL (paginated, Bearer PAT) | `shared/connectors/jiraConnector` |
| `jiraConnector.buildJiraSearchUrl(jql)` | `read` | Build `jiraUrl` for cited provenance | `shared/connectors/jiraConnector` |
| `oncallJqlService.buildBaseScopeJql` | `read` | Re-derive OnCalls baseScopeJql via `productService.getBaseFilter(productId)` (D1) | `shared/src/services/oncallJqlService.ts` |
| `oncallJqlService.buildTimeframeHeroQueries` | `read` | Build 8-way hero JQLs + `needInfoOpen`/`waitingCustomerOpen` per timeframe pill | `shared/src/services/oncallJqlService.ts` |
| `oncallJqlService.timeframeClause` | `read` | Build `field >= -Nd` date clause (Overall=null) | `shared/src/services/oncallJqlService.ts` |
| `oncallJqlService.computePulseWindow(timeframe)` | `read` | Derive weekly pulse `windowOverride {start,end,label}` from timeframe pill (Overall→null→default 2Q) | `shared/src/services/oncallJqlService.ts` (parity with `oncallDashboardV2.computePulseWindow` / `cfdcfiDashboardV2.computePulseWindow`) |
| `kpiJqlService.resolveKpiJql` / `buildKpiCombinedJql` | `read` | Resolve `filter=`→JQL + AND teamBaseFilter (`productService.getBaseFilter`) | `shared/src/services/kpiJqlService.ts` |
| `cfdcfiJqlService.buildBaseScopeJql` | `read` | Club CFD|CFI `baseQueries` OR + AND teamBaseFilter | `shared/src/services/cfdcfiJqlService.ts` |
| `cfdcfiJqlService.buildTimeframeHeroQueries` | `read` | Build CFD/CFI timeframe hero JQLs | `shared/src/services/cfdcfiJqlService.ts` |
| `cfdcfiJqlService.buildQuadrantQueries` | `read` | Build Top/Non-Top × Bug/Improvement quadrant JQLs | `shared/src/services/cfdcfiJqlService.ts` |
| `productService.getBaseFilter(productId)` | `read` | Resolve team baseFilter (no hard-coded `project=`) | `shared/services/productService` |
| `kpiPulseService.buildPulse` | `read` | Build longitudinal pulse band (last 2Q) with `windowOverride` | `apps/delivery-ops/server/services/kpiPulseService.js` (shared extraction `shared/src/services/kpiPulseService.ts` when available) |

**Connector rule:** One module per system — all JIRA via `jiraConnector` (Bearer PAT only). **Derive rule:** JQL math lives in `*JqlService` shared builders — skill does not reimplement. **Tool-class policy:** All `read` — auto, must cite source afterward; manifest `toolClass: read` wins if conflict. Provenance cites `oncallDashboardV2.getDashboard` / `cfdcfiDashboardV2.getDashboard` as page parity source.

✓ Check: every tool has declared class matching manifest; no tool outside table reachable; shared builders `oncallJqlService|kpiJqlService|cfdcfiJqlService` + `jiraConnector.searchAll` + `buildPulse windowOverride` present.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getBaseFilter(productId)` → team baseFilter (no default — throw if missing)
- `kpiConfig.json` filtered by `kpiName ~ oncall|cfd|cfi|kpi` for matched baseQueries
- `oncallConfig.json` / `cfdcfiConfig.json` via `resolveRuntimeConfig(teamId)` for `baseScopeJql`, `openStatusJql`, `doneStatusJql`, `agedOpenDays`, `needInfoStatus`, `waitingForCustomerStatus`

**Dataset slice:**

- [x] **OnCalls|KPI|CFDCFI-aware** — uses same `baseScopeJql` clubbing as page (`productService.getBaseFilter` AND KPI baseQuery); OnCalls ONCALL-scope uses `buildOncallTeamClause` not impossible `project=ONCALL AND project in (ERA…)` intersection. Use for: MTTR/median wait/p90/throughput/aged-share/net burn hero answers + weekly 2Q pulse.

> Reason: VP dashboards must match page numbers exactly (`jql+ts+jiraUrl` parity). Page routes `apps/delivery-ops/server/services/oncallDashboardV2.js:getDashboard`, `cfdcfiDashboardV2.js:getDashboard`, `kpiService.js` all import shared JQL builders — skill must import same file, not copy JQL strings.

**Conditionally:**

- `context/pages/oncalls.md` / `context/pages/cfdcfi.md` when answering breakdown (quadrants/customerFound/ageBuckets)
- `jiraFieldsConfig.json` for field IDs (never hardcode `customfield_*`)
- `context/domain/program-management-pov.md` for exec framing of pulse story

**Never load:** whole pack, unrelated product configs, or host-local mirrors.

**Product-agnostic rule:** Every product literal via `productService.getXxx(productId)` + `kpiJqlService` / `oncallJqlService` / `cfdcfiJqlService` baseScope builders. Same skill runs for any product with no code change. No `filter=1425*` or `project=ONCALL` hardcode.

✓ Check: dataset slice checked with reason; no hardcoded product strings; `productService` is sole config source.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — kpi-pulse-analytics",
  "type": "object",
  "required": ["teamId", "timeframe", "baseJql"],
  "properties": {
    "teamId": { "type": "string", "description": "team/product scope id (e.g. ndb) — resolves productId via productService.getDefaultProductId() fallback" },
    "timeframe": { "type": "string", "enum": ["7d","15d","1M","1Q","2Q","1Y","18M","Overall"], "default": "2Q", "description": "pill timeframe driving hero window + pulse windowOverride via oncallJqlService.computePulseWindow(timeframe)" },
    "baseJql": { "type": "string", "description": "KPI baseJql resolved via shared kpiJqlService.resolveKpiJql / oncallJqlService.buildBaseScopeJql / cfdcfiJqlService.buildBaseScopeJql (same as page)" },
    "window": {
      "type": ["object","null"],
      "description": "pulse windowOverride {start: YYYY-MM-DD, end: YYYY-MM-DD, label} — derived via oncallJqlService.computePulseWindow(timeframe); Overall→null→default 2Q",
      "properties": {
        "start": { "type": "string", "format": "date" },
        "end": { "type": "string", "format": "date" },
        "label": { "type": "string" }
      }
    },
    "productId": { "type": "string", "description": "product id — resolved via productService; defaults from session activeProducts / teamId mapping" },
    "optionalHeroes": { "type": "object", "description": "P0/P1/TBV flags for pulse band", "properties": { "p0": {"type":"boolean"}, "p1": {"type":"boolean"}, "tbv": {"type":"boolean"} }, "additionalProperties": true },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Outputs — kpi-pulse-analytics",
  "type": "object",
  "required": ["skill", "heroes", "pulse", "series", "cited", "jiraBaseUrl", "provenance"],
  "properties": {
    "skill": { "type": "string", "const": "kpi-pulse-analytics" },
    "heroes": {
      "type": "object",
      "description": "VP health heroes with exact page parity",
      "required": ["mttrMedian","p90","net","throughput","agedShare"],
      "properties": {
        "mttrMedian": { "type": ["number","null"], "description": "median days (pulse.mttr.medianDays)" },
        "p90": { "type": ["number","null"], "description": "p90 days (pulse.mttr.p90Days)" },
        "net": { "type": "integer", "description": "net burn (pulse.heroes.netBurn.count)" },
        "throughput": { "type": "integer", "description": "resolved in window (pulse.heroes.resolvedWindow.count)" },
        "agedShare": { "type": "number", "description": "agedOpen/open*100" },
        "churn": { "type": "integer" },
        "open": { "type": "object", "properties": { "count": {"type":"integer"}, "jql": {"type":["string","null"]} } },
        "agedOpen": { "type": "object", "properties": { "count": {"type":"integer"}, "jql": {"type":["string","null"]} } }
      }
    },
    "pulse": {
      "type": ["object","null"],
      "description": "buildPulse band (window, story, heroes, series, mttr, statusDwell) — windowOverride from oncallJqlService.computePulseWindow(timeframe)",
      "properties": {
        "window": { "type": "object", "properties": { "start": {"type":"string"}, "end": {"type":"string"}, "label": {"type":"string"}, "quarters": {"type":"array"} } },
        "story": { "type": "string" },
        "heroes": { "type": "object" },
        "series": { "type": "array" },
        "mttr": { "type": "object", "properties": { "medianDays": {"type":["number","null"]}, "p90Days": {"type":["number","null"]}, "sampleSize": {"type":"integer"}, "jql": {"type":["string","null"]} } },
        "statusDwell": { "type": "array" },
        "asOf": { "type": "string", "format": "date-time" },
        "baseJql": { "type": "string" }
      }
    },
    "series": {
      "type": "array",
      "description": "weekly pulse series (same as pulse.series)",
      "items": { "type": "object", "properties": { "weekStart": {"type":"string"}, "weekEnd": {"type":"string"}, "created": {"type":"object"}, "resolved": {"type":"object"}, "createdCumulative": {"type":"object"}, "resolvedCumulative": {"type":"object"} } }
    },
    "cited": {
      "type": "array",
      "description": "every hero/series cell citation for verifier",
      "items": { "type": "object", "required": ["jql","ts","jiraUrl"], "properties": { "jql": {"type":"string"}, "ts": {"type":"string","format":"date-time"}, "jiraUrl": {"type":"string"} } }
    },
    "jiraBaseUrl": { "type": "string", "description": "from resolveRuntimeConfig(teamId).jiraBaseUrl" },
    "provenance": { "type": "object", "required": ["tools","dataScope","timestamp"], "properties": { "tools": {"type":"array","items":{"type":"string"}}, "dataScope": {"type":"string"}, "timestamp": {"type":"string","format":"date-time"}, "pageRoute": {"type":"string","description":"oncallDashboardV2.getDashboard|cfdcfiDashboardV2.getDashboard parity source"} } },
    "verdict": { "type": "string", "enum": ["PASS","FAIL","FAIL_CLOSED"] },
    "warnings": { "type": "array", "items": {"type":"string"} }
  },
  "additionalProperties": true
}
```

**Example (Inputs → Outputs):**

```json
// Inputs
{
  "teamId": "ndb",
  "timeframe": "2Q",
  "baseJql": "(project = ONCALL) AND (component in (\"NDB\"))",
  "window": { "start": "2026-06-15", "end": "2026-12-15", "label": "Last 2Q" },
  "productId": "ndb"
}

// Outputs (abbreviated — every number cited)
{
  "skill": "kpi-pulse-analytics",
  "heroes": { "mttrMedian": 4.2, "p90": 18, "net": -3, "throughput": 42, "agedShare": 12, "churn": 39, "open": { "count": 18, "jql": "((project = ONCALL) AND ...) AND statusCategory != Done" }, "agedOpen": { "count": 2, "jql": "((...) AND statusCategory != Done) AND created <= -14d" } },
  "pulse": { "window": { "start": "2026-06-15", "end": "2026-12-15", "label": "Last 2Q" }, "story": "Catching up — resolved 42 vs created 39, MTTR 4.2d", "heroes": { "openNow": { "count": 18, "jql": "..." }, "netBurn": { "count": -3, "jql": null } }, "series": [{ "weekStart": "2026-06-15", "created": { "count": 5, "jql": "..." }, "resolved": { "count": 6, "jql": "..." } }], "mttr": { "medianDays": 4.2, "p90Days": 18, "sampleSize": 42, "jql": "((...) AND statusCategory = Done AND resolved >= -180d)" } },
  "series": [{ "weekStart": "2026-06-15", "created": { "count": 5, "jql": "..." }, "resolved": { "count": 6, "jql": "..." } }],
  "cited": [
    { "jql": "((project = ONCALL) AND (component in (\"NDB\"))) AND statusCategory != Done", "ts": "2026-12-15T10:00:00.000Z", "jiraUrl": "https://jira.example/rest/api/2/search?jql=..." },
    { "jql": "((...) AND statusCategory = Done AND resolved >= -180d)", "ts": "2026-12-15T10:00:00.000Z", "jiraUrl": "https://jira.example/rest/api/2/search?jql=..." }
  ],
  "jiraBaseUrl": "https://jira.example",
  "provenance": { "tools": ["oncallJqlService.buildTimeframeHeroQueries","oncallJqlService.computePulseWindow","jiraConnector.searchAll","kpiPulseService.buildPulse"], "dataScope": "ndb:ndb:2Q", "timestamp": "2026-12-15T10:00:00.000Z", "pageRoute": "oncallDashboardV2.getDashboard" },
  "verdict": "PASS"
}
```

> Every hero/series cell cites `jql+ts+jiraUrl` separately via shared builders. Parity proven by `cited[].jql === page X-JQL header` (both import `shared/src/services/oncallJqlService.ts|kpiJqlService.ts|cfdcfiJqlService.ts`). Provenance cites `oncallDashboardV2.getDashboard` (OnCalls) or `cfdcfiDashboardV2.getDashboard` (CFD/CFI).

✓ Check: schemas are valid JSON Schema, required lists match handler, example validates, no invented keys; heroes mttrMedian/p90/net/throughput/agedShare + pulse + series + cited{jql,ts,jiraUrl}+jiraBaseUrl + provenance oncallDashboardV2.getDashboard present.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate Outputs against §6 schema | no extra/missing fields; heroes has mttrMedian,p90,net,throughput,agedShare |
| Every hero has jql+ts+jiraUrl | Inspect heroes + cited[] | every hero/series entry has jql, ts, jiraUrl (derived netBurn may be null jql with provenance note) |
| Cited JQL parity | Compare `cited[0].jql` to page route's `X-JQL` header for same teamId/timeframe | identical strings (shared builder import proves parity) |
| Pulse windowOverride correct | Recompute `oncallJqlService.computePulseWindow(timeframe)` | `pulse.window.start/end` equals recomputed; Overall→default 2Q window present |
| Live searchCount within tolerance | Re-run cited JQL via jiraConnector.searchAll | count equals or within documented tolerance |
| Provenance present | Inspect provenance | `pageRoute` is `oncallDashboardV2.getDashboard` or `cfdcfiDashboardV2.getDashboard`; tools include shared JQL builder + jiraConnector.searchAll |
| Verdict correct | Recompute from tool outputs | PASS/FAIL/FAIL_CLOSED matches rule |
| No invented tickets | Every kpiBreakdown key from tool response | all keys found in source |

**Verdict values:** `PASS` (fetch succeeded, all heroes/pulse returned or partial with warnings), `FAIL` (JQL error — e.g. invalid baseJql), `FAIL_CLOSED` (missing Inputs per §6 schema — no source).

### Guardrails

**Refuse (return FAIL_CLOSED with reason):**

- Missing/invalid Inputs per §6 schema — fail closed, do not guess.
- `baseJql` empty and `productService.getBaseFilter(productId)` throws — fail closed citing missing team baseFilter.
- Request outside §4 Tools — not reachable, refuse.
- Request to invent ticket key/count/date — never invent; FAIL_CLOSED citing "no source".
- Bypass `productService` / shared `*JqlService` with hardcoded literals (`project=ONCALL`, `filter=1425*`) — refuse (product-agnostic D1).

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run | 12 (hero 8 + pulse 1 + cited URLs) | stop, FAIL_CLOSED `budget_exceeded` |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED citing connector timeout |
| Max output series | 52 weeks | paginate or FAIL_CLOSED asking to narrow window |
| Determinism | Same Inputs → same Outputs (same shared builder version) | bug — fix skill |

✓ Check: evaluator runnable with pass/fail thresholds; every guardrail has numeric limit + deterministic exceed action; no judgement in verdict.

## References

- **Product-agnostic** — every literal via `productService.getXxx(productId)` + shared `kpiJqlService|oncallJqlService|cfdcfiJqlService`. No hard-coded `filter=142537` or `project=ONCALL` in skill code.
- **One module per system** — `jiraConnector` for JIRA (Bearer PAT only, D40), `*JqlService` for JQL builders (D41 one-feature-one-place). No parallel JQL string.
- **Citation-first** — every number cites `jql+ts+jiraUrl`; `X-Refreshed-At + JQL` header parity with page.
- **Manifest wins** — if card `toolClass` conflicts with manifest, manifest is truth. Update via PR.

## Delegation

Owner: `tpm-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')` when user asks MTTR/median wait/p90/throughput/aged-share/net burn/throughput for oncalls/kpis/cfdcfi — any hero/breakdown chip + weekly 2Q pulse. Routing keywords: `kpi, pulse, mttr, oncall, throughput, agedOpen, oncall-pulse, kpi-pulse, component, health, cfd, cfi, cfdcfi, boomerang`.
