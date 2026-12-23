# User Guide — Portfolio Delivery Ops

> **audience:** `ic` · `tpm` · `team` · `team_exec` — end users of the web app.<br>
> **Product-agnostic:** teams/products are config-driven via `teamBoardConfig.json` + `productService` ([D1](../../DECISIONS.md#d1--platform-is-product-agnostic), [D34](../../DECISIONS.md#d34--productservice-is-the-only-source-of-projectkey-labelprefix-releaseprefix-sprintcalendar)). No team name or project key is hardcoded in code.

## Selecting a team / product

1. Sign in at `http://localhost:8899/login` (or deployed origin).
2. Use the header team picker (`TeamProvider` / `teamBoardConfig.json`). The selected team determines project keys, label/release prefixes, and sprint calendar via `productService`.
3. Some pages show a release picker — values come from unreleased Jira fixVersions filtered by that team's base filter.

## Navigating pages

| Page | Path | What it does |
|---|---|---|
| **Team Overall Report** | `http://localhost:8899/team-overall-report` | Portfolio delivery KPIs for selected team: grouped bars, status pie, JQL proof, cached indicator. |
| **Release Quality / Quality Loop** | `http://localhost:8899/release-quality` (aliases `/quality-loop`) | Shipped → Field → OnCall → CFD/CFI → closed loop; period pills + trend/burndown + past releases strip. |
| **Dependency View** | `http://localhost:8899/dependency-view` | Cross-team blockers via Jira links + Parent Link hierarchy; swimlanes per release. Missing home projects → banner "set them in Admin". |
| **Capacity Planning** | `http://localhost:8899/capacity-planning` | FY-half plan (Roster, Releases, Backlog, Timeline). See below. |
| **Team Management (Admin)** | `http://localhost:8899/team-management` | Create/edit teams: base filter, components, leadership org, sprint board, Advanced product fields. Requires `admin_panel_access`. |
| **Project Status, Sprint Report, OnCalls, CFD/CFI, etc.** | `http://localhost:8899/project-status`, `/sprint-report`, `/oncalls`, `/cfdcfi` | Release payload, sprint health, and field quality dashboards. |

## Delivery defaults are global

`server/config/deliveryDefaults.json` (served at `GET /api/config/delivery-defaults`) is the single source for **Gates, T-shirt sizes, Roles, FY start month, Reserve %** and companion defaults. Team Management shows them as read-only under *Standard — managed in Delivery Defaults*; per-team overrides were removed (A30). Client fallback at `client/src/config/deliveryDefaults.js` mirrors the server file.

## Capacity is hierarchy-gated

Capacity Planning is visible only when the global feature flag is on (`GET /api/capacity/flag`) **and** the selected team has leadership configured. Team Management → Capacity (Advanced) edits roster/releases only for teams with an org chain; others see the flag-off banner. Tab state persists on FY-half change; empty plan prompts "Add roster / Add release".

## Contacts retired

The old 8-row Role/Function Contacts section is removed. Ticket ownership is now derived from **reporter + component** and the **leadership org tree** (assignee via `membersOf("DL")`). The `contacts` field is always `{}` on write; legacy data is read-only.

## Tips

- Missing a page? Check your permission — see [RBAC_GUIDE.md](RBAC_GUIDE.md).
- Setup/run/env: [SETUP.md](SETUP.md). Admin details: [ADMIN_GUIDE.md](ADMIN_GUIDE.md).
- Deep data contracts per page: `docs/pages/*-requirements.md` + `docs/pages/*-data-layer.md`.
