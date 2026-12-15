# Release types

Classify by dots in the version (strip product prefix and pre-release suffix first).

| Type | Notation | Example |
|---|---|---|
| Major / Minor | one dot | `2.11` |
| Maintenance | two dots | `2.10.4` |
| Patch | three dots | `2.10.3.2` |
| Pre-release | base + suffix | `3.0-EA`, `2.11-RC1` |

Suffixes: `-EA`, `-RC`, `-RC1`, `-BETA`, `-ALPHA`, `-SNAPSHOT`.

Use the base version for numeric comparison; preserve the suffix for display.

Cadence and gate rules for maintenance/patch live in
`rules/product/release-health.md`.

Implementation: `shared/src/services/releaseClassificationService.ts`.
