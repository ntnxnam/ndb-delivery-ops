---
name: tpm-phase-fetch
description: Fetch every KPI tagged lifecyclePhase execution, release, postRelease, or overall for the caller's scope. Use for TPM execution health, release-time readiness, post-release KPIs, overall SLA/CVE/deferral health, or a scheduled phase tick. Public IDs tpm-execution, tpm-at-release, tpm-post-release, and tpm-overall resolve here as aliases.
audience: tpm, portfolio_mgr, rm, director
---

# TPM Phase Fetch — Generic Lifecycle-Phase KPI Fetch

One SOP for all four TPM phase fetches. The public skill IDs remain valid
aliases so schedules, routes, and saved configurations do not break.

## When to Use This Skill

- `tpm-execution` — P0/P1/E-W/open dev-test work (`lifecyclePhase=execution`)
- `tpm-at-release` — regression, system test, open verification (`lifecyclePhase=release`)
- `tpm-post-release` — CFDs, CFIs, Oncalls (`lifecyclePhase=postRelease`)
- `tpm-overall` — SLA, CVE, deferral (`lifecyclePhase=overall`)
- `tpm-report` fans out to one or more phases for my-focus, release, digest, or rollup
- A scheduled TPM phase tick fires

Do not use for release-gate date mutation (`release-gate-ops`), full dataset
sync (`release-dataset-sync`), or report composition (`tpm-report`).

## Quick Start

```ts
Input: {
  phase: 'execution' | 'release' | 'postRelease' | 'overall',
  scope: TpmScope,          // me | release | team | org
  jqlExtra?: string | null, // optional extra JQL AND-ed to each KPI
}
Output: TpmFetchResult      // totals, kpiBreakdown, cited JQLs + timestamps, links
```

Resolve the phase to its service entry point and contract:

| Public alias | `lifecyclePhase` | Service entry point | Phase contract |
|---|---|---|---|
| `tpm-execution` | `execution` | `fetchExecutionKpis` / `fetchKpisForPhase` | `tpm-contracts/contracts/tpm-execution.json` |
| `tpm-at-release` | `release` | `fetchAtRelease` | `tpm-contracts/contracts/tpm-at-release.json` |
| `tpm-post-release` | `postRelease` | `fetchPostReleaseKpis` / `fetchPhaseKpis` | `tpm-contracts/contracts/tpm-post-release.json` |
| `tpm-overall` | `overall` | `getOverallKpis` / `fetchKpisForPhase` | `tpm-contracts/contracts/tpm-overall.json` |

## Core Rules

1. **Generic by phase tag.** Load `kpiConfig.json`, filter
   `kpi.lifecyclePhase === phase`, and execute each KPI through the canonical
   `tpmKpiService` / `tpmFetch` path. Never enumerate KPI names in logic.
2. **Product-agnostic.** `teamId`, `releaseVersion`, `orgId`, project keys, and
   label prefixes come from scope/config. No hard-coded `project = ERA` or
   `NDB-*` literals in service code.
3. **Scope correctly.**
   - `release`: use `releaseBaseFilter` (`filter=<version>-All` or the column
     override) for release-scoped KPIs; otherwise use the team base filter.
   - `team`: `(teamBaseFilter) AND (kpiBaseQuery)`.
   - `me`: team scope plus `assignee = "<principal>"`.
   - `org`: fan out across `teamIds` and merge results.
4. **Cite every number.** Each KPI result carries `jql`, timestamp, and a JIRA
   verification URL. `links.combinedJql` and `links.jiraSearchUrl` must
   reproduce the displayed count.
5. **JIRA via the connector.** Use `jiraConnector` with Bearer PAT only. No
   ad-hoc axios, Basic auth, or Cloud token.
6. **Read-only.** Phase fetches never mutate JIRA, Confluence, or schedules.
   Only `tpm-report` owns the optional email path.
7. **Partial success.** A failed KPI JQL returns an error on that entry while
   other KPIs still return. An empty phase returns zero totals plus a warning,
   not a fabricated count.
8. **Order preserved.** Results follow the `kpiConfig` `order` field.

## Output Format

```ts
{
  skill: 'tpm-execution' | 'tpm-at-release' | 'tpm-post-release' | 'tpm-overall',
  scope: TpmScope,
  totals: { total: number, open: number, done: number },
  kpiBreakdown: [{ kpiId, kpiName, total, open, done, jql, jiraUrl, capturedAt }],
  links: { combinedJql: string, jiraSearchUrl: string },
  cited: [{ jql: string, ts: string }],
  warnings?: string[],
}
```

Render each KPI with its JQL proof and timestamp. Empty phases render an
explicit "no KPIs tagged <phase>" message with the warning.

## Service Entry Points

```ts
// Generic (preferred when adding a new phase or KPI)
import { fetchKpisForPhase } from '@portfolio-delivery-ops/shared/services/tpmKpiService';

// Phase wrappers retained for existing consumers
import { fetchExecutionKpis } from '@portfolio-delivery-ops/shared/services/tpmExecutionService';
import { fetchAtRelease } from '@portfolio-delivery-ops/shared/services';
import { fetchPostReleaseKpis } from '@portfolio-delivery-ops/shared/services/tpmFetchService';
// Overall also has apps/delivery-ops/server/services/tpmOverallService.js
```

Contracts:

- `agent-pack/lighthouse/skills/tpm-contracts/contracts/tpmFetchResult.json`
- `agent-pack/lighthouse/skills/tpm-contracts/contracts/tpmScope.json`
- Phase-specific contracts listed in the Quick Start table

## Quality Validation

- [ ] No hard-coded KPI names or product strings in the fetch logic
- [ ] `lifecyclePhase` is the only phase selector; new tagged KPIs appear without code change
- [ ] Every total has `jql + ts` and a JIRA verification URL
- [ ] Live `searchCount` matches the displayed count (or is within the documented tolerance)
- [ ] `release` scope uses the release base filter where required
- [ ] Empty phase and per-KPI failure paths are tested
- [ ] `npm run build` in `shared/` and relevant TPM service tests pass

## Delegation

Owner: `tpm-specialist`. Triggered by `ops-assistant` via
`loadAgentPack('lighthouse')` and by `tpm-report` fan-out. The four public
phase IDs resolve to this skill through manifest aliases; schedule and route
code may continue to use those IDs.
