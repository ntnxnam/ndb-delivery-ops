---
name: portfolio
route: /portfolio
audience: director
---

# Portfolio — Context Bunch (Component Health + My Work)

**Route prefix:** `/portfolio/*`  
**Audience:** Director+ of any team (primary), any authenticated user  
**Purpose:** Team-scoped, not release-tied — component-as-company business state and personal work, outside release tracking.

This file **bunches** the two Portfolio surfaces so hosts load one context for the whole section.

## Surfaces in this bunch

| Page | Route | File | Purpose |
|---|---|---|---|
| Component Health | `/portfolio/component-health` | `component-report.md` (legacy name) | Component as company — owner chain, 3 buckets × released/unreleased, KPI per component, `ndb*deferred` team-scoped |
| My Work | `/portfolio/my-work` | `my-work.md` (to be created) | Role + KPI + release buckets for the logged-in user |

Legacy redirects: `/component-report` → `/portfolio/component-health`, `/my-work` → `/portfolio/my-work` (bookmarks preserved).

## Why Portfolio, not Release tracking (D51)

Component is **not release tied** — deferred is team-scoped `ndb*deferred` via `labelDiscovery` (hit JIRA for that team's distinct labels → `^ndb.*-deferred$` → `labels in (...)`, no `fixVersion` scope). Release-tied pages use version-specific `labels = "prefix-version-deferred"` via `discoverReleases()`. Housing component health under `Release tracking` put team-scoped data in a release-scoped nav + `releaseVersions` permission — wrong home, wrong permission. Portfolio is team-scoped, `permissions: []` (any authenticated).

## Shared patterns for this bunch

- **Team-scoped JQL:** `teamBaseFilter` from `teamBoardConfig.json` via `productService.getBaseFilter(teamId)` — not `fixVersion = NDB-X.Y` alone
- **Ownership chain:** `JIRA lead` → `componentOwnership[Storage→akshay]` override → `leadership` tree `Ramesh V → Naveen/Pranay/Jovan` (dev leadership, not SVP root)
- **KPI slicing:** `kpiConfig.teams[teamId]` sliced to `component = X AND kpiJQL` via `buildComponentKpiJql`, deferred via `labelDiscovery`
- **Buckets:** Projects (Features/Initiatives) / PSIs / Spare (Direct Tickets, Standalone Epics) × released/unreleased (JIRA `released:true/false`)
- **Design tokens:** `tokens.css`/`primitives.css` `var(--space/radius/fs/*)` only, no hex literals outside `tokens.css`

## Related contexts

- `pages/component-report.md` — detailed Component Health spec (this bunch's primary)
- `domain/leader-org.md` — SoS-by-leader rollup (Anil/Naveen/Jovan/Ashish) — distinct from component ownership chain
- `domain/deferral-tracking.md` — page-dependent deferred handling (team-scoped vs version-specific)
