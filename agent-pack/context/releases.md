# NDB release calendar

Canonical schedule of NDB releases. The dates here are the **authoritative reference** for context — when a project needs concrete dates programmatically, it should read `ndb-status-sender/server/config/releaseVersionsEmailConfig.json` (the live source). This doc is the human-readable mirror.

## Important: dual-gate model

NDB releases use a **two-stage milestone model** for each gate, not single dates. Each release has a "1" (internal/dotted) milestone and a "2" (final/solid) milestone for code-complete, commit-gate, promotion-gate, and GA. The final date is the one that ships externally; the "1" milestone is the early internal soft-lock.

Some releases extend to a "3" (e.g. PG3 in NDB-2.10) when slippage requires extra signoffs. Patch releases (X.Y.Z) typically collapse back to single milestones.

Glossary terms (`EC`, `CC`, `CG`, `PG`, `GA`) in this doc refer to the **final** ("2") milestone unless otherwise noted.

## Active and recent releases

### NDB-2.10 (GA shipped 2026-01-01)

| Milestone | Date | Notes |
|---|---|---|
| EC date | 2025-03-31 | Early Commitment |
| Code Complete 1 | 2025-02-18 | dotted |
| Code Complete 2 | 2025-03-06 | solid (final) |
| Commit Gate 1 | 2025-09-09 | dotted |
| Commit Gate 2 | 2025-09-25 | solid (final) |
| Promotion Gate 1 | 2025-10-21 | dotted |
| Promotion Gate 2 | 2025-10-28 | dotted |
| Promotion Gate 3 | 2025-11-12 | solid (final, 3 stages due to slip) |
| GA 1 | 2026-01-01 | solid (shipped) |

### NDB-2.10.1 (patch)

| Milestone | Date |
|---|---|
| EC date | 2025-11-12 |
| Code Complete 1 | 2026-01-30 |
| Commit Gate 1 | 2026-02-10 |
| Promotion Gate 1 | 2026-03-03 |
| GA 1 | 2026-03-31 |

### NDB-2.11 (in-flight as of mid-2026)

| Milestone | Date | Notes |
|---|---|---|
| EC date | 2025-12-09 | |
| Code Complete 1 | 2026-01-30 | dotted (early CC) |
| Code Complete 2 | 2026-02-27 | solid (final CC) |
| Commit Gate 1 | 2026-03-15 | dotted |
| Commit Gate 2 | 2026-04-14 | solid (final CG) |
| Promotion Gate 1 | 2026-04-12 | dotted |
| Promotion Gate 2 | 2026-05-12 | solid (final PG) |
| GA 1 | 2026-05-19 | dotted |
| GA 2 | 2026-06-15 | solid (planned ship) |

**This is the current release** in most NDB-Ops conversations as of May 2026 — between final PG and final GA.

### NDB-2.12 (planning)

| Milestone | Date |
|---|---|
| Concept Commit 1 | 2026-03-31 |
| Concept Commit 2 | 2026-04-22 |
| EC date | 2026-05-12 |
| Code Complete 1 | 2026-06-30 |
| Commit Gate 1 | 2026-08-18 |
| Promotion Gate 1 | 2026-09-29 |
| GA 1 | 2026-11-10 |

### NDB-2.8 / 2.9 (historical)

Earlier releases (NDB-2.8 GA Q1 2025, NDB-2.9 GA Q4 2025) are shipped. They used a similar dual-gate model with slightly different gate names; exact dates not needed for active reporting but live in the same config file if a historical comparison is needed.

## Release-type notation (dot system)

| Pattern | Type | Example | Cadence |
|---|---|---|---|
| `NDB-X.Y` | Major / minor | NDB-2.11, NDB-2.12 | ~6 months |
| `NDB-X.Y.Z` | Patch | NDB-2.10.1 | Ad hoc, bugfix only |
| `NDB-X.Y-RC` | Release Candidate | NDB-2.11-RC | Mid-PG |

See `~/.cursor/rules/release-types.mdc` for the full classification rule.

## Date-fallback rule (when a ticket has no Start Date)

Per `nutanix-jira-date-hierarchy.mdc`, if a ticket has no Start Date, its timeline-start defaults to the **EC date of the fix version**. Use the EC row above as the lookup.

```javascript
// Pulled from the live config; do not hardcode in components.
const RELEASE_EC = {
  'NDB-2.10':   '2025-03-31',
  'NDB-2.10.1': '2025-11-12',
  'NDB-2.11':   '2025-12-09',
  'NDB-2.12':   '2026-05-12',
};
```

## How to read JIRA `fixVersion` values

The string in `fixVersions[].name` may include suffixes like `-RC`, `-HF`, or `.1`. Strip suffixes before matching, but preserve patch segments:

```javascript
function normalizeReleaseKey(fixVersion) {
  // 'NDB-2.11-RC' -> 'NDB-2.11'
  // 'NDB-2.10.1' stays 'NDB-2.10.1' (it's a real patch release)
  return String(fixVersion || '').trim().replace(/-(RC|HF|GA)\b/i, '');
}
```

## Sprint dates (NDB calendar)

Sprints are 3-week cadence on Wednesdays (per `sprint-system.mdc`). The current sprint calendar from `releaseVersionsEmailConfig.json::sprintDates` is:

```
2025-11-05, 2025-11-26, 2025-12-17, 2026-01-07, 2026-01-28, 2026-02-18,
2026-03-11, 2026-04-01, 2026-04-22, 2026-05-13, 2026-06-03, 2026-06-24
```

Each date is the **start** of the sprint. The sprint ends 21 days later.

## Adding a new release

1. Append the new release block to `ndb-status-sender/server/config/releaseVersionsEmailConfig.json::releaseGateDates`.
2. Append `defaultReleaseVersion` and the version → filter mapping in `releaseVersionsColumnsConfig.json` if it becomes the default.
3. Mirror the changes here.
4. Update the `RELEASE_EC` snippet at the top of this file.
