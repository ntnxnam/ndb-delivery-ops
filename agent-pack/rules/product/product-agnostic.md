---
id: product-agnostic
scope: product
apply: globs
globs:
  - "apps/**"
  - "shared/**"
  - "mcp-server/**"
description: No hardcoded product strings; everything via productService (D1)
---

# Product-agnostic by design (D1)

No code may assume a single product. Product-specific values come from
`productService`.

| Item | Source |
|---|---|
| JIRA project keys | `getJiraProjects(productId)` |
| Custom field IDs | `getCustomFields(productId)` |
| Board IDs | `getBoards(productId)` |
| Confluence space | `getConfluenceSpace(productId)` |
| GitHub orgs / repos | `getGithubOrgs(productId)` |
| Audience overrides | `getAudienceOverrides(productId, audience)` |
| Release name pattern | `getReleaseNamePattern(productId)` |
| Display name | `getDisplayName(productId)` |

Neutral OK: dates, ticket-key prefixes as variables, audience role IDs,
default JIRA hierarchy (see `context/jira-date-hierarchy.md`).

## Rules
- No string literal product key (`"NDB"`, `"ndb"`, …) outside
  `productService` config and tests (tests may use NDB as a fixture).
- No `customfield_NNNNN` outside `productService` config.
- Reports/emails use `getDisplayName(productId)`.
- Session holds `activeProducts[]`; services take `productIds`, never
  assume one product.
- When editing a file that still hard-codes a product: migrate in the
  same change, or leave a `TODO(D1)`.

## Never do
- Hard-code product keys, custom fields, or release names in generic code
- Build a report that only renders correctly for one product
