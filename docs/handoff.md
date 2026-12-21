# Handoff — 2026-12-21 @B1 (no push)
State now: main @a01925c B1 nutanixQuarters client+server → one shared copy (canonical shared/src/utils/nutanixQuarters.ts + .cjs shim, server/client shims re-export; 181 allowlisted). Prior: A13 outstandingWorkbench companions per-product, A12 FIELD_VALUES already per-team, 2f5efb3 baseUrl centralization. check:compile PASS, shared 45 pass, ndb 7/49 baseline (598 pass), hardcoding 181 allowlisted. No push.
Files that matter:
- shared/src/utils/nutanixQuarters.ts + .cjs + shared/src/index.ts re-exports + shared/dist/* built
- apps/delivery-ops/server/utils/nutanixQuarters.js (CJS shim) + client/src/utils/nutanixQuarters.js (ESM shim) + client/package.json @portfolio-delivery-ops/shared dep
- docs/refactor-queue.md B1 ticked
Next: B2→B3→D→C→S→G→BOW→R (R BLOCKED until prod migrated). No deploy/push. Then Fix1 TCMS per-team + Fix2 public config endpoint (per checkpoint requirements).
