# Handoff — 2026-12-18 token-diet-step3 session 6 (paused — proposal written)

**State now:** branch token-diet-step3 @ 347f3a8 (main@f30fe57), 10/28 done. No code changed this session. Proposal for per-product correction written to ~/Desktop/NutanixDeliveryOps/per-product-config-proposal.txt — classifies A6-A9 globals as bugs, maps all product-specific values to teamBoardConfig.json + productService.
**Next step:** Do not resume A10-A13 as global configs. Implement proposal items 2-8 per-product (extend ProductConfig, backfill NDB team entry, switch code to getProductService(productId) with throw/empty-list semantics, remove fallback-to-NDB).
**Files that matter:**
- `~/Desktop/NutanixDeliveryOps/per-product-config-proposal.txt` (15 lines) — the plan
- `apps/delivery-ops/server/config/teamBoardConfig.json` + `shared/src/types/product.ts` + `shared/src/services/productService.ts` — per-product registry
- `apps/delivery-ops/server/config/releaseProjectsConfig.json` etc. — to be removed/replaced per proposal
