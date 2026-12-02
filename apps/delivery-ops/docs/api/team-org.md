# API Contract — `/api/team-org` + `/api/teams-overview` + `/api/admin/team-org`

**Route file**: `server/routes/teamOrg.js`
**Services**: `server/services/teamOrgService.js`, `server/utils/teamOrgConfig.js`
**Mounted at**: `/api`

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
{ "success": true, "org": { "productId": "ndb", "people": [], "charters": [], "links": [], "teamContacts": [], "updatedBy": "alice", "updatedAt": "2026-12-03T00:00:00.000Z" } }
```

**Error responses**
| HTTP code | When |
|-----------|------|
| 400 | `productId` missing |
| 404 | Org not found |

---

### GET /api/team-org/rollup?productId=&nodeId=

**Purpose**: Build a rollup JQL for a node by OR-ing base filters of solid descendants + dotted+included teams.

**Auth**: any authenticated user

**Request**: `productId` (string, required), `nodeId` (string, required — person/charter/team id)

**Server flow**: `teamOrg.js` → `teamOrgService.buildRollup` → DFS solid links, collect dotted+includeInRollup, dedupe, wrap filters

**Response shape**
```json
{ "success": true, "jql": "((project = A) OR (project = B))", "solidTeamIds": ["t1"], "dottedTeamIds": [] }
```

---

### GET /api/admin/team-org?productId=

**Purpose**: Super-admin read of org (same as above, admin-gated).

**Auth**: super-admin (`requireSuperAdmin`)

---

### PUT /api/admin/team-org?productId=

**Purpose**: Save org data for a product.

**Auth**: team-admin (`requireTeamAdmin` with `productId` as `teamId`)

**Request**: `productId` (query or body, required), body: `{ people, charters, links, teamContacts }`

**Server flow**: `teamOrg.js` → `teamOrgService.saveOrg` → validate (unique ids, endpoints, cycle, includeInRollup) → `saveTeamOrgConfig`

**Response shape**
```json
{ "success": true, "org": { "productId": "ndb", "people": [], "charters": [], "links": [], "teamContacts": [], "updatedBy": "alice", "updatedAt": "..." } }
```

**Error responses**
| HTTP code | When |
|-----------|------|
| 400 | Validation failure (cycle, includeInRollup without dotted, etc.) |
| 403 | Not team admin |
| 404 | Team not found |
