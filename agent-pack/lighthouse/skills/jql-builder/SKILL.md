---
name: jql-builder
description: Builds and hardens the Quality Loop and KPI JQL behind /release-quality — clubs OR unions, keeps period date boundaries top-level, paginates field sums, and derives every filter from kpiConfig or team config. Use when adding or changing a Quality Loop hero query, debugging a wrong count on /release-quality, or reviewing period-scoped KPI JQL.
audience: tpm, rm, architect
---

# JQL Builder Skill — Quality Loop / KPI JQL Hardening

> Audience: tpm, rm, architect | D1 product-agnostic, D40 PAT Bearer only

## Purpose
Single source of truth for all 6 Quality Loop heroes' JQL. Codifies clubbing, date boundaries, pagination, and product-agnostic invariants so `/release-quality` never regresses.

## When to Use This Skill

- A Quality Loop hero count on `/release-quality` looks wrong for a period (month, quarter, year, overall).
- Adding or editing a union base in `apps/delivery-ops/server/services/qualityLoopShared.js` (`buildCfdCfiUnionBase`, `buildTopUnionBase`, `getOncallThUnionBase`).
- Adding a period builder in `shared/src/services/periodJql.ts` or its CJS shim `apps/delivery-ops/server/utils/qualityLoopPeriod.js`.
- Not for the plaintext-to-JQL page at `/tpm/jql-builder` (`/api/jql-builder/preview`); that is a separate surface.

## Quick Start

1. Resolve the team base: `buildCfdCfiUnionBase(teamId)` / `buildTopUnionBase(teamId)` / `getOncallThUnionBase(teamId)` from `qualityLoopShared.js`.
2. Resolve the window: `resolvePeriodWindow(period, value, asOf?)` from `periodJql.ts` returns `PeriodWindow { period, value, start, end, label }`.
3. Scope it: `jqlForPeriodCreated(base, win)`, `jqlForPeriodResolved(base, win)` or `jqlForPeriodOpenAtEnd(base, win)`; each wraps the base via `wrapBase`.
4. Count with `safeCount(jira, jql)`; sum a field with `safeSumField(jira, jql, fieldId)`; link with `jiraUrlForJql(jql)`.

## Inputs
- teamId (e.g. ndb) — resolves via loadKpiConfigSync + getTeamBaseFilter
- period, value — resolved to PeriodWindow { start, end } via periodJql.ts / qualityLoopPeriod.js
- release (optional cohort) — verified against releaseVersionsEmailConfig.json GA dates
- JIRA connector searchCount / searchAll / GET /rest/api/2/search — D40 Bearer PAT

## Output Format
- Clubbed JQL strings for cfdCfiUnion (4->1), topUnion (2->1), oncallThUnion (2->1)
- Period-scoped JQL with dates top-level: (<clubbed>) AND created >= "PS" AND created <= "PE"
- Paginated safeSumField sum (CY 2026 200 not 500)
- jiraUrlForJql(jql) links

## Tools Allowlist
- JiraConnector.searchCount(jql) — maxResults=0
- JiraConnector.get('/rest/api/2/search', {params:{jql,fields,maxResults,startAt}}) — paginated sum
- loadKpiConfigSync, getKpisForTeam, getTeamBaseFilter
- periodJql helpers: wrapBase, jqlForPeriodCreated/Resolved/OpenAtEnd

## Core Rules
1. Always wrap ORs with outer parens before AND dates — wrapBase ensures (<union>) AND created >=
2. Club ORs where A OR NOT A = tautology — Top vs Non-Top share SF>=1 + TopCriteria vs NOT(TopCriteria)
3. Push created index first — clubbed base starts with SF>=1 then issuetype in (...)
4. Paginate safeSumField — page GET /search?maxResults=500&startAt until total
5. Never invent baseQuery — every filter from kpiConfig.baseQuery or teamConfig

## Quality Validation

- [ ] Every period JQL has the base in outer parens before the first `AND created` / `AND resolutiondate` clause.
- [ ] Clubbed bases fall back to the original OR join when the tautology check fails; no clause text is synthesised.
- [ ] `safeSumField` totals match the JIRA `total` across pages, not the first page only.
- [ ] Each hero number carries its JQL and `jiraUrlForJql` link (D10).
- [ ] `npx jest __tests__/qualityLoop.unit.test.js` passes in `apps/delivery-ops/server`.
