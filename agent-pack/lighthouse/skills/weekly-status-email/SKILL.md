---
name: weekly-status-email
description: Generate the 3-tier hybrid weekly status email for broad leadership with optional 3-bucket Groups 2/3 signal. Use on Mondays for the weekly digest, or on demand when asked for this week's status.
whenToUse: Use when the scheduled Monday-morning weekly status job triggers, or a user asks for this week's status email / draft the weekly update, or Publish this week's status to Confluence is requested.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: tpm-specialist
status: active
decisions: [D1, D6, D10, D13, D17, D36]
---

# Weekly Status Email — 3-Tier Hybrid (Product-Agnostic + 3-Bucket)

### 0. Frontmatter

```yaml
---
name: weekly-status-email
description: Generate the 3-tier hybrid weekly status email for broad leadership with optional 3-bucket Groups 2/3 signal. Use on Mondays for the weekly digest, or on demand when asked for this week's status.
whenToUse: Use when the scheduled Monday-morning weekly status job triggers, or a user asks for this week's status email / draft the weekly update, or Publish this week's status to Confluence is requested.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: tpm-specialist
status: active
decisions: [D1, D6, D10, D13, D17, D36]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical

---

### 1. Identity — what SOP, when to use

| Field | Value |
|---|---|
| **SOP name** | Weekly Status Email |
| **One-liner** | Compose the 3-tier weekly status (release rollup, team delta, standout features) from live product data and render it for email, Confluence, or chat. |
| **When to use** | Scheduled Monday-morning job (D17), user asks "give me this week's status email" / "draft the weekly update", TPM needs multi-release rollup, or "publish this week's status to Confluence" |
| **When NOT to use** | For single-phase KPI fetch (`tpm-phase-fetch`), single-release readiness (`release-dataset-sync`), or crisis comms (`crisis-triage`) |
| **Pack / tenancy** | `lighthouse` — product pack; shared source `mcp/shared/tools/` + `shared/` |

✓ Check: trigger is testable — given Monday cron or "weekly status" request, this skill fires; given gate-move request, it does not.

### 2. Goal — one deterministic outcome

**Goal:** Produce a 3-tier HTML (or storage XML/Confluence) payload — top tier release RAG rollup for active releases, middle tier per-team weekly delta, bottom tier standout feature callouts — with every claim cited, last-refreshed timestamp, and optional Group 2/3 callouts when `includeBuckets` expanded.

**Non-goals:** Does not send email (caller sends after preview unless pre-authorised Monday cron); does not mutate JIRA gates (use `release-gate-ops`); does not include planning/shipped releases in top tier unless explicitly overridden.

**Done when (acceptance criteria):**

- [ ] 3 tiers present (top release rollup, middle team delta, bottom standout callouts)
- [ ] Top tier = active releases only via `productService.listActiveReleases(productIds)` — not hardcoded product filter
- [ ] When `includeBuckets` includes group2/group3, top tier has Group 2/3 callout line; middle tier risks are payload-aware; bottom tier has Group 2 standouts subsection
- [ ] No hardcoded product literals (per product-agnostic check — teamBoardConfig via productService for all literals)
- [ ] Every claim cited; last-refreshed footer present; inline-CSS ≤800px, no external assets
- [ ] verification: `runVerificationPlan(plan, {stage: pre-check-in}) ok:true`

✓ Check: one primary goal, AC pass/fail, non-goals prevent scope creep.

### 3. Instructions — do A→B→C, no asking, no guessing

1. Validate Inputs against §6 schema — if `productIds` missing/empty, `asOfDate`/`sinceWeek` invalid → FAIL_CLOSED. Default `includeBuckets` to `['group1']` if absent (back-compat).
2. Load Context per §5:
   - Resolve `productIds` → `productService.getTeamConfig(productIds[0])` for display names, label prefixes, board IDs.
   - Resolve active releases via `productService.listActiveReleases(productIds)` — this is the top tier's source (D13). Do not hardcode product filter.
   - If `includeBuckets` contains `group2`/`group3`, also resolve `payloadJqlService.buildReleasePayloadJql` base for each active release and `futureReleases[]` via `productService.listFutureReleases` for Group 3.
3. In parallel (max 3 concurrent):
   - A. `statusService.releaseRagByActive(productIds, { includeBuckets })` — each row's RAG source is payload-derived (6-bucket union) when `includeBuckets` expanded, not Group 1 count. Active releases only.
   - B. `statusService.teamWeeklyDelta(teams, { sinceWeek, includeBuckets })` — commits via `githubConnector` + risks via `jiraConnector` filtered by payload when expanded. Middle tier risks 3-bucket-aware when `includeBuckets` includes group2/group3.
   - C. `statusService.featCallouts(features, { sinceWeek, includeBuckets })` — standout features only. When `includeBuckets` expanded, include Group 2 standouts as separate subsection (e.g. features that slipped from current release to next this week).
4. Compose 3-tier structure:
   - **Top tier (Release rollup):** table of active releases with RAG, landing date + confidence, headline why — each cell cited. When `includeBuckets` expanded, add callout line below table: "Moved out: N (see Group 2) · Long-term funded: M across <releaseA>/<releaseB>" — counts derived from Group 2/3 slices, each number cited.
   - **Middle tier (Team status):** per-team paragraph: shipped (commits via `githubConnector`) + at-risk/blocked (jiraConnector) — risks 3-bucket-aware when expanded. Every team row has ≥1 citation (commit or ticket).
   - **Bottom tier (Feature callouts):** standout features only (RAG transition, gate hit, date slip >2d). When `includeBuckets` expanded, add "Group 2 standouts" subsection for moved-out features (e.g. slipped from current release this week) — not hidden.
5. Render via requested `outputSurface`:
   - `email` → inline-CSS HTML, max 800px, no external assets, anchor links `#release-rollup`, `#team-status`, `#feat-callouts`, last-refreshed footer.
   - `confluence` → storage XML; run `confluence-width-cleanup` before push (D15d, D17).
   - `chat` → markdown with collapsed sections + JIRA links.
   - Render charts via `chartService` for RAG-over-time / predictability inline.
6. Return payload + provenance (tools called, dataScope including productIds + includeBuckets, timestamp). Cite every claim with source appropriate to surface (full URLs for email; JIRA links for chat). Preview before send unless pre-authorised scheduled job.

**Rules:**

- Fixed 3-tier structure (D17) — never add 4th tier or collapse to 2.
- Product-agnostic — every product/project/label string via `productService` + `teamBoardConfig.json`; skill prose must not contain literal product names, project keys, or feature-type literals (product-agnostic rule D1).
- No guessing — if active releases empty → return empty top tier + warning, not fabricated rows.

✓ Check: steps numbered, deterministic, reference only §4 tools and §5 context; fail-closed path explicit.

### 4. Tools — allowlist

| Tool / Service | Class | Purpose | Connector / Module |
|---|---|---|---|
| `productService.listActiveReleases(productIds)` | `read` | Resolve active releases for top tier (D13) — not hardcoded filter | `shared/services/productService` |
| `productService.getTeamConfig(productId)` | `read` | Resolve projectKeys, labelPrefix, releasePrefix, teamBoardConfig for all literals | `shared/services/productService` |
| `productService.listFutureReleases(productId, release)` | `read` | Resolve futureReleases[] for Group 3 callout | `shared/services/productService` |
| `productService.getDisplayName(productId)` | `read` | Product display name for title/greeting | `shared/services/productService` |
| `payloadJqlService.buildReleasePayloadJql` | `read` | Build 6-bucket base for payload-aware RAG/risks | `shared/services/payloadJqlService` |
| `payloadJqlService.getMovedOutQuery` | `read` | Build Group 2 moved-out slice for callout counts | `shared/services/payloadJqlService` |
| `payloadJqlService.getLongTerm*Query` | `read` | Build Group 3 long-term slices for callout counts | `shared/services/payloadJqlService` |
| `statusService.releaseRagByActive` | `read` | Top tier — RAG per active release | `shared/services/statusService` |
| `statusService.teamWeeklyDelta` | `read` | Middle tier — per-team shipped + at-risk | `shared/services/statusService` |
| `statusService.featCallouts` | `read` | Bottom tier — standout features + Group 2 standouts | `shared/services/statusService` |
| `githubConnector.listCommits` | `read` | Shipped commits per team | `shared/connectors/githubConnector` |
| `jiraConnector.searchAll` | `read` | Risks/blockers per team (payload-aware when expanded) | `shared/connectors/jiraConnector` |
| `chartService.render` | `read` | Inline RAG-over-time / predictability charts | `shared/services/chartService` |
| `confluenceConnector.upsertPage` | `draft` | Confluence variant publish (after width cleanup) | `shared/connectors/confluenceConnector` |

Connector rule: JIRA via `jiraConnector` (Bearer PAT), Confluence via `confluenceConnector`, GitHub via `githubConnector` — no parallel clients. Derive rule: payload bucket math in `payloadJqlService`; team/Board config in `productService`. Tool-class: `read` auto + cite; `draft` human sends.

✓ Check: every tool declared with class matching manifest; no tool outside table reachable.

### 5. Context — dataset slice

**Read when the task needs it:**

- `productService.getTeamConfig(productId)` → `projectKeys`, `labelPrefix`, `releasePrefix`, `teamBoardConfig`, `sprintCalendar` (no default — throw if missing)
- Active release set via `productService.listActiveReleases(productIds)` (D13)
- `releaseVersionsEmailConfig` + `kpiConfig` when KPI-driven risks in scope

**Dataset slice:**

- [x] **Groups 1+2+3-aware (conditional)** — default Group 1 only; when `includeBuckets` includes group2/group3, top tier RAG + middle tier risks read from 6-bucket payload union plus moved-out/long-term slices for callouts. Bottom tier Group 2 standouts are separate subsection.

> Reason: Broad leadership needs Groups 2/3 signal in weekly status — "3 features moved out this week" belongs in top tier callout, and risk register must include cross-bucket blockers. Without expansion the email stays lean (Group 1 only).

**Conditionally:**

- `context/domain/release-gates.md` when gate dates in risk scope
- `context/pages/email-sender.md` for renderer config
- `jiraFieldsConfig.json` for custom field IDs (never hardcode `customfield_*`)

**Never load:** whole pack, unrelated product configs, host-local mirrors.

**Product-agnostic rule:** Every product literal comes from `productService` via `productIds`. Skill prose must not contain hardcoded product name, project key, or feature-type literals. Same skill runs for any product with no code change.

✓ Check: dataset slice checked with reason; no hardcoded product strings; productService sole config source.

### 6. Inputs/Outputs contract

**Inputs (JSON Schema):**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Inputs — weekly-status-email",
  "type": "object",
  "required": ["productIds", "asOfDate", "sinceWeek", "outputSurface"],
  "properties": {
    "productIds": { "type": "array", "items": { "type": "string" }, "minItems": 1, "description": "active product ids — e.g. ['ndb'] or ['ndb','datalens']; resolved via productService" },
    "asOfDate": { "type": "string", "format": "date", "description": "as-of date for the digest, typically today ISO date" },
    "sinceWeek": { "type": "string", "pattern": "^\\d{4}-W\\d{2}$", "description": "last week boundary ISO week e.g. 2026-W20" },
    "outputSurface": { "type": "string", "enum": ["email", "confluence", "chat"], "default": "email" },
    "includeBuckets": {
      "type": "array",
      "items": { "type": "string", "enum": ["group1", "group2", "group3"] },
      "default": ["group1"],
      "description": "which buckets to include; default group1 for back-compat; expand to include group2/group3 for full portfolio view"
    },
    "audience": { "type": "string", "enum": ["team-exec","director","portfolio_mgr","tpm","rm","feat","team","ic","qa","architect","any"], "default": "tpm" }
  },
  "additionalProperties": false
}
```

**Outputs:**

Payload is HTML (email), storage XML (confluence), or markdown (chat) with structure:

```html
<!-- Weekly-Status | {{productDisplayNames}} | {{activeReleases}} | {{asOfDate}} | audience: broad_leadership | buckets: {{includeBuckets}} -->
<table width="800" align="center">
  <tr><td>
    <h1>{{productDisplayName}} Weekly Status — Week of {{asOfDate}}</h1>

    <h2><a name="release-rollup">Release rollup</a></h2>
    <table>
      <tr><th>Release</th><th>RAG</th><th>Landing</th><th>Why</th></tr>
      <!-- rows for each active release from productService.listActiveReleases -->
    </table>
    <!-- When includeBuckets expanded: -->
    <!-- <p>Moved out: 3 (see Group 2) · Long-term funded: 8 across {{futureReleases}} [<a href="jiraUrl">cite Group2</a>] [<a href="jiraUrl">cite Group3</a>]</p> -->
    [optional inline chart: ragOverTime]

    <h2><a name="team-status">Team status</a></h2>
    <h3>{{teamDisplayName}} team</h3>
    <p>This week: shipped <a href="...">…</a> (N commits via githubConnector). At risk: <a href="...">…</a>. Blocked: …</p>
    [... per team ...]

    <h2><a name="feat-callouts">Feature callouts</a></h2>
    <p><strong>{{featureKey}} ({{summary}})</strong>: transitioned … due to <a href="...">…</a>. Mitigation: …</p>
    [... per standout feature ...]

    <!-- When includeBuckets expanded and Group 2 has standouts: -->
    <!-- <h3>Group 2 standouts — moved out this week</h3> ... -->

    <hr/>
    <p><small>Generated by Ops Assistant.
      Sources: statusService.releaseRagByActive, teamWeeklyDelta, featCallouts. Last refreshed {{timestamp}}.</small></p>
  </td></tr>
</table>
```

Formal output envelope:

```json
{
  "payload": "<html|xml|markdown string>",
  "outputSurface": "email|confluence|chat",
  "tiers": {
    "top": { "releases": [{"release":"…","rag":"green|amber|red","landing":"…","citations":[…]}] , "group2Callout": {"movedOut": 3, "jiraUrl": "…"}, "group3Callout": {"longTermFunded": 8, "releases": ["…"], "jiraUrl": "…"} },
    "middle": { "teams": [{"team":"…","shipped":[…],"risks":[…],"citations":[…]}] },
    "bottom": { "standouts": […], "group2Standouts": […] }
  },
  "cited": [{"jql":"…","ts":"…","jiraUrl":"…","bucket":"group1|group2|group3"}],
  "provenance": {"tools":["productService.listActiveReleases","statusService.releaseRagByActive"…],"dataScope":"{{productIds}}:{{activeReleases}}:{{includeBuckets}}","timestamp":"…"},
  "verdict": "PASS|FAIL|FAIL_CLOSED"
}
```

Example Inputs:

```json
{
  "productIds": ["ndb"],
  "asOfDate": "2026-05-19",
  "sinceWeek": "2026-W20",
  "outputSurface": "email",
  "includeBuckets": ["group1", "group2", "group3"]
}
```

Top tier callout example when expanded: `Moved out: 3 (see Group 2) · Long-term funded: 8 across 3.1/3.2` — each number links to its bucket JQL via `jiraUrl`.

✓ Check: schema valid, example validates, no invented keys, product-agnostic wording.

### 7. Evaluator + Guardrails

### Evaluator

| Check | Method | Pass when |
|---|---|---|
| Schema valid | Validate payload + envelope | no extra/missing fields |
| 3 tiers present | Inspect HTML structure | top/middle/bottom h2 anchors present |
| Active-only top tier | Compare top tier releases to `productService.listActiveReleases` | exactly active set, no planning/shipped unless override |
| Product-agnostic | `check-product-agnostic` — grep skill prose + output for hardcoded literals | no literal product/project/feature-type strings |
| Group 2/3 callout when expanded | Inspect top tier when includeBuckets has group2/group3 | callout line present with counts and citations |
| Middle tier risks bucket-aware | When expanded, middle tier risks JQL contains payload filter | JQL ANDs 6-bucket union |
| Group 2 standouts subsection | When expanded and Group 2 has standouts | subsection present, not merged into main callouts |
| Citations on every claim | Every release row, team row, callout has jiraUrl | 100% cited |
| Last-refreshed footer | Inspect footer | timestamp present |
| Inline-CSS, ≤800px | Inspect HTML | width 800, no external assets |
| Verdict correct | Recompute | PASS/FAIL/FAIL_CLOSED correct |

**Verdict values:** `PASS` (3 tiers rendered, cited), `FAIL` (render error), `FAIL_CLOSED` (missing input, empty active set, tool error — includes `reason`).

### Guardrails

**Refuse (FAIL_CLOSED):**

- Missing/invalid Inputs per §6 schema.
- `productIds` unknown to `productService` — cite which product not found.
- Empty active releases for requested products — cite empty source.
- Request outside §4 Tools.
- Request to invent ticket key/count/date — never invent.
- Request to bypass productService with hardcoded literals — refuse.

**Budget:**

| Guardrail | Limit | On exceed |
|---|---|---|
| Max tool calls / run | 8 | FAIL_CLOSED `budget_exceeded` |
| Max fan-out (releases) | 3 concurrent | queue excess |
| Max wall-clock / run | 30s | abort, FAIL_CLOSED |
| Max output size | 200KB HTML |paginate or FAIL_CLOSED asking to narrow |
| Determinism | Same Inputs → same payload shape (timestamps vary) | bug — fix skill |

✓ Check: evaluator runnable; guardrails numeric + deterministic; no judgement in verdict.

## Cross-references

- `agent-pack/lighthouse/identity/specialists/tpm-specialist.md`
- `agent-pack/lighthouse/skills/confluence-width-cleanup/SKILL.md` (Confluence variant)
- `agent-pack/lighthouse/context/pages/email-sender.md`
- `DECISIONS.md` — D1, D6, D10, D13, D17, D36

## Delegation

Owner: `tpm-specialist`. Triggered by `ops-assistant` via `loadAgentPack('lighthouse')`.
