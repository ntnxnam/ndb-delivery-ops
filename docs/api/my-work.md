# API: My Work

## Resolve role
`GET /api/my-work/resolve-role?teamId=ndb` — header `X-Username` or `handle` query. Returns role/source/orgGroups.

## Tab
`GET /api/my-work/tab?teamId=ndb&tab=assignee&card=open` — returns JQL + total + 5 sample + jqlUrl. Requires `Authorization: Bearer <PAT>` for live counts.

## Preview JQL
`GET /api/my-work/preview-jql?teamId=ndb&tab=org` — returns JQL only.

## KPI cards
`GET /api/my-work/kpi-cards?teamId=ndb&tab=assignee` — every team KPI in order with combined JQL + totals.

## Release buckets
`GET /api/my-work/release-buckets?teamId=ndb&tab=assignee` — 3 buckets (Major/Minor, Maintenance, Patch) from active releases.

All JQL appends `AND statusCategory != Done`. Identity uses handle normalized via `normalizeToUsername`.
