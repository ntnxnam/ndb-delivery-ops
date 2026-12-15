# Team Management — Data Layer

**Route**: `/team-management`
**Server routes**: `server/routes/admin.js`, `server/routes/teamOrg.js`
**Config files**: `teamBoardConfig.json`, `allowedUsers.json` (`productAdminUsers`), `teamOrgConfig.json`
**Services**: `teamAdminService`, `teamFilterNormalizeService`, `teamOrgService`, `teamInspectService`, `personLookupService`, `componentCoverageService`

---

## API Calls

| # | Endpoint | Purpose |
|---|----------|---------|
| 1 | `GET /api/admin/teams` (super admin) | List teams with sprintScope, kpiCount |
| 2 | `GET /api/teams-overview` (any auth) | List teams without baseFilter + canEdit flag |
| 3 | `POST /api/admin/inspect-base-filter` (team admin + JIRA token) | Detect project/board/calendar/components |
| 4 | `POST /api/admin/project-scope` (team admin) | Reload versions/boards for a different project |
| 5 | `POST /api/admin/board-calendar` (team admin) | Calendar for a chosen board |
| 6 | `POST /api/admin/normalize-base-filter` (team admin + JIRA token) | Rewrite Primary Component clauses to component |
| 7 | `POST /api/admin/teams` (super admin) | Create team |
| 8 | `PUT /api/admin/teams/:teamId` (team admin) | Update team |
| 9 | `POST /api/admin/test-team-config` (team admin + JIRA token) | Live JIRA check |
| 10 | `GET /api/admin/product-admins` (super admin) | List product admins |
| 11 | `PUT /api/admin/product-admins` (super admin) | Set product admins for a team |
| 12 | `GET /api/team-org?productId=` (any auth) | Load org |
| 13 | `PUT /api/admin/team-org?productId=` (team admin) | Save org |
| 14 | `GET /api/team-org/rollup?productId=&nodeId=` (any auth) | Build rollup JQL |
| 15 | `POST /api/admin/resolve-person` (team admin + JIRA token) | Autofill name/email/Org DL from JIRA handle |
| 16 | `POST /api/admin/component-coverage` (team admin + JIRA token) | Warn-only companion component presence grid |

---

## Server Flow

```
normalize-base-filter: admin.js -> teamFilterNormalizeService.normalizeBaseFilter -> jira.searchCount (up to 3 attempts) -> parseInvalidPrimaryComponentNames / rewritePrimaryComponentClauses
team-org save: teamOrg.js -> teamOrgService.saveOrg -> validate (unique ids, jiraHandle/orgDl, IC-not-solid-parent, link endpoints, cycle) -> saveTeamOrgConfig
resolve-person: admin.js -> personLookupService.resolvePerson -> JIRA user + groups (+ groups/picker)
component-coverage: admin.js -> componentCoverageService -> team.companionComponentProjects -> listProjectComponents per project
teams-overview: teamOrg.js -> loadTeamBoardConfig -> checkTeamManagementAdmin per team (no baseFilter in response)
```

---

## Data Shapes

**teamOrgConfig.json**: `{ _schema_version, orgs: [{ productId, people[], charters[], links[], teamContacts[], updatedBy, updatedAt }] }`
**Person**: `{ id, name, title, jiraHandle, email, orgDl, responsibility, ic }`
**Link**: `{ id, parentType, parentId, childType, childId, dotted }` (display-only; not used in JQL)
**teamBoardConfig team**: includes `companionComponentProjects: string[]` (separate from retro `companionDisciplines`)

---

## Caching

- `teamBoardConfig.json` mtime-cached; writes invalidate.
- `allowedUsers.json` re-read on every `getConfig()` (no cache).
- No JIRA caching on admin endpoints.

---

## Error Handling

| Scenario | Code | Client |
|----------|------|--------|
| Not team admin | 403 | Show "Team admin access required" |
| Solid cycle | 400 | Show cycle path |
| includeInRollup without dotted | 400 | Inline error |
| Saved filter with bad Primary Component | 200 (savedFilter:true) | Show notice, don't modify |
