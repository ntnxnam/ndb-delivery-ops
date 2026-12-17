# Skill: companion-dup-remediation

*Owner:* `rm-specialist` via `companion-dup-specialist` | *ToolClass:* `read` → `draft` | *Area:* `release-setup` (any release)

## Purpose

Detect duplicate companion tickets for any version and draft “close as Duplicate” remediation — tile already surfaces dupes, this skill does cross-release sweeps.

## Inputs

- `version` (e.g. `NDB-2.12.1`, `NDB-2.13`, `NDB-3.0`) — if omitted, sweep all active releases from `releaseVersionsEmailConfig.json:releaseGateDates`.
- `projectKeys` default `companionTicketsConfig.json` projects `[LBDR, LEG, TECHPUBS, SDL]`.

## Procedure

1. For each `project`, run Loom `JiraConnector.searchAll(JQL: project={key} AND (labels in ("{version.toLowerCase()}-release-companion") OR fixVersion="{version}"))` — cite `cites: [jql: ... total=N]`.
2. Derive `dupes` per `buildDesiredTickets(version)` template: `exactMatches = issues.filter(summary exact)` → `count>1`.
3. Produce table: version | templateId | project | expected summary | dupes [keys+status+created] | keeper (oldest) | action.
4. If `hasDupes`, draft `transition` payload: `PUT /rest/api/2/issue/{dupeKey}` + `transitions: {id: Close, resolution: {name:"Duplicate"}, update: {issuelinks: [{add:{type:{name:"Duplicate"}, outwardIssue:{key:keeper}}}]}}` — **HITL**: return draft JSON, do not POST while D26 open.

## Tile contract

`companionTicketService.checkCompanionTickets` already returns `hasDupes, dupes, keeper, citedJql` for any release (not just 2.12.1). Client `CreateRelease.js` renders red `⚠ Dupe ×N` badge + keeper/other list + remediation line.

## Verification

Run `POST /api/jira/check-companion-tickets {version:"NDB-2.12.1"}` and assert `hasDupes` present; pasted `total=` from `labels OR summary~ OR fixVersion` is evidence for Code Review (see `lighthouse/rules/release-setup-verification.md`).
