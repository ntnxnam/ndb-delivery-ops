---
name: sos-weekly-status
description: Generates the SoS (System-of-Systems) weekly status report for a VP audience from any team SoS or base saved filter — last 1 week window, full coverage including Features not updated in the window, using Status Update, RAG and gate dates. Use when a TPM asks for a weekly SoS status, VP status report or Team-SOS roll-up.
audience: vp, director, portfolio_mgr, tpm
---

## When to Use This Skill

- TPM asks for "weekly status for NDB" / "VP status report" / "SoS weekly" / "Team-SOS weekly"
- Audience is **VP** (or Director) and time window is **last 1 week**
- Source filter is any team SoS or base filter — canonical examples:
  - `filter = "NDB-All-SoS"` (SoS roll-up, 25 Features as-of Dec 2026)
  - `filter = "NDB-All-Base-Filter"` (full portfolio, 189 Features)
  - Other teams: `filter = "PrismInfra-All-SoS"` etc. — same standard

> **Filter case matters:** JIRA saved-filter name is case-sensitive. Lowercase `filter="ndb-sos-all"` 400s with `does not exist for field 'filter'`; canonical is `NDB-All-SoS`. The skill preserves case verbatim so JIRA returns the correct scope (25 vs 0).

## Quick Start

```
Input: {
  filter: 'filter = "NDB-All-SoS"', // or any Team-SOS / Team-All-Base-Filter; exact JIRA saved-filter name
  audience: 'vp',                    // vp shaping: table with gate deltas, not 3-tier email
  asOfDate: '2026-12-15',            // today (Tue) — for daysToCC/CG math
  window: 'rolling -7d',             // 08–15 Dec for as-of 15 Dec
  outputSurface: 'chat' | 'email' | 'confluence'
}

Output: Markdown table (chat) or inline-CSS HTML (email) with:
  Key | Summary | Risk assessed using AI (VP) — cited
  25 rows for NDB SoS as-of Dec 2026, 22 updated / 17 Status Updates in window counted, every Feature cited, none dropped
```

Procedure:
1. Resolve scope live from JIRA Data Center (PAT Bearer, `jiraConnector` D40):
   ```jql
   filter = "NDB-All-SoS" AND issuetype = Feature
   filter = "NDB-All-SoS" AND issuetype = Feature AND updated >= -7d
   filter = "NDB-All-SoS" AND issuetype = Feature AND cf[45660] >= -7d
   // customfield_45660 = Status Update Date companion to 23073
   ```
   As-of 15 Dec 2026 (verified `GET /rest/api/2/search`): **482** total SoS issues, **25** Features (all open), **22** updated in window, **17** with Status Update in window. Other filters follow same 3-JQL standard.
2. Fetch per-Feature fields via `shared/src/services/sosWeeklyService.ts` → `SOS_FIELDS`:
   - `summary`, `status`, `priority`, `assignee`, `fixVersions`, `updated`
   - `customfield_23073` Status Update (20-point template)
   - `customfield_45660` Status Update Date
   - `customfield_23560` Risk Indicator (Red / Yellow / Green)
   - `customfield_47780` Risk Assessment
   - `customfield_55664` Path to Green
   - `customfield_11067` Code Complete Date
   - `customfield_35863` Commit Gate est.
   - `customfield_35864` Promotion Gate est.
   - `customfield_38460` Executive Status Update (fallback only)
3. Synthesize **Risk assessed using AI** — 1–2 sentences, VP-tone, never overwriting team's RAG chip (D15):
   - Lead with team's RAG verbatim; AI verdict prefix: `🔴 AI concurs Red` / `🟡 concurs Yellow` / `🟢 Green credible` / `🟠 Green→Amber` (when CC overdue but status still Execute Commit and CG imminent) / `⚪ RAG not set` / `⚪ Backlog`
   - Cite this week's `Status Update` snippet (08–15 Dec) if `inWindow`, else flag `stale` + last date
   - Flag missing `Risk Assessment` / `Path to Green` when RAG is Yellow/Red
   - Compute `daysToCC / daysToCG / daysToPG` vs `asOfDate`; surface overdue vs imminent
   - Gate hygiene: `Code Complete *not set*` + `Commit/Promotion Gate *not set*` are explicit risks
4. Full-coverage rule: **list all Features in the filter**, not just the in-window subset. Flag stale as `Touched in window but no Status Update` or `No JIRA touch in window — carried over to not miss any project` (Dec 2026 SoS: `FEAT-20541, 19657, 19651, 18983, 11355` + backlog `FEAT-20539, 20236, 20207`). Satisfies "Do not miss any project" while honoring "last 1 week."
5. Cite every claim (D10): JQL scope links + per-row `[KEY](https://jira.nutanix.com/browse/KEY)` + field IDs in header. Declare `audience: vp`.
6. Render: `Key | Summary | Risk assessed using AI` — gate dates live inside the risk cell as `CC · CG · PG`.

## Core Rules

1. **Filter-generic standard.** Don't hardcode `NDB-All-SoS` in service code. Accept any `filter = "Team-All-SoS"` or `Team-All-Base-Filter` via `productService.getProduct(teamId).sosBaseFilter || baseFilter` or explicit param. Only the skill's *default* is `NDB-All-SoS`.
2. **Filter case is JIRA truth.** Preserve caller's case verbatim — `NDB-All-SoS` vs `ndb-all-sos` are different saved filters. See LEARNINGS 2026-12-15.
3. **Full coverage.** `statusCategory != Done` is implicit in SoS (all 25 open as-of Dec 2026) but keep clause for forward-compat. Never drop to only `updated >= -7d`.
4. **Citation on every claim.** Scope = 3 JQL links (all / updated / Status Updates). Row = linked JIRA key + field IDs.
5. **Status Update is the narrative.** 20-point template holds Jenkins/HW/scope-creep substance. Show 150–220 char snippet for fresh rows.
6. **Gates are the commitment.** Use `Code Complete (11067)`, `Commit Gate (35863)`, `Promotion Gate (35864)` — not `duedate`.

## Service Contract

```ts
// shared/src/services/sosWeeklyService.ts — single SoT (D41)
import { buildSosJql, SOS_FIELDS, SosWeeklyService } from '@portfolio-delivery-ops/shared';

const jqls = buildSosJql({ filter: 'filter = "NDB-All-SoS"' });
// jqls.allFeatures → filter = "NDB-All-SoS" AND issuetype = Feature
// jqls.updatedInWindow → ... AND updated >= -7d
// jqls.statusUpdatesInWindow → ... AND cf[45660] >= -7d

const svc = new SosWeeklyService({ jira, products });
const filter = svc.resolveFilter('ndb'); // sosBaseFilter → baseFilter fallback
const features = await svc.fetchAllFeatures(filter); // searchAll(jql, SOS_FIELDS)
```

MCP wiring: `mcp/shared/tools/sosWeeklyStatus.ts` → `registerSosWeeklyStatus` (shared, D44) re-exported by both `mcp/lighthouse` and `mcp/loom` without forking.

## Output Format

```markdown
# NDB SoS Weekly Status — VP lens
**Audience: VP** · **Filter:** `filter = "NDB-All-SoS"` · **Window:** 08–15 Dec 2026 · **As of:** 2026-12-15

> **Coverage:** `filter = "NDB-All-SoS"` → 25 Features, 22 updated, 17 with Status Update in window. All 25 listed.

- **JQL sources:** [all 25](...) · [22 updated](...) · [17 Status Updates](...)

| Key | Summary | Risk assessed using AI (VP) — cited |
|---|---|---|
| [FEAT-19749](https://jira.nutanix.com/browse/FEAT-19749) | DB on containers … | 🟠 Green→Amber — CC 08/12 (7d past) still Execute Commit, CG 15/12 (0d) "Awaiting new CG Date" … [source: FEAT-19749](…) |
```

## Quality Validation

- [ ] JQL uses caller's exact filter string (`filter = "NDB-All-SoS"` etc.) and `issuetype = Feature`
- [ ] Counts match live JIRA: 25 total / 22 updated / 17 Status Updates (or current as-of for other filters)
- [ ] All Features in filter present — stale flagged, not dropped
- [ ] Each row cites `Risk Indicator (23560)` + `Risk Assessment (47780)` + `Path to Green (55664)` + `Status Update (23073) @ 45660` + `CC (11067)` + `CG (35863)` + `PG (35864)`
- [ ] `audience: vp` declared; `last 1 week` window with rolling dates
- [ ] AI verdict never overwrites team's RAG

## Cross-references

- `shared/src/services/sosWeeklyService.ts` — domain service (SoT D41)
- `mcp/shared/tools/sosWeeklyStatus.ts` — MCP tool (shared D44)
- `apps/delivery-ops/server/config/teamBoardConfig.json` — `teams[].sosBaseFilter` / `baseFilter`
- `mcp/shared/config/jiraFieldsConfig.json` — field IDs 23073/45660/23560/47780/55664/11067/35863/35864/38460
- `DECISIONS.md` — D1 product-agnostic, D3 connectors, D10 citation-first, D11 pages-fetch-live
