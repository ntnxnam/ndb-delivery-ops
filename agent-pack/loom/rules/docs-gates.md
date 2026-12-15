---
id: docs-gates
scope: builder
apply: globs
globs:
  - "**/routes/**"
  - "**/routeConfig.js"
  - "reports/**"
  - "agent-pack/skills/**"
description: API docs, page docs, report naming, skill file standards
---

# Documentation gates

## API endpoints
Before a new `router.get/post/put/delete/patch` in `server/routes/` ships,
document it in `apps/delivery-ops/docs/api/{resource}.md` (one file per
route domain). Each entry needs: Purpose, Auth, Request (every query/body
field), Server flow, Response shape, Error table, Caching.

- No new route line without a doc entry in the same commit
- Retrofit missing docs when editing an existing handler
- Breaking changes need a dated note in the entry
- Skip: internal helpers, middleware, `NODE_ENV === 'test'` endpoints

## Pages
Before a page is wired into `routeConfig.js` / `App.js`, both must exist
under `apps/delivery-ops/docs/pages/`:

| Doc | Pattern | Required sections |
|---|---|---|
| Requirements | `{Page}-requirements.md` | Purpose, Audiences, User Stories, UI Behaviour, Permissions, Edge Cases, Acceptance Criteria |
| Data layer | `{Page}-data-layer.md` | Endpoints, route → service → JIRA, shapes, caching, errors |

Retrofit missing docs when editing a page that lacks them.

## Reports (`reports/`)
Name: `{ReportType}-{Product}-{Release}-{YYYY-MM-DD}{-Variant}.{ext}`

Allowed `ReportType`: `VP-Executive`, `Sprint`, `Detailed`, `KPI`,
`Prediction`, `Weekly-Status`, `Release-Brief`, `Outstanding`, `Capacity`.

Frontmatter requires `audience:` from the 11 roles in
`agent-pack/lighthouse/context/domain/audience.md` (`vp` is an alias for `team-exec`).

Section order: Executive Summary → Release Health → Project Status →
Risk Assessment → Trending → Action Items → Appendix (optional).

HTML emails: inline CSS only, max width 800px, no localhost/internal hosts,
plain-text fallback.

Commit prefixes: `docs:`, `skill:`, `rule:`.

## Skills (`agent-pack/skills/*/SKILL.md`)
Required sections in order: When to Use → Quick Start → Core Rules →
Output Format → Quality Validation. Description uses active verbs and
"Use when".
