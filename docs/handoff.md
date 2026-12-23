# Handoff — 2026-12-23 @7b2dc38 → local 0c3a9e1 (origin/main @7b2dc38)

> SoT: solve one at a time oldest→newest. Full history archived at `_archive/handoffs/handoff-2026-12-23-282lines-a0e5894.md`. Slim to save context (~690 tokens).

## State now
- `origin/main @7b2dc38` pushed 2026-12-23 15:00: merged all 60+ remote branches into main without loss (see below). Squash `ff79ada` 152 files base.
- Local `main` 1 ahead origin: restores `checks.yml:+eval:skills` + `skill-evals.yml` (needs workflow scope).
- Checks: `check:compile PASS`, `no-localhost PASS`, `product-agnostic PASS`, build 925kB. Worktrees: `main`, `weave-jql-clubbed @81727c0` (0 unique, already in main), `archived/sad-dirac`. Stashes 43.

## Merges done (no loss, conflicts solved elegantly)
- **Real merge:** `claude/charming-morse-b3e3f4` (ERA/NDB→EXAMPLE/1.0 in ChatbotPage + DesignSystemDemo) — 0 conflicts, 5 lines, product-agnostic fix preserved.
- **Partial cherry-pick:** `claude/awesome-diffie-c662da` P0-JQL quoted fixVersion + slug (q()/slug() in both jqlTemplates — AOS 5.11 now `fixVersion in ("AOS 5.11")`, filter names slugified). Remaining 6 P0 commits superseded (plural releasePrefixes already in main, timeout mount deferred to avoid 17-file overwrite).
- **Ours (already in main):** `feat/assignee-manager-filter` (Assignee Mgr already in FilterBar 58394ec, shim kept) + `cursor/team-board-manual-calendar` (BoardSection+calendarManual already in DetectedConfig 440cdbf) + `rule/agent-pack-simplification` (superseded by skill-anatomy 0-6 @184f844, D44).
- **Archived not merged:** `claude/sad-dirac-6672bb` 16 commits (apps/delivery-ops→lighthouse/app reorg) → `archived/sad-dirac-6672bb` branch kept, not merged (would overwrite 152-file squash and D44 structure).
- **All other 55+ branches:** 0 unique vs origin/main — already in main via ff79ada squash + earlier merges (weave/team-admin-simplify, deferred-insights, etc.).
- **DeferredInsights:** 20 conflict blocks resolved (HEAD matrix), `getJiraBaseUrl()`, `teamAdminService` generic errors — already at 184f844.
- **P1 autocomplete:** `search-users` 401→200 (validateJiraToken only + teamId passthrough) @ffcae8f, JIRA artifact archived.

## Active — solve order
1. P2 localhost verify `8899/team-management` (PARKED) — 5 clicks, await checkpoint passed.
2. S1-S4+BOW BIG RUN (BIG RUN page moves oldest→newest) → Capacity Planning checkpoint.
3. JQL Clubbed `weave-jql-clubbed @81727c0` — ready, 0 unique, can close worktree.
4. Remaining weaves: none — all merged/archived.

## Next
- P2 checkpoint, then S1. Push with workflow scope when available to sync local workflow restore.
- Stashes 43 remain — clean after P2.

## Pointers
- Archive: `_archive/handoffs/handoff-2026-12-23-282lines-a0e5894.md`
- Checks: `npm run check:compile && npm run check:no-localhost && npm --workspace ndb-status-sender-client run build`
