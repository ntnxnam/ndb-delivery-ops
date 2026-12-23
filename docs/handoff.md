# Handoff — 2026-12-23 @2abf769 (origin/main @2abf769)

> SoT: solve oldest→newest. Full history: `_archive/handoffs/handoff-2026-12-23-282lines-a0e5894.md`.

## State now
- `main @2abf769` + R skeleton (prod migrated): `teamBoardConfig.json` → skeleton { defaultTeamId:"", teams:[] } + `teamBoardConfig.example.json` (redacted NDB), `TEAM_BOARD_CONFIG_PATH` outside repo still honoured, `productService` allows empty (banner), `check-team-config` skeleton guard added.
- Checks: `check:compile PASS` (incl. `check-hardcoding` 190 allowlisted + 109 exempt + 136 pending A15-A28 + `check-team-config` PASS skeleton empty), `no-localhost PASS`, build OK (shared typecheck PASS).
- Dupe check: single canonical `AGENTS.md` (41 lines ≤80); `.cursor/AGENTS.md` is adapter; `_archive/**/AGENTS.md` already archived.

## What shipped (token-diet-step3)
- S1-S4: pages → `client/src/pages/{team-overall-report,release-quality,dependency-view,team-management}/` + barrel shims.
- U1-U5: Admin Advanced fields (releaseProjects, components, homeProjects, featureKey/label, space/ownership) via `teamAdminService`.
- A30-A32 + G1-G2: universal `deliveryDefaults.json` (companions/capacity global SoT), contacts retired, SETUP + USER_GUIDE added.
- T1-T19: all `teamBoardConfig` reads via `server/utils/teamConfig.js` (mtime cache, `TEAM_BOARD_CONFIG_PATH` env).
- P1-P2: 21 runtime paths excluded from deploy (backup/zip/rsync + 6 env vars).

## PARKED — A14-A29 (per-product config, low urgency)
- A14: `ndbLeaderOrgConfig.json` flagged — needs productService abstraction.
- A15-A29: 15 global configs (dependencyView, releaseVersions*, oncall, cfdcfi, etc.) → `teams[].*` per `global-config-classification.md`. Guards ensure no growth.
- R: done — prod migrated skeleton + example + guard (see State now); real data via `TEAM_BOARD_CONFIG_PATH` outside repo.

## Next
- `PARKED` until explicit go-ahead or checklist FAIL. No deploy/push without ask. See `docs/refactor-queue.md` BOW + A14-A29.

## Pointers
- Checks: `npm run check:compile && npm run check:no-localhost`
- Run: `npm run delivery-ops:dev` → :8899 / :8001
- Docs: `docs/guides/SETUP.md`, `docs/guides/USER_GUIDE.md`, `ARCHITECTURE.md` (5 layers)
