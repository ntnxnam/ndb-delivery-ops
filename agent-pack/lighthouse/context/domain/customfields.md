# NDB JIRA customfield reference

Source of truth for `customfield_NNNNN` → human name translations. Every NDB-Ops project should import these constants rather than hardcode the IDs.

This table aggregates two config files:

- `ndb-status-sender/server/config/jiraFieldsConfig.json` — most fields (dates, people, content, links, indicators)
- `ndb-status-sender/server/config/teamBoardConfig.json` — team-specific board fields (sprint, story points) that differ between NDB / DataLens / NCM

When new fields are added in JIRA, update the right config and this doc.

## Checkpoint dates (timeline-bearing)

| customfield ID | Human name | Type | Used for |
|---|---|---|---|
| `customfield_11067` | Code Complete Date | date | Timeline end for X-FEAT/Capability/Feature/Initiative |
| `customfield_11068` | Test Plan Date | date | Test readiness milestone |
| `customfield_13861` | FS/DS Done Date | date | Functional/design spec gate |
| `customfield_35863` | Commit Gate Ready Estimation Date | date | CG milestone for portfolio items |
| `customfield_35864` | Promotion Gate Ready Estimation Date | date | PG milestone for portfolio items |
| `customfield_45660` | Status Update Last Updated Date | date | When status was last edited |

## People fields

| customfield ID | Human name | Type | Notes |
|---|---|---|---|
| `customfield_10860` | QA Contact | user | Single user |
| `customfield_11065` | Test Lead | user | Single user |
| `customfield_11260` | PM Owner | user | Product manager |
| `customfield_11861` | GUI Lead | user | Single user |
| `customfield_11960` | Participants | user | Multi-user (stakeholders) |
| `customfield_15968` | UX Owner | user | Single user |
| `customfield_27764` | TPM Owner | user | Technical Program Manager |
| `customfield_51460` | Team Members | user array | Multi-user (team roster) |

## Content fields (rich text / ADF)

| customfield ID | Human name | Type | Notes |
|---|---|---|---|
| `customfield_23073` | Status Update | text (ADF) | Per-ticket status narrative |
| `customfield_38460` | Executive Status Update | text (ADF) | Exec-summary text; goes into VP reports |
| `customfield_42660` | Deferral Justification | textarea | Why a Bug/Improvement is deferred; shown on Deferral Workbench |

Status / exec-update fields can return either a plain string or an ADF JSON object. Use `adfToHtml()` from `emailFormatter.js` to render. Deferral Justification is a textarea (usually plain string).

## Link fields (URLs to external docs)

| customfield ID | Human name |
|---|---|
| `customfield_14463` | Link to Requirements |
| `customfield_14464` | Link to Design Doc |
| `customfield_14465` | Link to Test Plan |
| `customfield_31460` | TCMS Link |

## Indicator / select fields

| customfield ID | Human name | Values |
|---|---|---|
| `customfield_23560` | Risk Indicator | `Green - On Track`, `Amber - At Risk`, `Red - Off Track` |

## Relationship fields

| customfield ID | Human name | Notes |
|---|---|---|
| `customfield_20363` | Parent Link | Epic → parent Feature/Initiative |

## Agile fields (JIRA Software)

| customfield ID | Human name | Notes |
|---|---|---|
| `customfield_10020` | Sprint | Active sprint (string or object) |
| `customfield_10021` | Sprints | All sprints on multi-sprint boards |
| `customfield_10360` | Sprint Field ID | Custom sprint field used by NDB boards |
| `customfield_10002` | Story Points | Numeric estimate |

## Bulk-fetch field list

The complete field set used by `/api/jira/release-items` and similar endpoints, suitable for the `fields` parameter of a JIRA search:

```
key,summary,status,priority,assignee,issuetype,fixVersions,labels,
customfield_10360, customfield_10860, customfield_27764,
customfield_11067, customfield_13861, customfield_11068,
customfield_35863, customfield_35864,
customfield_14463, customfield_31460, customfield_14464, customfield_14465,
customfield_23073, customfield_45660,
customfield_23560, customfield_38460
```

## How to use this in code

**Don't** write `customfield_11067` inline anywhere outside `server/config/jiraFieldsConfig.json` (server) or `client/src/utils/jiraFields.js` (client). Both files export named constants. Import and use:

```javascript
// server
const { fields } = require('./config/jiraFieldsConfig.json');
const codeCompleteId = fields.checkpointDates.codeComplete.id;

// client
import { JIRA_FIELDS } from '../utils/jiraFields';
const value = issue.fields[JIRA_FIELDS.CODE_COMPLETE];
```

When you spot inline `customfield_NNNNN` strings (and the linter doesn't catch them), fix them as a small refactor.
