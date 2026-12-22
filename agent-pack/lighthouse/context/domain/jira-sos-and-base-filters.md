# JIRA SoS and Base Filters + Team Setup Contract (2026-12-15)

> **Standard:** Every team has two saved-filter slots — `baseFilter` (all work) and `sosBaseFilter` (SoS roll-up subset). Both use the same `filter = "Team-All-SoS"` / `filter = "Team-All-Base-Filter"` shape so the same weekly service covers any team. Team setup **must** capture all three SoS prerequisites.

## Team Setup Contract (new 2026-12-15)

During team creation/edit, 3 fields are **required** (enforced in `teamAdminService.js:assertValidTeam` + `TeamForm.js`):

1. **Main Scrum Board number** — team provides, e.g. NDB `boardId: 2888` (numeric, Jira Agile board). Stored as `team.boardId`.
2. **SoS Filter** — we provide/capture, e.g. `filter = "NDB-All-SoS"` — quoted, case-sensitive (JIRA saved-filter name). Stored as `team.sosBaseFilter`. Validation: `^filter\s*=\s*".+"$`.
3. **Main Confluence Base PageId** — we provide, numeric pageId where weekly status base pages are created, e.g. `577849390`. Stored as `team.confluenceWeeklyBasePageId`. Validation: `^\d+$`.

`ProductConfig` now has `sosBaseFilter?: string` + `confluenceWeeklyBasePageId?: string` with resolvers `productService.getSosBaseFilter(productId)` + `getConfluenceWeeklyBasePageId(productId)` (throw if missing — never silent fallback).

## NDB canon (Dec 2026 verified)

- **Portfolio:** `filter = "NDB-All-Base-Filter"` → 189 Features (all open), broader backlog.
- **SoS:** `filter = "NDB-All-SoS"` → 25 Features (all open), 482 total SoS issues, 22 updated in last 1 week, 17 with Status Update in window. Canonical SoS report uses this.
- **Saved-filter name is case-sensitive:** `NDB-All-SoS` ≠ `ndb-all-sos` (lowercase returns `does not exist for field 'filter'`).
- **Confluence base:** NDB `confluenceWeeklyBasePageId: "577849390"` (weekly child pages created under it).

## Config

- `teamBoardConfig.json: teams[].baseFilter` + `teams[].sosBaseFilter` (`filter = "NDB-All-SoS"` quoted) + `teams[].confluenceWeeklyBasePageId` (numeric pageId).
- `productService.getSosBaseFilter(teamId)` / `getConfluenceWeeklyBasePageId(teamId)` — required at runtime for SoS weekly; throw with setup hint if missing.
- `shared/src/services/sosWeeklyService.ts` → `buildSosJql({filter})` builds the 3 JQLs (all / updated / cf[45660]).
- `teamAdminService.js:pickManagedFields` + `assertValidTeam` enforces all three; `TeamForm.js` shows required fields with case hint (`NDB-All-SoS` not `ndb-all-sos`).

## Field IDs for VP table

`customfield_23073` Status Update, `45660` Status Update Date, `23560` Risk Indicator, `47780` Risk Assessment, `55664` Path to Green, `11067` Code Complete, `35863` Commit Gate, `35864` Promotion Gate, `38460` Executive Status Update — via `mcp/shared/config/jiraFieldsConfig.json`.

## Related

- `agent-pack/lighthouse/skills/sos-weekly-status/SKILL.md`
- `shared/src/services/sosWeeklyService.ts`
- `mcp/shared/tools/sosWeeklyStatus.ts`
