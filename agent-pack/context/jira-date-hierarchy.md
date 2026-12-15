# JIRA date hierarchy

Issue-type hierarchy and date fields for timelines / Gantt. Field IDs come
from `productService.getCustomFields(productId)` — never hard-code
`customfield_*` in call sites.

## Hierarchy

```
X-FEAT, Capability → Feature, Initiative → Epic → Everything else
```

## Date fields by type

| Level | End dates |
|---|---|
| X-FEAT / Capability / Feature / Initiative | Code Complete, Commit Gate Ready Estimation, Promotion Gate Ready Estimation |
| Epic | Due Date (`duedate`) |
| Everything else | Sprint end date (from JIRA Sprint API) |

## Start / end resolution

**Start (all levels):** ticket Start Date, else release EC date.

**End:**
- Gate-based types → progression through Code Complete → Commit Gate → Promotion Gate
- Epic → Due Date
- Else → Sprint End Date (blank bar if no sprint)

## Implementation notes
- Check issue type first; do not mix gate and sprint logic on one path
- Cache sprint lookups; missing sprint → unscheduled / blank
- Gate field names resolve via `productService`, not inline IDs

See also: `shared/src/services/productService.ts`, `dateMoverService.ts`.
