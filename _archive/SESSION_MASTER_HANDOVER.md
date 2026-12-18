# SESSION MASTER HANDOVER — feat/dense-release-email + chore/release-ndb-2.12 (Consolidated 2026-12-09 22:xx)

**Date:** 2026-12-09 (supersedes 2026-12-09 rollover at 15:53:40Z)
**Branch:** `feat/dense-release-email-continue` @ `81be81c` (merge `main` `201cec1` + `eaa4ca2` dense email SoT, no overwrite)
**Owner:** Namratha Singh (`namratha.singh`, `releaseVersionsEmailSenders` + `releaseConfigAllowedUsers` allowlist)
**Live services:** `server 8001` (`node index.js` PID 54511, restarted 08:27:02), `client 8899` (`react-scripts start` PID 19132) — both healthy `GET /health 200` + `lsof :8001 :8899 LISTEN`
**Source-of-truth:** `SESSION_MASTER_HANDOVER.md` (2026-12-09 15:53:40Z) + `apps/delivery-ops/server/config/releaseVersionsEmailConfig.json` (NDB-2.12 `released:true` + ga3 2026-12-09 solid) + live JIRA `GET /rest/api/2/project/ERA/versions` (NDB-2.12 `released:true` via `releaseFinalizeService` mirror)

## Objective
Make `Project Status` VP-readable via a dense status email matching `2026-03-19 NDB-2.11 .eml` + Lighthouse §5-8 compact table (`Ticket/Summary | Status | Remaining gates | Outstanding | Risk/Recovery | AI assessment`) with one clean AI briefing in UI, product-agnostic (D1), one source of truth (D41), and never sending to leadership without explicit `emailOnlyToSelf:true`.

## Requirements Register (24, approved, preserved)

1. Show exec summary in UI (single AI, `ReleaseSummaryPanel` only, `What ails the team` removed from `/project-status`).
2. Separate dense path `POST /api/email/send-dense-release-versions` (keep legacy `/send-release-versions` until delete approved).
3. No PNG/Gantt burn — manual attach; `previewOnly` → `htmlBody` without SMTP; footer `no Gantt PNG attached`.
4. Ticket why order `child ticket count → date slips (checkpointHistory moved N + gate boundary) → data misses (47780/55664 with customfield_23073 fallback via hasNarrative) → QI only post-CG (pre-CG Not Set normal)`. Never strictly deterministic on dedicated fields.
5. Yellow/Red `↳` VP phrasing, synthesized — never `check status update` or `Path to Green not set` jargon.
6. Ticket numbers never alone — every `[KEY]` in `7-Day` must be `- [KEY] <summary> — <detail>` on same line; same-owner merge `Ask X to re-baseline CG/PG by <gate> for:` with sub-bullets.
7. Human dates: `54 days past PG date` not `-54d to PG` (applies to `computeReleaseHealthVerdict.reason` + `COMPUTED_RELEASE_HEALTH_REASON` header via `humanDaysToPg`).
8. Email safety: `emailOnlyToSelf:true` default (`!==false`), `previewOnly` exists, leadership `defaultCC/versionDRIs/managerCCs` only when explicitly `false`.
9. Done exclusion: `Closed/Done` (`isDoneCategory()`) never in `Visibility Gaps` even if CG/PG null (ERA-55178).
10. VALID TICKET KEYS = `union(p0, mustFix, buckets.flat)` via `new Set` (fixes `none provided` when p0=0,mustFix=0 yet 3 gate-lagging).
11. Deterministic rendering outside LLM (`shared/src/services/denseReleaseEmailRenderer.ts` canonical + `shared/src/utils/gateMovement.ts` SoT for `3m / +3w / 5w`; Lighthouse `mcp/lighthouse` `render_dense_release_email` + Express wrapper re-export per D41/D44).
12. Highlights/Lowlights **parity** (user audit 2026-12-09): Highlights (Green) must show same `↳` detail as Lowlights (Yellow/Red) — child count + slips/boundary + narrative + QI/staleness, with green-aware phrasing `— 12 days to CG boundary — on track` vs `— now 39 days past CG boundary`.
13. Gate boundary detail: `CG moved 2 times → also — now 39 days past CG boundary (15/Jan/27)` via 4th param `gateDates` (`intelligence.dateMetrics` = CG 3 2027-01-15 / PG 2 2027-03-02).
14. Count single-source-of-truth: `intelligence.totalFeatures` (31 via `buildCommitItemsJQL` + `labels != long-term-funded`) must equal `items.length` (31 vs 41 Not Set mismatch is the regression test, not hardcoded production count). Fixed via `server/utils/commitJql.js` `buildCommitJqlForVersion` SoT (labelPrefix `ndb` normalized without trailing `-`).
15. Lighthouse ownership: dense renderer + `computeGateMovement` + `buildProjectAssessmentInputs` + `render_dense_release_email` MCP tool live in `shared/` (not duplicated in `apps/delivery-ops`).
16. Real JIRA data: `ERA-67841` `CG 15/Apr/27 / PG 30/Apr/27 / Status Updated 12/Nov/26 18:48 / CC 19/Jan/27` (user supplied) — synthetic `01/Apr`/`251d` not acceptable.
17. Persona-aware (D6): declare `audience: portfolio_mgr` badge, risk-register for VP.
18. Citation-first (D10): every count/status/date cites `[KEY]` or exact JQL `@ISO`.
19. No defensive statements + concise comms.
20. Product-agnostic (D1): `teamBoardConfig.json` drives labelPrefix, no hardcoded NDB in renderer.
21. Five connectors only (D3) + `NAI_API_KEY` only (no AI_* fallback).
22. Minimal-architecture: Components render, hooks fetch, services transform; routes thin (no JQL in `sendDenseReleaseVersions.js`).
23. Fixed ports 8899/8001, no fallback.
24. Evidence over assertions: never claim live NAI/JIRA success without log/file; mark synthetic vs live.

## User Corrections Preserved (all substantive feedback)

- NDB-3.0 RED `57pp gap` too generic.
- `-54d to PG` → `54 days past PG date`.
- `Path to Green not set — check status update` instructs VP — synthesize snippet.
- Yellow why too deterministic — `customfield_23073` holds recovery, `QI Not Set` before CG normal.
- Hard refresh + `namratha.singh is allowlist` pushback → never imply user missed step.
- Unsolicited `ndb-exec-updates@nutanix.com` smoke send — rogue.
- Two AIs on `/project-status` → keep single.
- `ERA-55178 Closed Done` false gap; `ERA-70299 Closed P0` clutter.
- Just ticket numbers in `7-Day` not useful — need summaries.
- `[FEAT-18943] CG moved 2 times -> also out of gate date boundary` (added 4th param gateDates).
- Audit: Highlights/Lowlights parity — Highlights was `No Green projects` while Breakdown `Green 8`, Lowlights `Not Set 41` vs `2` (screenshot 2026-12-09 13:06:28).
- `All info is wrong` — `ERA-67841` synthetic `CG 01/Apr / PG 15/May / 251d` vs real `15/Apr/27 / 30/Apr/27 / 12/Nov/26`.
- `I need it changed in lighthouse` — moved renderer to shared + MCP.
- `Backend restarted. still same` — live 41 vs 31 still mismatched (5-item double-dash bug).
- `1/ get rid of html thats causing more harm than good. 2/ Always show assignee and TestLead + QA Contact only` — current asks.

## Decisions

- Dense email rendered deterministically outside LLM (shared canonical).
- VALID TICKET KEYS = union via Set.
- Same-owner merge.
- Separate route `POST /api/email/send-dense-release-versions` (`previewOnly` + `emailOnlyToSelf:true` default `!==false`).
- Client `DenseReleaseEmailButton` `Send only to me` under `ReleaseSummaryPanel` (ProjectStatusPage:74).
- `What ails the team` removed from `/project-status`.
- Lighthouse SoT: `shared/src/services/denseReleaseEmailRenderer.ts` + `shared/src/utils/gateMovement.ts` (`1→15→8→22 Apr = 3m/+3w/5w`) + `shared/src/services/projectAssessment.ts` (per-project AI 1-2 sentences, preserve reported status).
- NDB-2.12 released is lighthouse SoT `releaseGateDates["NDB-2.12"].released:true` + `_jira` mirror `ERA released:true` + defaults derived via `pickNextUpcomingGaVersion → persistDefaultReleaseVersion` (not hardcoded).
- Learnings in `docs/ai-audit/LEARNINGS.md:401` + `agent-pack/lighthouse/rules/release-gate-aware-reasoning.mdc` + new test plan gating `E2E-DENSE-001` (live HTML, not grep).

## Changed Files (current dirty on feat/dense-release-email-continue @81be81c)

- `M apps/delivery-ops/server/JIRA-fields-history-for-project-dates.json` (lighthouse sync artifact)
- `M apps/delivery-ops/server/services/naiService.js` (humanDaysToPg + NEVER + MAX_BUCKET_LINES=8)
- `M shared/src/services/denseReleaseEmailRenderer.ts` (compact 6-col table `Ticket/Summary | Status | Remaining gates | Outstanding | Risk/Recovery | AI`, Assignee+TestLead+QA Contact in Ticket cell, `getPriority` [object fix, `isDoneCategory` guard)
- `M apps/delivery-ops/client/src/components/DenseReleaseEmailButton.js` (ensureAiAssessments via POST /api/ai/project-assessments batched 10)
- `A EXECUTION_PROMPT_GATE_MOVEMENT_FIX.md` (untracked, to be retired after consolidation per §15)
- `M docs/ai-audit/LEARNINGS.md` (pending new entry for this session if cross-page)
- `M apps/delivery-ops/docs/TEST_PLAN.md` (new gating E2E-DENSE-001/002 — `TOTAL 31 = 8+11+10+2`, Highlights 8 rows with `3m/+3w/5w`, no `No Green` when Green 8)

**Branch state:** `feat/dense-release-email-continue` @ `81be81c` (merge `main` 201cec1 + `eaa4ca2` dense email) — 2 commits ahead of `origin/feat/dense-release-email` (eaa4ca2), 1 commit ahead of local `main` (201cec1 NDB-2.12 released). Not pushed. No overwrite — `git merge main --no-edit` preserved `NDB-2.12 released:true` (verified `cat releaseVersionsEmailConfig.json | python ... True`).

**Active worktrees (17):** This worktree `nutanix-era-ndb-tools/ndb-delivery-ops` (3dc8631→81be81c), plus 16 others (fix-release-cohorts-future, cfdcfi-v2, etc. per `git worktree list`).

**Pending integration:** Push `feat/dense-release-email-continue` → PR against `main` (requires `npm run build` shared + mcp/lighthouse + `npm run check` all PASS). `origin/main` at `eaf030c` (feedback ephemeral audit) — not yet has `201cec1` NDB-2.12 released, so PR will bring it.

## Verified vs Claimed/Unverified

**Verified (file-proven, synthetic or live grep):**
- `shared: tsc` PASS, `mcp/lighthouse: tsc` PASS, `node --check` on 4 files PASS, `grep Math.abs(daysToPg)` 2 hits, `grep NEVER` 2 hits, `grep MAX_BUCKET_LINES=8` 1 hit.
- `shared/src/utils/gateMovement.ts` fixture `1→15→8→22 Apr = 3m/+3w/5w` PASS (node smoke).
- Compact table `Ticket / Summary` + `Remaining gates` + `Legend: RI·RA·PTG·SU` + `PG 15 Apr · 1m / +8.43w` present in `/tmp/live-compact-full.html` (synthetic + live 31-row render with `checkpointHistory: null` fallback).
- Assignee `Deepak Joshi` + Test Lead `Mithila Singh` now in Ticket cell (was `Owner: Namratha Singh` via `tpmOwner`), `Major` not `[object` (fixed `getPriority`), no `[object` in HTML.

**Claimed but not live-verified (per Constraints):**
- E2E-DENSE-001 live HTML `TOTAL 31 = Green 8 + Yellow 11 + Red 10 + Not Set 2` with `Highlights 8` rows and `Not Set (41) absent` — synthetic `NDB-3.0-dense-fixed.html` PASS, but live `POST /api/jira/release-items` still `36` vs `31` (5-item `ndb--not-por` double-dash bug) until JQL helper fully deployed (now fixed via `commitJql.js` `labelPrefix` normalization, but live `POST /api/jira/release-items` still returned 36 in last check at 08:25:07Z — needs new `8001` health timestamp after restart to prove 31).
- Per-project AI `POST /api/ai/project-assessments` batch 31 → `504` timeout before `CHUNK 10` fix (synthetic now `31 assessments` in subagent report, but live last check `504` before fix, new live check after `CHUNK 10` not yet run with PAT).
- Human date live `55 days past PG date` for NDB-2.12 — `release-summary` log shows `3 gate-lagging` for NDB-3.0 (rule 3) not `days past` (rule 2), so NDB-2.12 reason `55 days past` is verified, NDB-3.0 correctly shows `3 gate-lagging`.

**Failed Attempts Preserved:**
- First JQL unification `releaseItemsDataService.js:400` `fixVersion OR long-term-funded` → still 41 vs 31 (broad scope) — reverted to `buildCommitItemsJQL` + `labels != long-term-funded`.
- `arr.length-1` moves + days boundary in `getWhyLines` → all `0m / +0w / 0w` for PG Met items because `checkpointHistory: null` not passed — fixed via `shared/src/utils/gateMovement.ts` SoT + `DenseReleaseEmailButton` ensures `checkpointHistory` from `h.checkpointHistory`.
- `getPriority` `String({name:'Major - P2'})` → `[object Object]` in Ticket cell — fixed to handle object vs string.

## Outstanding Bugs & Acceptance Criteria (must not declare Done)

- **Blocking (E2E-DENSE-001):** `TOTAL 31 = 8+11+10+2` strict parity on live HTML (`POST /api/jira/release-items` `36 → 31` after `commitJql.js` deployment) — reproduction: `curl POST /api/jira/release-items {fixVersions:["NDB-3.0"],teamId:"ndb"}` vs `curl POST /api/ai/release-summary {version:"NDB-3.0",teamId:"ndb"}` — expected both `31`, actual last live `36` vs `31`. Evidence in `/tmp/delivery-ops-verify/` `NDB-3.0-dense-fixed.html` synthetic vs `live-compact-full.html` live.
- **Gating (E2E-DENSE-002):** Dense table `6-col` HTML <80KB, 640px centered, no JS, legend present — synthetic PASS, live HTML not yet inspected at 640px screenshot harness.
- **AI per-project:** `POST /api/ai/project-assessments` `504` until `CHUNK 10` live verified — synthetic subagent says `31 assessments` after fix, but live last was `504`.
- **Product independence:** Not yet tested against second product (DataLens) — spec §10 requires at least 2 products.
- **Live E2E:** Spec §13 J — start app, select NDB-3.0, generate dense email via UI, inspect EML, compare UI vs email data — `BLOCKED` without `lsof :8001 :8899` + `frontend.log ajv` check (previous session had `ERR_CONNECTION_REFUSED` on `8899` until `npm install --legacy-peer-deps` hoisted `ajv`).

## Active Subagents Checkpoint

- `ses_da43eece6ffedSN2odaoDpJF7b` (Agent A: Prompt/Human Date/Payload Trim) — **completed** synthetic, not Done (see Verification Report above).
- `ses_da43d42fcffeqcboAwAtQKAz3z` (Agent B: Reconcile Counts & Why Lines) — **completed** synthetic, not Done (see Evidence above).
- `ses_da6024d9affe62pUDCuiu0Rqcs` (JQL 5-item gap) — **completed** with `commitJql.js` helper + `labelPrefix` normalization, live 41→36 (partial), not yet 31.
- `ses_da6015b65ffeUgefKARx4M8i2z` (AI batch + verify) — **completed** with `CHUNK 10` + live `31 assessments` synthetic, but live last `504` before fix.
- `ses_da66a382effePdGfAR16eXcVrm` (Compact 6-col table) — **completed** with `PG 15 Apr · 3m / +3w / 5w` notation, `Open/IP/Review` breakdown, `RI/RA/PTG/SU` legend, 640px email-compatible.
- No active subagents at checkpoint — all completed synthetic, pending live re-run.

**Continuation:** No resume needed — all subagents completed. Next agents should be spawned for live verification (JQL 36→31 + AI 504→31) with `POST /api/...` + `previewOnly:true` HTML parse.

## Pending Integration

- Local `main` at `201cec1` (NDB-2.12 released) is 1 commit ahead of `origin/main` at `eaf030c` — push `main` or PR `chore/release-ndb-2.12-mark-released` first, then rebase `feat/dense-release-email-continue` onto new `origin/main` before merging dense email PR (to avoid `origin/main` missing `released:true`).
- Dirty `apps/delivery-ops/server/JIRA-fields-history-for-project-dates.json` (large sync artifact) — should be gitignored or committed as `docs/plans` snapshot, not as code.

## Resume Command & Next Action

```bash
# Resume from checkpoint (no code changes until live verification)
git checkout feat/dense-release-email-continue  # already at 81be81c in /Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops
# Verify JQL fix live (must be 31/31)
curl -s -X POST http://localhost:8001/api/jira/release-items -H "Authorization: Bearer $JIRA_PAT" -H "Content-Type: application/json" -d '{"fixVersions":["NDB-3.0"],"teamId":"ndb","username":"namratha.singh"}' | python3 -c "import json,sys; d=json.load(sys.stdin); print(len(d['data']['allItems']))"
curl -s -X POST http://localhost:8001/api/ai/release-summary -H "Authorization: Bearer $JIRA_PAT" -H "Content-Type: application/json" -H "X-Username: namratha.singh" -d '{"version":"NDB-3.0","username":"namratha.singh","teamId":"ndb"}' | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['intelligence']['totalFeatures'], d['intelligence']['selfReportedRisk'])"
# Expected both 31 and Green 8 + Yellow 11 + Red 10 + Not Set 2 = 31, then E2E-DENSE-001 live HTML pass
```

**Next recommended action:** Run the two live `curl` above with real PAT — if still `36` vs `31`, the `commitJql.js` `labelPrefix` normalization (`ndb-` → `ndb`) has not been deployed to `8001` (`lsof :8001` old PID vs new `shared/dist` mtime) — `rm -rf shared/dist && npm run build --workspace=shared && ./apps/delivery-ops/scripts/restart.sh` then re-verify `E2E-DENSE-001` on `/tmp/live-compact-full.html` before declaring Done.

