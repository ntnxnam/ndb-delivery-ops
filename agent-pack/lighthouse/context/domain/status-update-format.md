# Status update format & risk indicator (spec)

Backlog / reference. Field IDs resolve via `productService` — never inline
`customfield_*` in call sites. A dedicated `riskIndicatorService` is not
shipped yet; until it is, missing gate dates default risk to **Yellow**.

## Risk indicator values
Exactly one of: `Green`, `Yellow`, `Red`.

| Color | Meaning |
|---|---|
| Green | All upcoming gates reachable; key milestones on/ahead of schedule |
| Yellow | Intermediate slip (e.g. CG) but PG still reachable and QA can absorb |
| Red | Committed CG/PG will not be met, or already past PG unresolved |

Nearest upcoming gate = earliest of CG / PG that is still ≥ today.
If gate dates are missing → **Yellow** (unknown ≠ Green).

## Canonical 20-point Status Update structure

Omit a section only when not applicable to the issue type; never for brevity.

1. Requirements
2. UX
3. Tech Design
4. Milestones / Project Plan
5. Test Plan
6. Reach out to DBE
7. Coding — 7a Dev Testing
8. Testing — 8a Manual, 8b Automation, 8c Framework, 8d Integration,
   8e System, 8f Longevity & Performance
9. Telemetry
10. FMEA
11. Threat Modelling
12. RBAC
13. Backward Compatibility
14. CPBR
15. APIs Auditing
16. Compliance — 16a ACP, 16b Legal, 16c a11y, 16d TechPubs, 16e Serviceability
17. Security — 17a Review, 17b Pen Testing
18. Bug Fixing
19. Commit Gate Readiness
20. Promotion Gate Readiness

Document-link and date fields (requirements link, design doc, UX, test plan,
TCMS, rqmnts/fsds/test-plan/CC/CG/PG dates) are product-configured via
`productService.getCustomFields`.
