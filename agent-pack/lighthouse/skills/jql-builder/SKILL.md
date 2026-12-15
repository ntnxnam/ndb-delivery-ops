# JQL Builder Skill — Quality Loop / KPI JQL Hardening

> Audience: tpm, rm, architect | D1 product-agnostic, D40 PAT Bearer only

## Purpose
Single source of truth for all 6 Quality Loop heroes' JQL. Codifies clubbing, date boundaries, pagination, and product-agnostic invariants so `/release-quality` never regresses.

## Inputs
- teamId (e.g. ndb) — resolves via loadKpiConfigSync + getTeamBaseFilter
- period, value — resolved to PeriodWindow { start, end } via periodJql.ts / qualityLoopPeriod.js
- release (optional cohort) — verified against releaseVersionsEmailConfig.json GA dates
- JIRA connector searchCount / searchAll / GET /rest/api/2/search — D40 Bearer PAT

## Outputs
- Clubbed JQL strings for cfdCfiUnion (4->1), topUnion (2->1), oncallThUnion (2->1)
- Period-scoped JQL with dates top-level: (<clubbed>) AND created >= "PS" AND created <= "PE"
- Paginated safeSumField sum (CY 2026 200 not 500)
- jiraUrlForJql(jql) links

## Tools Allowlist
- JiraConnector.searchCount(jql) — maxResults=0
- JiraConnector.get('/rest/api/2/search', {params:{jql,fields,maxResults,startAt}}) — paginated sum
- loadKpiConfigSync, getKpisForTeam, getTeamBaseFilter
- periodJql helpers: wrapBase, jqlForPeriodCreated/Resolved/OpenAtEnd

## Guardrails
1. Always wrap ORs with outer parens before AND dates — wrapBase ensures (<union>) AND created >=
2. Club ORs where A OR NOT A = tautology — Top vs Non-Top share SF>=1 + TopCriteria vs NOT(TopCriteria)
3. Push created index first — clubbed base starts with SF>=1 then issuetype in (...)
4. Paginate safeSumField — page GET /search?maxResults=500&startAt until total
5. Never invent baseQuery — every filter from kpiConfig.baseQuery or teamConfig
