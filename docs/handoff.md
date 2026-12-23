# Handoff — 2026-12-23 @6b8e7ac (origin/main @a0e5894)

> SoT: solve one at a time oldest→newest. Full history archived at `_archive/handoffs/handoff-2026-12-23-282lines-a0e5894.md` (282 lines, 7k tokens). This file is now slim to save context.

## State now
- `origin/main @a0e5894` (pushed 2026-12-23 14:30): `ffcae8f` P1 autocomplete 401 fix + `0387f5e` archive JIRA artifact + `a0e5894` exclude workflows. Squash `ff79ada` 152 files still base.
- Local `main @6b8e7ac` 1 ahead origin: restores `checks.yml:+eval:skills` + `skill-evals.yml` (needs workflow scope to push). Checks: `check:compile PASS`, `no-localhost PASS`, `product-agnostic PASS`, client build 925kB.
- Worktrees: `main @6b8e7ac`, `weave-jql-clubbed` @`81727c0` detached. Stashes: 43 entries. Ports 8899/8001.

## Done (summarized)
- **DeferredInsights merge:** 20 conflict blocks resolved (HEAD matrix), `getJiraBaseUrl()`, `getTeamMeta` generic, `check:compile` PASS.
- **P1 autocomplete:** `POST /api/admin/search-users` was `requireTeamAdmin` with empty teamId → 401; now `validateJiraTokenMiddleware` only + optional `teamId` passthrough. Client threads `teamId` via `JiraHandleAutocomplete→LeaderNodeForm→LeadershipTree→TeamForm`. `check:compile` PASS, `exhaustive-deps [teamId]` fixed.
- **Confluence hint:** `We provide main Confluence page where weekly status base pages are created — paste page URL or numeric pageId (e.g. https://confluence.example.com/...?pageId=577849390 or 577849390)` preserved.
- **Archive:** `JIRA-fields-history-for-sos.json` moved server→`_archive`, `.gitignore` added pattern. Hardcoding still 190 allowlisted.

## Active — solve order
1. **P2 localhost verify (PARKED):** `8899/team-management` Edit NDB single Leadership tree, depth-3, autocomplete `ash`→8, Verify badges, group-like warn. Awaiting `checkpoint passed`.
2. **S1-S4 + G1-G2 + BOW (BIG RUN):** `releaseDataset` S1-S4 oldest→newest page moves (see archive §1-2). Capacity Planning checkpoint (§3) after S-batch.
3. **JQL Clubbed (§4):** `weave-jql-clubbed @81727c0` — dedup JQL builders, product-agnostic.
4. **Remaining weaves:** oldest→newest from archive §5-7 (team-config-popup, note-text-distro, etc.) — pick one at a time.

## Next move
- Do P2 checkpoint now (5 clicks). On pass, mark P1+P2 done and start S1 (see `docs/plans/` + `agent-pack/loom/rules/weave.mdc`).
- Context win: this file 282→~40 lines (~6k tokens saved). Re-expand from archive only if needed.

## Pointers
- Plan: `docs/plans/weave-team-admin-simplify-2026-12-22.md`
- Checks: `npm run check:compile && npm run check:no-localhost && npm --workspace ndb-status-sender-client run build`
- Origin: `a0e5894` is pushable (workflows excluded); local `6b8e7ac` keeps workflows.
