# API Contract — `/api/team-org` + `/api/teams-overview` + `/api/admin/team-org`

**Route file**: `server/routes/teamOrg.js`
**Services**: `server/services/teamOrgService.js` (directory only — not a JQL source), `server/utils/teamOrgConfig.js`
**Mounted at**: `/api`

> Leadership tree is a directory for My Work roles / follow-up escalation. It does not produce JQL. Team area/JQL scope comes solely from `team.baseFilter`.

---

### GET /api/teams-overview

**Purpose**: List teams without sensitive fields for any authenticated user, with per-team edit permission.

**Auth**: any authenticated user (`requireAuth` — `X-Username` required)

**Response shape**
```json
{ "success": true, "teams": [{ "id": "ndb", "name": "NDB", "projectKey": "ERA", "boardId": 2888, "sprintCalendar": {}, "canEdit": true }] }
```
Never returns `baseFilter`.

**Caching**
`teamBoardConfig.json` mtime-cached.

---

### GET /api/team-org?productId=

**Purpose**: Load org data for a product.

**Auth**: any authenticated user

**Request**: `productId` (string, required — team id of the product)

**Server flow**: `teamOrg.js` → `teamOrgService.getOrg` → reads `teamOrgConfig.json`

**Response shape**
```json
{
  "success": true,
  "org": {
    "productId": "ndb",
    "people": [
      {
        "id": "p1",
        "name": "Ramesh Velureunni",
        "title": "svp",
        "jiraHandle": "ramesh.velureunni",
        "email": "ramesh.velureunni@nutanix.com",
        "orgDl": "Team-Ramesh-Velureunni-Org",
        "responsibility": "VP Engineering - NDB",
        "ic": false
      }
    ],
    "charters": [],
    "links": [],
    "teamContacts": [],
    "updatedBy": "alice",
    "updatedAt": "2026-12-03T00:00:00.000Z"
  }
}
```

**Person fields**
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | Required, unique |
| `name` | string | Display name |
| `title` | string | One of: `svp`, `eng_leader`, `dev_leader`, `qa_leader`, `pm_leader`, `director`, `other` |
| `jiraHandle` | string | Required on save |
| `email` | string | Autofilled from JIRA |
| `orgDl` | string | Required on save unless `ic` |
| `responsibility` | string | Free text |
| `ic` | boolean | IC — skip Org DL; cannot be solid-link parent |

**Team contact roles**: `em`, `tpm`, `rm`, `qa_lead`, `feature_mgr`, `dev_leader`, `qa_leader`, `pm_leader`

**Error responses**
| HTTP code | When |
|-----------|------|
| 400 | `productId` missing |
| 404 | Org not found |

---

### GET /api/admin/team-org?productId=

**Purpose**: Super-admin read of org (same as above, admin-gated).

**Auth**: super-admin (`requireSuperAdmin`)

---

### PUT /api/admin/team-org?productId=

**Purpose**: Save org data for a product.

**Auth**: team-admin (`requireTeamAdmin` with `productId` as `teamId`)

**Request**: `productId` (query or body, required), body: `{ people, charters, links, teamContacts }`

**Server flow**: `teamOrg.js` → `teamOrgService.saveOrg` → validate (unique ids, titles/roles, jiraHandle/orgDl, IC-not-solid-parent, endpoints, cycle) → `saveTeamOrgConfig`

**Response shape**
```json
{ "success": true, "org": { "productId": "ndb", "people": [], "charters": [], "links": [], "teamContacts": [], "updatedBy": "alice", "updatedAt": "..." } }
```

**Error responses**
| HTTP code | When |
|-----------|------|
| 400 | Validation failure (cycle, missing jiraHandle/orgDl, IC solid parent, etc.) |
| 403 | Not team admin |
| 404 | Team not found |
