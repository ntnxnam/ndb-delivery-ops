# Handoff — 2026-12-18 per-product 3/3 done, A10-A13 next

State now: branch `token-diet-step3` @51fe4dd 11/29 +3 per-product done: A9 fbb3a1f releaseProjects ERA/ENG/NCN, A7 8f4ca45 gapPrefixes NDB/NDB-/ERA, A8 51fe4dd suggested ndb23 identical (diff0) prism/ncn/cerebro [] invented→0 dedicated ndb40 — check:compile PASS 242 shared 45 ndb 7/49.
Next step: A10-A13 per `~/Desktop/NutanixDeliveryOps/per-product-config-proposal.txt`: add field to ProductConfig, backfill NDB in teamBoardConfig.json, read via getProductService(productId) throw/[].
Files that matter:
- `~/Desktop/NutanixDeliveryOps/per-product-config-proposal.txt` + `step3-report.txt` (A9/A7/A8 done, prism homeProjects fcdcbc3)
- `apps/delivery-ops/server/config/teamBoardConfig.json` (releaseProjects/gapPrefixes/suggestedComponents)
- `shared/src/types/product.ts` + `shared/src/services/productService.ts` (getReleaseProjects/getGapProjectPrefixes/getSuggestedComponents→[])
- `_archive/server/config/` (releaseProjectsConfig/oncallConfig) + `client/src/config/teamComponentsConfig.js` (23/40)
- `docs/step3-report.txt` + `docs/refactor-queue.md` (baseline 7/49)
