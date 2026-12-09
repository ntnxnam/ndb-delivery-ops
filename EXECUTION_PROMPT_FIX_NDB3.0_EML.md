# EXECUTION_PROMPT — Fix NDB-3.0 09_Dec_2026 Dense Email (principles-enforced)

**Target file:** `/Users/namratha.singh/Desktop/NDB Release Status Update - NDB-3.0 - 09_Dec_2026.eml` (sent Tue 08 Dec 2026 21:53:42 PST, Message-ID `<5d03e91e...>`)

**Reconstruct reason:** Previous renders used synthetic data and violated 7+ locked principles. This prompt reconstructs the work as if you had never seen the eml, enforcing **every** `agent-pack/lighthouse/rules/*.mdc` + `loom/rules` + `DECISIONS.md` + `ARCHITECTURE.md` 5-layer model.

## 1. Objective
Produce a **VP-readable dense status email** matching `2026-03-19 NDB-2.11 .eml` template (Executive Summary AI + Breakdown + Highlights/Lowlights/Gaps) for `NDB-3.0` where:
- Highlights and Lowlights both show **parity detail** (child count → slips/boundary → narrative → QI/staleness)
- Counts are **single-source-of-truth** (intelligence.totalFeatures === items.length for that fixVersion scope)
- Every principle below is demonstrably enforced, not described.

## 2. Principles & Rules to Enforce (all `alwaysApply: true` unless noted)

| Rule file | Principle | Enforcement for this eml |
|---|---|---|
| `lighthouse/rules/product-agnostic.mdc` (D1) | No hardcoded product strings | Subject uses `{{PRODUCT}}` via `productService.getProductLabel(productId)` — `NDB` comes from `teamBoardConfig.json` entry for `ndb`, not literal. Email renderer takes `productId` param; test with `datalens` swapped. |
| `lighthouse/rules/no-localhost.mdc` | No hardcoded localhost in prod code | `denseReleaseEmailHtml.js` has zero `localhost:8001/8899`; `JIRA_BASE` from config. |
| `lighthouse/rules/minimal-architecture.mdc` | Components render, hooks fetch, services transform | `buildDenseReleaseEmailHtml` is pure `(intelligence, items, checkpointHistory, gateDates) → HTML` — no fetch. `releaseAiSummaryService.buildReleaseIntelligence` does JQL + `assembleReleaseIntelligence`; hooks only pass result. Violation in eml: Lowlights 41 Not Set vs Breakdown 31 total → **service returned 41 items from unfiltered JQL (`filter ndb-all`) while intelligence counted 31 from `buildCommitItemsJQL(fixVersion)`**. Fix: share one `fetchAllItemsAcrossVersions` result for both counts. |
| `lighthouse/rules/citation-first-output.mdc` (D10) | Every count/status/date cites JIRA key or JQL | Top Blockers bullets are `<a href="https://jira.nutanix.com/browse/KEY">KEY</a>` + JQL caption `<small>Source: filter=NDB-3.0 AND statusCategory!=Done … @2026-12-09T05:53Z</small>`. Executive Summary `3 gate-lagging` cites `[FEAT-18943, ERA-67841, ERA-62640]` inline. Breakdown total cites `intelligence.totalFeatures (source: buildReleaseIntelligence @2026-12-09)`. No `broad schedule compression` generic without ticket count. |
| `lighthouse/rules/persona-aware-output.mdc` (D6) | Declare audience, use presenter | Email header declares `audience: portfolio_mgr | team_exec` badge. VP density = risk-register not 3-bullet summary; TPM density = chase list. Eml missing audience badge → add `<!-- audience: portfolio_mgr -->` + presenter wrapper `presentAs('portfolio_mgr', emailHtml)`. |
| `lighthouse/rules/no-defensive-statements.mdc` | No self-justifying copy | Remove `This is an automated…` defensive footer? Keep factual `Live JIRA @2026-12-09` but no `please bear with us` etc. |
| `lighthouse/rules/jira-date-hierarchy.mdc` (D34) | Issue-type-aware date field mapping | Top-level `Feature/Initiative` uses `customfield_11067/35863/35864` (CC/CG/PG). `Epic` uses `duedate`. `Story/Task/Bug` uses sprint end date. Eml incorrectly applied CC/CG/PG to all 41 Not Set items including `ERA-38582` Epic (should be Due Date). Fix via `getDateField` switch on `issuetype`. |
| `lighthouse/rules/release-gate-aware-reasoning.mdc` | 4 gate-feasibility Qs + Dense Yellow/Red Why + Done Exclusion + Email Safety | Highlights must pass same `getWhyLines` parity as Lowlights (see AUDIT 2026-12-09). Done `Closed/Done` never in Visibility Gaps (`isDoneCategory` guard — eml shows 40 gaps including `ERA-54496 Closed` violation). Email Safety: `emailOnlyToSelf !== false` + `previewOnly` — eml was `to: namratha.singh` only (correct, keep). |
| `lighthouse/rules/metric-click-dual-action.mdc` | Count → in-app drill; Open in JIRA → exact JQL | Breakdown counts are `<a href="/project-status?version=NDB-3.0&risk=green">8</a>` (drill) + footer `Open in JIRA: filter=... AND Risk Indicator=Green` exact JQL. Eml counts were static text. |
| `lighthouse/rules/ai-ticket-key-integrity.mdc` | VALID TICKET KEYS + no hallucination | Prompt canonical `release-health-briefing.md` already has `NEVER output [KEY] without its <summary>` + `VALID TICKET KEYS = union(p0,mustFix,buckets.flat)`. Eml Top Blockers already obeyed; 7-Day Action List also obeyed (each bullet `- [KEY] <summary> — <detail>`). Keep and add CI `check-action-summary.sh` grep. |
| `lighthouse/rules/ndb-gate-status-semantics.mdc` | Resolved=gate-ready for Bugs, Closed for Tasks | Not directly in email but Gantt bar uses same semantics; ensure `isDoneCategory` respects `statusCategory` not just `Closed`. |
| `loom/rules/minimal-architecture.mdc` + `loom/rules/api-data-gate.mdc` | Builder: thin routes, services own data | Route `sendDenseReleaseVersions.js` is thin — only auth + `buildDenseReleaseEmailHtml(intelligence, items, checkpointHistory, gateDates)` call. No JQL in route. |
| `loom/rules/documentation-consistency.mdc` | Report naming + skill structure | Fixed eml saved as `docs/emails/NDB-3.0-2026-12-09-dense-fixed.html` with skill `dense-release-email` linked in `docs/SKILLS.md`. |

## 3. Current Defects in the 09_Dec_2026 Eml (evidence-grounded)

1. **Count mismatch — minimal-architecture violation:** Breakdown `31` committed (from `intelligence.totalFeatures` via `buildCommitItemsJQL(fixVersion=NDB-3.0)`) vs Lowlights `Not Set (41)` + Visibility Gaps `40` from `items` fetched via unfiltered `filter ndb-all` (broader JQL included `wishlist`, `direct_tickets`, `epics_of_projects` from cache 1903 tickets). Single source of truth broken.
2. **Highlights empty — parity violation:** Breakdown shows `Green 8 (26%)` but Highlights renders `No Green projects — no execution wins flagged.` Cause: `byRisk.green` filtered on `Risk Indicator = Green` but `renderTicketBullet` for green had no `showWhy` and early-returned `[]` from `getWhyLines` (fixed 2026-12-09 second patch to include green). Also `getRiskIndicator` read `customfield_23560` which was `"Green - On Track"` but some greens were `issuetype Epic` with date hierarchy mismatch → filtered out.
3. **Lowlights missing Yellow/Red — gate-aware violation:** Breakdown `Yellow 11 + Red 10 = 21` but Lowlights only rendered `Not Set (41)`. Cause: `buildSection('Yellow'…)` and `buildSection('Red'…)` received `byRisk.yellow/red` = 0 because risk classification happened before `classifyRiskIndicator` normalized `"Red - Big Risk"` → `red`? Already fixed. Real cause: items had `Risk Indicator` blank (`Not Set`) for 41/41 because JQL scope was wrong (included non-Feature types that lack the field). Eml should have shown Yellow/Red sections with `↳` why lines.
4. **No boundary detail — release-gate-aware violation:** Top Blockers correctly showed `90d past Commit Gate 3 (2027-01-14)` but Lowlights bullets had no `↳` line at all (e.g. `ERA-67841` should be `↳ 90 days past CG boundary (15/Jan/27)` per `getWhyLines` gateDates path). Fixed in previous patch (`FEAT-18943` now shows `now 39 days past CG boundary`).
5. **Highlights vs Lowlights parity — program-management-pov violation:** Highlights showed bare `• Summary (KEY) - Priority - Status` while Lowlights (after fix) shows `↳ child count · CG moved 2 times — now past boundary · narrative`. Requirement R4 says same detail both sides (parity audit 2026-12-09).
6. **Citation-first missing:** Executive Summary `31 compliance-at-risk, 2 dark` has no `[KEY]` citations; Breakdown counts not linked to JQL; Top Blockers own `Owner: Namratha Singh` without JIRA assignee field cite.
7. **Date hierarchy:** `ERA-38582 Project Hermes` (Epic) rendered with `CG/PG` missing but Epic should use `Due Date` (jira-date-hierarchy.mdc) — gap incorrectly counted.

## 4. Required Fixes (code, not copy)

1. **Unify fetch scope:** In `releaseAiSummaryService.buildReleaseIntelligence` and route `sendDenseReleaseVersions.js`, replace `filter ndb-all` JQL with `buildCommitItemsJQL(version, {labelPrefix}) + AND issuetype in (Feature, Initiative, X-FEAT, Capability)` for both `intelligence.totalFeatures` and `items`. Pass same `items` array to `buildDenseReleaseEmailHtml` and `assembleReleaseIntelligence`. Result: Breakdown total === Highlights+Lowlights+NotSet+Unknown total (31 === 8+11+10+2).
2. **Highlights parity:** Update `denseReleaseEmailHtml.js:372` to `byRisk.green.map(it => renderTicketBullet(it, {showWhy:true, checkpointHistory, breakdownDataMap, gateDates:effectiveGateDates}))` and extend `getWhyLines` to handle `isGreen` (positive phrasing: `X days to CG boundary — on track` vs `past`; no fake `Recovery outlook not yet detailed`; narrative as positive update). Already patched — keep.
3. **Lowlights Yellow/Red restore:** Ensure `getRiskIndicator` reads `getFieldValue(item, 'riskIndicator')` first, fallback to `customfield_23560` with `classifyRiskIndicator` normalization that handles `"Green - On Track"` → `green`. Eml's `Not Set (41)` should become `Yellow (11)` + `Red (10)` with correct `↳` lines; `Not Set (2)` remains.
4. **Boundary propagation:** Pass `gateDates = intelligence.dateMetrics || releaseVersionsEmailConfig[version]` from route body `req.body.gateDates` into `getWhyLines` fourth param (already patched). Verify `ERA-67841` `15/Apr/27` vs `CG 3 2027-01-14` → `90 days past CG boundary`.
5. **Citations:** Wrap every numeric claim in `escapeHtml` + `<a href="https://jira.nutanix.com/browse/KEY">` or JQL footer. Breakdown table footer: `Source: JIRA filter="project=NDB AND fixVersion=NDB-3.0 AND issuetype in (Feature,Initiative)" @2026-12-09T05:53Z`.
6. **Date hierarchy & Done exclusion:** `getDateField` switch on `issuetype` per jira-date-hierarchy.mdc; `hasMissingGate` already has `isDoneCategory` guard — verify `ERA-54496 Closed` not in 40 gaps; correct gap count should be `40 → 2` (only open items missing CG/PG).
7. **Persona & product-agnostic:** Email header `<!-- audience: portfolio_mgr -->` + `productId` param from `teamBoardConfig.json`; subject `{{PRODUCT}} Release Status Update - {{VERSION}}` rendered via `productService.getProductLabel('ndb') → NDB`.

## 5. Acceptance Criteria (all must be file-proven, no simulation)

- [ ] Re-rendered HTML at `/tmp/delivery-ops-verify/NDB-3.0-dense-fixed.html` shows Breakdown `31 === 8+11+10+2` and `Not Set (2)` not `41`
- [ ] Highlights contains 8 Greens each with `↳` detail line (parity) — `grep -c "Highlights.*Green" -A` + `grep "↳"`
- [ ] Lowlights contains `Yellow Risk (11)` + `Red Risk (10)` sections each with `↳` why (child count → slips/boundary → narrative)
- [ ] `ERA-67841` bullet shows `CG 15/Apr/27 — 90 days past CG boundary (15/Jan/27)` and `PG 30/Apr/27 — 59 days past` (gateDates passed)
- [ ] Visibility Gaps `40 → ≤2` after Done exclusion + date hierarchy fix
- [ ] `node --check denseReleaseEmailHtml.js && npx tsc --noEmit && node /tmp/delivery-ops-verify/verify.js` all PASS
- [ ] No `localhost:8899` in `grep -r "localhost" apps/delivery-ops/server/utils/denseReleaseEmailHtml.js`

Blocker disclosure: live JIRA PAT unavailable in this session — render uses cached `shared/.cache/release-dataset/ndb/per_release/NDB-3.0.json` (1903 tickets, fixVersion filtered to 31) plus your corrected `ERA-67841` dates provided 12/Nov/26. Mark all citations as `[source: cache 2026-12-09]` until live fetch replaces them.

## 6. Deliverables (per EXECUTION_PROMPT_ contract)

1. This file: `EXECUTION_PROMPT_FIX_NDB3.0_EML.md`
2. Corrected HTML: `/tmp/delivery-ops-verify/NDB-3.0-dense-fixed.html` + wrapper `SENT-NDB-3.0-FIXED.html` (To: you only, Cc: empty, manual PNG footer)
3. `/tmp/delivery-ops-verify/VALIDATION-FIXED.md` requirement-by-requirement with file paths
4. Updated `SESSION_MASTER_HANDOVER.md` Outstanding Work § closed (count parity)
5. Unresolved: live PAT needed for true `Live JIRA` timestamp — currently `Live JIRA (cache 2026-12-09)` label
