# Handoff — 2026-12-18 per-product 2/2 done

State now: branch `token-diet-step3` @8f4ca45 (from main@f30fe57). 10/29 +2 per-product (A9 fbb3a1f, A7 8f4ca45) done — global configs archived, no NDB fallback.
Next step: Continue A10-A13 per-product (per `~/Desktop/NutanixDeliveryOps/per-product-config-proposal.txt`): add field to ProductConfig, backfill NDB in teamBoardConfig.json, read via getProductService(productId) throw/[].
Files that matter:
- `~/Desktop/NutanixDeliveryOps/per-product-config-proposal.txt` (8 entries, rule: no new config/*.json with literals)
- `apps/delivery-ops/server/config/teamBoardConfig.json` (now has releaseProjects+gapProjectPrefixes per team)
- `shared/src/types/product.ts` + `shared/src/services/productService.ts` (getReleaseProjects+getGapProjectPrefixes)
- `_archive/apps/delivery-ops/server/config/` (releaseProjectsConfig + oncallConfig archived)
- `docs/refactor-queue.md` (10/29 +2 per-product redo, baseline 7/49 unchanged)
