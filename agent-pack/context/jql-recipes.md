# JQL recipes for NDB-Ops

Copy-pasteable JQL patterns for the queries that show up over and over. Use these instead of hand-writing JQL each time — they encode the conventions documented in [glossary.md](glossary.md) and [customfields.md](customfields.md).

## Conventions

- All queries target `https://jira.nutanix.com` server API v2 (not v3).
- Filter names like `NDB-All-Base-Filter` are server-side JIRA filters; they resolve when JIRA accepts `filter=Name`.
- Quote any version with a dot: `fixVersion = "NDB-2.11"`.
- Field references in JQL use the human name when it exists (e.g. `priority`, `assignee`) and the customfield ID for the rest (e.g. `cf[23560]` or `"Risk Indicator"`).

## 1. All open work for a release

```jql
filter = "NDB-2.11-All" AND statusCategory != Done
```

Use the team base filter, not just a `fixVersion =` clause — the base filter handles parent/child project nuances.

## 2. Portfolio items only (the 5 date-bearing issue types)

```jql
filter = "NDB-2.11-All" AND issuetype in (Feature, Initiative, Epic, "X-FEAT", Capability)
```

Use this for VP and Manager reports — these are the items with checkpoint dates.

## 3. Work items only (the things engineers track in sprints)

```jql
filter = "NDB-2.11-All" AND issuetype in (Story, Task, Bug, Sub-task)
```

Use this for sprint velocity and per-engineer drill-down.

## 4. Open P0 / blocker bugs for a release

```jql
filter = "NDB-2.11-All" AND statusCategory != Done AND priority = "P0 - Blocker"
```

This count goes in every VP exec summary. See `/api/jira/p0-bugs` endpoint in `ndb-status-sender`.

## 5. Tickets in the active sprint for a team

```jql
sprint in openSprints() AND filter = "NDB-All-Base-Filter"
```

For "closed" sprints (sprint analysis): replace `openSprints()` with `closedSprints()` or a specific sprint ID.

## 6. Closed (completed) tickets after Code Complete (used for velocity analysis)

```jql
filter = "NDB-2.11-All" AND statusCategory = Done AND resolutiondate >= "2026-02-27"
```

Replace the date with the release's CC date. See [releases.md](releases.md) for the canonical dates.

## 7. Risk-tagged items for exec summary

Risk Indicator is `customfield_23560`:

```jql
filter = "NDB-2.11-All" AND "Risk Indicator" in ("Amber - At Risk", "Red - Off Track")
```

## 8. Tickets assigned to a specific engineer

```jql
assignee = "username" AND fixVersion = "NDB-2.11" AND statusCategory != Done
```

Use lowercase `username` (no `@nutanix.com`). The user-service helpers (`extractAssigneeName`, `normalizeToUsername`) handle the normalization.

## 9. Find all child tickets of a parent X-FEAT or Capability

The parent-link field is `customfield_20363`:

```jql
"Parent Link" = "FEAT-12345"
```

For deeper hierarchy (Feature → Epic → Story), follow links recursively or use the comprehensive fetch pattern in the `fetch-project-tickets` skill.

## 10. Tickets that changed risk indicator in the last N days

Risk changes drive VP attention. The history JIRA changelog has the risk indicator transitions:

```jql
filter = "NDB-2.11-All" AND issueFunction in fieldChanged("Risk Indicator", -7d)
```

Note: `issueFunction` requires the JIRA ScriptRunner plugin; not all Nutanix instances enable it. Fallback is to fetch changelogs per ticket via the changelog API and filter client-side (see `fetchAllChangelogHistories` in `server/utils/changelogPagination.js`).

## 11. Tickets where Code Complete date already passed and status is still open

For the "missed CC" risk view:

```jql
filter = "NDB-2.11-All" AND statusCategory != Done AND "Code Complete Date" < now()
```

## 12. All sprints for the NDB board

This is a REST call, not pure JQL — needed for sprint analysis tools:

```
GET /rest/agile/1.0/board/2888/sprint?state=closed,active&maxResults=50
```

Board ID 2888 = NDB team (see [teams.md](teams.md)).

## Pagination & performance

- JIRA caps `maxResults` at 100 per page. For >100 results, paginate via `startAt`.
- For the bulk fetches NDB-Ops does, the `runSearchByJql` helper in `server/utils/jiraSearchByJql.js` already paginates correctly — use it instead of writing your own loop.
- Avoid running 10+ separate queries when one with `OR` would do; JIRA rate-limits aggressive clients.

## What NOT to do

- Don't query `project = ERA AND fixVersion = "NDB-2.11"` directly — it bypasses the team's base filter and may include items that shouldn't be in the release count.
- Don't combine portfolio and work items in a velocity query — they have different date semantics (see `nutanix-jira-date-hierarchy.mdc`).
- Don't show JQL strings to VP audiences (see [audience.md](audience.md)). Managers and Engineers are fine.
