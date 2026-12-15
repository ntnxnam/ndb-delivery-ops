# JIRA SoS and Base Filters (Team Standard)

> **Standard:** Every team has two saved-filter slots — `baseFilter` (all work) and `sosBaseFilter` (SoS roll-up subset). Both use the same `filter = "Team-All-SoS"` / `filter = "Team-All-Base-Filter"` shape so the same weekly service covers any team.

## NDB canon (Dec 2026 verified)

- **Portfolio:** `filter = "NDB-All-Base-Filter"` → 189 Features (all open), broader backlog.
- **SoS:** `filter = "NDB-All-SoS"` → 25 Features (all open), 482 total SoS issues, 22 updated in last 1 week, 17 with Status Update in window. Canonical SoS report uses this.
- **Saved-filter name is case-sensitive:** `NDB-All-SoS` ≠ `ndb-all-sos` (lowercase returns `does not exist for field 'filter'`).

## Config

- `teamBoardConfig.json: teams[].baseFilter` + `teams[].sosBaseFilter` (NDB: `filter=ndb-all-sos` — correct to `NDB-All-SoS` on next save; service preserves caller case).
- `productService.resolveFilter(teamId)` → `sosBaseFilter || baseFilter` fallback (filter-generic, D1).
- `shared/src/services/sosWeeklyService.ts` → `buildSosJql({filter})` builds the 3 JQLs (all / updated / cf[45660]).

## Field IDs for VP table

`customfield_23073` Status Update, `45660` Status Update Date, `23560` Risk Indicator, `47780` Risk Assessment, `55664` Path to Green, `11067` Code Complete, `35863` Commit Gate, `35864` Promotion Gate, `38460` Executive Status Update — via `mcp/shared/config/jiraFieldsConfig.json`.

## Related

- `agent-pack/lighthouse/skills/sos-weekly-status/SKILL.md`
- `shared/src/services/sosWeeklyService.ts`
- `mcp/shared/tools/sosWeeklyStatus.ts`
