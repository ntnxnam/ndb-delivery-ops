# Teams → JIRA project mapping

Authoritative mapping of NDB-Ops "teams" to their underlying JIRA project keys, boards, and base filters. Mirrors `ndb-status-sender/server/config/teamBoardConfig.json`.

## Active teams

| Team ID | Display name | JIRA project | Board | Project type | Base filter |
|---|---|---|---|---|---|
| `ndb` | NDB | ERA | 2888 | dedicated | `filter=NDB-All-Base-Filter and statusCategory!=Done` |
| `datalens` | DataLens | ENG | — | parent | `filter=DataLens-All-Base-Filter and statusCategory!=Done` |
| `ncm` | NCM | FEAT | — | parent | `filter=175938 and statusCategory!=Done` |

**Project type**:
- `dedicated` — the team owns its own JIRA project (e.g. NDB owns the ERA project). Release versions live in that project.
- `parent` — the team shares a parent project (e.g. DataLens lives inside the org-wide ENG project). Releases are identified by version pattern matching, not project membership.

## Version pattern matching (parent projects)

For parent-project teams, fix-version names are matched by regex:

| Team | Regex |
|---|---|
| `datalens` | `^DataLens.*` or `^DL.*` |
| `ncm` | `^NCM.*` or `^CALM.*` |

For `ndb` (dedicated), every version in the ERA project belongs to NDB by definition.

## Sprint base filter

A second filter, `sprintBaseFilter`, is used for sprint-report endpoints. Unlike the regular base filter, it includes resolved/closed issues (no `statusCategory!=Done` clause), because sprint reports must count what was completed in the sprint.

```javascript
// Example from teamBoardConfig.json:
{
  id: 'ndb',
  baseFilter: 'filter=NDB-All-Base-Filter and statusCategory!=Done',
  sprintBaseFilter: 'filter=NDB-All-Base-Filter',
}
```

## Sprint field

NDB boards use `customfield_10360` as the sprint field — not the standard `customfield_10020` / `customfield_10021`. Always import from the team config rather than hardcode.

## Story points field

`customfield_10002` (org-wide). Same across all three teams.

## Status names that matter

| Use | Status |
|---|---|
| "Completed" for velocity math | `Closed` |
| "Pending QA verification" | `Resolved` |

These are also in the team config (`completedStatusName`, `pendingQAStatusName`). If status names change in JIRA, edit the config; every tool reads from there.

## Default team

When a project doesn't specify a team, default to `ndb`. The user is primarily on the NDB team.

## Onboarding a new team

1. Add a row to `teamBoardConfig.json` in the project that needs it (usually `ndb-status-sender`).
2. Add the team here.
3. Make sure the team's base filter exists in JIRA before referencing it; tools will silently return empty results if the filter name is wrong.
