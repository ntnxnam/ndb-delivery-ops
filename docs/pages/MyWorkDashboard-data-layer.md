# My Work Dashboard — Data Layer

## APIs
- `GET /api/my-work/resolve-role?teamId=` → { role, source, node, orgGroups }
- `GET /api/my-work/tab?teamId=&tab=&card=` → { jql, total, issuesSample, jqlUrl }
- `GET /api/my-work/preview-jql?teamId=&tab=` → { jql }
- `GET /api/my-work/kpi-cards?teamId=&tab=` → { kpis: [{id,name,order,jql,total}] } via `kpiService.buildKpiCombinedJql`
- `GET /api/my-work/release-buckets?teamId=&tab=` → { buckets: { Major/Minor, Maintenance, Patch: {releases,jql,total}}} via releaseClassification

## Services
- `server/utils/leadershipTree.js` — normalizeLeadership, normalizeToUsername (bharat→bharath)
- `server/services/myWorkRoleService.js` — tree-first + orgDirectory fallback
- `server/services/myWorkJqlService.js` — identityClause, buildMyWorkJql (team.baseFilter AND identity AND ND)

## Config
- `teamBoardConfig.json:teams[].leadership` optional, stripped from `GET /api/config/teams`
- `kpiConfig.json` teams + standardKpis merged sorted
- `GET /api/admin/validate-leader` validates handle + membersOf group via searchCount

## UI
- `components/MyWorkDashboard/MyWorkDashboardPage.js` + `useMyWorkTabs.js` + `Sidebar PINNED` + `routeConfig`
