# Velocity

Implementation: `shared/src/services/velocityService.ts`.

## Resolution categories

Nutanix quirk: "Resolved" means different things in different fields.

| Category | Rule |
|---|---|
| Open | `status` not in (Resolved, Closed) |
| TBV (positive) | `status = Resolved` AND `resolution in (Fixed, Done, Resolved, Complete)` |
| TBV (negative) | `status = Resolved` AND `resolution in ("Cannot Reproduce", Duplicate, "Won't Fix", Invalid, "Works as Designed")` |
| Closed (positive) | `status = Closed` AND resolution in Fixed/Done/Resolved/Complete |
| Others (negative closed) | Closed with negative resolution |

TBV = `status = Resolved`, qualified by resolution. Productive velocity uses
Closed (positive). Any JQL encoding of TBV needs approval under
`rules/builder/jql-change-approval.md`.

## Three velocity streams (never collapse)

| Stream | Filter | Measure |
|---|---|---|
| Dev | not portfolio types, not Test | SP or count |
| QA — Verification | Bug/Improvement closed in window | `count × 0.33` adjusted tickets (1:3), not SP |
| QA — Test tasks | `issueType = Test` | SP or count |

Portfolio types: Feature, Initiative, Epic, X-FEAT, Capability.

Display streams separately. Chart colours: Dev `#1f77b4`, QA-Verification
`#ff7f0e`, QA-Test `#2ca02c`.
